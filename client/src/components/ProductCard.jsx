import { Check, GitCompareArrows, Heart, ShoppingBag } from "lucide-react";
import { Link } from "react-router";
import { specLine } from "../lib/format.js";
import { useShop } from "../lib/shop.jsx";
import { Price, ProductImage, Stars } from "./ui.jsx";

export function FavoriteButton({ product }) {
  const { isFavorite, toggleFavorite } = useShop();
  const saved = isFavorite(product);
  return (
    <button type="button" className="icon-button favorite" aria-pressed={saved} aria-label={`${saved ? "Bỏ yêu thích" : "Lưu yêu thích"} ${product.name}`} onClick={() => toggleFavorite(product)}>
      <Heart size={18} />
    </button>
  );
}

export function CompareButton({ product }) {
  const { compare, toggleCompare } = useShop();
  const selected = compare.includes(product.id);
  return (
    <button type="button" className="compare-button" aria-pressed={selected} aria-label={`So sánh ${product.name}`} onClick={() => toggleCompare(product.id)}>
      {selected ? <Check size={15} /> : <GitCompareArrows size={15} />} So sánh
    </button>
  );
}

export function ProductCard({ product, children }) {
  const { base, addToCart } = useShop();
  return (
    <article className="product-card">
      <div className="card-media">
        <ProductImage src={product.image_url} />
        <FavoriteButton product={product} />
      </div>
      <div className="card-content">
        <h3><Link className="card-link" to={`${base}/products/${product.id}`}>{product.name}</Link></h3>
        <p className="card-specs muted">{specLine(product)}</p>
        {product.review_count > 0 ? <Stars value={product.rating} count={product.review_count} /> : <span className="muted small">Chưa có đánh giá</span>}
        <Price product={product} />
        {children}
        <div className="card-actions">
          <button type="button" className="button primary small" disabled={!product.stock} onClick={() => addToCart(product)}>
            <ShoppingBag size={16} aria-hidden="true" />{product.stock ? "Thêm vào giỏ" : "Hết hàng"}
          </button>
          <CompareButton product={product} />
        </div>
      </div>
    </article>
  );
}

export function ProductGridSkeleton({ count = 6 }) {
  return (
    <div className="product-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => <div key={index} className="product-card skeleton"><div className="card-media" /><div className="card-content"><i /><i /><i /></div></div>)}
    </div>
  );
}
