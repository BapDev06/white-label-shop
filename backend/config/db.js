const { existsSync } = require("node:fs");
const path = require("node:path");
const mysql = require("mysql2/promise");

const localConfigPath = path.join(__dirname, "db.local.json");
const localConfig = existsSync(localConfigPath) ? require(localConfigPath) : {};

function getDatabaseOptions(env = process.env) {
  return {
    host: env.DB_HOST ?? localConfig.host ?? "127.0.0.1",
    port: Number(env.DB_PORT ?? localConfig.port ?? 3306),
    user: env.DB_USER ?? localConfig.user ?? "root",
    password: env.DB_PASSWORD ?? localConfig.password ?? "",
    database: env.DB_NAME ?? localConfig.database ?? "white_label_shop",
    charset: "utf8mb4",
    timezone: "Z"
  };
}

function createPool(options = getDatabaseOptions()) {
  const pool = mysql.createPool({ ...options, connectionLimit: 10, decimalNumbers: true });
  // DATETIME values are read as UTC, so every connection must also write them in UTC.
  pool.on("connection", (connection) => connection.query("SET time_zone = '+00:00'"));
  return pool;
}

module.exports = { createPool, getDatabaseOptions };
