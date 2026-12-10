const express = require("express");
const path = require("node:path");
const { createPool } = require("./config/db");
const auth = require("./controllers/auth.controller");
const shops = require("./controllers/shop.controller");
const { limitAuthAttempts, requireAuth, sameOriginMutations } = require("./middleware/auth");
const authRoutes = require("./routes/auth.routes");
const shopRoutes = require("./routes/shop.routes");
const { HttpError } = require("./lib/validation");

const frontend = path.join(__dirname, "../frontend");

function createApp(db, { previewShop } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.locals.db = db;
  if (previewShop) app.locals.sessionCookieName = "shop_preview_session";
  app.use(express.json({ limit: "64kb" }));
  app.use(express.urlencoded({ extended: false, limit: "16kb" }));
  app.use(sameOriginMutations);

  for (const directory of ["css", "assets", "js"]) {
    app.use(`/${directory}`, express.static(path.join(frontend, directory)));
  }

  function page(file) {
    return (req, res) => res.sendFile(path.join(frontend, "html", `${file}.html`));
  }

  app.get("/", previewShop ? (req, res) => res.redirect(`/shop/${encodeURIComponent(previewShop)}?preview=1`) : page("welcome"));
  app.get("/login", page("login"));
  app.get("/register", page("register"));
  app.get(["/home", "/shop/:slug"], page("index"));
  app.get("/manage", page("manage"));
  app.post("/register", limitAuthAttempts, auth.register);

  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use("/api", authRoutes);
  app.get("/api/manage/shops", requireAuth, shops.listOwned);
  app.use("/api/shops", shopRoutes);
  app.use("/api", (req, res) => res.status(404).json({ message: "Không tìm thấy API." }));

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
    await db.query("SELECT 1 FROM user_sessions, shops, products, orders, order_items LIMIT 0");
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
