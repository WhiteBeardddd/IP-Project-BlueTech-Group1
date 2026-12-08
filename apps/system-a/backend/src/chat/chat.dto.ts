import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { CHAT_HISTORY_LIMIT, CHAT_MESSAGE_LIMIT, type CareersChatMessage, type CareersChatRequest } from '@bluetech/shared';

export class ChatMessageBody implements CareersChatMessage {
  @IsIn(['user', 'assistant'])
  role!: 'user' | 'assistant';

  @IsString()
  @IsNotEmpty()
  @MaxLength(CHAT_MESSAGE_LIMIT)
  text!: string;
}

export class ChatBody implements CareersChatRequest {
  @IsString()
  @IsNotEmpty()
  @MaxLength(CHAT_MESSAGE_LIMIT)
  message!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CHAT_HISTORY_LIMIT)
  @ValidateNested({ each: true })
  @Type(() => ChatMessageBody)
  history?: ChatMessageBody[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  page?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  topicId?: string;
}
