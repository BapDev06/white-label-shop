const { HttpError } = require("./validation");

/** Fixed-window limiter kept in memory, which is enough for a single server process. */
function limiter({ max, windowMs, message = "Quá nhiều yêu cầu. Vui lòng thử lại sau.", key = (req) => req.ip }) {
  let windowStart = Date.now();
  const hits = new Map();

  return function limit(req, res, next) {
    const now = Date.now();
    if (now - windowStart >= windowMs) {
      hits.clear();
      windowStart = now;
    }
    const id = key(req);
    const count = (hits.get(id) ?? 0) + 1;
    hits.set(id, count);
    if (count > max) {
      res.set("Retry-After", String(Math.ceil((windowStart + windowMs - now) / 1000)));
      throw new HttpError(429, message);
    }
    next();
  };
}

module.exports = { limiter };
