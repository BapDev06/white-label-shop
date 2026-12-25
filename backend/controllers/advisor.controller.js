const Product = require("../models/Product");
const { HttpError, integer, text } = require("../lib/validation");
const { purposes, priorities, recommend } = require("../lib/advisor");
const { reply } = require("../lib/assistant");

const CATALOG_LIMIT = 300;
const HISTORY_LIMIT = 24;

function catalog(req, filters) {
  return Product.list(req.app.locals.db, req.shop.id, { sort: "popular", limit: CATALOG_LIMIT, ...filters });
}

async function match(req, res) {
  const { purpose, budget, priority = "balanced" } = req.query;
  if (!Object.hasOwn(purposes, purpose ?? "")) throw new HttpError(400, "Hãy chọn nhu cầu sử dụng.");
  if (!priorities.includes(priority)) throw new HttpError(400, "Ưu tiên không hợp lệ.");
  const { products } = await catalog(req, { inStock: true });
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

/** The assistant also sees sold-out laptops, so it can say so when a customer asks for one by name. */
async function chat(req, res) {
  const messages = conversation(req.body);
  const { products } = await catalog(req);
  res.json(reply({ shop: req.shop, products, messages }));
}

module.exports = { match, chat };
