const publicFields = "id, slug, name, description, logo_url, accent, public_details, payment_details";
const json = (value) => value == null ? null : JSON.stringify(value);

async function directory(db) {
  const [rows] = await db.query(`
    SELECT s.id, s.slug, s.name, s.description, s.logo_url, s.accent, COUNT(p.id) AS product_count, MIN(p.price) AS lowest_price
    FROM shops s LEFT JOIN products p ON p.shop_id = s.id AND p.active = TRUE
    GROUP BY s.id ORDER BY s.name, s.id
  `);
  return rows;
}

async function list(db, owner) {
  const [rows] = await db.execute(`SELECT ${publicFields} FROM shops WHERE owner_id = ? ORDER BY name, id`, [owner]);
  return rows;
}

async function find(db, slug) {
  const [[shop]] = await db.execute(`SELECT ${publicFields}, owner_id FROM shops WHERE slug = ?`, [slug]);
  return shop;
}

async function create(db, owner, { slug, name, description, logoUrl, accent, publicDetails = null, paymentDetails = null }) {
  await db.execute("INSERT INTO shops (owner_id, slug, name, description, logo_url, accent, public_details, payment_details) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [owner, slug, name, description, logoUrl, accent, json(publicDetails), json(paymentDetails)]);
  return find(db, slug);
}

async function update(db, shopId, owner, { name, description, logoUrl, accent, publicDetails = null, paymentDetails = null }) {
  await db.execute("UPDATE shops SET name = ?, description = ?, logo_url = ?, accent = ?, public_details = ?, payment_details = ? WHERE id = ? AND owner_id = ?", [name, description, logoUrl, accent, json(publicDetails), json(paymentDetails), shopId, owner]);
}

module.exports = { directory, list, find, create, update };
