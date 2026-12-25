const { purposes, purposeScores, recommend, storageLabel } = require("./advisor");
const language = require("./language");

/**
 * The shop's virtual assistant. It understands a message with the patterns in language.js and answers
 * from the shop's own catalog, so it is free to run and cannot name a laptop the shop does not sell.
 * The server keeps no session: needs are read again from the conversation sent with each message.
 */
const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const decimal = (value) => value.toLocaleString("vi-VN");
const money = (value) => currency.format(value);
const millions = (value) => `${decimal(Math.round(value / 100_000) / 10)} triệu`;
const card = (product) => `[[${product.id}]]`;
/** Lowercases the first letter for use inside a sentence, but keeps words such as RAM. */
const inline = (text) => /^\p{Lu}\p{Lu}/u.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1);

const purposeReplies = ["Học tập, văn phòng", "Lập trình", "Đồ họa, dựng phim", "Chơi game"];
const budgetReplies = ["Dưới 15 triệu", "Khoảng 20 triệu", "Khoảng 30 triệu", "Không giới hạn"];
const askPurpose = "Bạn dùng máy chủ yếu để làm gì?";
const askBudget = "Ngân sách của bạn khoảng bao nhiêu?";

const glossary = [
  [/\bram\b/, "RAM là bộ nhớ tạm để máy chạy nhiều ứng dụng cùng lúc. 8 GB đủ cho lướt web và soạn thảo, 16 GB thoải mái cho học tập và lập trình, 32 GB hợp với dựng phim, đồ họa 3D hoặc máy ảo."],
  [/\b(?:ssd|o cung)\b/, "SSD là ổ lưu trữ tốc độ cao, giúp máy khởi động và mở ứng dụng nhanh. 512 GB đủ cho đa số người dùng. Nếu lưu nhiều game hoặc video, bạn nên chọn 1 TB."],
  [/\b(?:card roi|card do hoa|gpu|vga|card man hinh)\b/, "Card đồ họa rời xử lý hình ảnh riêng, cần cho chơi game, dựng phim và 3D. Nếu chỉ học tập, làm văn phòng hay lập trình thông thường thì đồ họa tích hợp là đủ, máy cũng nhẹ và đỡ tốn pin hơn."],
  [/\b(?:hz|tan so quet)\b/, "Tần số quét là số lần màn hình làm mới mỗi giây. 60 Hz đủ cho công việc, còn từ 120 Hz trở lên thì chuyển động mượt hơn, nhất là khi chơi game."],
  [/\b(?:cpu|chip|vi xu ly)\b/, "CPU là bộ xử lý chính của máy. Core i3 hoặc Ryzen 3 hợp việc nhẹ, i5 hoặc Ryzen 5 cân bằng, i7 hoặc Ryzen 7 trở lên dành cho lập trình, đồ họa và tác vụ nặng."],
  [/\b(?:wh|pin)\b/, "Dung lượng pin tính bằng Wh, số càng lớn thì pin càng trữ được nhiều. Thời gian dùng thực tế còn tùy cấu hình, độ sáng màn hình và việc bạn làm."]
];

