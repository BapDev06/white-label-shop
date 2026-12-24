const Shop = require("../models/Shop");
const Stats = require("../models/Stats");
const { HttpError, text, imageUrl, email } = require("../lib/validation");
const { banks } = require("../lib/vietqr");

function publicShop({ owner_id, ...shop }) {
  return shop;
}

function contactValues(value, existing = {}) {
  if (value === undefined) return existing;
  if (value !== null && (typeof value !== "object" || Array.isArray(value))) {
    throw new HttpError(400, "Thông tin công khai của cửa hàng không hợp lệ.");
  }
  const details = value === null ? {} : { ...existing, ...value };
  const address = text(details.contact_email, "Email liên hệ", { min: 0, max: 100 });
  const phone = text(details.contact_phone, "Hotline", { min: 0, max: 32 });
  if (phone && (!/^\+?[0-9 ().-]+$/.test(phone) || !/^\d{6,20}$/.test(phone.replace(/\D/g, "")))) {
    throw new HttpError(400, "Hotline phải chứa từ 6 đến 20 chữ số.");
  }
  const social = text(details.social_url, "Liên kết mạng xã hội", { min: 0, max: 500 });
  let socialUrl = "";
  if (social) {
    const url = URL.canParse(social) ? new URL(social) : null;
    if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password) {
      throw new HttpError(400, "Liên kết mạng xã hội phải bắt đầu bằng HTTP hoặc HTTPS.");
    }
    socialUrl = url.href;
  }

  return {
    header_message: text(details.header_message, "Thông báo đầu trang", { min: 0, max: 140 }),
    contact_email: address ? email(address) : "",
    contact_phone: phone,
    contact_address: text(details.contact_address, "Địa chỉ cửa hàng", { min: 0, max: 300 }),
    opening_hours: text(details.opening_hours, "Giờ mở cửa", { min: 0, max: 140 }),
    social_url: socialUrl
  };
}

/** The bank account customers transfer to. Clearing the account number turns bank transfer off. */
function paymentValues(value, existing = null) {
  if (value === undefined) return existing;
  const account = text(value?.account_number, "Số tài khoản", { min: 0, max: 19 });
  if (!account) return null;
  if (!/^[A-Za-z0-9]{4,19}$/.test(account)) throw new HttpError(400, "Số tài khoản chỉ gồm 4 đến 19 chữ và số.");
  if (!banks.some(({ bin }) => bin === value.bank_bin)) throw new HttpError(400, "Hãy chọn ngân hàng trong danh sách.");
  return { bank_bin: value.bank_bin, account_number: account, account_name: text(value.account_name, "Tên chủ tài khoản", { max: 60 }).toUpperCase() };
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
  res.json({ shops: await Shop.directory(req.app.locals.db) });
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
  const data = { slug, ...branding(body), publicDetails: contactValues(body.public_details, null), paymentDetails: paymentValues(body.payment_details) };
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
  const body = req.body ?? {};
  const preferences = {
    ...branding({ ...publicShop(req.shop), ...body }),
    publicDetails: contactValues(body.public_details, req.shop.public_details),
    paymentDetails: paymentValues(body.payment_details, req.shop.payment_details)
  };
  await Shop.update(db, req.shop.id, req.user.id, preferences);
  res.json({ shop: publicShop(await Shop.find(db, req.shop.slug)) });
}

async function stats(req, res) {
  const days = Number(req.query.days ?? 30);
  if (![7, 30, 90].includes(days)) throw new HttpError(400, "Khoảng thời gian phải là 7, 30 hoặc 90 ngày.");
  res.json(await Stats.overview(req.app.locals.db, req.shop.id, days));
}

module.exports = { findShop, list, listOwned, get, create, update, stats };
