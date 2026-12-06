import { ConfigService } from '@nestjs/config';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { WEBHOOK_QUEUE, WebhookQueueService } from './webhook-queue.service.js';

const broker = vi.hoisted(() => ({ connect: vi.fn() }));
vi.mock('amqp-connection-manager', () => ({ connect: broker.connect }));

async function setup(deliver = vi.fn<(id: string) => Promise<void>>().mockResolvedValue(undefined)) {
  let receive!: (message: ConsumeMessage | null) => void;
  const channel = {
    assertQueue: vi.fn().mockResolvedValue({}), prefetch: vi.fn().mockResolvedValue(undefined),
    consume: vi.fn(async (_: string, handler: typeof receive) => { receive = handler; }),
    ack: vi.fn(), nack: vi.fn(),
  };
  const wrapper = { sendToQueue: vi.fn().mockResolvedValue(true), on: vi.fn(), close: vi.fn().mockResolvedValue(undefined) };
  const connection = { on: vi.fn(), close: vi.fn().mockResolvedValue(undefined), createChannel: vi.fn().mockReturnValue(wrapper) };
  broker.connect.mockReturnValue(connection);
  const service = new WebhookQueueService(new ConfigService());
  service.start(deliver);
  await connection.createChannel.mock.calls[0][0].setup(channel as unknown as ConfirmChannel);
  const message = { content: Buffer.from('74b8b6df-c5c0-4c4c-a3f8-b03af8aa7519') } as ConsumeMessage;
  return { service, channel, wrapper, connection, receive, deliver, message };
}

beforeEach(() => vi.clearAllMocks());

it('declares a durable queue with one active consumer and one unacknowledged task', async () => {
  const { channel } = await setup();
  expect(channel.assertQueue).toHaveBeenCalledWith(WEBHOOK_QUEUE, { durable: true, arguments: { 'x-single-active-consumer': true } });
  expect(channel.prefetch).toHaveBeenCalledWith(1);
  expect(channel.consume.mock.calls[0][0]).toBe(WEBHOOK_QUEUE);
});

it('waits for delivery state to be recorded before acknowledging the task', async () => {
  let finish!: () => void;
  const deliver = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  const { receive, message, channel } = await setup(deliver);
  receive(message);
  expect(deliver).toHaveBeenCalledWith(message.content.toString());
  expect(channel.ack).not.toHaveBeenCalled();
  finish();
  await vi.waitFor(() => expect(channel.ack).toHaveBeenCalledWith(message));
});

it('rejects an interrupted task without a hot requeue loop; the outbox retains retries', async () => {
  const { receive, message, channel } = await setup(vi.fn().mockRejectedValue(new Error('Database unavailable')));
  receive(message);
  await vi.waitFor(() => expect(channel.nack).toHaveBeenCalledWith(message, false, false));
  expect(channel.ack).not.toHaveBeenCalled();
});

it('discards malformed messages without invoking the delivery worker', async () => {
  const { receive, channel, deliver } = await setup();
  const message = { content: Buffer.from('not-an-outbox-id') } as ConsumeMessage;
  receive(message);
  expect(channel.nack).toHaveBeenCalledWith(message, false, false);
  expect(deliver).not.toHaveBeenCalled();
});

it('publishes persistent ID-only tasks and propagates a missing broker confirmation', async () => {
  const { service, message, wrapper, connection } = await setup();
  const id = message.content.toString();
  await service.publish(id);
  expect(wrapper.sendToQueue).toHaveBeenCalledWith(WEBHOOK_QUEUE, Buffer.from(id), { persistent: true, messageId: id, contentType: 'text/plain' });
  expect(connection.createChannel.mock.calls[0][0].publishTimeout).toBe(3000);
  wrapper.sendToQueue.mockRejectedValueOnce(new Error('Confirmation timed out'));
  await expect(service.publish(id)).rejects.toThrow('Confirmation timed out');
  await service.onModuleDestroy();
  expect(wrapper.close).toHaveBeenCalled();
  expect(connection.close).toHaveBeenCalled();
});
