const assert = require("node:assert/strict");
const { test } = require("node:test");
const { plain, readBudget, readFilters, readPriorities, readProducts, readPurposes } = require("../backend/lib/language");
const { reply } = require("../backend/lib/assistant");
const { shops } = require("../database/demo-data");

const million = 1_000_000;
const products = shops[0].products.map((p, index) => ({
  id: index + 1, name: p.name, brand: p.brand, price: p.price, compare_at_price: p.compareAtPrice, stock: p.stock, description: p.description,
  cpu: p.cpu, gpu: p.gpu, ram_gb: p.ramGb, storage_gb: p.storageGb, screen_inch: p.screenInch, refresh_hz: p.refreshHz, weight_kg: p.weightKg, battery_wh: p.batteryWh,
  rating: 4.5, review_count: 2, sold: 10 - index
}));
const shop = { name: "Nexa", public_details: { contact_email: "care@nexa.test", header_message: "Nhập mã NEXA10" }, payment_details: { bank_bin: "970436" } };

/** Sends the messages one after another, the way the chat box does, and returns every answer. */
function talk(messages, catalog = products, store = shop) {
  const history = [];
  return messages.map((content) => {
    history.push({ role: "user", content });
    const answer = reply({ shop: store, products: catalog, messages: history });
    history.push({ role: "assistant", content: answer.text });
    return answer;
  });
}
const names = ({ products: shown }) => shown.map(({ name }) => name);

test("budgets are read in the ways customers write them", () => {
  const cases = {
    "dưới 25 triệu": { max: 25 * million }, "duoi 25tr": { max: 25 * million }, "25 củ trở xuống": { max: 25 * million },
    "từ 20 đến 25 triệu": { min: 20 * million, max: 25 * million }, "20-25tr": { min: 20 * million, max: 25 * million },
    "trên 30 triệu": { min: 30 * million }, "tầm 20 triệu": { max: 22 * million, about: 20 * million },
    "15 triệu rưỡi": { max: 17050000, about: 15.5 * million }, "15tr5": { max: 17050000, about: 15.5 * million },
    "tối đa 18.990.000đ": { max: 18990000 }, "ngân sách 20": { max: 22 * million, about: 20 * million }, "không giới hạn": { unlimited: true }
  };
  for (const [text, expected] of Object.entries(cases)) assert.deepEqual(readBudget(plain(text)), expected, text);
  for (const text of ["máy dưới 14 inch", "trên 16GB RAM", "nặng dưới 2 kg", "màn trên 120Hz", "gọi 0900000123", "có 2 máy"]) assert.equal(readBudget(plain(text)), null, text);
  assert.equal(readBudget(plain("20")), null);
  assert.equal(readBudget(plain("20"), { expected: true }).about, 20 * million);
});

test("needs are understood with and without diacritics, and respect negation", () => {
  const purposes = (text) => readPurposes(plain(text), text);
  assert.deepEqual(purposes("Máy học lập trình"), ["programming"]);
  assert.deepEqual(purposes("may choi game va dung video"), ["gaming", "creative"]);
  assert.deepEqual(purposes("không chơi game, chỉ làm văn phòng"), ["office"]);
  assert.deepEqual(purposes("sinh viên thiết kế"), ["creative"]);
  assert.deepEqual(purposes("mình làm IT"), ["programming"]);
  assert.deepEqual(purposes("mình có ít tiền"), []);
  assert.deepEqual(readFilters(plain("ram 32gb, ssd 1TB, 14 inch, dưới 1,5kg, card rời")), { ram: 32, storage: 1024, screen: [13.5, 14.5], weight: 1.5, gpu: true });
  assert.deepEqual(readFilters(plain("không cần card rời")), {});
  assert.equal(readPriorities(plain("máy nhẹ"), "máy nhẹ").portable, true);
  assert.equal(readPriorities(plain("tư vấn giúp mình nhé"), "tư vấn giúp mình nhé").portable, false);
  assert.deepEqual(readProducts(plain("Nexa Air 13 SE và nexa air 13"), products).named.map(({ name }) => name), ["Nexa Air 13 SE", "Nexa Air 13"]);
});

