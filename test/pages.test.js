const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const { createApp } = require("../backend/server");

test("Express serves the account, storefront and management pages with their assets", async (context) => {
  const server = createApp(null).listen(0, "127.0.0.1");
  context.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const pages = [
    ["/", /Xem cửa hàng/], ["/login", /account\.mjs/], ["/register", /account\.mjs/],
    ["/home", /storefront\.mjs/], ["/shop/test-shop", /storefront\.mjs/], ["/manage", /manage\.mjs/]
  ];
  for (const [page, content] of pages) {
    const response = await fetch(base + page);
    assert.equal(response.status, 200, page);
    assert.match(await response.text(), content);
  }

  for (const asset of ["/js/account.mjs", "/js/storefront.mjs", "/js/manage.mjs", "/js/ui.mjs", "/css/shop.css"]) {
    const response = await fetch(base + asset);
    assert.equal(response.status, 200, asset);
    assert.match(response.headers.get("content-type"), /javascript|text\/css/);
    await response.text();
  }
});
