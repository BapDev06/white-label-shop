/**
 * Rule-based laptop advisor. It works without any AI service, and its results are explainable:
 * each component gets a 0–100 score, and every use case is a weighted sum of those scores.
 */
const purposes = {
  office: { label: "Học tập và văn phòng", weights: { cpu: 0.3, ram: 0.25, storage: 0.15, portable: 0.3 } },
  programming: { label: "Lập trình", weights: { cpu: 0.4, ram: 0.35, storage: 0.15, portable: 0.1 } },
  creative: { label: "Đồ họa và dựng phim", weights: { cpu: 0.3, gpu: 0.35, ram: 0.2, display: 0.15 } },
  gaming: { label: "Chơi game", weights: { gpu: 0.55, cpu: 0.2, ram: 0.1, refresh: 0.15 } }
};
const priorities = ["balanced", "performance", "portable", "screen", "price"];

const clamp = (value) => Math.max(0, Math.min(100, Math.round(value)));
/** Maps value from [low, high] to 0–100; pass low > high when smaller is better. */
const scale = (value, low, high) => clamp((value - low) / (high - low) * 100);

function cpuScore(cpu) {
  const apple = /\bM([1-9])\b(?:\s+(Pro|Max|Ultra))?/i.exec(cpu);
  if (apple) return clamp(74 + Number(apple[1]) * 3 + ({ pro: 8, max: 14, ultra: 18 }[apple[2]?.toLowerCase()] ?? 0));
  if (/snapdragon/i.test(cpu)) return /elite/i.test(cpu) ? 80 : 68;
  const tier = /(?:Core\s+(?:Ultra\s+)?i?|Ryzen\s+(?:AI\s+)?)([3579])/i.exec(cpu)?.[1];
  if (!tier) return 50;
  return { 3: 40, 5: 64, 7: 80, 9: 93 }[tier] + (/ultra|\bAI\b/i.test(cpu) ? 5 : 0);
}

function gpuScore(gpu, cpu) {
  const nvidia = /RTX\s*(\d{2})(\d{2})(\s*Ti)?/i.exec(gpu);
  if (nvidia) {
    const tier = { 50: 58, 60: 72, 70: 83, 80: 93, 90: 100 }[nvidia[2]] ?? 55;
    return clamp(tier + (Number(nvidia[1]) - 40) / 10 * 5 + (nvidia[3] ? 4 : 0));
  }
  if (/radeon\s+rx/i.test(gpu)) return 62;
  if (gpu) return 42;
  return /\bM[1-9]\b/i.test(cpu) ? 48 : 18;
}

function componentScores(product) {
  const screen = product.screen_inch ?? 15;
  return {
    cpu: cpuScore(product.cpu ?? ""),
    gpu: gpuScore(product.gpu ?? "", product.cpu ?? ""),
    ram: { 8: 40, 12: 55, 16: 74, 24: 86, 32: 95 }[product.ram_gb] ?? (product.ram_gb ? scale(product.ram_gb, 0, 40) : 45),
    storage: product.storage_gb ? { 256: 45, 512: 74, 1024: 92 }[product.storage_gb] ?? scale(product.storage_gb, 0, 1200) : 45,
    portable: product.weight_kg ? scale(product.weight_kg, 2.8, 1.1) : scale(screen, 18, 12.5),
    display: clamp((scale(screen, 12, 16) + (product.refresh_hz >= 120 ? 95 : 65)) / 2),
    refresh: product.refresh_hz ? scale(product.refresh_hz, 30, 165) : 25
  };
}

function weighted(scores, weights) {
  return clamp(Object.entries(weights).reduce((sum, [name, weight]) => sum + scores[name] * weight, 0));
}

function purposeScores(product) {
  const scores = componentScores(product);
  return Object.entries(purposes).map(([id, { label, weights }]) => ({ id, label, score: weighted(scores, weights) }));
}

function storageLabel(gigabytes) {
  return gigabytes >= 1024 ? `${Number((gigabytes / 1024).toFixed(1)).toLocaleString("vi-VN")} TB` : `${gigabytes} GB`;
}

function explain(product, scores, purpose, budget) {
  const reasons = [];
  const cautions = [];
  const { weights } = purposes[purpose];
  if (weights.gpu) {
    if (scores.gpu >= 55) reasons.push(`Card rời ${product.gpu} đáp ứng tốt nhu cầu ${purpose === "gaming" ? "chơi game" : "đồ họa"}`);
    else cautions.push(product.gpu ? `Card ${product.gpu} chỉ phù hợp tác vụ nhẹ` : "Không có card đồ họa rời");
  }
  if (scores.cpu >= 78) reasons.push(`Vi xử lý ${product.cpu} mạnh`);
  else if (scores.cpu <= 45 && product.cpu) cautions.push(`Vi xử lý ${product.cpu} ở mức cơ bản`);
  if (product.ram_gb >= 16) reasons.push(`RAM ${product.ram_gb} GB cho đa nhiệm`);
  else if (product.ram_gb && purpose !== "office") cautions.push(`RAM ${product.ram_gb} GB có thể thiếu khi chạy ứng dụng nặng`);
  if (product.refresh_hz >= 120 && purpose === "gaming") reasons.push(`Màn hình ${product.refresh_hz} Hz mượt`);
  if (product.weight_kg && product.weight_kg <= 1.5) reasons.push(`Nhẹ ${product.weight_kg.toLocaleString("vi-VN")} kg, dễ mang theo`);
  else if (product.weight_kg >= 2.3) cautions.push(`Nặng ${product.weight_kg.toLocaleString("vi-VN")} kg`);
  if (product.storage_gb >= 1024) reasons.push(`Ổ cứng ${storageLabel(product.storage_gb)}`);
  if (budget && product.price > budget) cautions.unshift("Vượt ngân sách của bạn");
  else if (budget && product.price <= budget * 0.8) reasons.push("Thấp hơn ngân sách đáng kể");
  return { reasons: reasons.slice(0, 4), cautions: cautions.slice(0, 2) };
}

/** Ranks in-stock laptops for a use case. Falls back to the cheapest options when nothing fits the budget. */
function recommend(products, { purpose, budget = null, priority = "balanced" }, limit = 3) {
  const available = products.filter((product) => product.stock > 0);
  const affordable = budget ? available.filter((product) => product.price <= budget) : available;
  const withinBudget = affordable.length > 0;
  const candidates = withinBudget ? affordable : [...available].sort((a, b) => a.price - b.price).slice(0, limit);
  const highest = Math.max(1, ...candidates.map(({ price }) => price));

  const matches = candidates.map((product) => {
    const scores = componentScores(product);
    const base = weighted(scores, purposes[purpose].weights);
    const emphasis = {
      balanced: base,
      performance: (scores.cpu + scores.gpu) / 2,
      portable: scores.portable,
      screen: scores.display,
      price: scale(product.price, highest, highest * 0.3)
    }[priority];
    return { product, score: clamp(base * 0.7 + emphasis * 0.3), ...explain(product, scores, purpose, budget) };
  });
  matches.sort((a, b) => b.score - a.score || a.product.price - b.product.price);
  return { within_budget: withinBudget, matches: matches.slice(0, limit) };
}

module.exports = { purposes, priorities, purposeScores, recommend, storageLabel };
