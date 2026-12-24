const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { rm } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const mysql = require("mysql2/promise");

const uploadDirectory = path.join(os.tmpdir(), `white-label-uploads-${randomUUID()}`);
process.env.UPLOAD_DIR = uploadDirectory;
const { createPool, getDatabaseOptions } = require("../backend/config/db");
const { createApp } = require("../backend/server");
const { migrate } = require("../database/migrate");

test("catalog filters, coupons, payments, reviews, statistics, uploads and the advisor", async (context) => {
  const schema = `white_label_test_${randomUUID().replaceAll("-", "")}`;
  const options = getDatabaseOptions();
  const admin = await mysql.createConnection({ ...options, database: undefined });
  let created = false;
  let db;
  let server;
  context.after(async () => {
    try {
      if (server) await new Promise((resolve) => server.close(resolve));
      if (db) await db.end();
      if (created) await admin.query(`DROP DATABASE ${schema}`);
      await rm(uploadDirectory, { recursive: true, force: true });
    } finally {
      await admin.end();
    }
  });
  await admin.query(`CREATE DATABASE ${schema} CHARACTER SET utf8mb4`);
  created = true;
  db = createPool({ ...options, database: schema });
  await migrate(db);

  let conversation;
  const assistant = { async reply({ messages, products, onText }) {
    conversation = { messages, products };
    onText("Gợi ý ");
    onText(`[[${products[0].id}]]`);
    return { refused: false, products: [products[0]] };
  } };
  server = createApp(db, { assistant }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;

  async function request(url, status, { method = "GET", body, cookie } = {}) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    if (cookie) headers.Cookie = cookie;
    const response = await fetch(`${base}/api${url}`, { method, headers, body: JSON.stringify(body) });
    const data = response.status === 204 ? null : await response.json();
    assert.equal(response.status, status, `${method} ${url}: ${data?.message ?? ""}`);
    return { data, cookie: response.headers.get("set-cookie") };
  }
  async function account(name) {
    const body = { name, email: `${name}@example.com`, password: "mật khẩu thử" };
    await request("/register", 201, { method: "POST", body });
    return (await request("/login", 200, { method: "POST", body })).cookie.split(";")[0];
  }

  const [owner, buyer, stranger] = [await account("owner"), await account("buyer"), await account("stranger")];
  await request("/shops", 201, { method: "POST", cookie: owner, body: { name: "Shop", slug: "shop" } });

  // Catalog: structured fields, parsing of free text, filters and hiding.
  const base1 = { name: "Gaming 16", brand: "Vanta", price: 30000000, compare_at_price: 35000000, stock: 5, cpu: "Ryzen 7", gpu: "RTX 4060", ram_gb: "16", storage_gb: 1024, screen_inch: "16", refresh_hz: 165, weight_kg: 2.4 };
  const { data: { product: gaming } } = await request("/shops/shop/products", 201, { method: "POST", cookie: owner, body: base1 });
  assert.equal(gaming.screen_inch, 16);
  assert.equal(gaming.weight_kg, 2.4);
  const { data: { product: office } } = await request("/shops/shop/products", 201, { method: "POST", cookie: owner, body: { name: "Office 13", brand: "Nexa", price: 15000000, stock: 4, specifications: "Core i5 · 8GB RAM · SSD 256 GB · 13,3 inch" } });
  assert.equal(office.ram_gb, 8);
  assert.equal(office.cpu, "Core i5");
  await request("/shops/shop/products", 400, { method: "POST", cookie: owner, body: { ...base1, compare_at_price: 30000000 } });
  const names = async (query) => (await request(`/shops/shop/products?${query}`, 200)).data.products.map(({ name }) => name);
  assert.deepEqual(await names("ram=16"), ["Gaming 16"]);
  assert.deepEqual(await names("gpu=integrated&screen=small"), ["Office 13"]);
  assert.deepEqual(await names("sale=1"), ["Gaming 16"]);
  assert.deepEqual(await names("brand=Nexa&brand=Vanta&sort=price-asc"), ["Office 13", "Gaming 16"]);
  assert.deepEqual(await names("q=vanta%20rtx"), ["Gaming 16"]);
  assert.deepEqual(await names(`ids=${office.id}`), ["Office 13"]);
  for (const sort of ["popular", "rating", "discount"]) assert.equal((await names(`sort=${sort}`)).length, 2);
  await request(`/shops/shop/products/${office.id}`, 204, { method: "DELETE", cookie: owner });
  assert.deepEqual(await names(""), ["Gaming 16"]);
  await request(`/shops/shop/products/${office.id}/restore`, 403, { method: "POST", cookie: buyer });
  await request(`/shops/shop/products/${office.id}/restore`, 204, { method: "POST", cookie: owner });
  const { data: detail } = await request(`/shops/shop/products/${gaming.id}`, 200);
  assert.deepEqual(detail.related.map(({ id }) => id), [office.id]);
  assert.equal(detail.product.scores.length, 4);

  // Coupons and bank transfer.
  await request("/shops/shop/coupons", 403, { cookie: buyer });
  const { data: { coupon } } = await request("/shops/shop/coupons", 201, { method: "POST", cookie: owner, body: { code: "sale10", kind: "percent", value: 10, max_discount: 2000000, usage_limit: 1 } });
  assert.equal(coupon.code, "SALE10");
  await request("/shops/shop/coupons", 409, { method: "POST", cookie: owner, body: { code: "SALE10", kind: "fixed", value: 1000 } });
  await request("/shops/shop/coupons", 400, { method: "POST", cookie: owner, body: { code: "OLD", kind: "fixed", value: 1000, expires_on: "2020-01-01" } });
  const { data: check } = await request("/shops/shop/coupons/check", 200, { method: "POST", body: { code: "sale10", subtotal: 30000000 } });
  assert.equal(check.discount, 2000000);

  const order = { customer_name: "Khách", customer_email: "buyer@example.com", customer_phone: "0900 000 000", shipping_address: "Địa chỉ", checkout_key: randomUUID(), coupon_code: "SALE10", payment_method: "bank_transfer", items: [{ product_id: gaming.id, quantity: 1 }], expected_total: 28000000 };
  await request("/shops/shop/orders", 409, { method: "POST", cookie: buyer, body: order });
  await request("/shops/shop", 400, { method: "PATCH", cookie: owner, body: { payment_details: { bank_bin: "000000", account_number: "12345678", account_name: "A" } } });
  await request("/shops/shop", 200, { method: "PATCH", cookie: owner, body: { payment_details: { bank_bin: "970436", account_number: "12345678", account_name: "Shop" } } });
  const { data: { shop: renamed } } = await request("/shops/shop", 200, { method: "PATCH", cookie: owner, body: { name: "Shop mới" } });
  assert.equal(renamed.payment_details.account_name, "SHOP");
  const { data: { order: placed } } = await request("/shops/shop/orders", 201, { method: "POST", cookie: buyer, body: order });
  assert.equal(placed.total_price, 28000000);
  assert.equal(placed.discount, 2000000);
  await request("/shops/shop/orders", 409, { method: "POST", cookie: buyer, body: { ...order, checkout_key: randomUUID() } });

  // Tracking never confirms that an order exists to someone who does not know the phone number.
  const lookup = (body, status, cookie) => request("/shops/shop/orders/lookup", status, { method: "POST", body, cookie });
  await lookup({ order_id: placed.id }, 404);
  await lookup({ order_id: placed.id, phone: "0911111111" }, 404, stranger);
  const { data: tracked } = await lookup({ order_id: placed.id, phone: "+84900000000" }, 200);
  assert.equal(tracked.transfer.content, `DH${placed.id}`);
  assert.equal(tracked.order.customer_email, undefined);
  await lookup({ order_id: placed.id }, 200, buyer);
  const [[stored]] = await db.execute("SELECT TIMESTAMPDIFF(SECOND, created_at, UTC_TIMESTAMP()) AS age FROM orders WHERE id = ?", [placed.id]);
  assert.ok(Math.abs(stored.age) < 60, "orders are stored in UTC");

  const payment = (id, status, expected, cookie = owner) => request(`/shops/shop/orders/${id}/payment`, expected, { method: "PATCH", cookie, body: { payment_status: status } });
  await payment(placed.id, "paid", 403, buyer);
  await payment(placed.id, "refunded", 409);
  await payment(placed.id, "paid", 204);
  assert.equal((await lookup({ order_id: placed.id }, 200, buyer)).data.transfer, null);

  // Cancelling gives the coupon use back.
  await request(`/account/orders/${placed.id}/cancel`, 204, { method: "POST", cookie: buyer });
  const { data: second } = await request("/shops/shop/orders", 201, { method: "POST", cookie: buyer, body: { ...order, checkout_key: randomUUID(), payment_method: "cod" } });
  await request(`/shops/shop/coupons/${coupon.id}`, 204, { method: "PATCH", cookie: owner, body: { active: false } });
  await request("/shops/shop/coupons/check", 409, { method: "POST", body: { code: "SALE10", subtotal: 30000000 } });

  // Reviews need a delivered order.
  const reviewPath = `/shops/shop/products/${gaming.id}/review`;
  await request(reviewPath, 401, { method: "PUT", body: { rating: 5 } });
  await request(reviewPath, 403, { method: "PUT", cookie: buyer, body: { rating: 5 } });
  for (const status of ["processing", "shipping", "completed"]) await request(`/shops/shop/orders/${second.order.id}`, 204, { method: "PATCH", cookie: owner, body: { status } });
  await request(reviewPath, 400, { method: "PUT", cookie: buyer, body: { rating: 6 } });
  await request(reviewPath, 204, { method: "PUT", cookie: buyer, body: { rating: 5, comment: "Tốt" } });
  await request(reviewPath, 204, { method: "PUT", cookie: buyer, body: { rating: 4, comment: "Khá tốt" } });
  const { data: reviews } = await request(`/shops/shop/products/${gaming.id}/reviews`, 200, { cookie: buyer });
  assert.equal(reviews.total, 1);
  assert.equal(reviews.distribution[4], 1);
  assert.deepEqual([reviews.mine.rating, reviews.can_review], [4, true]);
  assert.equal((await request(`/shops/shop/products/${gaming.id}`, 200)).data.product.rating, 4);

  // Statistics ignore the cancelled order; the finished COD order counts as paid.
  await request("/shops/shop/stats", 403, { cookie: buyer });
  const { data: stats } = await request("/shops/shop/stats?days=7", 200, { cookie: owner });
  assert.deepEqual(stats.current, { revenue: 28000000, orders: 1, average: 28000000 });
  assert.equal(stats.series.length, 7);
  assert.equal(stats.series.at(-1).revenue, 28000000);
  assert.equal(stats.low_stock.length, 2);
  assert.deepEqual(stats.statuses, { cancelled: 1, completed: 1 });
  const { data: found } = await request(`/shops/shop/orders?q=${second.order.id}`, 200, { cookie: owner });
  assert.equal(found.orders[0].payment_status, "paid");

  // Uploads are identified by content, not by the declared type.
  const upload = (body, cookie) => fetch(`${base}/api/shops/shop/uploads`, { method: "POST", headers: { "Content-Type": "image/png", Cookie: cookie }, body });
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  assert.equal((await upload(png, buyer)).status, 403);
  assert.equal((await upload("<script>alert(1)</script>", owner)).status, 400);
  const uploaded = await upload(png, owner);
  assert.equal(uploaded.status, 201);
  const { url } = await uploaded.json();
  const image = await fetch(base + url);
  assert.equal(image.headers.get("content-type"), "image/png");
  await image.arrayBuffer();
  await request(`/shops/shop/products/${office.id}`, 200, { method: "PUT", cookie: owner, body: { name: "Office 13", brand: "Nexa", price: 15000000, stock: 4, image_url: url, images: [url], version: office.version + 2 } });

  // Advisor.
  const { data: match } = await request("/shops/shop/advisor?purpose=gaming&budget=40000000", 200);
  assert.equal(match.matches[0].product.id, gaming.id);
  await request("/shops/shop/advisor?purpose=unknown", 400);
  const chat = await fetch(`${base}/api/shops/shop/advisor/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [{ role: "assistant", content: "Chào bạn" }, { role: "user", content: "Máy chơi game" }] }) });
  const events = (await chat.text()).trim().split("\n").map((line) => JSON.parse(line));
  assert.deepEqual(events.map(({ type }) => type), ["text", "text", "done"]);
  assert.deepEqual(conversation.messages, [{ role: "user", content: "Máy chơi game" }]);
  await request("/shops/shop/advisor/chat", 400, { method: "POST", body: { messages: [] } });
});
