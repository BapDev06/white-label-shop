const assert = require("node:assert/strict");
const { test } = require("node:test");
const { parseSpecifications } = require("../backend/lib/specs");
const { checksum, vietQr, transferDetails } = require("../backend/lib/vietqr");
const { purposeScores, recommend } = require("../backend/lib/advisor");
const { createAssistant, mentionedProducts } = require("../backend/lib/assistant");
const Coupon = require("../backend/models/Coupon");
const { shops } = require("../database/demo-data");

const laptop = (id, values) => ({ id, name: `Máy ${id}`, brand: "Demo", description: "", price: 20000000, stock: 3, cpu: "Core i5 1335U", gpu: "", ram_gb: 16, storage_gb: 512, screen_inch: 14, refresh_hz: 60, weight_kg: 1.5, ...values });

test("specifications are read from free text", () => {
  assert.deepEqual(parseSpecifications("Core Ultra 7 · RTX 4060 · RAM 32 GB · SSD 1 TB · 15,6 inch 144 Hz"), {
    cpu: "Core Ultra 7", gpu: "RTX 4060", ram_gb: 32, storage_gb: 1024, screen_inch: 15.6, refresh_hz: 144
  });
  assert.equal(parseSpecifications("16GB RAM, 512GB SSD").storage_gb, 512);
  assert.deepEqual(parseSpecifications(""), { cpu: "", gpu: "", ram_gb: null, storage_gb: null, screen_inch: null, refresh_hz: null });
});

test("VietQR payload carries the amount, content and a valid checksum", () => {
  assert.equal(checksum("123456789"), "29B1");
  const qr = vietQr({ bin: "970403", account: "0011012345678", amount: 180000, content: "DH12" });
  assert.match(qr, /^00020101021238570010A00000072701270006970403011300110123456780208QRIBFTTA530370454061800005802VN/);
  assert.ok(qr.includes("62080804DH12"));
  assert.equal(qr.slice(-4), checksum(qr.slice(0, -4)));
  assert.equal(transferDetails(null, { id: 1, total_price: 1 }), null);
});

test("coupons respect their limits", () => {
  const coupon = { active: 1, kind: "percent", value: 10, min_order: 1000000, max_discount: 500000, usage_limit: 2, used_count: 1, expires_at: null };
  assert.equal(Coupon.discountFor(coupon, 2000000), 200000);
  assert.equal(Coupon.discountFor(coupon, 20000000), 500000);
  assert.equal(Coupon.discountFor({ ...coupon, kind: "fixed", value: 3000000 }, 2000000), 2000000);
  assert.throws(() => Coupon.discountFor(coupon, 999999), { status: 409 });
  assert.throws(() => Coupon.discountFor({ ...coupon, used_count: 2 }, 2000000), { status: 409 });
  assert.throws(() => Coupon.discountFor({ ...coupon, expires_at: new Date(0) }, 2000000), { status: 409 });
  assert.throws(() => Coupon.discountFor(undefined, 2000000), { status: 409 });
});

test("the advisor ranks laptops by use case and budget", () => {
  const products = [
    laptop(1, { gpu: "RTX 4070", cpu: "Core i9 14900HX", refresh_hz: 165, weight_kg: 2.4, price: 45000000 }),
    laptop(2, { weight_kg: 1.1, price: 17000000 }),
    laptop(3, { gpu: "RTX 4050", refresh_hz: 144, weight_kg: 2.2, price: 24000000 }),
    laptop(4, { gpu: "RTX 4090", stock: 0, price: 10000000 })
  ];
  const ids = (options) => recommend(products, options).matches.map(({ product }) => product.id);
  assert.deepEqual(ids({ purpose: "gaming" }), [1, 3, 2]);
  assert.deepEqual(ids({ purpose: "gaming", budget: 25000000 }), [3, 2]);
  assert.equal(ids({ purpose: "office", priority: "portable" })[0], 2);
  const nothing = recommend(products, { purpose: "office", budget: 5000000 });
  assert.equal(nothing.within_budget, false);
  assert.equal(nothing.matches[0].cautions[0], "Vượt ngân sách của bạn");
  for (const { score } of purposeScores(laptop(5, { cpu: "", ram_gb: null, storage_gb: null, screen_inch: null, refresh_hz: null, weight_kg: null }))) {
    assert.ok(score >= 0 && score <= 100);
  }
  // Every demo gaming laptop should score higher for games than an office laptop does.
  const score = ({ cpu, gpu, ramGb, screenInch, refreshHz }) => purposeScores({ cpu, gpu, ram_gb: ramGb, screen_inch: screenInch, refresh_hz: refreshHz }).find(({ id }) => id === "gaming").score;
  assert.ok(score(shops[1].products[0]) > score(shops[0].products[1]) + 20);
});

test("the AI assistant sends the catalog and returns only products that exist", async () => {
  let request;
  const client = { beta: { messages: { stream(body) {
    request = body;
    const listeners = [];
    return {
      on(event, listener) { listeners.push(listener); return this; },
      async finalMessage() {
        for (const part of ["Bạn nên chọn [[", "2]] nhé. ", "[[999]]"]) for (const listener of listeners) listener(part);
        return { stop_reason: "end_turn" };
      }
    };
  } } } };
  const products = [laptop(1), laptop(2, { name: "Orion Pro" })];
  let streamed = "";
  const result = await createAssistant({ client, model: "claude-opus-5-6" }).reply({
    shop: { name: "Nexa" }, products, total: 2, messages: [{ role: "user", content: "Máy học lập trình" }], onText: (text) => { streamed += text; }
  });
  assert.equal(streamed, "Bạn nên chọn [[2]] nhé. [[999]]");
  assert.deepEqual(result.products.map(({ id }) => id), [2]);
  assert.match(request.system[0].text, /\[2\] Orion Pro/);
  assert.equal(request.fallbacks, "default");
  assert.deepEqual(mentionedProducts("không có thẻ", products), []);
});