const attributes = [
  [/\b(?:pin|sac)\b/, (p) => p.battery_wh && `pin ${p.battery_wh} Wh. Thời gian dùng thực tế tùy độ sáng màn hình và việc bạn làm`],
  [/(?<!hieu |tinh |chuc )\bnang\b(?! cap)|\b(?:trong luong|can nang|kg|ky|nhe)\b/, (p) => p.weight_kg && `nặng ${decimal(p.weight_kg)} kg${p.weight_kg <= 1.5 ? ", dễ mang theo hằng ngày" : p.weight_kg >= 2.2 ? ", hợp để cố định trên bàn hơn là mang đi nhiều" : ""}`],
  [/\bram\b/, (p) => p.ram_gb && `có RAM ${p.ram_gb} GB`],
  [/\b(?:o cung|ssd|dung luong)\b/, (p) => p.storage_gb && `có ổ cứng ${storageLabel(p.storage_gb)}`],
  [/\b(?:man hinh|inch|hz|tan so quet)\b/, (p) => p.screen_inch && `có màn hình ${decimal(p.screen_inch)} inch${p.refresh_hz ? `, ${p.refresh_hz} Hz` : ""}`],
  [/\b(?:card|gpu|vga)\b/, (p) => p.gpu ? `có card rời ${p.gpu}` : p.cpu && "dùng đồ họa tích hợp, không có card rời"],
  [/\b(?:cpu|chip|vi xu ly)\b/, (p) => p.cpu && `dùng vi xử lý ${p.cpu}`],
  [/\b(?:danh gia|review|nhan xet)\b/, (p) => p.review_count > 0 ? `được khách đánh giá ${decimal(p.rating)}/5 từ ${p.review_count} lượt` : "chưa có đánh giá nào"],
  [/\b(?:con hang|het hang|con khong|con may)\b/, (p) => p.stock > 0 ? (p.stock <= 5 ? `còn ${p.stock} máy` : "đang còn hàng") : "hiện đã hết hàng"],
  [/\b(?:gia|bao nhieu tien)\b/, (p) => `có giá ${money(p.price)}${p.compare_at_price > p.price ? `, giảm từ ${money(p.compare_at_price)}` : ""}`]
];
const unlisted = /\b(?:mau gi|mau sac|mau nao|nang cap|cong|hdmi|usb|ban phim|webcam|camera|loa|van tay|win|windows|khe|chong nuoc|cam ung)\b/;

const comparisons = [
  ["Giá", (p) => money(p.price)],
  ["Vi xử lý", (p) => p.cpu],
  ["Đồ họa", (p) => p.gpu || (p.cpu && "Tích hợp")],
  ["RAM", (p) => p.ram_gb && `${p.ram_gb} GB`],
  ["Ổ cứng", (p) => p.storage_gb && storageLabel(p.storage_gb)],
  ["Màn hình", (p) => p.screen_inch && `${decimal(p.screen_inch)} inch${p.refresh_hz ? ` ${p.refresh_hz} Hz` : ""}`],
  ["Trọng lượng", (p) => p.weight_kg && `${decimal(p.weight_kg)} kg`],
  ["Pin", (p) => p.battery_wh && `${p.battery_wh} Wh`]
];

function contact(shop) {
  const { contact_phone: phone, contact_email: email } = shop.public_details ?? {};
  const ways = [phone && `hotline ${phone}`, email && `email ${email}`].filter(Boolean);
  return ways.length ? `Bạn liên hệ cửa hàng qua ${ways.join(" hoặc ")} để được trả lời chính xác nhé.` : "Bạn hỏi trực tiếp cửa hàng để có câu trả lời chính xác nhé.";
}

