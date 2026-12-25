import { ArrowUp, MessageCircle, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { api, shopPath } from "../lib/api.js";
import { money, specLine } from "../lib/format.js";
import { useShop } from "../lib/shop.jsx";
import { ProductImage } from "./ui.jsx";

const starters = ["Laptop học lập trình dưới 25 triệu", "Máy nhẹ, pin lâu để đi học", "Máy chơi game và dựng video"];
/** The server reads needs from recent messages only, so older ones are not sent. */
const HISTORY = 24;

/** Shows the text of a reply, with product cards in place of its [[id]] markers. */
function Reply({ message }) {
  const { base } = useShop();
  const products = new Map(message.products.map((product) => [product.id, product]));
  return (
    <>
      {message.content.split(/(\[\[\d+\]\])/).map((part, index) => {
        const product = products.get(Number(/^\[\[(\d+)\]\]$/.exec(part)?.[1]));
        if (!product) return part.trim() && <p key={index}>{part.trim()}</p>;
        return (
          <Link key={index} className="chat-product" to={`${base}/products/${product.id}`}>
            <ProductImage src={product.image_url} />
            <span><strong>{product.name}</strong><small className="muted">{specLine(product)}</small><span>{money(product.price)}</span></span>
          </Link>
        );
      })}
      {message.links.map(({ label, to }) => <Link key={to} className="button small chat-link" to={base + to}>{label}</Link>)}
    </>
  );
}

export function AssistantChat() {
  const { shop, chatOpen, setChatOpen, compare } = useShop();
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const log = useRef(null);
  const input = useRef(null);
  const request = useRef(null);

  // A new question goes to the top of the view, so a long answer is read from its beginning.
  useEffect(() => {
    const questions = log.current?.querySelectorAll(".chat-message.user");
    const last = questions?.[questions.length - 1];
    if (last) log.current.scrollTo({ top: last.offsetTop - 16 });
  }, [messages, chatOpen]);
  useEffect(() => { if (chatOpen) input.current?.focus({ preventScroll: true }); }, [chatOpen]);
  useEffect(() => () => request.current?.abort(), []);

  async function send(content) {
    if (!content || pending) return;
    const history = [...messages, { role: "user", content }];
    const controller = new AbortController();
    request.current = controller;
    setMessages(history);
    setPending(true);
    setError(null);
    try {
      const { text, ...extra } = await api(`${shopPath(shop.slug)}/advisor/chat`, {
        method: "POST", signal: controller.signal,
        body: { messages: history.slice(-HISTORY).map(({ role, content: body }) => ({ role, content: body })) }
      });
      setMessages([...history, { role: "assistant", content: text, ...extra }]);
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
    if (!content || pending) return;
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
  const suggestions = pending ? [] : messages.length ? messages.at(-1).suggestions ?? [] : starters;
  return (
    <section className="chat" aria-label="Trợ lý ảo">
      <header>
        <div><h2>Trợ lý ảo {shop.name}</h2><p className="muted small">Trả lời tự động từ dữ liệu cửa hàng</p></div>
        {messages.length > 0 && <button type="button" className="icon-button" onClick={restart} aria-label="Bắt đầu lại"><RotateCcw size={17} /></button>}
        <button type="button" className="icon-button" onClick={() => setChatOpen(false)} aria-label="Đóng trợ lý"><X size={19} /></button>
      </header>
      <div className="chat-log" ref={log} role="log" aria-live="polite" aria-busy={pending}>
        {!messages.length && <p>Bạn cần laptop để làm gì và ngân sách khoảng bao nhiêu?</p>}
        {messages.map((message, index) => (
          <div key={index} className={`chat-message ${message.role}`}>{message.role === "user" ? message.content : <Reply message={message} />}</div>
        ))}
        {pending && <span className="typing" role="status" aria-label="Đang trả lời"><i /><i /><i /></span>}
        {error && <p className="note error" role="alert">{error.message}</p>}
        {suggestions.length > 0 && (
          <div className="chat-suggestions" role="group" aria-label="Gợi ý câu trả lời">
            {suggestions.map((text) => <button key={text} type="button" onClick={() => send(text)}>{text}</button>)}
          </div>
        )}
      </div>
      <form onSubmit={submit}>
        <input ref={input} maxLength={600} placeholder="Nhập câu hỏi" aria-label="Câu hỏi" autoComplete="off" />
        <button type="submit" className="icon-button send" disabled={pending} aria-label="Gửi"><ArrowUp size={19} /></button>
      </form>
    </section>
  );
}
