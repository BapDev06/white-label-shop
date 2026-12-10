const { createHash, randomBytes } = require("node:crypto");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { createPool } = require("../backend/config/db");
const { PASSWORD_SCHEME, hashPassword } = require("../backend/lib/password");

const files = ["users", "user_sessions", "shops", "products", "orders", "order_items"];

async function migrate(pool) {
  const db = await pool.getConnection();
  let lockName;
  let locked = false;

  try {
    const [[{ schemaName }]] = await db.query("SELECT DATABASE() AS schemaName");
    lockName = createHash("sha256").update(`white-label-shop:${schemaName}`).digest("hex");
    const [[{ acquired }]] = await db.execute("SELECT GET_LOCK(?, 10) AS acquired", [lockName]);
    locked = acquired === 1;
    if (!locked) throw new Error("Không thể khóa database để chạy migration.");

    for (const name of files) {
      const schema = await readFile(path.join(__dirname, `${name}.sql`), "utf8");
      await db.query(schema);
    }

    const [columns] = await db.query("SHOW COLUMNS FROM users LIKE 'password_scheme'");
    if (!columns.length) {
      await db.query("ALTER TABLE users ADD password_scheme ENUM('legacy', 'bcrypt-sha256') NOT NULL DEFAULT 'legacy'");
    }

    let migrated = 0;
    while (true) {
      const [users] = await db.query("SELECT id, password FROM users WHERE password_scheme = 'legacy' ORDER BY id LIMIT 25");
      if (!users.length) return migrated;

      for (const user of users) {
        const password = user.password ?? randomBytes(32).toString("hex");
        const hash = await hashPassword(password);
        await db.execute("UPDATE users SET password = ?, password_scheme = ? WHERE id = ? AND password_scheme = 'legacy'", [hash, PASSWORD_SCHEME, user.id]);
        migrated += 1;
      }
    }
  } finally {
    try {
      if (locked) await db.execute("SELECT RELEASE_LOCK(?)", [lockName]);
    } finally {
      db.release();
    }
  }
}

async function main() {
  const pool = createPool();
  try {
    const count = await migrate(pool);
    console.log(`Migration hoàn tất. Đã chuyển đổi mật khẩu của ${count} tài khoản cũ.`);
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error("Migration thất bại:", error.code ?? error.message);
    process.exitCode = 1;
  });
}

module.exports = { migrate };
