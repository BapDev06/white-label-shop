import { Banknote, Minus, Plus, QrCode, ShoppingBag, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { CompareButton, FavoriteButton, ProductCard } from "../components/ProductCard.jsx";
import { EmptyState, ErrorNote, Pagination, Price, ProductImage, Stars } from "../components/ui.jsx";
import { api, shopPath } from "../lib/api.js";
import { formatDate, storage } from "../lib/format.js";
import { useAction, useRequest, useTitle } from "../lib/hooks.js";
import { useSession, useToast } from "../lib/session.jsx";
import { useShop } from "../lib/shop.jsx";

const decimal = (value) => value.toLocaleString("vi-VN");

export function specRows(product) {
  return [
    ["Vi xử lý", product.cpu],
    ["Card đồ họa", product.gpu || (product.cpu && "Tích hợp")],
    ["RAM", product.ram_gb && `${product.ram_gb} GB`],
    ["Ổ cứng", product.storage_gb && `SSD ${storage(product.storage_gb)}`],
    ["Màn hình", product.screen_inch && `${decimal(product.screen_inch)} inch${product.refresh_hz ? `, ${product.refresh_hz} Hz` : ""}`],
    ["Trọng lượng", product.weight_kg && `${decimal(product.weight_kg)} kg`],
    ["Pin", product.battery_wh && `${product.battery_wh} Wh`]
  ].filter(([, value]) => value);
}

function Gallery({ product }) {
  const images = [...new Set([product.image_url, ...(product.images ?? [])].filter(Boolean))];
  const [selected, setSelected] = useState(images[0]);
  return (
    <div className="gallery">
      <ProductImage src={selected} alt={product.name} eager />
      {images.length > 1 && (
        <div className="thumbnails">
          {images.map((src, index) => <button key={src} type="button" aria-label={`Ảnh ${index + 1}`} aria-pressed={src === selected} onClick={() => setSelected(src)}><ProductImage src={src} /></button>)}
        </div>
      )}
    </div>
  );
}

function ReviewForm({ path, mine, onSaved }) {
  const toast = useToast();
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const { run, pending, error } = useAction(async (comment) => {
    await api(path, { method: "PUT", body: { rating, comment } });
    toast("Cảm ơn bạn đã đánh giá.");
    onSaved();
  });
  return (
    <form className="review-form" onSubmit={(event) => { event.preventDefault(); run(new FormData(event.currentTarget).get("comment")); }}>
      <fieldset className="rating-input">
        <legend>{mine ? "Sửa đánh giá của bạn" : "Đánh giá của bạn"}</legend>
        {[1, 2, 3, 4, 5].map((value) => (
          <label key={value} className={value <= rating ? "on" : ""}><input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} required /><Star size={26} aria-hidden="true" /><span className="visually-hidden">{value} sao</span></label>
        ))}
      </fieldset>
      <textarea name="comment" maxLength={1000} defaultValue={mine?.comment} placeholder="Máy dùng thế nào? Điều gì tốt, điều gì chưa tốt?" aria-label="Nhận xét" />
      <ErrorNote error={error} />
      <button type="submit" className="button primary" disabled={pending}>Gửi đánh giá</button>
    </form>
  );
}

function Reviews({ product, onChange }) {
  const { shop } = useShop();
  const { user } = useSession();
  const [page, setPage] = useState(1);
  const path = `${shopPath(shop.slug)}/products/${product.id}`;
  const { data, error, reload } = useRequest(user === undefined ? null : `${path}/reviews?page=${page}`);
  useEffect(() => { if (location.hash === "#reviews") document.getElementById("reviews").scrollIntoView(); }, []);
  return (
    <section className="section" id="reviews" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="section-title">Đánh giá</h2>
      <ErrorNote error={error} />
      {data && (
        <div className="reviews">
          <div className="review-summary">
            {data.total > 0 && (
              <>
                <p className="review-average"><strong>{decimal(product.rating)}</strong><Stars value={product.rating} count={data.total} /></p>
                <dl>
                  {[5, 4, 3, 2, 1].map((stars) => (
                    <div key={stars}><dt>{stars} sao</dt><dd><span className="meter"><i style={{ inlineSize: `${data.distribution[stars] / data.total * 100}%` }} /></span>{data.distribution[stars]}</dd></div>
                  ))}
                </dl>
              </>
            )}
            {data.can_review
              ? <ReviewForm key={data.mine?.id ?? "new"} path={`${path}/review`} mine={data.mine} onSaved={() => { reload(); onChange(); }} />
              : <p className="muted">Khách đã nhận hàng có thể viết đánh giá khi đăng nhập.</p>}
          </div>
          <div className="review-list">
            {!data.total && <p className="muted">Sản phẩm chưa có đánh giá.</p>}
            {data.reviews.map((review) => (
              <article key={review.id}>
                <header><strong>{review.author || "Khách hàng"}</strong><span className="muted small">{formatDate(review.created_at)}</span></header>
                <Stars value={review.rating} />
                {review.comment && <p>{review.comment}</p>}
              </article>
            ))}
            <Pagination page={data.page} total={data.total} pageSize={data.pageSize} onChange={setPage} />
          </div>
        </div>
      )}
    </section>
  );
}

