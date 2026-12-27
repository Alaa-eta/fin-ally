import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { ChatMessage } from "@/lib/types";

/** Chat history and sending. `onReply` runs after each answer, since it may have changed the account. */
export function useChat(onReply: () => void) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.chatHistory().then(
      (body) => setMessages((current) => [...body.messages, ...current]),
      (reason: Error) => setError(`Earlier messages did not load. ${reason.message}`),
    );
  }, []);

  /** Resolves to false when the message was not answered, so the caller can restore the draft. */
  async function send(text: string): Promise<boolean> {
    setPending(text);
    setError(null);
    try {
      const { message, trades, watchlist_changes } = await api.chat(text);
      setMessages((current) => [
        ...current,
        { role: "user", content: text, actions: null },
        { role: "assistant", content: message, actions: { trades, watchlist_changes } },
      ]);
      onReply();
      return true;
    } catch (reason) {
      setError((reason as Error).message);
      return false;
    } finally {
      setPending(null);
    }
  }

  return { messages, pending, error, send };
}
