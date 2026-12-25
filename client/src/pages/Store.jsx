import { PackageSearch, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ProductCard, ProductGridSkeleton } from "../components/ProductCard.jsx";
import { Dialog, EmptyState, ErrorNote, Pagination } from "../components/ui.jsx";
import { shopPath } from "../lib/api.js";
import { useRequest, useTitle } from "../lib/hooks.js";
import { purposes } from "../lib/purposes.js";
import { useShop } from "../lib/shop.jsx";

const budgets = [
  ["", "Mọi mức giá", {}],
  ["15", "Dưới 15 triệu", { max_price: 14999999 }],
  ["15-25", "15 – 25 triệu", { min_price: 15000000, max_price: 25000000 }],
  ["25-40", "25 – 40 triệu", { min_price: 25000001, max_price: 40000000 }],
  ["40", "Trên 40 triệu", { min_price: 40000001 }]
];
// Each group is one URL parameter, so a filtered catalog can be bookmarked and shared.
const groups = [
  { key: "budget", title: "Giá", options: budgets },
  { key: "ram", title: "RAM", options: [["", "Tất cả"], ["16", "Từ 16 GB"], ["32", "Từ 32 GB"]] },
  { key: "gpu", title: "Đồ họa", options: [["", "Tất cả"], ["dedicated", "Card rời"], ["integrated", "Tích hợp"]] },
  { key: "screen", title: "Màn hình", options: [["", "Tất cả"], ["small", "Dưới 14 inch"], ["medium", "14 inch"], ["large", "Từ 15 inch"]] },
  { key: "storage", title: "Ổ cứng", options: [["", "Tất cả"], ["512", "Từ 512 GB"], ["1024", "Từ 1 TB"]] }
];
const flags = [["sale", "Đang giảm giá"], ["in_stock", "Còn hàng"]];
const sorts = [["newest", "Mới nhất"], ["popular", "Bán chạy"], ["rating", "Đánh giá cao"], ["discount", "Giảm nhiều nhất"], ["price-asc", "Giá thấp đến cao"], ["price-desc", "Giá cao đến thấp"]];

function apiQuery(params) {
  const query = new URLSearchParams(params);
  const budget = budgets.find(([value]) => value === query.get("budget"));
  query.delete("budget");
  for (const [key, value] of Object.entries(budget?.[2] ?? {})) query.set(key, value);
  return query;
}

function Filters({ params, brands, update }) {
  const selectedBrands = params.getAll("brand");
  return (
    <div className="filters">
      {flags.map(([key, label]) => (
        <label key={key} className="check"><input type="checkbox" checked={params.get(key) === "1"} onChange={(event) => update({ [key]: event.target.checked ? "1" : "" })} />{label}</label>
      ))}
      {brands.length > 1 && (
        <fieldset>
          <legend>Thương hiệu</legend>
          {brands.map((brand) => (
            <label key={brand} className="check">
              <input type="checkbox" checked={selectedBrands.includes(brand)} onChange={(event) => update({ brand: event.target.checked ? [...selectedBrands, brand] : selectedBrands.filter((entry) => entry !== brand) })} />{brand}
            </label>
          ))}
        </fieldset>
      )}
      {groups.map(({ key, title, options }) => (
        <fieldset key={key}>
          <legend>{title}</legend>
          {options.map(([value, label]) => (
            <label key={value} className="check"><input type="radio" name={key} checked={(params.get(key) ?? "") === value} onChange={() => update({ [key]: value })} />{label}</label>
          ))}
        </fieldset>
      ))}
    </div>
  );
}

function activeFilters(params) {
  const chips = [];
  if (params.get("q")) chips.push({ key: "q", label: `“${params.get("q")}”` });
  for (const [key, label] of flags) if (params.get(key) === "1") chips.push({ key, label });
  for (const brand of params.getAll("brand")) chips.push({ key: "brand", value: brand, label: brand });
  for (const { key, title, options } of groups) {
    const option = params.get(key) && options.find(([value]) => value === params.get(key));
    if (option) chips.push({ key, label: key === "budget" ? option[1] : `${title}: ${option[1]}` });
  }
  return chips;
}