export function Product() {
  const { id } = useParams();
  const { shop, base, addToCart } = useShop();
  const navigate = useNavigate();
  const [quantity, setQuantity] = useState(1);
  const { data, error, reload } = useRequest(`${shopPath(shop.slug)}/products/${encodeURIComponent(id)}`);
  useEffect(() => setQuantity(1), [id]);
  const product = data && String(data.product.id) === id ? data.product : null;
  useTitle(product && `${product.name} · ${shop.name}`);

  if (error) return <div className="frame"><EmptyState title="Không mở được sản phẩm"><p className="muted">{error.message}</p><Link className="button" to={base}>Xem laptop khác</Link></EmptyState></div>;
  if (!product) return <div className="page-loader" role="status"><span className="visually-hidden">Đang tải sản phẩm…</span></div>;
  const rows = specRows(product);

  return (
    <div className="frame">
      <nav className="breadcrumb" aria-label="Đường dẫn"><Link to={base}>Laptop</Link><span aria-hidden="true">/</span><Link to={`${base}?brand=${encodeURIComponent(product.brand)}#catalog`}>{product.brand}</Link></nav>
      <section className="product-layout">
        <Gallery key={product.id} product={product} />
        <div className="product-info">
          <h1>{product.name}</h1>
          {product.review_count > 0 && <a className="plain" href="#reviews"><Stars value={product.rating} count={product.review_count} size={17} /></a>}
          <Price product={product} large />
          {product.description && <p className="product-description">{product.description}</p>}
          <p className={product.stock ? "stock" : "stock out"}>{product.stock === 0 ? "Hết hàng" : product.stock <= 5 ? `Chỉ còn ${product.stock} máy` : "Còn hàng"}</p>
          <div className="buy-row">
            <div className="stepper large">
              <button type="button" disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)} aria-label="Giảm số lượng"><Minus size={17} /></button>
              <span aria-label="Số lượng">{quantity}</span>
              <button type="button" disabled={quantity >= Math.min(product.stock, 99)} onClick={() => setQuantity(quantity + 1)} aria-label="Tăng số lượng"><Plus size={17} /></button>
            </div>
            <button type="button" className="button large" disabled={!product.stock} onClick={() => addToCart(product, quantity)}><ShoppingBag size={18} aria-hidden="true" />Thêm vào giỏ</button>
            <button type="button" className="button primary large" disabled={!product.stock} onClick={() => { if (addToCart(product, quantity, { open: false })) navigate(`${base}/checkout`); }}>Mua ngay</button>
          </div>
          <div className="secondary-row"><FavoriteButton product={product} /><CompareButton product={product} /></div>
          <ul className="payment-list">
            <li><Banknote size={19} aria-hidden="true" />Thanh toán khi nhận hàng</li>
            {shop.payment_details && <li><QrCode size={19} aria-hidden="true" />Chuyển khoản bằng mã VietQR</li>}
          </ul>
        </div>
      </section>
      <section className="section product-details">
        {(rows.length > 0 || product.specifications) && (
          <div>
            <h2 className="section-title">Thông số</h2>
            {rows.length > 0 ? <dl className="spec-table">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : <p className="pre-line">{product.specifications}</p>}
          </div>
        )}
        <div>
          <h2 className="section-title">Máy này hợp với</h2>
          <dl className="fit-list">
            {[...product.scores].sort((a, b) => b.score - a.score).map(({ id: purpose, label, score }) => (
              <div key={purpose}><dt>{label}</dt><dd><span className="meter"><i style={{ inlineSize: `${score}%` }} /></span>{score}</dd></div>
            ))}
          </dl>
          <p className="muted small">Điểm trên 100, ước tính từ cấu hình máy.</p>
        </div>
      </section>
      <Reviews key={product.id} product={product} onChange={reload} />
      {data.related.length > 0 && (
        <section className="section related" aria-labelledby="related-title">
          <h2 id="related-title" className="section-title">Cùng tầm giá</h2>
          <div className="product-grid four">{data.related.map((entry) => <ProductCard key={entry.id} product={entry} />)}</div>
        </section>
      )}
    </div>
  );
}