/** Questions about the shop itself. Policies the shop has not entered are never made up. */
function answerAboutShop(text, { shop, products, needs }) {
  const details = shop.public_details ?? {};
  const has = (pattern) => pattern.test(text);
  if (has(/\b(?:don hang|tra cuu|theo doi don|kiem tra don|huy don|ma don|don cua (?:toi|minh|em))\b/)) {
    return { text: "Bạn nhập mã đơn và số điện thoại đặt hàng ở trang Tra cứu đơn để xem tiến trình. Nếu đã đăng nhập, bạn có thể xem và hủy đơn đang chờ xử lý trong mục Tài khoản.", links: [{ label: "Tra cứu đơn", to: "/track" }] };
  }
  if (has(/\btra gop\b/)) return { text: `Hiện website chưa hỗ trợ trả góp. ${contact(shop)}` };
  if (has(/\b(?:bao hanh|doi tra|tra hang|hoan tien|doi may)\b/)) return { text: `Tôi chưa có thông tin về chính sách bảo hành và đổi trả của cửa hàng. ${contact(shop)}` };
  if (has(/\b(?:ship|giao hang|van chuyen|giao toi|giao den|phi giao)\b/)) return { text: `Bạn điền địa chỉ nhận hàng khi đặt mua. Tôi chưa có thông tin về thời gian và phí giao. ${contact(shop)}` };
  if (has(/\b(?:thanh toan|chuyen khoan|tien mat|cod|quet ma|qr|the tin dung|visa|momo)\b/)) {
    return { text: `Cửa hàng nhận thanh toán khi giao hàng${shop.payment_details ? " và chuyển khoản bằng mã VietQR. Mã QR hiện ngay sau khi bạn đặt, số tiền và nội dung đã được điền sẵn" : ""}.` };
  }
  if (has(/\b(?:cach mua|dat hang|mua the nao|mua nhu the nao|dat mua)\b/)) {
    return { text: "Bạn mở trang sản phẩm, chọn Thêm vào giỏ hoặc Mua ngay, rồi điền thông tin giao hàng. Không cần tạo tài khoản vẫn đặt được." };
  }
  if (has(/\b(?:khuyen mai|giam gia|uu dai|voucher|coupon|ma giam|sale)\b/)) {
    const onSale = products.filter((p) => p.stock > 0 && p.compare_at_price > p.price && inBudget(p, needs.budget))
      .sort((a, b) => b.compare_at_price / b.price - a.compare_at_price / a.price).slice(0, 3);
    const notice = details.header_message ? `Thông báo của cửa hàng: ${details.header_message}.\n` : "";
    return {
      text: `${notice}${onSale.length ? `Những máy đang giảm nhiều nhất${needs.budget ? " trong ngân sách của bạn" : ""}:\n${onSale.map(card).join("\n")}` : `Hiện chưa có máy nào giảm giá${needs.budget ? " trong ngân sách của bạn" : ""}.`}\nNếu có mã giảm giá, bạn nhập ở bước đặt hàng.`,
      links: onSale.length ? [{ label: "Xem tất cả máy giảm giá", to: "?sale=1#catalog" }] : []
    };
  }
  if (has(/\b(?:dia chi|o dau|cua hang nam|may gio|gio mo cua|mo cua|hotline|so dien thoai|lien he|nhan vien|nguoi that|tu van vien)\b/)) {
    const lines = [["Địa chỉ", details.contact_address], ["Hotline", details.contact_phone], ["Email", details.contact_email], ["Giờ mở cửa", details.opening_hours]].filter(([, value]) => value);
    return { text: lines.length ? `Thông tin liên hệ của ${shop.name}:\n${lines.map(([label, value]) => `${label}: ${value}`).join("\n")}` : "Cửa hàng chưa cập nhật thông tin liên hệ." };
  }
  if (has(/\b(?:hang nao(?! cung)|nhung hang|thuong hieu nao|cac hang|bao nhieu (?:may|laptop|mau))\b/)) {
    const available = products.filter(({ stock }) => stock > 0);
    const brands = [...new Set(available.map(({ brand }) => brand))];
    if (!available.length) return null;
    return { text: `Cửa hàng đang có ${available.length} mẫu laptop của ${brands.join(", ")}, giá từ ${money(Math.min(...available.map(({ price }) => price)))}.\n${askPurpose}`, suggestions: purposeReplies };
  }
  return null;
}

