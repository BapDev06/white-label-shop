const Product = require("../models/Product");
const Review = require("../models/Review");
const { HttpError, integer, id, text } = require("../lib/validation");

async function findProduct(req) {
  const product = await Product.find(req.app.locals.db, req.shop.id, id(req.params.productId));
  if (!product) throw new HttpError(404, "Không tìm thấy sản phẩm.");
  return product;
}

async function list(req, res) {
  const db = req.app.locals.db;
  const page = integer(req.query.page ?? 1, "Trang", 1, 1000000);
  const product = await findProduct(req);
  const [data, mine, canReview] = await Promise.all([
    Review.list(db, req.shop.id, product.id, page),
    req.user ? Review.findOwn(db, req.user.id, product.id) : null,
    req.user ? Review.hasPurchased(db, req.user.id, req.shop.id, product.id) : false
  ]);
  res.json({ ...data, mine, can_review: canReview });
}

async function save(req, res) {
  const db = req.app.locals.db;
  const product = await findProduct(req);
  const rating = integer(req.body?.rating, "Số sao", 1, 5);
  const comment = text(req.body?.comment, "Nhận xét", { min: 0, max: 1000 });
  if (!await Review.hasPurchased(db, req.user.id, req.shop.id, product.id)) {
    throw new HttpError(403, "Chỉ khách đã nhận hàng mới có thể đánh giá sản phẩm này.");
  }
  await Review.save(db, { shopId: req.shop.id, productId: product.id, userId: req.user.id, rating, comment });
  res.status(204).end();
}

module.exports = { list, save };
