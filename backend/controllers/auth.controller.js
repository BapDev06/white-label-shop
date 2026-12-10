const User = require("../models/User");
const { PASSWORD_SCHEME, hashPassword, comparePassword } = require("../lib/password");
const { HttpError, email, text } = require("../lib/validation");
const { sessionCookieName, cookieOptions, sessionToken } = require("../middleware/auth");

async function register(req, res) {
  const body = req.body ?? {};
  const name = text(body.name, "Họ tên", { max: 100 });
  const address = email(body.email);
  if (typeof body.password !== "string" || body.password.length < 8 || body.password.length > 128 || !body.password.trim()) {
    throw new HttpError(400, "Mật khẩu phải có từ 8 đến 128 ký tự.");
  }
  const passwordHash = await hashPassword(body.password);
  try {
    await User.createUser(req.app.locals.db, { name, email: address, passwordHash });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "Email đã được đăng ký.");
    throw error;
  }
  if (!req.baseUrl) return res.redirect(303, "/login");
  res.status(201).json({ success: true });
}

const dummyHash = hashPassword("unused-login-fallback");

async function login(req, res) {
  const body = req.body ?? {};
  const address = text(body.email, "Email", { max: 100 }).toLowerCase();
  if (typeof body.password !== "string" || body.password.length > 510) {
    throw new HttpError(400, "Mật khẩu không hợp lệ.");
  }

  const db = req.app.locals.db;
  const user = await User.findByEmail(db, address);
  const hasPassword = user?.password_scheme === PASSWORD_SCHEME && typeof user.password === "string";
  const matches = await comparePassword(body.password, hasPassword ? user.password : await dummyHash);
  if (!hasPassword || !matches) throw new HttpError(401, "Email hoặc mật khẩu không đúng.");

  const previous = sessionToken(req);
  if (previous) await User.deleteSession(db, previous);
  const token = await User.createSession(db, user.id);
  res.cookie(sessionCookieName(req), token, { ...cookieOptions, maxAge: User.SESSION_MS });
  res.json({ success: true, user: { id: user.id, name: user.name, email: user.email } });
}

async function logout(req, res) {
  const token = sessionToken(req);
  if (token) await User.deleteSession(req.app.locals.db, token);
  res.clearCookie(sessionCookieName(req), cookieOptions).status(204).end();
}

function currentUser(req, res) {
  res.json({ user: req.user });
}

module.exports = { register, login, logout, currentUser };