function answerAboutProduct(text, product, asked, products) {
  if (asked.length) {
    const [purpose] = asked;
    const score = purposeScores(product).find(({ id }) => id === purpose).score;
    const label = inline(purposes[purpose].label);
    const { matches } = recommend(products, { purpose, budget: Math.round(product.price * 1.15) }, 2);
    const better = matches.find((match) => match.product.id !== product.id && match.score >= score + 8);
    const own = recommend([{ ...product, stock: 1 }], { purpose }, 1).matches[0];
    const verdict = score >= 75 ? "rất hợp với" : score >= 60 ? "khá hợp với" : score >= 50 ? "dùng được ở mức vừa phải cho" : "không phải lựa chọn phù hợp cho";
    const why = (score >= 50 ? own.reasons : own.cautions).slice(0, 2).map(inline).join(", ");
    return {
      text: `${product.name} ${verdict} nhu cầu ${label}, đạt ${score}/100 điểm${why ? `: ${why}` : ""}.\n${card(product)}${better ? `\nTrong tầm giá này, ${better.product.name} hợp hơn với ${better.score}/100 điểm.\n${card(better.product)}` : ""}`,
      suggestions: better ? ["So sánh hai máy này"] : ["Máy khác"]
    };
  }
  if (unlisted.test(text)) {
    return { text: `Thông số của ${product.name} chưa ghi rõ điều này.${product.description ? ` Mô tả của cửa hàng: ${product.description}` : ""}\n${card(product)}` };
  }
  let asking = attributes.filter(([pattern]) => pattern.test(text));
  // "Máy này bao nhiêu?" is about the price; "nặng bao nhiêu" is not.
  if (!asking.length && /\bbao nhieu\b/.test(text)) asking = attributes.slice(-1);
  const facts = asking.map(([, read]) => read(product));
  if (facts.length) {
    const known = facts.filter(Boolean).slice(0, 3);
    return { text: known.length ? `${product.name} ${known.join(", ")}.\n${card(product)}` : `Cửa hàng chưa cập nhật thông số này của ${product.name}.\n${card(product)}` };
  }
  const best = purposeScores(product).sort((a, b) => b.score - a.score)[0];
  return {
    text: `${product.name} hợp nhất với nhu cầu ${inline(best.label)}, đạt ${best.score}/100 điểm.${product.description ? ` ${product.description}` : ""}${product.stock > 0 ? "" : " Máy hiện đã hết hàng."}\n${card(product)}`,
    suggestions: [`${product.name} có nặng không?`, `${product.name} chơi game được không?`]
  };
}

function compare(products, asked) {
  const rows = comparisons.map(([label, read]) => [label, products.map((p) => read(p) || "chưa rõ")]).filter(([, values]) => new Set(values).size > 1);
  const purpose = asked[0];
  const ranked = purpose && products.map((product) => ({ product, score: purposeScores(product).find(({ id }) => id === purpose).score })).sort((a, b) => b.score - a.score);
  const verdict = ranked && (ranked[0].score === ranked[1].score
    ? `\nCả hai hợp như nhau với nhu cầu ${inline(purposes[purpose].label)}.`
    : `\nVới nhu cầu ${inline(purposes[purpose].label)}, ${ranked[0].product.name} hợp hơn: ${ranked[0].score} so với ${ranked[1].score} điểm.`);
  return {
    text: `So sánh ${products.map(({ name }) => name).join(", ")}:\n${rows.map(([label, values]) => `${label}: ${values.join(" | ")}`).join("\n")}${verdict || `\n${askPurpose}`}`,
    suggestions: verdict ? [] : purposeReplies,
    links: [{ label: "Mở bảng so sánh", to: `/compare?ids=${products.map(({ id }) => id).join(",")}` }]
  };
}

const orderings = {
  cheapest: ["Máy có giá thấp nhất", (p) => -p.price],
  priciest: ["Máy cao cấp nhất theo giá", (p) => p.price],
  lightest: ["Máy nhẹ nhất", (p) => p.weight_kg ? -p.weight_kg : null],
  battery: ["Máy có pin lớn nhất", (p) => p.battery_wh],
  strongest: ["Máy có cấu hình mạnh nhất", (p) => purposeScores(p).reduce((sum, { id, score }) => sum + (id === "office" ? 0 : score), 0)],
  rated: ["Máy được đánh giá cao nhất", (p) => p.review_count > 0 ? p.rating + p.review_count / 1000 : null],
  popular: ["Máy bán chạy nhất", (p) => p.sold || null]
};

const checks = [
  ["refresh", (p, value) => p.refresh_hz >= value, (value) => `màn hình ${value} Hz`],
  ["storage", (p, value) => p.storage_gb >= value * 0.95, (value) => `ổ cứng ${storageLabel(value)}`],
  ["screen", (p, [low, high]) => p.screen_inch >= low && p.screen_inch <= high, () => "cỡ màn hình bạn muốn"],
  ["weight", (p, value) => p.weight_kg && p.weight_kg <= value, (value) => `nặng dưới ${decimal(value)} kg`],
  ["ram", (p, value) => p.ram_gb >= value, (value) => `RAM ${value} GB`],
  ["brand", (p, value) => p.brand === value, (value) => `hãng ${value}`],
  ["gpuModel", (p, value) => p.gpu?.includes(value), (value) => `card ${value}`],
  ["gpu", (p) => Boolean(p.gpu), () => "card đồ họa rời"]
];
const inBudget = ({ price }, budget) => price >= (budget?.min ?? 0) && price <= (budget?.max ?? Infinity);

