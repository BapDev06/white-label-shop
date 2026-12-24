import { ArrowRight, Store } from "lucide-react";
import { Link } from "react-router";
import { BrandMark, EmptyState, ErrorNote } from "../components/ui.jsx";
import { shortMoney } from "../lib/format.js";
import { useRequest, useTitle } from "../lib/hooks.js";

export function Landing() {
  useTitle("White Label Shop · Các cửa hàng laptop");
  const { data, error } = useRequest("/shops");
  return (
    <>
      <section className="landing-hero">
        <div className="frame">
          <h1>Mỗi cửa hàng laptop, một thương hiệu riêng.</h1>
          <p>Chọn cửa hàng để mua máy, hoặc mở gian hàng mang tên, màu sắc và danh mục của bạn.</p>
          <div className="button-row">
            <a className="button primary large" href="#shops">Xem cửa hàng</a>
            <Link className="button large" to="/manage">Mở cửa hàng</Link>
          </div>
        </div>
      </section>
      <section className="frame section" id="shops" aria-labelledby="shops-title">
        <h2 id="shops-title" className="section-title">Cửa hàng</h2>
        <ErrorNote error={error} />
        {data?.shops.length === 0 && <EmptyState icon={Store} title="Chưa có cửa hàng"><Link className="button primary" to="/manage">Tạo cửa hàng đầu tiên</Link></EmptyState>}
        <div className="shop-grid">
          {data?.shops.map((shop) => (
            <Link key={shop.id} className="shop-tile" to={`/shop/${shop.slug}`} style={{ "--tile": shop.accent }}>
              <span className="shop-tile-art"><img src="/assets/laptops/hero.jpg" alt="" loading="lazy" /></span>
              <span className="shop-tile-body">
                <span className="brand"><BrandMark shop={shop} /><strong>{shop.name}</strong></span>
                <span className="muted">{shop.description}</span>
                <span className="shop-tile-meta">{shop.product_count ? `${shop.product_count} laptop, từ ${shortMoney(shop.lowest_price)}` : "Sắp có sản phẩm"}<ArrowRight size={18} aria-hidden="true" /></span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
