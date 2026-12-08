export const CHAT_MESSAGE_LIMIT = 1500;
export const CHAT_HISTORY_LIMIT = 12;

export interface CareersChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface CareersChatSource {
  id: string;
  title: string;
  href: string;
}

export interface CareersChatRequest {
  message: string;
  history?: CareersChatMessage[];
  page?: string;
  topicId?: string;
}

export interface CareersChatReply {
  reply: string;
  mode: 'gemini' | 'guide';
  sources: CareersChatSource[];
  suggestions: string[];
}