function describeBudget({ min, max, about, below }) {
  if (below) return `dưới ${money(below)}`;
  if (about) return `khoảng ${millions(about)}`;
  if (min && max) return `từ ${millions(min)} đến ${millions(max)}`;
  return max ? `tối đa ${millions(max)}` : `từ ${millions(min)}`;
}

/** Drops wishes one by one, least important first, until some laptop is left. The budget goes last. */
function search(products, needs) {
  const available = products.filter(({ stock }) => stock > 0);
  const active = checks.filter(([key]) => needs.filters[key] != null);
  const passes = (list) => available.filter((p) => inBudget(p, needs.budget) && list.every(([key, test]) => test(p, needs.filters[key])));
  for (let dropped = 0; dropped <= active.length; dropped++) {
    const found = passes(active.slice(dropped));
    if (found.length) return { found, missed: active.slice(0, dropped).map(([key, , label]) => label(needs.filters[key])) };
  }
  // Nothing in the price range: offer what is closest to it.
  const { min = 0, max = Infinity } = needs.budget ?? {};
  const distance = ({ price }) => price > max ? price - max : min - price;
  return { found: [...available].sort((a, b) => distance(a) - distance(b)).slice(0, 2), missed: [], outside: true };
}

function rank(products, needs) {
  const priority = ["portable", "performance", "screen", "price"].find((id) => needs.priorities[id]) ?? "balanced";
  const considered = needs.purposes.length ? needs.purposes : ["office"];
  const totals = new Map();
  for (const purpose of considered) {
    for (const match of recommend(products, { purpose, priority }, products.length).matches) {
      const entry = totals.get(match.product.id) ?? { ...match, score: 0 };
      entry.score += match.score / considered.length;
      entry.cautions = [...new Set([...entry.cautions, ...match.cautions])];
      totals.set(match.product.id, entry);
    }
  }
  const matches = [...totals.values()];
  if (needs.priorities.battery) {
    for (const match of matches) {
      match.score = match.score * 0.7 + Math.min(100, match.product.battery_wh ?? 0) * 0.3;
      if (match.product.battery_wh) match.reasons = [`Pin ${match.product.battery_wh} Wh`, ...match.reasons];
    }
  }
  return matches.sort((a, b) => b.score - a.score || a.product.price - b.product.price);
}

function suggest(products, needs, { excluded = [] } = {}) {
  const pool = products.filter(({ id }) => !excluded.includes(id));
  const { found, missed, outside } = search(pool, needs);
  if (excluded.length && (outside || !found.length)) {
    return { text: "Tôi đã giới thiệu hết những máy phù hợp với yêu cầu của bạn. Bạn có thể so sánh các máy vừa xem, hoặc đổi ngân sách.", suggestions: ["So sánh các máy này", "Khoảng 30 triệu", "Không giới hạn"] };
  }
  if (!found.length) return { text: "Cửa hàng hiện chưa có laptop còn hàng. Bạn quay lại sau nhé." };

  const known = needs.purposes.length > 0;
  const ranked = rank(found, needs);
  // A distant third choice only makes the decision harder.
  const chosen = ranked.filter(({ score }) => score >= ranked[0].score - 20).slice(0, needs.budget || !known ? 3 : 2);
  const wishes = [
    known && `nhu cầu ${needs.purposes.map((id) => inline(purposes[id].label)).join(" cùng ")}`,
    needs.budget && !needs.budget.unlimited && `ngân sách ${describeBudget(needs.budget)}`
  ].filter(Boolean).join(", ");
  const opening = outside
    ? `Chưa có máy nào trong ngân sách ${describeBudget(needs.budget)}. Gần nhất là:`
    : missed.length
      ? `Chưa có máy nào đủ mọi yêu cầu (${missed.join(", ")}). Những máy gần nhất:`
      : `${wishes ? `Với ${wishes}, tôi` : "Tôi"} gợi ý ${chosen.length === 1 ? "máy này" : `${chosen.length} máy`}:`;
  const lines = chosen.map(({ product, reasons, cautions }, index) => {
    const why = reasons.slice(0, 3).map(inline).join(", ") || [product.cpu, product.ram_gb && `RAM ${product.ram_gb} GB`].filter(Boolean).join(", ");
    return `${product.name}${why ? `: ${why}` : ""}.${known && cautions.length ? ` Lưu ý: ${cautions.slice(0, 2).map(inline).join(", ")}.` : ""}${index === 0 && known && chosen.length > 1 && !outside ? " Đây là máy hợp nhất." : ""}\n${card(product)}`;
  });
  const question = !known ? askPurpose : !needs.budget ? askBudget : "";
  return {
    text: [opening, ...lines, question].filter(Boolean).join("\n"),
    suggestions: !known ? purposeReplies : !needs.budget ? budgetReplies : [chosen.length > 1 && "So sánh các máy này", "Rẻ hơn", "Máy khác"].filter(Boolean)
  };
}

