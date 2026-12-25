const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { test } = require("node:test");
const mysql = require("mysql2/promise");
const { createPool, getDatabaseOptions } = require("../backend/config/db");
const { createApp } = require("../backend/server");
const { migrate } = require("../database/migrate");

test("MySQL account migration, tenant isolation and order workflow", async (context) => {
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
    } finally {
      await admin.end();
    }
  });

  await admin.query(`CREATE DATABASE ${schema} CHARACTER SET utf8mb4`);
  created = true;
  db = createPool({ ...options, database: schema });
  await db.query(`CREATE TABLE users (
    id INT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(100), email VARCHAR(100) UNIQUE,
    password VARCHAR(255), created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  const legacyPassword = `${"mật khẩu dài ".repeat(9)}!`;
  await db.execute("INSERT INTO users (name, email, password) VALUES (?, ?, ?)", ["Chủ cửa hàng A", "a@example.com", legacyPassword]);

  assert.equal(await migrate(db), 1);
  assert.equal(await migrate(db), 0);
  const [[legacy]] = await db.query("SELECT password, password_scheme FROM users WHERE email = 'a@example.com'");
  assert.equal(legacy.password_scheme, "bcrypt-sha256");
  assert.match(legacy.password, /^\$2[ab]\$/);
  assert.notEqual(legacy.password, legacyPassword);

  server = createApp(db).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;

  async function request(path, status, { method = "GET", body, cookie } = {}) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    if (cookie) headers.Cookie = cookie;
    const response = await fetch(`${base}/api${path}`, { method, headers, body: JSON.stringify(body) });
    const data = response.status === 204 ? null : await response.json();
    assert.equal(response.status, status, `${method} ${path}: ${data?.message ?? ""}`);
    return { data, cookie: response.headers.get("set-cookie") };
  }

  const loginA = await request("/login", 200, { method: "POST", body: { email: "a@example.com", password: legacyPassword } });
  assert.match(loginA.cookie, /HttpOnly/i);
  assert.match(loginA.cookie, /SameSite=Lax/i);
  const ownerA = loginA.cookie.split(";")[0];
  const registration = { name: "Chủ cửa hàng B", email: "b@example.com", password: "mật khẩu chủ B" };
  await request("/register", 201, { method: "POST", body: registration });
  await request("/register", 409, { method: "POST", body: registration });
  const loginB = await request("/login", 200, { method: "POST", body: registration });
  const ownerB = loginB.cookie.split(";")[0];

  await request("/shops", 401, { method: "POST", body: { name: "Không có phiên", slug: "no-session" } });
  for (const [slug, cookie] of [["shop-a", ownerA], ["shop-b", ownerB]]) {
    await request("/shops", 201, { method: "POST", cookie, body: { name: slug, slug } });
  }
  const { data: managed } = await request("/manage/shops", 200, { cookie: ownerB });
  assert.deepEqual(managed.shops.map(({ slug }) => slug), ["shop-b"]);
  await db.query("ALTER TABLE shops DROP COLUMN public_details");
  assert.equal(await migrate(db), 0);
  const { data: initialShop } = await request("/shops/shop-a", 200);
  assert.equal(initialShop.shop.public_details, null);
  const publicDetails = {
    header_message: "Đặt hàng trực tuyến", contact_email: "contact@example.com", contact_phone: "+84 900 000 000",
    contact_address: "Địa chỉ cửa hàng A", opening_hours: "09:00–18:00", social_url: "https://example.com/shop-a"
  };
  const { data: branding } = await request("/shops/shop-a", 200, { method: "PATCH", cookie: ownerA, body: { name: "Laptop A", accent: "#1546aa", public_details: publicDetails } });
  assert.equal(branding.shop.accent, "#1546aa");
  assert.deepEqual(branding.shop.public_details, publicDetails);
  await request("/shops/shop-a", 400, { method: "PATCH", cookie: ownerA, body: { public_details: { social_url: "javascript:alert(1)" } } });
  await request("/shops/shop-a", 403, { method: "PATCH", cookie: ownerB, body: { name: "Cửa hàng B" } });
  await request("/shops/shop-a", 200, { method: "PATCH", cookie: ownerA, body: { public_details: { contact_phone: "" } } });
  const { data: publicA } = await request("/shops/shop-a", 200);
  assert.deepEqual(publicA.shop.public_details, { ...publicDetails, contact_phone: "" });
  assert.equal(publicA.shop.owner_id, undefined);
  const { data: publicB } = await request("/shops/shop-b", 200);
  assert.equal(publicB.shop.public_details, null);

  const productBody = { name: "Laptop Pro", brand: "Demo", price: 12500000, stock: 3, specifications: "RAM 16 GB" };
  const { data: { product } } = await request("/shops/shop-a/products", 201, { method: "POST", cookie: ownerA, body: productBody });
  await request("/shops/shop-a/products", 201, { method: "POST", cookie: ownerA, body: { ...productBody, name: "Office 14", brand: "Other" } });
  const { data: search } = await request("/shops/shop-a/products?q=laptop&brand=Demo&sort=price-asc", 200);
  assert.deepEqual(search.products.map(({ id }) => id), [product.id]);
  assert.deepEqual(search.brands, ["Demo", "Other"]);
  const { data: budget } = await request("/shops/shop-a/products?min_price=12500001", 200);
  assert.equal(budget.total, 0);
  await request("/shops/shop-a/products?min_price=20000000&max_price=15000000", 400);
  await request(`/shops/shop-b/products/${product.id}`, 404);
  await request(`/shops/shop-a/products/${product.id}`, 403, { method: "PUT", cookie: ownerB, body: { ...productBody, version: product.version } });
  await request(`/shops/shop-b/products/${product.id}`, 404, { method: "PUT", cookie: ownerB, body: { ...productBody, version: product.version } });
  const favoritePath = `/shops/shop-a/products/${product.id}/favorite`;
  await request(favoritePath, 401, { method: "PUT" });
  await request(`/shops/shop-b/products/${product.id}/favorite`, 404, { method: "PUT", cookie: ownerB });
  await request(favoritePath, 204, { method: "PUT", cookie: ownerB });
  await request(favoritePath, 204, { method: "PUT", cookie: ownerB });
  const { data: favorites } = await request("/account/favorites", 200, { cookie: ownerB });
  assert.deepEqual(favorites.products.map(({ id }) => id), [product.id]);
  const { data: personalSearch } = await request("/shops/shop-a/products?q=RAM%2016", 200, { cookie: ownerB });
  assert.equal(personalSearch.products.find(({ id }) => id === product.id).favorite, 1);
  const { data: otherFavorites } = await request("/account/favorites", 200, { cookie: ownerA });
  assert.equal(otherFavorites.total, 0);
  await request(favoritePath, 204, { method: "DELETE", cookie: ownerB });
  const { data: removedFavorites } = await request("/account/favorites", 200, { cookie: ownerB });
  assert.equal(removedFavorites.total, 0);

  const checkout = {
    customer_name: "Khách thử nghiệm", customer_email: "buyer@example.com", customer_phone: "0900000000",
    shipping_address: "123 đường Thử nghiệm", checkout_key: randomUUID(),
    items: [{ product_id: product.id, quantity: 2, price: 1 }]
  };
  await request("/shops/shop-a/orders", 409, { method: "POST", body: { ...checkout, expected_total: 1 } });
  await request("/shops/shop-b/orders", 409, { method: "POST", body: checkout });
  const { data: { order } } = await request("/shops/shop-a/orders", 201, { method: "POST", body: checkout });
  assert.equal(order.total_price, 25000000);
  await db.query("ALTER TABLE orders DROP FOREIGN KEY orders_customer_fk, DROP INDEX orders_user_id, DROP COLUMN user_id");
  assert.equal(await migrate(db), 0);
  assert.equal(await migrate(db), 0);
  const [[preserved]] = await db.execute("SELECT id, user_id, status FROM orders WHERE id = ?", [order.id]);
  assert.deepEqual(preserved, { id: order.id, user_id: null, status: "pending" });
  const { data: repeat } = await request("/shops/shop-a/orders", 200, { method: "POST", body: checkout });
  assert.equal(repeat.order.id, order.id);
  await request("/shops/shop-a/orders", 409, { method: "POST", cookie: ownerB, body: checkout });
  await request("/shops/shop-a/orders", 401, { method: "POST", body: { ...checkout, account_checkout: true } });
  const { data: { product: reserved } } = await request(`/shops/shop-a/products/${product.id}`, 200);
  assert.equal(reserved.stock, 1);
  await request(`/shops/shop-a/products/${product.id}`, 409, { method: "PUT", cookie: ownerA, body: { ...productBody, version: product.version } });
  await request("/shops/shop-a/orders", 403, { cookie: ownerB });
  const { data: listing } = await request("/shops/shop-a/orders", 200, { cookie: ownerA });
  assert.equal(listing.total, 1);
  assert.equal(listing.orders[0].items[0].unit_price, productBody.price);
  await request(`/shops/shop-a/orders/${order.id}`, 409, { method: "PATCH", cookie: ownerA, body: { status: "completed" } });
  await request(`/shops/shop-a/orders/${order.id}`, 204, { method: "PATCH", cookie: ownerA, body: { status: "cancelled" } });
  await request(`/shops/shop-a/orders/${order.id}`, 204, { method: "PATCH", cookie: ownerA, body: { status: "cancelled" } });
  const { data: { product: available } } = await request(`/shops/shop-a/products/${product.id}`, 200);
  assert.equal(available.stock, 3);

  await request("/account/orders", 401);
  const signedCheckout = { ...checkout, checkout_key: randomUUID(), account_checkout: true };
  const { data: { order: signedOrder } } = await request("/shops/shop-a/orders", 201, {
    method: "POST", cookie: ownerB, body: signedCheckout
  });
  const { data: customerOrders } = await request("/account/orders", 200, { cookie: ownerB });
  assert.deepEqual(customerOrders.orders.map(({ id }) => id), [signedOrder.id]);
  assert.equal(customerOrders.orders[0].shop_slug, "shop-a");
  assert.equal(customerOrders.orders[0].items[0].quantity, 2);
  const { data: ownerOrders } = await request("/account/orders", 200, { cookie: ownerA });
  assert.equal(ownerOrders.total, 0);
  const { data: filteredOrders } = await request("/shops/shop-a/orders?status=pending", 200, { cookie: ownerA });
  assert.deepEqual(filteredOrders.orders.map(({ id }) => id), [signedOrder.id]);
  await request(`/account/orders/${signedOrder.id}/cancel`, 404, { method: "POST", cookie: ownerA });
  await request(`/account/orders/${signedOrder.id}/cancel`, 204, { method: "POST", cookie: ownerB });
  await request(`/account/orders/${signedOrder.id}/cancel`, 204, { method: "POST", cookie: ownerB });
  const { data: { product: returned } } = await request(`/shops/shop-a/products/${product.id}`, 200);
  assert.equal(returned.stock, 3);

  const attempts = await Promise.all([1, 2].map(() => fetch(`${base}/api/shops/shop-a/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...checkout, checkout_key: randomUUID() })
  })));
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 409]);
  let fulfilled;
  for (const attempt of attempts) {
    const result = await attempt.json();
    if (attempt.status === 201) fulfilled = result.order;
  }
  for (const status of ["processing", "shipping", "completed"]) {
    await request(`/shops/shop-a/orders/${fulfilled.id}`, 204, { method: "PATCH", cookie: ownerA, body: { status } });
  }
  await request(`/shops/shop-a/orders/${fulfilled.id}`, 409, { method: "PATCH", cookie: ownerA, body: { status: "cancelled" } });

  const { data: { product: remaining } } = await request(`/shops/shop-a/products/${product.id}`, 200);
  assert.equal(remaining.stock, 1);
  const { data: { product: edited } } = await request(`/shops/shop-a/products/${product.id}`, 200, {
    method: "PUT", cookie: ownerA, body: { ...productBody, price: 13900000, stock: 1, version: remaining.version }
  });
  assert.equal(edited.price, 13900000);

  await request(`/shops/shop-a/products/${product.id}`, 204, { method: "DELETE", cookie: ownerA });
  await request(`/shops/shop-a/products/${product.id}`, 404);
  const { data: hidden } = await request("/shops/shop-a/products?include=inactive", 200, { cookie: ownerA });
  assert.equal(hidden.products.find(({ id }) => id === product.id).active, 0);
  await request("/logout", 204, { method: "POST", cookie: ownerA });
  await request("/me", 401, { cookie: ownerA });
});
