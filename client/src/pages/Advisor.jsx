import { Check, MessageCircle, TriangleAlert } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { CompareButton } from "../components/ProductCard.jsx";
import { EmptyState, ErrorNote, Price, ProductImage } from "../components/ui.jsx";
import { shopPath } from "../lib/api.js";
import { shortMoney, specLine } from "../lib/format.js";
import { useRequest, useTitle } from "../lib/hooks.js";
import { priorities, purposes } from "../lib/purposes.js";
import { useSession } from "../lib/session.jsx";
import { useShop } from "../lib/shop.jsx";

const MIN = 10;
const MAX = 70;

function Match({ match: { product, score, reasons, cautions }, first }) {
  const { base, addToCart } = useShop();
  return (
    <article className={first ? "match first" : "match"}>
      <Link to={`${base}/products/${product.id}`} aria-label={`Xem ${product.name}`}><ProductImage src={product.image_url} /></Link>
      <div className="match-body">
        <header><h3><Link to={`${base}/products/${product.id}`}>{product.name}</Link></h3><p className="match-score"><strong>{score}</strong><span className="muted">/100 điểm phù hợp</span></p></header>
        <p className="muted">{specLine(product)}</p>
        <ul>
          {reasons.map((reason) => <li key={reason}><Check size={16} aria-hidden="true" />{reason}</li>)}
          {cautions.map((caution) => <li key={caution} className="caution"><TriangleAlert size={16} aria-hidden="true" />{caution}</li>)}
        </ul>
        <div className="match-footer"><Price product={product} /><CompareButton product={product} /><button type="button" className="button primary small" onClick={() => addToCart(product)}>Thêm vào giỏ</button></div>
      </div>
    </article>
  );
}

export function Advisor() {
  const { shop, base, setChatOpen } = useShop();
  const { config } = useSession();
  const [params, setParams] = useSearchParams();
  useTitle(`Tư vấn chọn máy · ${shop.name}`);
  const purpose = purposes.some(({ id }) => id === params.get("purpose")) ? params.get("purpose") : null;
  const priority = params.get("priority") ?? "balanced";
  const budget = Math.min(MAX, Math.max(MIN, Number(params.get("budget")) || 30));
  const unlimited = budget === MAX;

  const query = new URLSearchParams({ purpose: purpose ?? "", priority });
  if (!unlimited) query.set("budget", budget * 1e6);
  const { data, error, loading } = useRequest(purpose ? `${shopPath(shop.slug)}/advisor?${query}` : null);
  const update = (changes) => setParams((previous) => ({ ...Object.fromEntries(previous), ...changes }), { replace: true, preventScrollReset: true });

  return (
    <div className="frame page">
      <h1 className="page-title">Tư vấn chọn máy</h1>
      <div className="advisor">
        <form className="advisor-form" onSubmit={(event) => event.preventDefault()}>
          <fieldset>
            <legend>Bạn dùng máy chủ yếu để làm gì?</legend>
            <div className="choice-list">
              {purposes.map(({ id, label, icon: Icon }) => (
                <label key={id} className="choice"><input type="radio" name="purpose" checked={purpose === id} onChange={() => update({ purpose: id })} /><Icon size={21} strokeWidth={1.7} aria-hidden="true" />{label}</label>
              ))}
            </div>
          </fieldset>
          <label className="budget">
            <span>Ngân sách <output>{unlimited ? "Không giới hạn" : `tối đa ${shortMoney(budget * 1e6)}`}</output></span>
            <input type="range" min={MIN} max={MAX} step={1} value={budget} aria-valuetext={unlimited ? "Không giới hạn" : `${budget} triệu`} onChange={(event) => update({ budget: event.target.value })} />
          </label>
          <fieldset>
            <legend>Điều gì quan trọng nhất?</legend>
            <div className="segments">
              {priorities.map(([id, label]) => <label key={id}><input type="radio" name="priority" checked={priority === id} onChange={() => update({ priority: id })} />{label}</label>)}
            </div>
          </fieldset>
          {config.ai_advisor && (
            <div className="advisor-chat-link">
              <p>Nhu cầu của bạn khó gói gọn trong vài lựa chọn?</p>
              <button type="button" className="button" onClick={() => setChatOpen(true)}><MessageCircle size={18} aria-hidden="true" />Hỏi trợ lý AI</button>
            </div>
          )}
        </form>
        <div className="advisor-results" aria-live="polite" aria-busy={loading}>
          {!purpose && <EmptyState title="Chọn nhu cầu để xem gợi ý"><p className="muted">Kết quả cập nhật ngay khi bạn thay đổi lựa chọn.</p></EmptyState>}
          <ErrorNote error={error} />
          {data && !data.within_budget && data.matches.length > 0 && <p className="note">Chưa có máy trong ngân sách này. Đây là những lựa chọn có giá thấp nhất.</p>}
          {data?.matches.map((match, index) => <Match key={match.product.id} match={match} first={index === 0} />)}
          {data?.matches.length === 0 && <EmptyState title="Cửa hàng tạm hết máy"><Link className="button" to={base}>Về cửa hàng</Link></EmptyState>}
        </div>
      </div>
    </div>
  );
}