const shownIn = (content) => [...content.matchAll(/\[\[(\d+)\]\]/g)].map(([, id]) => Number(id));

/** Combines what the customer said so far. A newer statement replaces an older one about the same thing. */
function gatherNeeds(messages, products, shop) {
  const byId = new Map(products.map((product) => [product.id, product]));
  const needs = { purposes: [], budget: null, filters: {}, priorities: {} };
  let shown = [];
  let previous = "";
  let changed = false;
  for (const { role, content } of messages) {
    if (role === "assistant") {
      const ids = shownIn(content).filter((id) => byId.has(id));
      if (ids.length) shown = [...new Set(ids)].map((id) => byId.get(id));
      previous = content;
      continue;
    }
    const text = language.plain(content);
    changed = false;
    // A question about one laptop or a term says nothing about what the customer wants to buy.
    if (language.readProducts(text, products).named.length || language.readReferences(text, shown).length || isDefinition(text)) continue;
    const asked = language.readPurposes(text, content);
    if (asked.length) needs.purposes = /\b(?:them|cung|thinh thoang|doi khi|nua|ca)\b/.test(text) ? [...new Set([...needs.purposes.filter((id) => id !== "office"), ...asked])] : asked;
    let budget = language.readBudget(text, { expected: previous.includes(askBudget) });
    if (!budget && shown.length) {
      const prices = shown.map(({ price }) => price);
      if (/\b(?:re hon|gia thap hon|(?:dat|mac|cao) qua)\b/.test(text)) budget = { max: Math.min(...prices) - 1, below: Math.min(...prices) };
      else if (/\b(?:co|con)\b.*\b(?:dat|cao cap|xin|manh|tot) hon\b|^ (?:dat|cao cap|xin|manh|tot) hon\b/.test(text)) budget = { min: Math.max(...prices) + 1 };
    }
    if (budget) needs.budget = budget;
    const filters = language.readFilters(text);
    const brand = language.readBrand(text, products, shop.name);
    if (brand) filters.brand = brand;
    if (/\b(?:hang nao cung duoc|khong quan trong hang)\b/.test(text)) delete needs.filters.brand;
    Object.assign(needs.filters, filters);
    const priorities = Object.fromEntries(Object.entries(language.readPriorities(text, content)).filter(([, wanted]) => wanted));
    Object.assign(needs.priorities, priorities);
    changed = Boolean(asked.length || budget || Object.keys(filters).length || Object.keys(priorities).length);
  }
  return { needs, shown, changed };
}

const isDefinition = (text) => /\b(?:la gi|la sao|nghia la|de lam gi|bao nhieu la du|khac gi nhau)\b/.test(text) && glossary.some(([pattern]) => pattern.test(text));

