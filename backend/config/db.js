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
  return mysql.createPool({ ...options, connectionLimit: 10 });
}

module.exports = { createPool, getDatabaseOptions };
