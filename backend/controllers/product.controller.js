const Product = require("../models/Product");
const { HttpError, text, integer, id, imageUrl } = require("../lib/validation");

function productData(body) {
  return {
    name: text(body.name, "Tên sản phẩm", { max: 150 }),
    brand: text(body.brand, "Thương hiệu", { max: 75 }),
    price: integer(body.price, "Giá", 1, 999999999),
    stock: integer(body.stock, "Tồn kho", 0, 1000000),
    description: text(body.description, "Mô tả", { min: 0, max: 2000 }),
    specifications: text(body.specifications, "Thông số", { min: 0, max: 2000 }),
    imageUrl: imageUrl(body.image_url)
  };
}

async function list(req, res) {
  const includeInactive = req.query.include === "inactive";
  if (includeInactive && req.user?.id !== req.shop.owner_id) throw new HttpError(403, "Bạn không có quyền xem sản phẩm đã ẩn.");
  const db = req.app.locals.db;
  const filters = {
    q: text(req.query.q, "Từ khóa", { min: 0, max: 100 }),
    brand: text(req.query.brand, "Thương hiệu", { min: 0, max: 75 }),
    sort: text(req.query.sort, "Cách sắp xếp", { min: 0, max: 20 }),
    minPrice: req.query.min_price == null ? null : integer(req.query.min_price, "Giá thấp nhất", 1, 999999999),
    maxPrice: req.query.max_price == null ? null : integer(req.query.max_price, "Giá cao nhất", 1, 999999999),
    page: integer(req.query.page ?? 1, "Trang", 1, 1000000),
    includeInactive
  };
  if (filters.minPrice != null && filters.maxPrice != null && filters.minPrice > filters.maxPrice) {
    throw new HttpError(400, "Giá thấp nhất phải nhỏ hơn hoặc bằng giá cao nhất.");
  }
  const [products, brands] = await Promise.all([Product.list(db, req.shop.id, filters), Product.brands(db, req.shop.id)]);
  res.json({ ...products, brands });
}

async function get(req, res) {
  const product = await Product.find(req.app.locals.db, req.shop.id, id(req.params.productId));
  if (!product) throw new HttpError(404, "Không tìm thấy sản phẩm.");
  res.json({ product });
}

async function create(req, res) {
  const product = await Product.create(req.app.locals.db, req.shop.id, productData(req.body ?? {}));
  res.status(201).json({ product });
}

async function update(req, res) {
  const db = req.app.locals.db;
  const productId = id(req.params.productId);
  const body = req.body ?? {};
  const data = { ...productData(body), version: id(body.version) };
  if (!await Product.update(db, req.shop.id, productId, data)) {
    if (!await Product.find(db, req.shop.id, productId)) throw new HttpError(404, "Không tìm thấy sản phẩm.");
    throw new HttpError(409, "Sản phẩm hoặc tồn kho vừa thay đổi. Hãy tải lại trước khi lưu.");
  }
  res.json({ product: await Product.find(db, req.shop.id, productId, true) });
}

async function deactivate(req, res) {
  if (!await Product.deactivate(req.app.locals.db, req.shop.id, id(req.params.productId))) {
    throw new HttpError(404, "Không tìm thấy sản phẩm.");
  }
  res.status(204).end();
}

module.exports = { list, get, create, update, deactivate };
