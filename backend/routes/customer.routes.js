const { Router } = require("express");
const { requireAuth } = require("../middleware/auth");
const { integer, id } = require("../lib/validation");
const Order = require("../models/Order");
const Favorite = require("../models/Favorite");

const router = Router();
router.use(requireAuth);

router.get("/orders", async (req, res) => {
  const page = integer(req.query.page ?? 1, "Trang", 1, 1000000);
  res.json(await Order.listForUser(req.app.locals.db, req.user.id, page));
});

router.post("/orders/:orderId/cancel", async (req, res) => {
  await Order.updateStatus(req.app.locals.db, id(req.params.orderId), "cancelled", { userId: req.user.id });
  res.status(204).end();
});

router.get("/favorites", async (req, res) => {
  const page = integer(req.query.page ?? 1, "Trang", 1, 1000000);
  res.json(await Favorite.list(req.app.locals.db, req.user.id, page));
});

module.exports = router;
