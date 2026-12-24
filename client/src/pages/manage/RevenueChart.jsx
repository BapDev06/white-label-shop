import { useEffect, useRef, useState } from "react";
import { money, shortMoney } from "../../lib/format.js";

const HEIGHT = 240;
const PADDING = { top: 12, right: 4, bottom: 28, left: 68 };
const dayLabel = (day) => `${Number(day.slice(8))}/${Number(day.slice(5, 7))}`;

/** Rounds the axis up to 1, 2 or 5 times a power of ten, split into at most five steps. */
function axis(maximum) {
  if (!maximum) return [0];
  const rough = maximum / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((value) => value >= rough);
  return Array.from({ length: Math.ceil(maximum / step) + 1 }, (_, index) => index * step);
}

function column(x, y, width, height) {
  const radius = Math.min(4, width / 2, height);
  return `M${x} ${y + height}V${y + radius}Q${x} ${y} ${x + radius} ${y}H${x + width - radius}Q${x + width} ${y} ${x + width} ${y + radius}V${y + height}Z`;
}

export function RevenueChart({ series }) {
  const container = useRef(null);
  const [width, setWidth] = useState(720);
  const [active, setActive] = useState(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);

  const ticks = axis(Math.max(...series.map(({ revenue }) => revenue)));
  const top = ticks.at(-1) || 1;
  const plotWidth = Math.max(0, width - PADDING.left - PADDING.right);
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;
  const band = plotWidth / series.length;
  const barWidth = Math.max(1, Math.min(24, band - 2));
  const y = (value) => PADDING.top + plotHeight * (1 - value / top);
  const labelEvery = Math.max(1, Math.ceil(series.length / Math.max(2, Math.floor(plotWidth / 56))));
  const point = active == null ? null : series[active];

  function move(event) {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left - PADDING.left;
    setActive(Math.max(0, Math.min(series.length - 1, Math.floor(x / band))));
  }
  function step(event) {
    const change = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!change) return;
    event.preventDefault();
    setActive((previous) => Math.max(0, Math.min(series.length - 1, (previous ?? series.length) + change)));
  }

  return (
    <div className="chart" ref={container}>
      <svg width={width} height={HEIGHT} role="img" aria-label="Biểu đồ cột doanh thu theo ngày. Dùng phím mũi tên để xem từng ngày." tabIndex={0}
        onPointerMove={move} onPointerLeave={() => setActive(null)} onKeyDown={step} onBlur={() => setActive(null)}>
        {ticks.map((tick) => (
          <g key={tick}><line x1={PADDING.left} x2={width - PADDING.right} y1={y(tick)} y2={y(tick)} className="chart-grid" /><text x={PADDING.left - 10} y={y(tick)} dy="0.32em" textAnchor="end">{tick ? shortMoney(tick) : "0"}</text></g>
        ))}
        {series.map(({ day, revenue }, index) => {
          const x = PADDING.left + band * index;
          return (
            <g key={day}>
              {revenue > 0 && <path d={column(x + (band - barWidth) / 2, y(revenue), barWidth, y(0) - y(revenue))} className={active == null || active === index ? "chart-bar" : "chart-bar dim"} />}
              {(series.length - 1 - index) % labelEvery === 0 && <text x={Math.min(x + band / 2, width - 18)} y={HEIGHT - 8} textAnchor="middle">{dayLabel(day)}</text>}
            </g>
          );
        })}
      </svg>
      {point && (
        <div className="chart-tooltip" role="status" style={{ insetInlineStart: Math.max(80, Math.min(width - 80, PADDING.left + band * (active + 0.5))) }}>
          <strong>{money(point.revenue)}</strong><span>{dayLabel(point.day)}, {point.orders} đơn</span>
        </div>
      )}
      <details className="chart-table">
        <summary>Xem dạng bảng</summary>
        <div className="table-scroll"><table><thead><tr><th scope="col">Ngày</th><th scope="col">Đơn</th><th scope="col">Doanh thu</th></tr></thead>
          <tbody>{series.filter(({ orders }) => orders).reverse().map(({ day, orders, revenue }) => <tr key={day}><td>{dayLabel(day)}</td><td>{orders}</td><td>{money(revenue)}</td></tr>)}</tbody></table></div>
      </details>
    </div>
  );
}
