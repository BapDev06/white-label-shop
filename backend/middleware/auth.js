const User = require("../models/User");
const { HttpError } = require("../lib/validation");

const cookieOptions = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" };

function sessionCookieName(req) {
  return req.app.locals.sessionCookieName ?? "shop_session";
}

function sessionToken(req) {
  const prefix = `${sessionCookieName(req)}=`;
  const cookie = (req.headers.cookie ?? "").split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
  const token = cookie?.slice(prefix.length);
  return /^[a-f0-9]{64}$/.test(token ?? "") ? token : undefined;
}

async function requireAuth(req, res, next) {
  const token = sessionToken(req);
  if (token) req.user = await User.findBySession(req.app.locals.db, token);
  if (!req.user) throw new HttpError(401, "Vui lòng đăng nhập.");
  next();
}

function requireOwner(req, res, next) {
  if (req.shop.owner_id !== req.user.id) throw new HttpError(403, "Bạn không có quyền quản lý cửa hàng này.");
  next();
}

function sameOriginMutations(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

  const origin = req.get("origin");
  const allowed = [`http://${req.get("host")}`, `https://${req.get("host")}`];
  const fetchSite = req.get("sec-fetch-site");
  if ((origin && !allowed.includes(origin)) || ["cross-site", "same-site"].includes(fetchSite)) {
    throw new HttpError(403, "Yêu cầu phải đến từ cùng địa chỉ với ứng dụng.");
  }
  next();
}

let windowStart = Date.now();
const attempts = new Map();

function limitAuthAttempts(req, res, next) {
  const now = Date.now();
  if (now - windowStart >= 60_000) {
    attempts.clear();
    windowStart = now;
  }
  const count = (attempts.get(req.ip) ?? 0) + 1;
  attempts.set(req.ip, count);
  if (count > 20) {
    res.set("Retry-After", String(Math.ceil((windowStart + 60_000 - now) / 1000)));
    throw new HttpError(429, "Quá nhiều yêu cầu. Vui lòng thử lại sau.");
  }
  next();
}

module.exports = { sessionCookieName, cookieOptions, sessionToken, requireAuth, requireOwner, sameOriginMutations, limitAuthAttempts };
