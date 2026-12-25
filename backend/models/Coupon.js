const { HttpError } = require("../lib/validation");

const fields = "id, code, kind, value, min_order, max_discount, usage_limit, used_count, expires_at, active";
const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

function discountFor(coupon, subtotal, now = new Date()) {
  if (!coupon?.active) throw new HttpError(409, "Mã giảm giá không tồn tại hoặc đã ngừng áp dụng.");
  if (coupon.expires_at && new Date(coupon.expires_at) <= now) throw new HttpError(409, "Mã giảm giá đã hết hạn.");
  if (coupon.usage_limit != null && coupon.used_count >= coupon.usage_limit) throw new HttpError(409, "Mã giảm giá đã hết lượt sử dụng.");
  if (subtotal < coupon.min_order) throw new HttpError(409, `Mã giảm giá áp dụng cho đơn từ ${currency.format(coupon.min_order)}.`);
  if (coupon.kind === "fixed") return Math.min(coupon.value, subtotal);
  return Math.min(Math.floor(subtotal * coupon.value / 100), coupon.max_discount ?? Infinity);
}

async function find(db, shopId, code, { lock = false } = {}) {
  const [[coupon]] = await db.execute(`SELECT ${fields} FROM coupons WHERE shop_id = ? AND code = ?${lock ? " FOR UPDATE" : ""}`, [shopId, code]);
  return coupon;
}

async function list(db, shopId) {
  const [coupons] = await db.execute(`SELECT ${fields} FROM coupons WHERE shop_id = ? ORDER BY active DESC, id DESC`, [shopId]);
  return coupons;
}

async function create(db, shopId, { code, kind, value, minOrder, maxDiscount, usageLimit, expiresAt }) {
  await db.execute(
    "INSERT INTO coupons (shop_id, code, kind, value, min_order, max_discount, usage_limit, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [shopId, code, kind, value, minOrder, maxDiscount, usageLimit, expiresAt]
  );
  return find(db, shopId, code);
}

async function setActive(db, shopId, couponId, active) {
  // mysql2 reports matched rows by default, so repeating the same request still succeeds.
  const [result] = await db.execute("UPDATE coupons SET active = ? WHERE shop_id = ? AND id = ?", [active, shopId, couponId]);
  return result.affectedRows > 0;
}

async function use(db, couponId) {
  await db.execute("UPDATE coupons SET used_count = used_count + 1 WHERE id = ?", [couponId]);
}

async function release(db, shopId, code) {
  await db.execute("UPDATE coupons SET used_count = used_count - 1 WHERE shop_id = ? AND code = ? AND used_count > 0", [shopId, code]);
}

module.exports = { discountFor, find, list, create, setActive, use, release };
