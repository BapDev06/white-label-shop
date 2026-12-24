const { default: Anthropic } = require("@anthropic-ai/sdk");
const { purposeScores, storageLabel } = require("./advisor");

const DEFAULT_MODEL = "claude-opus-5-6";
const currency = new Intl.NumberFormat("vi-VN");

function catalogLine(product) {
  const parts = [
    `[${product.id}] ${product.name} (${product.brand})`,
    `${currency.format(product.price)}đ${product.compare_at_price > product.price ? `, giá gốc ${currency.format(product.compare_at_price)}đ` : ""}`,
    product.cpu && `CPU ${product.cpu}`,
    product.gpu ? `GPU ${product.gpu}` : "đồ họa tích hợp",
    product.ram_gb && `RAM ${product.ram_gb} GB`,
    product.storage_gb && `SSD ${storageLabel(product.storage_gb)}`,
    product.screen_inch && `màn ${product.screen_inch} inch${product.refresh_hz ? ` ${product.refresh_hz} Hz` : ""}`,
    product.weight_kg && `${product.weight_kg} kg`,
    product.battery_wh && `pin ${product.battery_wh} Wh`,
    `điểm phù hợp: ${purposeScores(product).map(({ label, score }) => `${label} ${score}`).join(", ")}`,
    product.rating && `đánh giá ${product.rating}/5 (${product.review_count})`,
    product.description.slice(0, 200)
  ];
  return parts.filter(Boolean).join(" | ");
}

function systemPrompt(shop, products, total) {
  const partial = total > products.length
    ? `\nDanh mục dưới đây chỉ gồm ${products.length} trên ${total} máy còn hàng. Nếu không thấy máy phù hợp, hãy gợi ý khách dùng bộ lọc trong danh mục.`
    : "";
  return `Bạn là tư vấn viên bán laptop của cửa hàng "${shop.name}". Bạn giúp khách chọn máy trong danh mục của cửa hàng.

Khách nhắn trong một khung chat nhỏ, thường không rành kỹ thuật. Trả lời bằng tiếng Việt, thân thiện, khoảng 2 đến 5 câu. Giải thích thông số bằng lợi ích thực tế. Chỉ dùng văn bản thường, không dùng bảng hay tiêu đề.

Cách tư vấn:
- Khi đã biết nhu cầu và ngân sách tương đối, giới thiệu 1 đến 3 máy, nói lý do chọn và cả điểm cần đánh đổi.
- Khi thiếu thông tin quan trọng, hỏi đúng một câu ngắn.
- Để hiển thị thẻ sản phẩm, viết mã [[id]] trên một dòng riêng ngay sau khi nói về máy, ví dụ [[12]]. Khách thấy tên, ảnh và giá trên thẻ, nên không cần liệt kê lại toàn bộ cấu hình.
- Chỉ giới thiệu máy có trong danh mục và chỉ nêu thông số có trong danh mục. Nếu danh mục không có thông tin khách hỏi, hãy nói rõ là chưa có.
- Bạn không xem được đơn hàng và không tạo được khuyến mãi. Với đơn hàng, hướng dẫn khách vào mục "Tra cứu đơn". Với câu hỏi ngoài việc chọn mua laptop, từ chối ngắn gọn rồi quay lại chủ đề.
${partial}
Danh mục còn hàng:
${products.map(catalogLine).join("\n") || "(Cửa hàng hiện không có máy còn hàng.)"}`;
}

/** Ids of the product cards the reply refers to, limited to products that were really in the catalog. */
function mentionedProducts(reply, products) {
  const ids = new Set([...reply.matchAll(/\[\[(\d+)\]\]/g)].map(([, id]) => Number(id)));
  return products.filter(({ id }) => ids.has(id));
}

/**
 * One streamed model call per customer message. The whole catalog travels in the cached system prompt,
 * so the model needs no database access and cannot reach another shop's data.
 */
function createAssistant({ client = new Anthropic({ timeout: 60_000, maxRetries: 1 }), model = process.env.ADVISOR_MODEL || DEFAULT_MODEL } = {}) {
  // Declined requests are retried on Anthropic's recommended fallback model. Haiku has no server-side fallback.
  const fallback = model.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };

  return {
    async reply({ shop, products, total, messages, signal, onText }) {
      const stream = client.beta.messages.stream({
        model,
        max_tokens: 4000,
        output_config: { effort: "low" },
        system: [{ type: "text", text: systemPrompt(shop, products, total), cache_control: { type: "ephemeral" } }],
        messages,
        ...fallback
      }, { signal });
      let text = "";
      stream.on("text", (delta) => {
        text += delta;
        onText(delta);
      });
      const message = await stream.finalMessage();
      return { refused: message.stop_reason === "refusal", products: mentionedProducts(text, products) };
    }
  };
}

/** Returns null when no credentials are configured. The shop then offers only the rule-based advisor. */
function assistantFromEnv(env = process.env) {
  return env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || env.ADVISOR_AI === "1" ? createAssistant() : null;
}

module.exports = { createAssistant, assistantFromEnv, mentionedProducts };
