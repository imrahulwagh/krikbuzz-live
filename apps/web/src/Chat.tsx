import { useEffect, useRef, useState, type FormEvent } from "react";
import { MessagesSquare, Send } from "lucide-react";
export type Message = {
  id: number;
  text: string;
  user: { name: string };
  createdAt: string;
};
const path = "/api/matches/demo/chat";
export function merge(old: Message[], fresh: Message[]) {
  return [...new Map([...old, ...fresh].map((m) => [m.id, m])).values()]
    .sort((a, b) => a.id - b.id)
    .slice(-50);
}
export function Chat({
  messages,
  name,
  login,
  receive,
  historyError,
}: {
  messages: Message[];
  name: string;
  login: () => void;
  receive: (m: Message) => void;
  historyError: string;
}) {
  const [draft, write] = useState("");
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useEffect(() => {
    if (list.current && follow.current)
      list.current.scrollTop = list.current.scrollHeight;
  }, [messages]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name) return login();
    if (!draft.trim() || busy) return;
    wait(true);
    warn("");
    try {
      const r = await fetch(path, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + sessionStorage.getItem("token"),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text: draft }),
      });
      if (r.status === 401) return warn("Session expired. Sign in again.");
      const data = await r.json();
      if (!r.ok) return warn(data.error);
      follow.current = true;
      receive(data.message);
      write("");
    } catch {
      warn("Could not confirm delivery. Check chat before retrying.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="chat">
      <h3>
        <MessagesSquare size={20} /> Fan chat
      </h3>
      <div
        className="messages"
        ref={list}
        role="log"
        aria-label="Match messages"
        tabIndex={0}
        onScroll={(e) => {
          const x = e.currentTarget;
          follow.current = x.scrollHeight - x.clientHeight - x.scrollTop < 50;
        }}
      >
        {!messages.length && (
          <p>{historyError || "No messages yet. Start the conversation."}</p>
        )}
        {messages.map((m) => (
          <article key={m.id}>
            <strong>{m.user.name}</strong>
            <time>
              {new Date(m.createdAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
            <div>{m.text}</div>
          </article>
        ))}
      </div>
      <form onSubmit={submit}>
        <input
          aria-label="Chat message"
          placeholder={name ? "Share your take…" : "Sign in to join the chat"}
          value={draft}
          maxLength={300}
          readOnly={!name || busy}
          onChange={(e) => write(e.target.value)}
        />
        <button
          disabled={busy || (!!name && !draft.trim())}
          aria-label={name ? "Send message" : "Join chat"}
        >
          {name ? <Send size={18} /> : "Join"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
