const { Router } = require("express");
const Order = require("../models/Order");
const { requireAuth, requireOwner } = require("../middleware/auth");
const { HttpError, text, email, integer, id } = require("../lib/validation");

const router = Router();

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
  const expectedTotal = body.expected_total == null ? null : integer(body.expected_total, "Tổng tiền", 1, Number.MAX_SAFE_INTEGER);
  return { key, customer, items, expectedTotal };
}

router.post("/", async (req, res) => {
  const result = await Order.create(req.app.locals.db, req.shop.id, checkoutData(req.body ?? {}));
  res.status(result.created ? 201 : 200).json({ order: result.order });
});

router.get("/", requireAuth, requireOwner, async (req, res) => {
  const page = integer(req.query.page ?? 1, "Trang", 1, 1000000);
  res.json(await Order.list(req.app.locals.db, req.shop.id, page));
});

router.patch("/:orderId", requireAuth, requireOwner, async (req, res) => {
  const status = req.body?.status;
  if (!["pending", "processing", "shipping", "completed", "cancelled"].includes(status)) {
    throw new HttpError(400, "Trạng thái đơn hàng không hợp lệ.");
  }
  await Order.updateStatus(req.app.locals.db, req.shop.id, id(req.params.orderId), status);
  res.status(204).end();
});

module.exports = router;
