const { Router } = require("express");
const Order = require("../models/Order");
const { optionalAuth, requireAuth, requireOwner } = require("../middleware/auth");
const { HttpError, text, email, integer, id } = require("../lib/validation");
const { couponCode } = require("../controllers/coupon.controller");
const { limiter } = require("../lib/limiter");
const { transferDetails } = require("../lib/vietqr");

const router = Router();
const statuses = ["pending", "processing", "shipping", "completed", "cancelled"];
const limitLookups = limiter({ max: 15, windowMs: 60_000 });

function checkoutData(body) {
  const key = text(body.checkout_key, "Mã đặt hàng", { min: 36, max: 36 }).toLowerCase();
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(key)) {
    throw new HttpError(400, "Mã đặt hàng không hợp lệ.");
  }
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 50) {
    throw new HttpError(400, "Giỏ hàng phải có từ 1 đến 50 sản phẩm.");
  }
  const customer = {
    name: text(body.customer_name, "Họ tên", { max: 100 }),
    email: email(body.customer_email),
    phone: text(body.customer_phone, "Số điện thoại", { min: 5, max: 32 }),
    address: text(body.shipping_address, "Địa chỉ giao hàng", { max: 500 })
  };
  const items = body.items.map((item) => ({ productId: id(item?.product_id), quantity: integer(item?.quantity, "Số lượng", 1, 99) }))
    .sort((a, b) => a.productId - b.productId);
  if (new Set(items.map(({ productId }) => productId)).size !== items.length) {
    throw new HttpError(400, "Mỗi sản phẩm chỉ được xuất hiện một lần trong giỏ hàng.");
  }
  const expectedTotal = body.expected_total == null ? null : integer(body.expected_total, "Tổng tiền", 0, Number.MAX_SAFE_INTEGER);
  const paymentMethod = body.payment_method ?? "cod";
  if (!["cod", "bank_transfer"].includes(paymentMethod)) throw new HttpError(400, "Phương thức thanh toán không hợp lệ.");
  return { key, customer, items, expectedTotal, paymentMethod, couponCode: body.coupon_code ? couponCode(body.coupon_code) : null };
}

router.post("/", optionalAuth, async (req, res) => {
  if (req.body?.account_checkout === true && !req.user) throw new HttpError(401, "Phiên đã hết hạn. Hãy đăng nhập lại để lưu đơn vào tài khoản.");
  const data = checkoutData(req.body ?? {});
  if (data.paymentMethod === "bank_transfer" && !req.shop.payment_details) throw new HttpError(409, "Cửa hàng chưa nhận chuyển khoản.");
  const result = await Order.create(req.app.locals.db, req.shop.id, { ...data, userId: req.user?.id });
  res.status(result.created ? 201 : 200).json({ order: result.order });
});

const digits = (phone) => phone.replace(/\D/g, "").replace(/^84/, "0");

/** Order tracking. The account that placed the order can open it directly; guests confirm the phone number. */
router.post("/lookup", limitLookups, optionalAuth, async (req, res) => {
  const order = await Order.find(req.app.locals.db, req.shop.id, id(req.body?.order_id));
  const phone = text(req.body?.phone, "Số điện thoại", { min: 0, max: 32 });
  const owned = order?.user_id != null && order.user_id === req.user?.id;
  if (!order || (!owned && (!digits(phone) || digits(phone) !== digits(order.customer_phone)))) {
    throw new HttpError(404, "Không tìm thấy đơn khớp với mã và số điện thoại này.");
  }
  const { user_id, shop_id, customer_email, ...details } = order;
  const awaitingTransfer = order.payment_method === "bank_transfer" && order.payment_status === "unpaid" && order.status !== "cancelled";
  res.json({ order: details, transfer: awaitingTransfer ? transferDetails(req.shop.payment_details, order) : null });
});

router.get("/", requireAuth, requireOwner, async (req, res) => {
  const page = integer(req.query.page ?? 1, "Trang", 1, 1000000);
  const status = req.query.status;
  if (status && !statuses.includes(status)) throw new HttpError(400, "Trạng thái đơn hàng không hợp lệ.");
  res.json(await Order.list(req.app.locals.db, req.shop.id, page, { status, q: text(req.query.q, "Từ khóa", { min: 0, max: 100 }) }));
});

router.patch("/:orderId", requireAuth, requireOwner, async (req, res) => {
  const status = req.body?.status;
  if (!statuses.includes(status)) {
    throw new HttpError(400, "Trạng thái đơn hàng không hợp lệ.");
  }
  await Order.updateStatus(req.app.locals.db, id(req.params.orderId), status, { shopId: req.shop.id });
  res.status(204).end();
});

router.patch("/:orderId/payment", requireAuth, requireOwner, async (req, res) => {
  const status = req.body?.payment_status;
  if (!["unpaid", "paid", "refunded"].includes(status)) throw new HttpError(400, "Trạng thái thanh toán không hợp lệ.");
  await Order.updatePayment(req.app.locals.db, req.shop.id, id(req.params.orderId), status);
  res.status(204).end();
});

module.exports = router;
