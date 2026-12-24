const { createHash, randomBytes } = require("node:crypto");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { createPool } = require("../backend/config/db");
const { PASSWORD_SCHEME, hashPassword } = require("../backend/lib/password");
const { parseSpecifications } = require("../backend/lib/specs");

const files = ["users", "user_sessions", "shops", "products", "orders", "order_items", "customer_favorites", "reviews", "coupons"];

// Columns introduced after the first release. CREATE TABLE IF NOT EXISTS leaves older tables untouched.
const productColumns = {
  compare_at_price: "INT UNSIGNED NULL",
  cpu: "VARCHAR(80) NOT NULL DEFAULT ''",
  gpu: "VARCHAR(80) NOT NULL DEFAULT ''",
  ram_gb: "SMALLINT UNSIGNED NULL",
  storage_gb: "INT UNSIGNED NULL",
  screen_inch: "DECIMAL(3,1) NULL",
  refresh_hz: "SMALLINT UNSIGNED NULL",
  weight_kg: "DECIMAL(4,2) NULL",
  battery_wh: "SMALLINT UNSIGNED NULL",
  images: "JSON NULL"
};
const orderColumns = {
  discount: "BIGINT UNSIGNED NOT NULL DEFAULT 0",
  coupon_code: "VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NULL",
  payment_method: "ENUM('cod', 'bank_transfer') NOT NULL DEFAULT 'cod'",
  payment_status: "ENUM('unpaid', 'paid', 'refunded') NOT NULL DEFAULT 'unpaid'"
};

async function addColumns(db, table, columns) {
  const [rows] = await db.query(`SHOW COLUMNS FROM ${table}`);
  const existing = new Set(rows.map(({ Field }) => Field));
  const missing = Object.keys(columns).filter((name) => !existing.has(name));
  if (missing.length) await db.query(`ALTER TABLE ${table} ${missing.map((name) => `ADD ${name} ${columns[name]}`).join(", ")}`);
  return missing;
}

async function backfillSpecifications(db) {
  const [products] = await db.query("SELECT id, specifications, description FROM products");
  for (const product of products) {
    const { cpu, gpu, ram_gb, storage_gb, screen_inch, refresh_hz } = parseSpecifications(`${product.specifications} · ${product.description}`);
    await db.execute("UPDATE products SET cpu = ?, gpu = ?, ram_gb = ?, storage_gb = ?, screen_inch = ?, refresh_hz = ? WHERE id = ?", [cpu, gpu, ram_gb, storage_gb, screen_inch, refresh_hz, product.id]);
  }
}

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

    await addColumns(db, "users", { password_scheme: "ENUM('legacy', 'bcrypt-sha256') NOT NULL DEFAULT 'legacy'" });
    await addColumns(db, "shops", { public_details: "JSON NULL", payment_details: "JSON NULL" });
    if ((await addColumns(db, "products", productColumns)).includes("cpu")) await backfillSpecifications(db);
    await addColumns(db, "orders", orderColumns);

    const [orderOwner] = await db.query("SHOW COLUMNS FROM orders LIKE 'user_id'");
    if (!orderOwner.length) {
      await db.query(`
        ALTER TABLE orders ADD user_id INT NULL,
          ADD KEY orders_user_id (user_id, id),
          ADD CONSTRAINT orders_customer_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      `);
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