function answer({ shop, products, messages }) {
  const message = messages.at(-1).content;
  const text = language.plain(message);
  const { needs, shown, changed } = gatherNeeds(messages, products, shop);
  // Names are removed first: "Orion Dev 14" must not count as a wish to develop software.
  const { named, rest } = language.readProducts(text, products);
  const asked = language.readPurposes(rest, named.length ? "" : message);

  const compared = named.length > 1 ? named : [...new Set([...named, ...language.readReferences(text, shown)])];
  const comparing = /\b(?:so sanh|khac nhau|khac gi|hay hon|tot hon|nen chon|nen mua|chon may nao)\b/.test(text);
  if (compared.length > 1 || comparing && !changed && shown.length > 1 && !named.length) {
    return compare((compared.length > 1 ? compared : shown).slice(0, 3), asked.length ? asked : needs.purposes);
  }
  if (compared.length === 1) return answerAboutProduct(rest, compared[0], asked, products);
  if (isDefinition(text)) return { text: glossary.find(([pattern]) => pattern.test(text))[1], suggestions: needs.purposes.length ? [] : purposeReplies };

  const aboutShop = answerAboutShop(text, { shop, products, needs });
  if (aboutShop) return aboutShop;

  const superlative = language.readSuperlative(text);
  if (superlative) {
    const [label, value] = orderings[superlative];
    const { found } = search(products, needs);
    const [best] = found.filter((p) => value(p) != null).sort((a, b) => value(b) - value(a));
    if (best) {
      const fact = { lightest: `nặng ${decimal(best.weight_kg ?? 0)} kg`, battery: `pin ${best.battery_wh} Wh`, rated: `${decimal(best.rating ?? 0)}/5 sao` }[superlative];
      return { text: `${label} là ${best.name}${fact ? `, ${fact}` : ""}, giá ${money(best.price)}.\n${card(best)}`, suggestions: ["Máy khác", ...(needs.purposes.length ? [] : purposeReplies.slice(0, 3))] };
    }
    return { text: `Cửa hàng chưa có đủ dữ liệu để trả lời câu này.\n${askPurpose}`, suggestions: purposeReplies };
  }

  if (/\b(?:may|mau|cai|con) (?:nao )?khac\b|\b(?:xem them|goi y them|con nua khong)\b/.test(text) && shown.length) {
    const excluded = messages.filter(({ role }) => role === "assistant").flatMap(({ content }) => shownIn(content));
    return suggest(products, needs, { excluded });
  }
  if (changed) {
    // A budget or a priority alone is not enough to choose well, so ask one question first.
    if (!needs.purposes.length && !Object.keys(needs.filters).length) {
      return { text: `${needs.budget && !needs.budget.unlimited ? `Tôi ghi nhận ngân sách ${describeBudget(needs.budget)}. ` : ""}${askPurpose}`, suggestions: purposeReplies };
    }
    return suggest(products, needs);
  }

  if (/\b(?:cam on|thanks?|tks|tam biet|bye)\b/.test(text)) return { text: "Rất vui được giúp bạn. Khi cần chọn máy, bạn cứ nhắn tôi nhé." };
  if (/^ (?:xin )?(?:chao|hello|hi|hey|alo|ad oi|shop oi)\b/.test(text)) return { text: `Chào bạn, tôi là trợ lý ảo của ${shop.name}. ${askPurpose}`, suggestions: purposeReplies };
  if (/\b(?:tu van|goi y|chon may|mua may|mua laptop|tim laptop|tim may|can may|laptop nao)\b/.test(text)) {
    return needs.purposes.length ? suggest(products, needs) : { text: askPurpose, suggestions: purposeReplies };
  }
  return {
    text: "Tôi chưa hiểu câu này. Tôi có thể gợi ý laptop theo nhu cầu và ngân sách, so sánh máy, giải thích thông số hoặc hướng dẫn đặt hàng.",
    suggestions: ["Laptop học lập trình dưới 25 triệu", "Máy nhẹ nhất", "Có khuyến mãi gì không?"]
  };
}

/** Returns { text, products, suggestions, links }. The text holds [[id]] markers where product cards go. */
function reply(input) {
  const { text, suggestions = [], links = [] } = answer(input);
  const ids = new Set(shownIn(text));
  return { text, suggestions, links, products: input.products.filter(({ id }) => ids.has(id)) };
}

module.exports = { reply };
