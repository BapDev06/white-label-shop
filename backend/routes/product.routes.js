const { Router } = require("express");
const products = require("../controllers/product.controller");
const reviews = require("../controllers/review.controller");
const { optionalAuth, requireAuth, requireOwner } = require("../middleware/auth");

const router = Router();

router.get("/", optionalAuth, products.list);
router.get("/:productId", optionalAuth, products.get);
router.put("/:productId/favorite", requireAuth, products.saveFavorite);
router.delete("/:productId/favorite", requireAuth, products.removeFavorite);
router.get("/:productId/reviews", optionalAuth, reviews.list);
router.put("/:productId/review", requireAuth, reviews.save);
router.post("/", requireAuth, requireOwner, products.create);
router.put("/:productId", requireAuth, requireOwner, products.update);
router.delete("/:productId", requireAuth, requireOwner, products.deactivate);
router.post("/:productId/restore", requireAuth, requireOwner, products.restore);

module.exports = router;
