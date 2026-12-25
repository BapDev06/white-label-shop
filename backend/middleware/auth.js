const User = require("../models/User");
const { HttpError } = require("../lib/validation");
const { limiter } = require("../lib/limiter");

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

async function loadUser(req) {
  const token = sessionToken(req);
  if (token) req.user = await User.findBySession(req.app.locals.db, token);
}

async function optionalAuth(req, res, next) {
  await loadUser(req);
  next();
}

async function requireAuth(req, res, next) {
  await loadUser(req);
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

const limitAuthAttempts = limiter({ max: 20, windowMs: 60_000 });

module.exports = { sessionCookieName, cookieOptions, sessionToken, optionalAuth, requireAuth, requireOwner, sameOriginMutations, limitAuthAttempts };
