import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Public } from '../auth/auth.decorators.js';
import { ChatBody } from './chat.dto.js';
import { CHAT_KNOWLEDGE } from './chat.knowledge.js';
import { ChatService } from './chat.service.js';

@Controller('chat')
@Public()
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get('topics')
  topics() {
    return CHAT_KNOWLEDGE.map(({ id, title }) => ({ id, title }));
  }

  @Post()
  @HttpCode(200)
  reply(@Body() body: ChatBody, @Req() req: Request) {
    return this.chat.reply(body, req.ip ?? req.socket.remoteAddress ?? 'unknown');
  }
}
