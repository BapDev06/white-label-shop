const { once } = require("node:events");
const mysql = require("mysql2/promise");
const { createPool, getDatabaseOptions } = require("../backend/config/db");
const { createApp } = require("../backend/server");
const { hashPassword } = require("../backend/lib/password");
const User = require("../backend/models/User");
const Shop = require("../backend/models/Shop");
const Product = require("../backend/models/Product");
const { migrate } = require("./migrate");

const schema = "white_label_shop_preview";
const slug = "nexa";
const storefrontPath = `/shop/${slug}?preview=1`;
const account = { name: "Quản trị Nexa", email: "demo@nexa.test", password: "NexaDemo!2026" };
const catalog = [
  ["Nexa Studio 15", "Nexa", 28990000, 9, "studio", "Core Ultra 7 · RAM 32 GB · SSD 1 TB", "Màn hình 15,6 inch, độ phân giải 2,8K. Dành cho dựng nội dung và làm việc đa nhiệm."],
  ["Orion Pro 14", "Orion", 18990000, 12, "pro", "Core 7 · RAM 16 GB · SSD 512 GB", "Bàn phím hành trình sâu và thiết kế gọn nhẹ cho văn phòng, học tập và làm việc từ xa."],
  ["Vanta Gaming 16", "Vanta", 32990000, 7, "gaming", "Ryzen 7 · RTX 4060 · RAM 16 GB", "Màn hình 16 inch 165 Hz, hệ thống tản nhiệt kép và bàn phím tích hợp đèn nền."],
  ["Nexa Air 13", "Nexa", 16990000, 15, "air", "Core 5 · RAM 16 GB · SSD 512 GB", "Mỏng nhẹ cho học tập, làm việc và di chuyển hằng ngày. Màn hình 13,3 inch Full HD."],
  ["Orion Work 14", "Orion", 14990000, 10, "pro", "Core 5 · RAM 8 GB · SSD 512 GB", "Trang bị cổng HDMI và USB-C. Thiết kế thực dụng cho nhu cầu văn phòng."],
  ["Vanta Edge 15", "Vanta", 25990000, 5, "gaming", "Ryzen 5 · RTX 4050 · RAM 16 GB", "Laptop hiệu năng cao với màn hình 15,6 inch 144 Hz, phù hợp game và dựng video."],
  ["Nexa Creator 15", "Nexa", 35990000, 4, "studio", "Core Ultra 9 · RAM 32 GB · SSD 1 TB", "Màn hình độ phân giải cao và dung lượng lưu trữ cho tài liệu đồ họa, ảnh và video."],
  ["Nexa Air 13 SE", "Nexa", 13990000, 8, "air", "Core 3 · RAM 8 GB · SSD 256 GB", "Thiết bị nhỏ gọn cho lớp học, soạn thảo tài liệu và lướt web."]
];

function previewAddress(port) {
  return `http://127.0.0.1:${port}`;
}

async function reportRunningPreview(port) {
  if (port === 0) return false;

  let response;
  try {
    response = await fetch(previewAddress(port), { redirect: "manual", signal: AbortSignal.timeout(1000) });
  } catch {
    return false;
  }
  await response.body?.cancel();
  if (response.status !== 302 || response.headers.get("location") !== storefrontPath) return false;

  console.log(`Bản thử đang chạy. Mở ${previewAddress(port)}${storefrontPath} trong trình duyệt.`);
  return true;
}

async function seed(pool) {
  const db = await pool.getConnection();
  try {
    const [[{ locked }]] = await db.query("SELECT GET_LOCK('white-label-shop:preview-catalog', 10) AS locked");
    if (locked !== 1) throw new Error("Không thể khóa catalog thử nghiệm.");
    try {
      await db.beginTransaction();
      const owner = await User.findByEmail(db, account.email) ?? await User.createUser(db, {
        ...account, passwordHash: await hashPassword(account.password)
      });
      if (!await Shop.find(db, slug)) {
        const shop = await Shop.create(db, owner.id, {
          slug, name: "Nexa", description: "Laptop cho công việc, sáng tạo và chơi game. Tìm cấu hình phù hợp với ngân sách của bạn.",
          logoUrl: null, accent: "#5058ee"
        });
        for (const [name, brand, price, stock, shot, specifications, description] of [...catalog].reverse()) {
          await Product.create(db, shop.id, { name, brand, price, stock, specifications, description, imageUrl: `/assets/laptops/catalog.jpg#${shot}` });
        }
      }
      await db.commit();
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      await db.query("SELECT RELEASE_LOCK('white-label-shop:preview-catalog')");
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
    const server = createApp(pool, { previewShop: slug }).listen(port, "127.0.0.1");
    await once(server, "listening");
    const address = previewAddress(server.address().port);
    console.log(`Cửa hàng thử nghiệm: ${address}${storefrontPath}`);
    console.log(`Quản trị: ${address}/manage  |  ${account.email}  |  ${account.password}`);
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
