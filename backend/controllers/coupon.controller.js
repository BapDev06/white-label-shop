const Coupon = require("../models/Coupon");
const { HttpError, text, integer, optionalInteger, id } = require("../lib/validation");

const MAX_AMOUNT = 999999999;

function couponCode(value) {
  const code = text(value, "Mã giảm giá", { min: 3, max: 24 }).toUpperCase();
  if (!/^[A-Z0-9_-]+$/.test(code)) throw new HttpError(400, "Mã giảm giá chỉ dùng chữ không dấu, số, gạch ngang và gạch dưới.");
  return code;
}

function couponData(body) {
  if (!["percent", "fixed"].includes(body.kind)) throw new HttpError(400, "Loại giảm giá không hợp lệ.");
  const percent = body.kind === "percent";
  let expiresAt = null;
  if (body.expires_on) {
    // The code stays valid through the chosen day, in Vietnam time.
    expiresAt = new Date(`${text(body.expires_on, "Ngày hết hạn", { min: 10, max: 10 })}T23:59:59+07:00`);
    if (Number.isNaN(expiresAt.getTime())) throw new HttpError(400, "Ngày hết hạn không hợp lệ.");
    if (expiresAt <= new Date()) throw new HttpError(400, "Ngày hết hạn phải từ hôm nay trở đi.");
  }
  return {
    code: couponCode(body.code),
    kind: body.kind,
    value: integer(body.value, percent ? "Phần trăm giảm" : "Số tiền giảm", 1, percent ? 100 : MAX_AMOUNT),
    minOrder: optionalInteger(body.min_order, "Đơn tối thiểu", 0, MAX_AMOUNT) ?? 0,
    maxDiscount: percent ? optionalInteger(body.max_discount, "Giảm tối đa", 1, MAX_AMOUNT) : null,
    usageLimit: optionalInteger(body.usage_limit, "Số lượt dùng", 1, 1000000),
    expiresAt
  };
}

async function check(req, res) {
  const code = couponCode(req.body?.code);
  const subtotal = integer(req.body?.subtotal, "Tạm tính", 1, Number.MAX_SAFE_INTEGER);
  const coupon = await Coupon.find(req.app.locals.db, req.shop.id, code);
  res.json({ code, discount: Coupon.discountFor(coupon, subtotal) });
}

async function list(req, res) {
  res.json({ coupons: await Coupon.list(req.app.locals.db, req.shop.id) });
}

async function create(req, res) {
  try {
    res.status(201).json({ coupon: await Coupon.create(req.app.locals.db, req.shop.id, couponData(req.body ?? {})) });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "Mã giảm giá này đã tồn tại.");
    throw error;
  }
}

async function setActive(req, res) {
  if (typeof req.body?.active !== "boolean") throw new HttpError(400, "Trạng thái mã giảm giá không hợp lệ.");
  if (!await Coupon.setActive(req.app.locals.db, req.shop.id, id(req.params.couponId), req.body.active)) throw new HttpError(404, "Không tìm thấy mã giảm giá.");
  res.status(204).end();
}

module.exports = { couponCode, check, list, create, setActive };