test("recommendations fit the request and follow the conversation", () => {
  const [first, cheaper] = talk(["Laptop học lập trình dưới 25 triệu", "rẻ hơn"]);
  assert.match(first.text, /nhu cầu lập trình, ngân sách tối đa 25 triệu/);
  assert.equal(first.text.match(/\[\[(\d+)\]\]/)[1], "7");
  assert.ok(first.products.every(({ price }) => price <= 25 * million));
  const lowest = Math.min(...first.products.map(({ price }) => price));
  assert.ok(cheaper.products.length && cheaper.products.every(({ price }) => price < lowest));

  const [asksPurpose, asksBudget, final, weight, other] = talk(["xin chào", "choi game", "khoang 30 cu", "máy đầu tiên nặng bao nhiêu", "máy khác"]);
  assert.match(asksPurpose.text, /để làm gì\?/);
  assert.match(asksBudget.text, /Ngân sách của bạn khoảng bao nhiêu\?/);
  assert.ok(final.products.every(({ gpu, price }) => gpu && price <= 33 * million));
  assert.match(weight.text, /^Nexa Studio 15 nặng 1,85 kg\./);
  assert.ok(!names(other).includes("Nexa Studio 15"));

  assert.deepEqual(names(talk(["laptop orion ram 32gb"])[0]), ["Orion Dev 14"]);
  assert.match(talk(["máy rtx 4090 để render"])[0].text, /Chưa có máy nào đủ mọi yêu cầu \(card RTX 4090\)/);
  assert.match(talk(["máy học tập dưới 5 triệu"])[0].text, /Chưa có máy nào trong ngân sách tối đa 5 triệu/);
  assert.deepEqual(names(talk(["máy nhẹ nhất"])[0]), ["Nexa Air 13"]);
});

test("questions about products are answered from the catalog", () => {
  const ask = (text) => talk([text])[0];
  assert.match(ask("Orion Dev 14 chơi game được không?").text, /không phải lựa chọn phù hợp cho nhu cầu chơi game, đạt 45\/100/);
  assert.match(ask("Orion Dev 14 nặng không").text, /nặng 1,42 kg/);
  assert.match(ask("Orion Dev 14 bao nhiêu").text, /24\.990\.000/);
  assert.match(ask("Nexa Studio 15 có màu gì").text, /chưa ghi rõ/);
  const compared = ask("so sánh Nexa Air 13 SE với Nexa Air 13");
  assert.match(compared.text, /RAM: 8 GB \| 16 GB/);
  assert.equal(compared.links[0].to, "/compare?ids=6,3");
  assert.deepEqual(names(talk(["máy chơi game dưới 30 triệu", "so sánh các máy này"])[1]).length, 0);
  assert.match(talk(["máy chơi game dưới 30 triệu", "so sánh các máy này"])[1].text, /Với nhu cầu chơi game, Nexa Studio 15 hợp hơn/);
  assert.match(talk(["Orion Pro 14 còn hàng không"], products.map((p) => ({ ...p, stock: 0 })))[0].text, /hết hàng/);
  assert.match(ask("RAM là gì").text, /bộ nhớ tạm/);
});

test("shop questions never get invented answers", () => {
  const ask = (text, store) => talk([text], products, store)[0];
  assert.match(ask("bảo hành bao lâu").text, /chưa có thông tin.*care@nexa\.test/);
  assert.match(ask("giao hàng mất mấy ngày").text, /chưa có thông tin/);
  assert.match(ask("có mã giảm giá không").text, /NEXA10/);
  assert.equal(ask("đơn hàng của tôi đâu").links[0].to, "/track");
  assert.match(ask("thanh toán thế nào").text, /VietQR/);
  assert.doesNotMatch(ask("thanh toán thế nào", { name: "Shop" }).text, /VietQR/);
  assert.match(ask("liên hệ ở đâu", { name: "Shop" }).text, /chưa cập nhật/);
  assert.match(ask("thời tiết hôm nay").text, /chưa hiểu/);
});

test("every kind of message gets an answer, whatever the catalog holds", () => {
  const bare = { id: 1, name: "Máy (A+) [1]", brand: "C++", price: 10 * million, compare_at_price: null, stock: 1, description: "", cpu: "", gpu: "", ram_gb: null, storage_gb: null, screen_inch: null, refresh_hz: null, weight_kg: null, battery_wh: null, rating: null, review_count: 0, sold: 0 };
  const messages = ["chào", "chơi game", "máy nhẹ nhất", "pin trâu nhất", "đánh giá cao nhất", "Máy (A+) [1] pin thế nào", "khuyến mãi", "hãng C++", "máy khác", "so sánh các máy này", "???", "🙂", "[[999]]", "$&", "a".repeat(600)];
  for (const catalog of [[], [bare], [{ ...bare, stock: 0 }], [bare, { ...bare, id: 2, name: "Máy B" }], products]) {
    for (const answer of [...talk(messages, catalog), ...messages.flatMap((message) => talk([message], catalog))]) {
      assert.ok(answer.text.trim());
      assert.doesNotMatch(answer.text, /undefined|null|NaN|Infinity/);
      const known = new Set(catalog.map(({ id }) => id));
      for (const [, id] of answer.text.matchAll(/\[\[(\d+)\]\]/g)) assert.ok(known.has(Number(id)));
    }
  }
});
