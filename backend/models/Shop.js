const publicFields = "id, slug, name, description, logo_url, accent";

async function list(db, owner) {
  const [rows] = owner == null
    ? await db.query(`SELECT ${publicFields} FROM shops ORDER BY name, id`)
    : await db.execute(`SELECT ${publicFields} FROM shops WHERE owner_id = ? ORDER BY name, id`, [owner]);
  return rows;
}

async function find(db, slug) {
  const [[shop]] = await db.execute(`SELECT ${publicFields}, owner_id FROM shops WHERE slug = ?`, [slug]);
  return shop;
}

async function create(db, owner, { slug, name, description, logoUrl, accent }) {
  await db.execute("INSERT INTO shops (owner_id, slug, name, description, logo_url, accent) VALUES (?, ?, ?, ?, ?, ?)", [owner, slug, name, description, logoUrl, accent]);
  return find(db, slug);
}

async function update(db, shopId, owner, { name, description, logoUrl, accent }) {
  await db.execute("UPDATE shops SET name = ?, description = ?, logo_url = ?, accent = ? WHERE id = ? AND owner_id = ?", [name, description, logoUrl, accent, shopId, owner]);
}

module.exports = { list, find, create, update };