function Catalog() {
  const { shop } = useShop();
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { data, error, loading, reload } = useRequest(`${shopPath(shop.slug)}/products?${apiQuery(params)}`);
  const chips = activeFilters(params);

  function update(changes) {
    const next = new URLSearchParams(params);
    if (!("page" in changes)) next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      next.delete(key);
      for (const entry of [].concat(value)) if (entry) next.append(key, entry);
    }
    setParams(next, { preventScrollReset: true, replace: true });
  }
  const filters = <Filters params={params} brands={data?.brands ?? []} update={update} />;

  return (
    <section id="catalog" className="frame section catalog" aria-labelledby="catalog-title">
      <aside className="catalog-side" aria-label="Bộ lọc">{filters}</aside>
      <div className="catalog-main">
        <div className="catalog-bar">
          <h2 id="catalog-title" className="section-title">Laptop {data && <span className="muted">{data.total}</span>}</h2>
          <button type="button" className="button filter-button" onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={17} aria-hidden="true" />Lọc{chips.length > 0 && ` (${chips.length})`}</button>
          <label className="sort"><span className="visually-hidden">Sắp xếp</span>
            <select value={params.get("sort") ?? "newest"} onChange={(event) => update({ sort: event.target.value === "newest" ? "" : event.target.value })}>
              {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        {chips.length > 0 && (
          <div className="chips">
            {chips.map(({ key, value, label }) => (
              <button key={`${key}${value ?? ""}`} type="button" className="chip" aria-label={`Bỏ lọc ${label}`} onClick={() => update({ [key]: value ? params.getAll(key).filter((entry) => entry !== value) : "" })}>{label}<X size={14} aria-hidden="true" /></button>
            ))}
            <button type="button" className="link-button" onClick={() => setParams({}, { replace: true, preventScrollReset: true })}>Xóa tất cả</button>
          </div>
        )}
        <ErrorNote error={error} />
        {error && <button type="button" className="button" onClick={reload}>Thử lại</button>}
        {!data && loading && <ProductGridSkeleton />}
        {data?.products.length === 0 && (
          <EmptyState icon={PackageSearch} title={chips.length ? "Không có laptop khớp bộ lọc" : "Cửa hàng chưa có sản phẩm"}>
            {chips.length > 0 && <button type="button" className="button" onClick={() => setParams({}, { replace: true })}>Xóa bộ lọc</button>}
          </EmptyState>
        )}
        {data?.products.length > 0 && (
          <div className="product-grid" aria-busy={loading}>{data.products.map((product) => <ProductCard key={product.id} product={product} />)}</div>
        )}
        {data && <Pagination page={data.page} total={data.total} pageSize={data.pageSize} onChange={(page) => { update({ page: page > 1 ? String(page) : "" }); document.getElementById("catalog").scrollIntoView(); }} />}
      </div>
      <Dialog open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Bộ lọc" className="drawer">
        {filters}
        <div className="drawer-footer"><button type="button" className="button primary block" onClick={() => setFiltersOpen(false)}>Xem {data?.total ?? ""} laptop</button></div>
      </Dialog>
    </section>
  );
}

export function Store() {
  const { shop, base } = useShop();
  useTitle(`${shop.name} · Cửa hàng laptop`);
  return (
    <>
      <section className="store-hero frame">
        <img src="/assets/laptops/hero.jpg" alt="" width="1536" height="1024" fetchPriority="high" />
        <div>
          <h1>Chiếc laptop vừa với việc bạn làm.</h1>
          {shop.description && <p>{shop.description}</p>}
          <div className="button-row">
            <Link className="button light large" to={`${base}/advisor`}>Tư vấn chọn máy</Link>
            <a className="button ghost large" href="#catalog">Xem tất cả</a>
          </div>
        </div>
      </section>
      <section className="frame section purposes-section" aria-labelledby="purpose-title">
        <h2 id="purpose-title" className="section-title">Bạn cần máy để làm gì?</h2>
        <div className="purpose-grid">
          {purposes.map(({ id, label, hint, icon: Icon }) => (
            <Link key={id} to={`${base}/advisor?purpose=${id}`}><Icon size={26} strokeWidth={1.6} aria-hidden="true" /><strong>{label}</strong><span className="muted">{hint}</span></Link>
          ))}
        </div>
      </section>
      <Catalog />
    </>
  );
}
