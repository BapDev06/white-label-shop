import { Plus, TicketPercent } from "lucide-react";
import { useState } from "react";
import { Dialog, EmptyState, ErrorNote, Field } from "../../components/ui.jsx";
import { api, formValues, shopPath } from "../../lib/api.js";
import { formatDate, money } from "../../lib/format.js";
import { useAction, useRequest } from "../../lib/hooks.js";
import { useToast } from "../../lib/session.jsx";

function CouponForm({ path, onSaved }) {
  const [kind, setKind] = useState("percent");
  const { run, pending, error } = useAction(async (values) => {
    await api(path, { method: "POST", body: values });
    onSaved();
  });
  return (
    <form className="stack" onSubmit={(event) => { event.preventDefault(); run(formValues(event.currentTarget)); }}>
      <div className="form-grid">
        <Field label="Mã" wide><input name="code" minLength={3} maxLength={24} pattern="[A-Za-z0-9_\-]+" placeholder="TET2027" className="uppercase" required autoFocus /></Field>
        <Field label="Loại"><select name="kind" value={kind} onChange={(event) => setKind(event.target.value)}><option value="percent">Theo phần trăm</option><option value="fixed">Số tiền cố định</option></select></Field>
        <Field label={kind === "percent" ? "Phần trăm giảm" : "Số tiền giảm (₫)"}><input name="value" type="number" min={1} max={kind === "percent" ? 100 : 999999999} required /></Field>
        <Field label="Đơn tối thiểu (₫)"><input name="min_order" type="number" min={0} max={999999999} /></Field>
        {kind === "percent" && <Field label="Giảm tối đa (₫)"><input name="max_discount" type="number" min={1} max={999999999} /></Field>}
        <Field label="Số lượt dùng"><input name="usage_limit" type="number" min={1} max={1000000} placeholder="Không giới hạn" /></Field>
        <Field label="Dùng đến hết ngày"><input name="expires_on" type="date" /></Field>
      </div>
      <ErrorNote error={error} />
      <div className="dialog-actions"><button type="submit" className="button primary" disabled={pending}>Tạo mã</button></div>
    </form>
  );
}

export function Coupons({ shop }) {
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const path = `${shopPath(shop.slug)}/coupons`;
  const { data, error, reload } = useRequest(path);

  async function toggle(coupon) {
    try {
      await api(`${path}/${coupon.id}`, { method: "PATCH", body: { active: !coupon.active } });
      reload();
    } catch (failure) {
      toast(failure.message, { error: true });
    }
  }
  return (
    <>
      <div className="page-heading"><h1 className="page-title">Mã giảm giá</h1><button type="button" className="button primary" onClick={() => setCreating(true)}><Plus size={17} aria-hidden="true" />Tạo mã</button></div>
      <ErrorNote error={error} />
      {data?.coupons.length === 0 && <EmptyState icon={TicketPercent} title="Chưa có mã giảm giá" />}
      {data?.coupons.length > 0 && (
        <div className="table-scroll panel flush">
          <table className="data-table">
            <thead><tr><th scope="col">Mã</th><th scope="col">Ưu đãi</th><th scope="col" className="number">Đã dùng</th><th scope="col">Hết hạn</th><th scope="col">Đang bật</th></tr></thead>
            <tbody>
              {data.coupons.map((coupon) => (
                <tr key={coupon.id} className={coupon.active ? "" : "inactive"}>
                  <td><strong>{coupon.code}</strong></td>
                  <td>Giảm {coupon.kind === "percent" ? `${coupon.value}%` : money(coupon.value)}{coupon.max_discount && `, tối đa ${money(coupon.max_discount)}`}{coupon.min_order > 0 && <small className="muted">Đơn từ {money(coupon.min_order)}</small>}</td>
                  <td className="number">{coupon.used_count}{coupon.usage_limit && ` / ${coupon.usage_limit}`}</td>
                  <td>{coupon.expires_at ? formatDate(coupon.expires_at) : "Không"}</td>
                  <td><input type="checkbox" role="switch" className="switch" checked={Boolean(coupon.active)} onChange={() => toggle(coupon)} aria-label={`Bật mã ${coupon.code}`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Dialog open={creating} onClose={() => setCreating(false)} title="Tạo mã giảm giá"><CouponForm path={path} onSaved={() => { setCreating(false); toast("Đã tạo mã giảm giá."); reload(); }} /></Dialog>
    </>
  );
}
