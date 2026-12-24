const Product = require("../models/Product");
const { HttpError, integer, text } = require("../lib/validation");
const { purposes, priorities, recommend } = require("../lib/advisor");

const CATALOG_LIMIT = 300;
const HISTORY_LIMIT = 12;

function availableProducts(req) {
  return Product.list(req.app.locals.db, req.shop.id, { inStock: true, sort: "popular", limit: CATALOG_LIMIT });
}

async function match(req, res) {
  const { purpose, budget, priority = "balanced" } = req.query;
  if (!Object.hasOwn(purposes, purpose ?? "")) throw new HttpError(400, "Hãy chọn nhu cầu sử dụng.");
  if (!priorities.includes(priority)) throw new HttpError(400, "Ưu tiên không hợp lệ.");
  const { products } = await availableProducts(req);
  res.json(recommend(products, { purpose, priority, budget: budget ? integer(budget, "Ngân sách", 1, 999999999) : null }));
}

function conversation(body) {
  if (!Array.isArray(body?.messages) || !body.messages.length) throw new HttpError(400, "Hãy nhập câu hỏi.");
  const messages = body.messages.slice(-HISTORY_LIMIT).map((message) => {
    if (!["user", "assistant"].includes(message?.role)) throw new HttpError(400, "Hội thoại không hợp lệ.");
    return { role: message.role, content: text(message.content, "Tin nhắn", { max: message.role === "user" ? 600 : 6000 }) };
  });
  while (messages[0]?.role === "assistant") messages.shift();
  if (messages.at(-1)?.role !== "user") throw new HttpError(400, "Hãy nhập câu hỏi.");
  return messages;
}

/** Streams newline-delimited JSON: {type:"text"} while the model writes, then {type:"done"} or {type:"error"}. */
async function chat(req, res) {
  const messages = conversation(req.body);
  const { products, total } = await availableProducts(req);
  products.sort((a, b) => a.id - b.id);

  const abort = new AbortController();
  res.on("close", () => abort.abort());
  res.set({ "Content-Type": "application/x-ndjson; charset=utf-8", "X-Accel-Buffering": "no" });
  const send = (event) => { if (!res.writableEnded && !res.destroyed) res.write(`${JSON.stringify(event)}\n`); };
  try {
    const result = await req.app.locals.assistant.reply({
      shop: req.shop, products, total, messages, signal: abort.signal, onText: (delta) => send({ type: "text", text: delta })
    });
    send(result.refused
      ? { type: "error", message: "Tôi chưa thể trả lời câu này. Bạn thử hỏi về nhu cầu chọn laptop nhé." }
      : { type: "done", products: result.products });
  } catch (error) {
    if (!abort.signal.aborted) {
      console.error("Trợ lý AI:", error.status ?? "", error.name);
      send({ type: "error", message: error.status === 429 ? "Trợ lý đang bận. Vui lòng thử lại sau ít phút." : "Trợ lý AI tạm thời gián đoạn. Bạn có thể dùng phần gợi ý theo nhu cầu." });
    }
  }
  res.end();
}

function requireAssistant(req, res, next) {
  if (!req.app.locals.assistant) throw new HttpError(503, "Cửa hàng chưa bật trợ lý AI.");
  next();
}

module.exports = { match, chat, requireAssistant };
