const express = require("express");
const path = require("node:path");
const { createPool } = require("./config/db");
const shops = require("./controllers/shop.controller");
const { uploadDirectory } = require("./controllers/upload.controller");
const { assistantFromEnv } = require("./lib/assistant");
const { banks } = require("./lib/vietqr");
const { requireAuth, sameOriginMutations } = require("./middleware/auth");
const authRoutes = require("./routes/auth.routes");
const customerRoutes = require("./routes/customer.routes");
const shopRoutes = require("./routes/shop.routes");
const { HttpError } = require("./lib/validation");

const client = path.join(__dirname, "../client/dist");

function createApp(db, { preview = false, assistant = assistantFromEnv() } = {}) {
  const app = express();
  app.disable("x-powered-by");
  Object.assign(app.locals, { db, assistant });
  if (preview) app.locals.sessionCookieName = "shop_preview_session";
  app.use((req, res, next) => {
    res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "X-Frame-Options": "SAMEORIGIN" });
    next();
  });
  app.use(express.json({ limit: "64kb" }));
  app.use(sameOriginMutations);

  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.get("/api/config", (req, res) => res.json({ preview, ai_advisor: Boolean(assistant), banks }));
  app.use("/api", authRoutes);
  app.use("/api/account", customerRoutes);
  app.get("/api/manage/shops", requireAuth, shops.listOwned);
  app.use("/api/shops", shopRoutes);
  app.use("/api", (req, res) => res.status(404).json({ message: "Không tìm thấy API." }));

  app.use("/uploads", express.static(uploadDirectory, { index: false, immutable: true, maxAge: "1y" }));
  app.use("/uploads", (req, res) => res.sendStatus(404));
  // Vite puts a content hash in every file name under /static, so browsers can keep those files.
  app.use("/static", express.static(path.join(client, "static"), { index: false, immutable: true, maxAge: "1y" }));
  app.use(express.static(client, { index: false }));
  app.get("/{*path}", (req, res, next) => {
    if (path.extname(req.path)) return res.sendStatus(404);
    res.sendFile(path.join(client, "index.html"), (error) => {
      if (!error || res.headersSent) return;
      if (error.code !== "ENOENT") return next(error);
      res.status(503).type("text").send("Chưa có bản build giao diện. Chạy: npm run build");
    });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof HttpError) return res.status(error.status).json({ success: false, message: error.message });
    if (error.status === 400 || error.status === 413) {
      return res.status(error.status).json({ success: false, message: "Dữ liệu yêu cầu không hợp lệ hoặc quá lớn." });
    }
    if (["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(error.code)) {
      return res.status(503).json({ success: false, message: "Dữ liệu đang được xử lý. Vui lòng thử lại." });
    }
    console.error(`${req.method} ${req.path}`, error.code ?? error.name);
    res.status(500).json({ success: false, message: "Có lỗi máy chủ. Vui lòng thử lại." });
  });

  return app;
}

async function main() {
  const db = createPool();
  try {
    await db.query("SELECT password_scheme FROM users LIMIT 0");
    await db.query("SELECT orders.payment_status, shops.payment_details, products.cpu FROM user_sessions, shops, products, orders, order_items, customer_favorites, reviews, coupons LIMIT 0");
    const [[legacy]] = await db.query("SELECT id FROM users WHERE password_scheme = 'legacy' LIMIT 1");
    if (legacy) throw new Error("Vẫn còn tài khoản cần chuyển đổi mật khẩu.");

    const port = Number(process.env.PORT ?? 3000);
    const host = process.env.HOST ?? "127.0.0.1";
    const server = createApp(db).listen(port, host, (error) => {
      if (error) {
        console.error("Không thể khởi động Express:", error.code ?? error.message);
        db.end().finally(() => { process.exitCode = 1; });
      } else {
        console.log(`White Label Shop đang chạy tại http://${host}:${server.address().port}`);
      }
    });
  } catch (error) {
    await db.end();
    console.error("Không thể mở database. Kiểm tra cấu hình MySQL và chạy npm run migrate.", error.code ?? error.message);
    process.exitCode = 1;
  }
}

if (require.main === module) main();

module.exports = { createApp };
