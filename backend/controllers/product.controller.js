const Product = require("../models/Product");
const Favorite = require("../models/Favorite");
const { HttpError, text, integer, optionalInteger, optionalDecimal, id, imageUrl } = require("../lib/validation");
const { parseSpecifications } = require("../lib/specs");
const { purposeScores } = require("../lib/advisor");

const MAX_PRICE = 999999999;

function gallery(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 8) throw new HttpError(400, "Mỗi sản phẩm có tối đa 8 ảnh bổ sung.");
  return value.map(imageUrl).filter(Boolean);
}

function productData(body) {
  const price = integer(body.price, "Giá bán", 1, MAX_PRICE);
  const compareAtPrice = optionalInteger(body.compare_at_price, "Giá gốc", 1, MAX_PRICE);
  if (compareAtPrice != null && compareAtPrice <= price) throw new HttpError(400, "Giá gốc phải cao hơn giá bán.");
  const specifications = text(body.specifications, "Thông số", { min: 0, max: 2000 });
  // Fields the caller leaves out are read from the free-text specifications.
  const specs = { ...parseSpecifications(specifications), ...Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined)) };
  return {
    name: text(body.name, "Tên sản phẩm", { max: 150 }),
    brand: text(body.brand, "Thương hiệu", { max: 75 }),
    price,
    compareAtPrice,
    stock: integer(body.stock, "Tồn kho", 0, 1000000),
    description: text(body.description, "Mô tả", { min: 0, max: 2000 }),
    specifications,
    cpu: text(specs.cpu, "Vi xử lý", { min: 0, max: 80 }),
    gpu: text(specs.gpu, "Card đồ họa", { min: 0, max: 80 }),
    ramGb: optionalInteger(specs.ram_gb, "RAM", 1, 1024),
    storageGb: optionalInteger(specs.storage_gb, "Ổ cứng", 1, 65536),
    screenInch: optionalDecimal(specs.screen_inch, "Kích thước màn hình", 7, 25),
    refreshHz: optionalInteger(specs.refresh_hz, "Tần số quét", 30, 1000),
    weightKg: optionalDecimal(specs.weight_kg, "Trọng lượng", 0.3, 15),
    batteryWh: optionalInteger(specs.battery_wh, "Pin", 1, 300),
    imageUrl: imageUrl(body.image_url),
    images: gallery(body.images)
  };
}

function idList(value) {
  if (value == null) return null;
  const ids = String(value).split(",").map(id);
  if (ids.length > 50) throw new HttpError(400, "Chỉ tải tối đa 50 sản phẩm mỗi lần.");
  return ids;
}

async function list(req, res) {
  const includeInactive = req.query.include === "inactive";
  if (includeInactive && !req.user) throw new HttpError(401, "Vui lòng đăng nhập.");
  if (includeInactive && req.user?.id !== req.shop.owner_id) throw new HttpError(403, "Bạn không có quyền xem sản phẩm đã ẩn.");
  const db = req.app.locals.db;
  const filters = {
    q: text(req.query.q, "Từ khóa", { min: 0, max: 100 }),
    ids: idList(req.query.ids),
    brands: [].concat(req.query.brand ?? []).slice(0, 20).map((brand) => text(brand, "Thương hiệu", { min: 0, max: 75 })).filter(Boolean),
    sort: text(req.query.sort, "Cách sắp xếp", { min: 0, max: 20 }),
    minPrice: req.query.min_price == null ? null : integer(req.query.min_price, "Giá thấp nhất", 1, MAX_PRICE),
    maxPrice: req.query.max_price == null ? null : integer(req.query.max_price, "Giá cao nhất", 1, MAX_PRICE),
    minRam: optionalInteger(req.query.ram, "RAM", 1, 1024),
    minStorage: optionalInteger(req.query.storage, "Ổ cứng", 1, 65536),
    gpu: text(req.query.gpu, "Card đồ họa", { min: 0, max: 20 }),
    screen: text(req.query.screen, "Màn hình", { min: 0, max: 20 }),
    onSale: req.query.sale === "1",
    inStock: req.query.in_stock === "1",
    limit: req.query.ids ? 50 : 24,
    page: integer(req.query.page ?? 1, "Trang", 1, 1000000),
    includeInactive,
    viewer: req.user?.id
  };
  if (filters.minPrice != null && filters.maxPrice != null && filters.minPrice > filters.maxPrice) {
    throw new HttpError(400, "Giá thấp nhất phải nhỏ hơn hoặc bằng giá cao nhất.");
  }
  const [products, brands] = await Promise.all([Product.list(db, req.shop.id, filters), Product.brands(db, req.shop.id)]);
  res.json({ ...products, brands });
}

async function get(req, res) {
  const db = req.app.locals.db;
  const product = await Product.find(db, req.shop.id, id(req.params.productId));
  if (!product) throw new HttpError(404, "Không tìm thấy sản phẩm.");
  product.favorite = req.user ? await Favorite.exists(db, req.user.id, product.id) : false;
  product.scores = purposeScores(product);
  res.json({ product, related: await Product.related(db, req.shop.id, product) });
}

async function saveFavorite(req, res) {
  const db = req.app.locals.db;
  const productId = id(req.params.productId);
  if (!await Product.find(db, req.shop.id, productId)) throw new HttpError(404, "Không tìm thấy sản phẩm.");
  await Favorite.save(db, req.user.id, productId);
  res.status(204).end();
}

async function removeFavorite(req, res) {
  const db = req.app.locals.db;
  const productId = id(req.params.productId);
  if (!await Product.find(db, req.shop.id, productId, true)) throw new HttpError(404, "Không tìm thấy sản phẩm.");
  await Favorite.remove(db, req.user.id, productId);
  res.status(204).end();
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
  if (!await Product.setActive(req.app.locals.db, req.shop.id, id(req.params.productId), false)) {
    throw new HttpError(404, "Không tìm thấy sản phẩm.");
  }
  res.status(204).end();
}

async function restore(req, res) {
  if (!await Product.setActive(req.app.locals.db, req.shop.id, id(req.params.productId), true)) {
    throw new HttpError(404, "Không tìm thấy sản phẩm đã ẩn.");
  }
  res.status(204).end();
}

module.exports = { list, get, saveFavorite, removeFavorite, create, update, deactivate, restore };
