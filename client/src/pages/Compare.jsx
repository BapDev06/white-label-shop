import { GitCompareArrows, X } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { EmptyState, ErrorNote, Price, ProductImage, Stars } from "../components/ui.jsx";
import { shopPath } from "../lib/api.js";
import { storage } from "../lib/format.js";
import { useRequest, useTitle } from "../lib/hooks.js";
import { MAX_COMPARE, useShop } from "../lib/shop.jsx";

const decimal = (value) => value.toLocaleString("vi-VN");
// "best" marks the better value of a row; rows without it are a matter of taste.
const rows = [
  { label: "Giá", value: ({ price }) => price, render: (product) => <Price product={product} />, best: "low" },
  { label: "Vi xử lý", value: ({ cpu }) => cpu },
  { label: "Card đồ họa", value: ({ gpu }) => gpu || "Tích hợp" },
  { label: "RAM", value: ({ ram_gb }) => ram_gb, render: ({ ram_gb }) => `${ram_gb} GB`, best: "high" },
  { label: "Ổ cứng", value: ({ storage_gb }) => storage_gb, render: ({ storage_gb }) => `SSD ${storage(storage_gb)}`, best: "high" },
  { label: "Màn hình", value: ({ screen_inch }) => screen_inch, render: ({ screen_inch }) => `${decimal(screen_inch)} inch` },
  { label: "Tần số quét", value: ({ refresh_hz }) => refresh_hz, render: ({ refresh_hz }) => `${refresh_hz} Hz`, best: "high" },
  { label: "Trọng lượng", value: ({ weight_kg }) => weight_kg, render: ({ weight_kg }) => `${decimal(weight_kg)} kg`, best: "low" },
  { label: "Pin", value: ({ battery_wh }) => battery_wh, render: ({ battery_wh }) => `${battery_wh} Wh`, best: "high" },
  { label: "Đánh giá", value: ({ rating }) => rating, render: ({ rating, review_count }) => <Stars value={rating} count={review_count} />, best: "high" },
  { label: "Tình trạng", value: ({ stock }) => stock ? "Còn hàng" : "Hết hàng" }
];

export function Compare() {
  const { shop, base, setCompare, addToCart } = useShop();
  const [params, setParams] = useSearchParams();
  const ids = [...new Set((params.get("ids") ?? "").split(",").filter((id) => /^[1-9]\d{0,9}$/.test(id)).map(Number))].slice(0, MAX_COMPARE);
  const { data, error } = useRequest(ids.length ? `${shopPath(shop.slug)}/products?ids=${ids.join(",")}` : null);
  useTitle(`So sánh laptop · ${shop.name}`);
  const products = ids.flatMap((id) => data?.products.find((product) => product.id === id) ?? []);

  function remove(id) {
    const next = ids.filter((entry) => entry !== id);
    setCompare(next);
    setParams(next.length ? { ids: next.join(",") } : {}, { replace: true });
  }
  function bestValue({ value, best }) {
    const values = products.map(value).filter((entry) => entry != null);
    if (!best || new Set(values).size < 2) return null;
    return best === "low" ? Math.min(...values) : Math.max(...values);
  }

  return (
    <div className="frame page">
      <h1 className="page-title">So sánh laptop</h1>
      <ErrorNote error={error} />
      {(!ids.length || (data && !products.length)) && (
        <EmptyState icon={GitCompareArrows} title="Chưa có máy để so sánh"><p className="muted">Bấm “So sánh” trên các laptop bạn quan tâm.</p><Link className="button" to={`${base}#catalog`}>Xem laptop</Link></EmptyState>
      )}
      {products.length > 0 && (
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Bảng so sánh">
          <table className="compare-table">
            <thead>
              <tr>
                <th scope="col"><span className="visually-hidden">Thông số</span></th>
                {products.map((product) => (
                  <th key={product.id} scope="col">
                    <button type="button" className="icon-button remove" onClick={() => remove(product.id)} aria-label={`Bỏ ${product.name}`}><X size={16} /></button>
                    <ProductImage src={product.image_url} />
                    <Link to={`${base}/products/${product.id}`}>{product.name}</Link>
                    <button type="button" className="button primary small" disabled={!product.stock} onClick={() => addToCart(product)}>Thêm vào giỏ</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const best = bestValue(row);
                return (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    {products.map((product) => {
                      const value = row.value(product);
                      const isBest = best != null && value === best;
                      return <td key={product.id} className={isBest ? "best" : ""}>{value == null || value === "" ? "–" : row.render?.(product) ?? value}{isBest && <small>Tốt nhất</small>}</td>;
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
