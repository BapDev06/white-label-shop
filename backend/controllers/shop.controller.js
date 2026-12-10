const Shop = require("../models/Shop");
const { HttpError, text, imageUrl } = require("../lib/validation");

function publicShop({ owner_id, ...shop }) {
  return shop;
}

function branding(body) {
  const name = text(body.name, "Tên cửa hàng", { max: 100 });
  const description = text(body.description, "Mô tả", { min: 0, max: 500 });
  const logoUrl = imageUrl(body.logo_url);
  const accent = text(body.accent ?? "#2563eb", "Màu chủ đạo", { min: 7, max: 7 });
  if (!/^#[a-f\d]{6}$/i.test(accent)) throw new HttpError(400, "Màu chủ đạo phải ở dạng #RRGGBB.");
  return { name, description, logoUrl, accent };
}

async function findShop(req, res, next) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(req.params.slug) || req.params.slug.length > 60) {
    throw new HttpError(404, "Không tìm thấy cửa hàng.");
  }
  req.shop = await Shop.find(req.app.locals.db, req.params.slug);
  if (!req.shop) throw new HttpError(404, "Không tìm thấy cửa hàng.");
  next();
}

async function list(req, res) {
  res.json({ shops: await Shop.list(req.app.locals.db) });
}

async function listOwned(req, res) {
  res.json({ shops: await Shop.list(req.app.locals.db, req.user.id) });
}

function get(req, res) {
  res.json({ shop: publicShop(req.shop) });
}

async function create(req, res) {
  const body = req.body ?? {};
  const slug = text(body.slug, "Địa chỉ cửa hàng", { min: 2, max: 60 });
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new HttpError(400, "Địa chỉ cửa hàng chỉ dùng chữ thường, số và dấu gạch ngang.");
  }
  const data = { slug, ...branding(body) };
  try {
    const shop = await Shop.create(req.app.locals.db, req.user.id, data);
    res.status(201).json({ shop: publicShop(shop) });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "Địa chỉ cửa hàng đã được sử dụng.");
    throw error;
  }
}

async function update(req, res) {
  const db = req.app.locals.db;
  const preferences = branding({ ...publicShop(req.shop), ...(req.body ?? {}) });
  await Shop.update(db, req.shop.id, req.user.id, preferences);
  res.json({ shop: publicShop(await Shop.find(db, req.shop.slug)) });
}

module.exports = { findShop, list, listOwned, get, create, update };
