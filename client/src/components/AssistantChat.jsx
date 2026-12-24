import { ArrowUp, MessageCircle, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { shopPath } from "../lib/api.js";
import { money, specLine } from "../lib/format.js";
import { useSession } from "../lib/session.jsx";
import { useShop } from "../lib/shop.jsx";
import { ProductImage } from "./ui.jsx";

const suggestions = ["Laptop học lập trình dưới 25 triệu", "Máy nhẹ, pin lâu để đi học", "Máy chơi game và dựng video"];

async function* readEvents(response) {
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) if (line) yield JSON.parse(line);
  }
}

/** Replaces [[id]] markers with product cards. A marker that is still being streamed stays hidden. */
function Reply({ message }) {
  const { base } = useShop();
  const products = new Map((message.products ?? []).map((product) => [product.id, product]));
  return message.content.replace(/\[\[?\d*\]?$/, "").split(/(\[\[\d+\]\])/).map((part, index) => {
    const id = /^\[\[(\d+)\]\]$/.exec(part)?.[1];
    if (!id) return part.trim() && <p key={index}>{part.trim()}</p>;
    const product = products.get(Number(id));
    return product && (
      <Link key={index} className="chat-product" to={`${base}/products/${product.id}`}>
        <ProductImage src={product.image_url} />
        <span><strong>{product.name}</strong><small className="muted">{specLine(product)}</small><span>{money(product.price)}</span></span>
      </Link>
    );
  });
}

export function AssistantChat() {
  const { shop, chatOpen, setChatOpen, compare } = useShop();
  const { config } = useSession();
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const log = useRef(null);
  const input = useRef(null);
  const request = useRef(null);

  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [messages, pending]);
  useEffect(() => { if (chatOpen) input.current?.focus(); }, [chatOpen]);
  useEffect(() => () => request.current?.abort(), []);
  if (!config.ai_advisor) return null;

  async function send(content) {
    if (!content || pending) return;
    const history = [...messages, { role: "user", content }];
    const controller = new AbortController();
    request.current = controller;
    setMessages([...history, { role: "assistant", content: "" }]);
    setPending(true);
    setError(null);
    const update = (change) => setMessages((previous) => [...previous.slice(0, -1), change(previous.at(-1))]);
    try {
      const response = await fetch(`/api${shopPath(shop.slug)}/advisor/chat`, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ messages: history.map(({ role, content: body }) => ({ role, content: body })) })
      });
      if (!response.ok) throw new Error((await response.json()).message);
      for await (const event of readEvents(response)) {
        if (event.type === "text") update((last) => ({ ...last, content: last.content + event.text }));
        if (event.type === "done") update((last) => ({ ...last, products: event.products }));
        if (event.type === "error") throw new Error(event.message);
      }
    } catch (failure) {
      if (controller.signal.aborted) return;
      // The question goes back into the box, so the customer can simply send it again.
      setMessages(messages);
      setError(failure);
      if (input.current) input.current.value = content;
    } finally {
      if (request.current === controller) setPending(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const content = input.current.value.trim();
    input.current.value = "";
    send(content);
  }

  function restart() {
    request.current?.abort();
    request.current = null;
    setMessages([]);
    setError(null);
    setPending(false);
  }

  if (!chatOpen) {
    return <button type="button" className={compare.length ? "chat-launcher raised" : "chat-launcher"} onClick={() => setChatOpen(true)}><MessageCircle size={20} aria-hidden="true" /><span>Hỏi tư vấn</span></button>;
  }
  return (
    <section className="chat" aria-label="Trợ lý chọn laptop">
      <header>
        <div><h2>Trợ lý chọn laptop</h2><p className="muted small">Trả lời bằng AI, có thể nhầm lẫn</p></div>
        {messages.length > 0 && <button type="button" className="icon-button" onClick={restart} aria-label="Bắt đầu lại"><RotateCcw size={17} /></button>}
        <button type="button" className="icon-button" onClick={() => setChatOpen(false)} aria-label="Đóng trợ lý"><X size={19} /></button>
      </header>
      <div className="chat-log" ref={log} role="log" aria-live="polite" aria-busy={pending}>
        {!messages.length && (
          <div className="chat-intro">
            <p>Bạn cần laptop để làm gì và ngân sách khoảng bao nhiêu?</p>
            {suggestions.map((text) => <button key={text} type="button" onClick={() => send(text)}>{text}</button>)}
          </div>
        )}
        {messages.map((message, index) => (
          <div key={index} className={`chat-message ${message.role}`}>
            {message.role === "user" ? message.content : message.content ? <Reply message={message} /> : <span className="typing" aria-label="Đang trả lời"><i /><i /><i /></span>}
          </div>
        ))}
        {error && <p className="note error" role="alert">{error.message}</p>}
      </div>
      <form onSubmit={submit}>
        <input ref={input} maxLength={600} placeholder="Nhập câu hỏi" aria-label="Câu hỏi" autoComplete="off" />
        <button type="submit" className="icon-button send" disabled={pending} aria-label="Gửi"><ArrowUp size={19} /></button>
      </form>
    </section>
  );
}
