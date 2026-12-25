import { Link, useLocation } from "react-router";
import { MAX_COMPARE, useShop } from "../lib/shop.jsx";

export function CompareBar() {
  const { base, compare, setCompare } = useShop();
  const { pathname } = useLocation();
  if (!compare.length || ![base, `${base}/advisor`].includes(pathname) && !pathname.startsWith(`${base}/products`)) return null;
  return (
    <aside className="compare-bar" aria-label="So sánh laptop">
      <span>Đã chọn {compare.length}/{MAX_COMPARE}</span>
      <button type="button" className="button small" onClick={() => setCompare([])}>Bỏ chọn</button>
      {compare.length > 1
        ? <Link className="button primary small" to={`${base}/compare?ids=${compare.join(",")}`}>So sánh</Link>
        : <span className="muted small">Chọn thêm 1 máy</span>}
    </aside>
  );
}
