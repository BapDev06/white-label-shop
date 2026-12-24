const { once } = require("node:events");
const { randomUUID } = require("node:crypto");
const mysql = require("mysql2/promise");
const { createPool, getDatabaseOptions } = require("../backend/config/db");
const { createApp } = require("../backend/server");
const { hashPassword } = require("../backend/lib/password");
const User = require("../backend/models/User");
const Shop = require("../backend/models/Shop");
const Product = require("../backend/models/Product");
const Coupon = require("../backend/models/Coupon");
const { shops, customers, comments } = require("./demo-data");
const { migrate } = require("./migrate");

const schema = "white_label_shop_demo";
const password = "NexaDemo!2026";
const owner = { name: "Quản trị thử nghiệm", email: "demo@nexa.test" };

function previewAddress(port) {
  return `http://127.0.0.1:${port}`;
}

async function reportRunningPreview(port) {
  if (port === 0) return false;
  try {
    const response = await fetch(`${previewAddress(port)}/api/config`, { signal: AbortSignal.timeout(1000) });
    if (!(await response.json()).preview) return false;
  } catch {
    return false;
  }
  console.log(`Bản thử đang chạy. Mở ${previewAddress(port)} trong trình duyệt.`);
  return true;
}

/** Small deterministic generator, so every fresh demo database looks the same. */
function randomSource(seed) {
  let state = seed;
  return (limit) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor(state / 2147483648 * limit);
  };
}

async function seedOrders(db, shop, products, buyers, count, random) {
  const reviewed = new Set();
  for (let index = 0; index < count; index += 1) {
    // Orders spread over 60 days and lean towards recent ones.
    const age = Math.floor(60 * (1 - Math.sqrt((index + 1) / count)));
    const createdAt = new Date(Date.now() - age * 86_400_000 - (random(9) + 1) * 3_600_000);
    const buyer = buyers[random(buyers.length)];
    const product = products[Math.min(random(products.length), random(products.length))];
    const status = age > 5 ? (random(12) === 0 ? "cancelled" : "completed") : ["pending", "processing", "shipping", "completed"][random(4)];
    const method = random(3) === 0 ? "bank_transfer" : "cod";
    const paid = status === "completed" || (method === "bank_transfer" && ["processing", "shipping"].includes(status));
    const [{ insertId: orderId }] = await db.execute(`
      INSERT INTO orders (shop_id, user_id, checkout_key, request_hash, customer_name, customer_email, customer_phone, shipping_address,
                          total_price, status, payment_method, payment_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [shop.id, buyer.id, randomUUID(), "0".repeat(64), buyer.name, buyer.email, "0900000000", "Địa chỉ thử nghiệm", product.price, status, method, paid ? "paid" : "unpaid", createdAt]);
    await db.execute("INSERT INTO order_items (shop_id, order_id, product_id, product_name, unit_price, quantity) VALUES (?, ?, ?, ?, ?, 1)", [shop.id, orderId, product.id, product.name, product.price]);

    const pair = `${buyer.id}:${product.id}`;
    if (status === "completed" && !reviewed.has(pair)) {
      reviewed.add(pair);
      const unused = comments.filter((entry) => !reviewed.has(`${product.id}:${entry[1]}`));
      const [rating, comment] = unused[random(unused.length)];
      reviewed.add(`${product.id}:${comment}`);
      await db.execute("INSERT INTO reviews (shop_id, product_id, user_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)", [shop.id, product.id, buyer.id, rating, comment, new Date(createdAt.getTime() + 7_200_000)]);
    }
  }
}

/** Fills an empty demo database. Later runs keep whatever was changed while trying the app. */
async function seed(pool) {
  const db = await pool.getConnection();
  try {
    const [[{ locked }]] = await db.query("SELECT GET_LOCK('white-label-shop:demo-data', 10) AS locked");
    if (locked !== 1) throw new Error("Không thể khóa dữ liệu thử nghiệm.");
    try {
      if (await User.findByEmail(db, owner.email)) return;
      await db.beginTransaction();
      const passwordHash = await hashPassword(password);
      const { id: ownerId } = await User.createUser(db, { ...owner, passwordHash });
      const buyers = [];
      for (const customer of customers) buyers.push(await User.createUser(db, { ...customer, passwordHash }));
      const random = randomSource(20261225);
      for (const { products, coupons, orders, ...details } of shops) {
        const shop = await Shop.create(db, ownerId, { logoUrl: null, ...details });
        const created = [];
        // The first product in the list should be the newest one in the store.
        for (const product of [...products].reverse()) created.unshift(await Product.create(db, shop.id, product));
        for (const [code, kind, value, minOrder, maxDiscount, usageLimit] of coupons) {
          await Coupon.create(db, shop.id, { code, kind, value, minOrder, maxDiscount, usageLimit, expiresAt: null });
        }
        await seedOrders(db, shop, created, buyers, orders, random);
      }
      await db.commit();
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      await db.query("SELECT RELEASE_LOCK('white-label-shop:demo-data')");
    }
  } finally {
    db.release();
  }
}

async function main() {
  const port = Number(process.env.PREVIEW_PORT ?? 3012);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("PREVIEW_PORT phải là số nguyên từ 0 đến 65535.");
  if (await reportRunningPreview(port)) return;

  const options = getDatabaseOptions({});
  if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1", "::1"].includes(options.host)) {
    throw new Error("Bản thử cần MySQL cục bộ và chế độ phát triển.");
  }
  const connection = await mysql.createConnection({ ...options, database: undefined });
  try {
    await connection.query(`CREATE DATABASE IF NOT EXISTS ${schema} CHARACTER SET utf8mb4`);
  } finally {
    await connection.end();
  }

  const pool = createPool({ ...options, database: schema });
  try {
    await migrate(pool);
    await seed(pool);
    const server = createApp(pool, { preview: true }).listen(port, "127.0.0.1");
    await once(server, "listening");
    const address = previewAddress(server.address().port);
    console.log(`Bản thử: ${address}`);
    console.log(`Chủ cửa hàng: ${owner.email}  |  Khách hàng: ${customers[0].email}  |  Mật khẩu chung: ${password}`);
  } catch (error) {
    await pool.end();
    if (error.code === "EADDRINUSE") {
      if (await reportRunningPreview(port)) return;
      throw new Error(`Cổng ${port} đang được ứng dụng khác sử dụng. Hãy chọn PREVIEW_PORT khác.`);
    }
    throw error;
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error("Không thể chạy bản thử:", error.code ?? error.message);
    process.exitCode = 1;
  });
}

module.exports = { seed };
