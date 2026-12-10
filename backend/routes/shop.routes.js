const { Router } = require("express");
const shops = require("../controllers/shop.controller");
const { requireAuth, requireOwner } = require("../middleware/auth");
const products = require("./product.routes");
const orders = require("./order.routes");

const router = Router();
router.get("/", shops.list);
router.post("/", requireAuth, shops.create);
router.use("/:slug", shops.findShop);
router.get("/:slug", shops.get);
router.patch("/:slug", requireAuth, requireOwner, shops.update);
router.use("/:slug/products", products);
router.use("/:slug/orders", orders);

module.exports = router;
