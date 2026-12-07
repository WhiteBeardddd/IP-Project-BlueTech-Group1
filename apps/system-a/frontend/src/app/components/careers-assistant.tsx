"use client";

import { ArrowUp, ArrowCounterClockwise, ChatCircleDots, Sparkle, X } from "@phosphor-icons/react";
import { CHAT_HISTORY_LIMIT, CHAT_MESSAGE_LIMIT, type CareersChatMessage, type CareersChatReply } from "@bluetech/shared";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { api, errorText } from "@/lib/api";

type Message = CareersChatMessage & { id: number; result?: CareersChatReply };
type Topic = { id: string; title: string };

export default function CareersAssistant() {
  const pathname = usePathname();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const nextId = useRef(0);
  const busy = pending || typing;
  const finishTyping = useCallback(() => setTyping(false), []);
  const scrollToLatest = useCallback(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, pending, typing]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api<Topic[]>("/chat/topics", { signal: controller.signal }).then(setTopics).catch(() => {});
    return () => controller.abort();
  }, [open]);

  useEffect(() => () => request.current?.abort(), []);

  function close() {
    setTyping(false);
    setOpen(false);
    launcher.current?.focus();
  }

  function reset() {
    request.current?.abort();
    request.current = null;
    setMessages([]);
    setDraft("");
    setError(null);
    setPending(false);
    setTyping(false);
    input.current?.focus();
  }

  async function send(question: string, topicId?: string) {
    const text = question.trim();
    if (!text || text.length > CHAT_MESSAGE_LIMIT || request.current || typing) return;
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 40_000);
    setPending(true);
    setError(null);
    setDraft("");
    const user: Message = { id: nextId.current++, role: "user", text };
    setMessages(current => [...current, user]);
    try {
      const result = await api<CareersChatReply>("/chat", {
        signal: controller.signal,
        body: {
          message: text,
          history: messages.slice(-CHAT_HISTORY_LIMIT).map(({ role, text }) => ({ role, text })),
          page: pathname,
          ...(topicId ? { topicId } : {}),
        },
      });
      if (request.current !== controller) return;
      const assistant: Message = { id: nextId.current++, role: "assistant", text: result.reply, result };
      setMessages(current => [...current, assistant].slice(-40));
      setTyping(true);
    } catch (cause) {
      if (request.current !== controller) return;
      setMessages(current => current.filter(message => message.id !== user.id));
      setDraft(text);
      setError(controller.signal.aborted ? "That took too long. Your message is ready to try again." : errorText(cause));
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        setPending(false);
        input.current?.focus();
      }
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void send(draft);
  }

  if (pathname.startsWith("/admin")) return null;
  const lastReply = messages.at(-1)?.result;

  return (
    <aside className="careers-assistant" aria-label="Careers help">
      {open && (
        <section className="chat-panel" id={panelId} role="dialog" aria-modal="false" aria-labelledby={`${panelId}-title`}
          onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); close(); } }}>
          <header className="chat-header">
            <span className="chat-mark" aria-hidden="true"><Sparkle size={23} weight="fill" /></span>
            <div className="chat-header-title"><h2 id={`${panelId}-title`}>Careers assistant</h2><p>Let’s find your next step.</p></div>
            <button type="button" className="chat-icon-button" aria-label="Start a new conversation" title="New conversation" onClick={reset}><ArrowCounterClockwise size={19} /></button>
            <button type="button" className="chat-icon-button" aria-label="Close careers assistant" onClick={close}><X size={20} /></button>
          </header>
          <div className="chat-context"><span className="chat-status-dot" />BlueTech careers &amp; applications<span className="chat-ai-label">AI assistant</span></div>
          <div className="chat-log" ref={log} role="log" aria-live="polite" aria-relevant="additions" aria-busy={busy}>
            <div className="chat-welcome">
              <span className="chat-eyebrow">A LITTLE GUIDANCE, A CLEARER NEXT STEP</span>
              <h3>Hi there. Where can I help?</h3>
              <p>Ask about a role, your resume, or how applying works. You can ask follow-up questions, too.</p>
            </div>
            {!messages.length && <div className="chat-starters">{topics.slice(0, 4).map(topic => (
              <button type="button" key={topic.id} disabled={busy} onClick={() => void send(topic.title, topic.id)}>{topic.title}<span aria-hidden="true">↗</span></button>
            ))}</div>}
            {messages.map(message => (
              <article className={`chat-message chat-message-${message.role}`} key={message.id}>
                <span className="chat-speaker">{message.role === "user" ? "You" : "BlueTech assistant"}</span>
                {typing && message.id === messages.at(-1)?.id && message.role === "assistant"
                  ? <><TypingReply text={message.text} onFinish={finishTyping} onProgress={scrollToLatest} /><button type="button" className="chat-show-reply" onClick={finishTyping}>Show full reply</button></>
                  : <p>{message.text}</p>}
                {!(typing && message.id === messages.at(-1)?.id) && !!message.result?.sources.length && <nav className="chat-sources" aria-label="Related pages">{message.result.sources.map(source => (
                  <Link key={source.id} href={source.href} onClick={close}>{source.title}<span aria-hidden="true"> ↗</span></Link>
                ))}</nav>}
                {message.result?.mode === "guide" && <span className="chat-guide-label">Quick help · conversational AI is unavailable</span>}
              </article>
            ))}
            {pending && <div className="chat-thinking" role="status"><span aria-hidden="true"><i /><i /><i /></span>Thinking about your question…</div>}
          </div>
          {!busy && !!lastReply?.suggestions.length && lastReply.mode === "gemini" && <div className="chat-followups" aria-label="Suggested follow-up questions">{lastReply.suggestions.map(question => (
            <button type="button" key={question} onClick={() => void send(question)}>{question}</button>
          ))}</div>}
          {!busy && lastReply?.mode === "guide" && <div className="chat-followups" aria-label="Quick help topics">{topics.map(topic => (
            <button type="button" key={topic.id} onClick={() => void send(topic.title, topic.id)}>{topic.title}</button>
          ))}</div>}
          {error && <p className="chat-error" role="alert">{error}</p>}
          <form className="chat-composer" onSubmit={submit}>
            <label htmlFor={`${panelId}-message`} className="sr-only">Message the careers assistant</label>
            <div className="chat-input-row">
              <textarea id={`${panelId}-message`} ref={input} value={draft} maxLength={CHAT_MESSAGE_LIMIT} rows={2} placeholder="Ask me about applying…" aria-describedby={`${panelId}-privacy`}
                onChange={event => setDraft(event.target.value)}
                onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(draft); } }} />
              <button type="submit" className="chat-send" aria-label="Send message" disabled={busy || !draft.trim()}><ArrowUp size={20} weight="bold" /></button>
            </div>
            <p className="chat-privacy" id={`${panelId}-privacy`}>AI can make mistakes. Messages go to Google Gemini when available. Don’t share private details.</p>
          </form>
        </section>
      )}
      <button type="button" ref={launcher} className={`chat-launcher${open ? " is-open" : ""}`} aria-expanded={open} aria-controls={panelId} onClick={() => open ? close() : setOpen(true)}>
        {open ? <X size={22} aria-hidden="true" /> : <ChatCircleDots size={24} weight="fill" aria-hidden="true" />}<span>{open ? "Close chat" : "Ask BlueTech"}</span>
      </button>
    </aside>
  );
}

function TypingReply({ text, onFinish, onProgress }: { text: string; onFinish: () => void; onProgress: () => void }) {
  const [visible, setVisible] = useState("");
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onFinish();
      return;
    }
    const characters = Array.from(text);
    const duration = Math.min(4500, Math.max(600, characters.length * 12));
    const start = performance.now();
    const timer = window.setInterval(() => {
      const count = Math.min(characters.length, Math.ceil((performance.now() - start) / duration * characters.length));
      setVisible(characters.slice(0, count).join(""));
      onProgress();
      if (count === characters.length) {
        window.clearInterval(timer);
        onFinish();
      }
    }, 24);
    return () => window.clearInterval(timer);
  }, [text, onFinish, onProgress]);

  return <p><span aria-hidden="true" className="chat-typing-text">{visible}<span className="chat-typing-cursor" /></span><span className="sr-only">{text}</span></p>;
}
