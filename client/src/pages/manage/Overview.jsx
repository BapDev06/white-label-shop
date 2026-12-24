import { TrendingDown, TrendingUp } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { ErrorNote, ProductImage } from "../../components/ui.jsx";
import { shopPath } from "../../lib/api.js";
import { count, money, orderStatuses, shortMoney } from "../../lib/format.js";
import { useRequest } from "../../lib/hooks.js";
import { RevenueChart } from "./RevenueChart.jsx";

function Stat({ label, value, current, previous, days }) {
  const change = previous ? Math.round((current - previous) / previous * 100) : null;
  return (
    <div className="stat">
      <p className="muted">{label}</p>
      <strong>{value}</strong>
      {change != null && <p className={change >= 0 ? "delta up" : "delta down"}>{change >= 0 ? <TrendingUp size={15} aria-hidden="true" /> : <TrendingDown size={15} aria-hidden="true" />}{change > 0 && "+"}{change}% <span className="muted">so với {days} ngày trước</span></p>}
    </div>
  );
}

export function Overview({ shop }) {
  const [days, setDays] = useState(30);
  const { data, error } = useRequest(`${shopPath(shop.slug)}/stats?days=${days}`);
  const root = `/manage/${shop.slug}`;
  const bestSold = Math.max(1, ...(data?.top_products.map(({ sold }) => sold) ?? []));
  return (
    <>
      <div className="page-heading">
        <h1 className="page-title">Tổng quan</h1>
        <div className="segments" role="group" aria-label="Khoảng thời gian">
          {[7, 30, 90].map((value) => <label key={value}><input type="radio" name="days" checked={days === value} onChange={() => setDays(value)} />{value} ngày</label>)}
        </div>
      </div>
      <ErrorNote error={error} />
      {data && (
        <>
          <section className="stats" aria-label="Số liệu chính">
            <Stat label="Doanh thu" value={shortMoney(data.current.revenue)} current={data.current.revenue} previous={data.previous.revenue} days={data.days} />
            <Stat label="Đơn hàng" value={count(data.current.orders)} current={data.current.orders} previous={data.previous.orders} days={data.days} />
            <Stat label="Giá trị trung bình" value={shortMoney(data.current.average)} current={data.current.average} previous={data.previous.average} days={data.days} />
            <div className="stat"><p className="muted">Chờ chuyển khoản</p><strong>{data.awaiting_transfer.count}</strong><p className="muted">{data.awaiting_transfer.count ? shortMoney(data.awaiting_transfer.amount) : "Không có đơn nào"}</p></div>
          </section>
          <section className="panel" aria-labelledby="revenue-title">
            <h2 id="revenue-title">Doanh thu theo ngày</h2>
            <p className="muted small">Không tính đơn đã hủy.</p>
            {data.current.orders ? <RevenueChart series={data.series} /> : <p className="muted chart-empty">Chưa có đơn hàng trong {data.days} ngày qua.</p>}
          </section>
          <div className="overview-grid">
            <section className="panel" aria-labelledby="top-title">
              <h2 id="top-title">Bán chạy</h2>
              {!data.top_products.length && <p className="muted">Chưa có dữ liệu bán hàng.</p>}
              <ol className="top-products">
                {data.top_products.map((product) => (
                  <li key={product.id} title={money(product.revenue)}>
                    <ProductImage src={product.image_url} />
                    <div><p>{product.name}</p><span className="meter chart-meter"><i style={{ inlineSize: `${product.sold / bestSold * 100}%` }} /></span></div>
                    <span>{product.sold} máy</span>
                  </li>
                ))}
              </ol>
            </section>
            <div className="stack">
              <section className="panel" aria-labelledby="status-title">
                <h2 id="status-title">Trạng thái đơn</h2>
                <ul className="status-list">
                  {Object.entries(orderStatuses).map(([status, label]) => <li key={status}><Link to={`${root}/orders?status=${status}`}>{label}</Link><strong>{data.statuses[status] ?? 0}</strong></li>)}
                </ul>
              </section>
              <section className="panel" aria-labelledby="stock-title">
                <h2 id="stock-title">Sắp hết hàng</h2>
                {!data.low_stock.length && <p className="muted">Mọi sản phẩm còn trên 5 máy.</p>}
                <ul className="status-list">{data.low_stock.map((product) => <li key={product.id}><span>{product.name}</span><strong className={product.stock ? "" : "error-text"}>{product.stock ? `Còn ${product.stock}` : "Hết hàng"}</strong></li>)}</ul>
              </section>
            </div>
          </div>
        </>
      )}
    </>
  );
}
