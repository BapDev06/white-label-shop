const { createHash, randomBytes } = require("node:crypto");
const { PASSWORD_SCHEME } = require("../lib/password");

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

function tokenHash(token) {
  return createHash("sha256").update(token).digest("hex");
}

async function createUser(db, { name, email, passwordHash }) {
  const [result] = await db.execute("INSERT INTO users (name, email, password, password_scheme) VALUES (?, ?, ?, ?)", [name, email, passwordHash, PASSWORD_SCHEME]);
  return { id: result.insertId, name, email };
}

async function findByEmail(db, email) {
  const [[user]] = await db.execute("SELECT id, name, email, password, password_scheme FROM users WHERE email = ? LIMIT 1", [email]);
  return user;
}

async function createSession(db, userId) {
  const token = randomBytes(32).toString("hex");
  await db.execute("DELETE FROM user_sessions WHERE expires_at <= UTC_TIMESTAMP()");
  await db.execute("INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)", [tokenHash(token), userId, new Date(Date.now() + SESSION_MS)]);
  return token;
}

async function findBySession(db, token) {
  const [[user]] = await db.execute(`
    SELECT users.id, users.name, users.email
    FROM user_sessions JOIN users ON users.id = user_sessions.user_id
    WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP()
  `, [tokenHash(token)]);
  return user;
}

async function deleteSession(db, token) {
  await db.execute("DELETE FROM user_sessions WHERE token_hash = ?", [tokenHash(token)]);
}

module.exports = { SESSION_MS, createUser, findByEmail, createSession, findBySession, deleteSession };
