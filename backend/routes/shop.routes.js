const { Router } = require("express");
const shops = require("../controllers/shop.controller");
const advisor = require("../controllers/advisor.controller");
const coupons = require("../controllers/coupon.controller");
const uploads = require("../controllers/upload.controller");
const { limiter } = require("../lib/limiter");
const { requireAuth, requireOwner } = require("../middleware/auth");
const products = require("./product.routes");
const orders = require("./order.routes");

const router = Router();
const limitChat = limiter({ max: 30, windowMs: 60_000, message: "Bạn nhắn hơi nhanh. Vui lòng chờ một phút rồi thử lại." });
const limitCoupons = limiter({ max: 20, windowMs: 60_000 });

router.get("/", shops.list);
router.post("/", requireAuth, shops.create);
router.use("/:slug", shops.findShop);
router.get("/:slug", shops.get);
router.patch("/:slug", requireAuth, requireOwner, shops.update);
router.use("/:slug/products", products);
router.use("/:slug/orders", orders);
router.get("/:slug/stats", requireAuth, requireOwner, shops.stats);
router.get("/:slug/advisor", advisor.match);
router.post("/:slug/advisor/chat", limitChat, advisor.chat);
router.post("/:slug/coupons/check", limitCoupons, coupons.check);
router.get("/:slug/coupons", requireAuth, requireOwner, coupons.list);
router.post("/:slug/coupons", requireAuth, requireOwner, coupons.create);
router.patch("/:slug/coupons/:couponId", requireAuth, requireOwner, coupons.setActive);
router.post("/:slug/uploads", requireAuth, requireOwner, uploads.readImage, uploads.upload);

module.exports = router;
