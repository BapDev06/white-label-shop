const assert = require("node:assert/strict");
const { once } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { createApp } = require("../backend/server");

const build = path.join(__dirname, "../client/dist/index.html");

async function listen(context) {
  const server = createApp(null, { assistant: null }).listen(0, "127.0.0.1");
  context.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, "listening");
  return `http://127.0.0.1:${server.address().port}`;
}

test("Express serves the built React app for every page address, with its assets", async (context) => {
  assert.ok(fs.existsSync(build), "Chưa có bản build giao diện. Chạy: npm run build");
  const base = await listen(context);
  const index = fs.readFileSync(build, "utf8");
  for (const page of ["/", "/login", "/register", "/shop/test-shop", "/shop/test-shop/products/1", "/manage/test-shop/orders", "/account"]) {
    const response = await fetch(base + page);
    assert.equal(response.status, 200, page);
    assert.match(response.headers.get("content-type"), /text\/html/);
    assert.equal(await response.text(), index, page);
  }

  const assets = [...index.matchAll(/(?:src|href)="(\/static\/[^"]+)"/g)].map(([, asset]) => asset);
  assert.ok(assets.some((asset) => asset.endsWith(".js")) && assets.some((asset) => asset.endsWith(".css")));
  for (const asset of [...assets, "/assets/laptops/hero.jpg", "/assets/laptops/catalog.jpg", "/favicon.svg"]) {
    const response = await fetch(base + asset);
    assert.equal(response.status, 200, asset);
    await response.arrayBuffer();
    if (asset.startsWith("/static/")) assert.match(response.headers.get("cache-control"), /immutable/);
  }
});

test("Missing files and unknown API routes answer 404 instead of the app page", async (context) => {
  const base = await listen(context);
  for (const address of ["/static/missing.js", "/uploads/missing.jpg", "/missing.png"]) {
    const response = await fetch(base + address);
    assert.equal(response.status, 404, address);
    await response.text();
  }
  const response = await fetch(`${base}/api/missing`);
  assert.equal(response.status, 404);
  assert.match(response.headers.get("content-type"), /json/);
  await response.json();

  const config = await fetch(`${base}/api/config`);
  assert.equal(config.headers.get("x-content-type-options"), "nosniff");
  assert.equal((await config.json()).ai_advisor, false);
});
