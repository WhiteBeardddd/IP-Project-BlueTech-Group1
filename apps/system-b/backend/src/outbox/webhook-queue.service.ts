import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { connect, type AmqpConnectionManager, type ChannelWrapper } from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';

export const WEBHOOK_QUEUE = 'bluetech.hrms.webhooks';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** RabbitMQ transports IDs only; application data and retry state stay in the outbox. */
@Injectable()
export class WebhookQueueService implements OnModuleDestroy {
  private readonly logger = new Logger(WebhookQueueService.name);
  private connection?: AmqpConnectionManager;
  private channel?: ChannelWrapper;
  private unavailable = false;

  constructor(private readonly config: ConfigService) {}

  start(deliver: (id: string) => Promise<void>): void {
    const url = this.config.get<string>('RABBITMQ_URL') ?? 'amqp://bluetech:bluetech-local@127.0.0.1:5673';
    this.connection = connect([url], { reconnectTimeInSeconds: 5, connectionOptions: { timeout: 5_000 } });
    this.connection.on('connect', () => {
      this.unavailable = false;
      this.logger.log(`RabbitMQ connected; consuming ${WEBHOOK_QUEUE}`);
    });
    const warn = () => {
      if (!this.unavailable) this.logger.warn('RabbitMQ unavailable; pending webhooks remain in the database outbox. Reconnecting.');
      this.unavailable = true;
    };
    this.connection.on('disconnect', warn);
    this.connection.on('connectFailed', warn);
    this.channel = this.connection.createChannel({
      name: WEBHOOK_QUEUE,
      publishTimeout: 3_000,
      setup: async (channel: ConfirmChannel) => {
        await channel.assertQueue(WEBHOOK_QUEUE, { durable: true, arguments: { 'x-single-active-consumer': true } });
        await channel.prefetch(1);
        await channel.consume(WEBHOOK_QUEUE, message => {
          if (message) void this.consume(channel, message, deliver);
        }, { noAck: false });
      },
    });
    this.channel.on('error', () => this.logger.error('RabbitMQ queue setup failed; check broker configuration.'));
  }

  async publish(id: string): Promise<void> {
    if (!this.channel) throw new Error('Webhook queue has not started');
    await this.channel.sendToQueue(WEBHOOK_QUEUE, Buffer.from(id), {
      persistent: true, messageId: id, contentType: 'text/plain',
    });
  }

  async onModuleDestroy(): Promise<void> {
    try { await this.channel?.close(); }
    finally { await this.connection?.close(); }
  }

  private async consume(channel: ConfirmChannel, message: ConsumeMessage, deliver: (id: string) => Promise<void>): Promise<void> {
    try {
      const id = message.content.toString();
      if (!UUID.test(id)) {
        channel.nack(message, false, false);
        this.logger.warn('Discarded malformed webhook task');
        return;
      }
      await deliver(id);
      channel.ack(message);
    } catch {
      // The outbox schedules another attempt; immediate requeue would spin during a DB outage.
      try { channel.nack(message, false, false); } catch { /* A closed channel already requeues unacknowledged work. */ }
      this.logger.warn('Webhook task interrupted; the outbox will recover pending work.');
    }
  }
}
