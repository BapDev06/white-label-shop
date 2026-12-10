const { Router } = require("express");
const products = require("../controllers/product.controller");
const { requireAuth, requireOwner } = require("../middleware/auth");

const router = Router();

function protectInactiveList(req, res, next) {
  if (req.query.include === "inactive") return requireAuth(req, res, next);
  next();
}

router.get("/", protectInactiveList, products.list);
router.get("/:productId", products.get);
router.post("/", requireAuth, requireOwner, products.create);
router.put("/:productId", requireAuth, requireOwner, products.update);
router.delete("/:productId", requireAuth, requireOwner, products.deactivate);

module.exports = router;
