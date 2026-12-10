const { existsSync } = require("node:fs");
const path = require("node:path");
const mysql = require("mysql2");

const localConfigPath = path.join(__dirname, "db.local.json");
const localConfig = existsSync(localConfigPath) ? require(localConfigPath) : {};

const db = mysql.createConnection({
  host: process.env.DB_HOST ?? localConfig.host ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? localConfig.port ?? 3306),
  user: process.env.DB_USER ?? localConfig.user ?? "root",
  password: process.env.DB_PASSWORD ?? localConfig.password ?? "",
  database: process.env.DB_NAME ?? localConfig.database ?? "white_label_shop"
});

db.connect(err => {
  if (err) {
    console.error("MySQL connection failed:", err);
  } else {
    console.log("MySQL Connected!");
  }
});

module.exports = db;