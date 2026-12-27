import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/types";
import { ChatActionList } from "./ChatActionList";

const SUGGESTIONS = ["How concentrated is my portfolio?", "Buy 5 NVDA", "Add PYPL to my watchlist"];

function UserMessage({ text }: { text: string }) {
  return (
    <div
      data-testid="chat-message-user"
      className="ml-8 self-end bg-raised px-3 py-2 wrap-anywhere whitespace-pre-wrap"
    >
      {text}
    </div>
  );
}

function AssistantMessage({ message }: { message: ChatMessage }) {
  return (
    <div data-testid="chat-message-assistant" className="mr-4 wrap-anywhere">
      <p className="whitespace-pre-wrap">{message.content}</p>
      {message.actions && <ChatActionList actions={message.actions} />}
    </div>
  );
}

function Suggestions({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="my-auto">
      <p className="pb-3 text-dim">
        Ask about your portfolio, or tell the assistant what to trade. Orders fill immediately.
      </p>
      <ul className="flex flex-col items-start gap-2">
        {SUGGESTIONS.map((text) => (
          <li key={text}>
            <button type="button" onClick={() => onPick(text)} className="text-left text-primary hover:underline">
              {text}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface ChatPanelProps {
  open: boolean;
  messages: ChatMessage[];
  /** The message being answered, if any. */
  pending: string | null;
  error: string | null;
  onSend: (text: string) => Promise<boolean>;
}

/** Docked beside the workspace on wide screens, a drawer over it on narrow ones. */
export function ChatPanel({ open, messages, pending, error, onSend }: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    log.current!.scrollTop = log.current!.scrollHeight;
  }, [messages, pending, error, open]);

  async function submit() {
    const text = draft.trim();
    if (!text || pending !== null) return;
    setDraft("");
    if (!(await onSend(text))) setDraft((current) => current || text);
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    submit();
  }

  function pick(text: string) {
    setDraft(text);
    input.current!.focus();
  }

  return (
    <aside
      data-testid="chat-panel"
      aria-label="Assistant"
      hidden={!open}
      className="flex w-80 shrink-0 flex-col border-l border-line bg-panel [[hidden]]:hidden max-[1179px]:fixed max-[1179px]:right-0 max-[1179px]:bottom-0 max-[1179px]:top-12 max-[1179px]:z-10 max-[1179px]:max-w-full"
    >
      <h2 className="flex h-8 shrink-0 items-center px-3 font-medium">Assistant</h2>
      <div ref={log} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 py-2">
        {messages.length === 0 && pending === null && <Suggestions onPick={pick} />}
        {messages.map((message, index) =>
          message.role === "user" ? (
            <UserMessage key={index} text={message.content} />
          ) : (
            <AssistantMessage key={index} message={message} />
          ),
        )}
        {pending !== null && (
          <>
            <UserMessage text={pending} />
            <p data-testid="chat-loading" role="status" className="animate-pulse text-dim">
              Working on it...
            </p>
          </>
        )}
        {error && (
          <p role="alert" className="border-l-2 border-down pl-2 text-down">
            {error}
          </p>
        )}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="flex shrink-0 items-end gap-2 border-t border-line p-2"
      >
        <textarea
          ref={input}
          data-testid="chat-input"
          aria-label="Message the assistant"
          placeholder="Ask or give an order"
          rows={2}
          maxLength={4000}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          className="field h-auto min-w-0 flex-1 resize-none py-1.5"
        />
        <button type="submit" data-testid="chat-send" disabled={!draft.trim() || pending !== null} className="submit">
          Send
        </button>
      </form>
    </aside>
  );
}
