"use client";

import { useState, type ReactNode } from "react";

/**
 * Small dependency-free charts for the dashboard.
 * Colors come from the validated categorical order in globals.css (--series-1..4),
 * assigned to series in a fixed order so a series keeps its color everywhere.
 */

export interface Series {
  key: string;
  label: string;
  /** CSS color, normally var(--series-n). */
  color: string;
}

interface ColumnChartProps<T> {
  data: T[];
  series: Series[];
  /** Category label on the x axis. */
  label: (row: T) => string;
  /** Full label for the tooltip and table (defaults to `label`). */
  longLabel?: (row: T) => string;
  value: (row: T, key: string) => number;
  format?: (n: number) => string;
  axisFormat?: (n: number) => string;
  height?: number;
  /** Show every nth x label so they never collide. */
  labelEvery?: number;
  caption: string;
}

const PAD = { top: 12, right: 8, bottom: 26, left: 48 };

/** Vertical columns, stacked when there is more than one series. */
export function ColumnChart<T>({
  data,
  series,
  label,
  longLabel = label,
  value,
  format = (n) => n.toLocaleString("en-PH"),
  axisFormat = format,
  height = 220,
  labelEvery = 1,
  caption,
}: ColumnChartProps<T>) {
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const width = 640;
  const totals = data.map((row) => series.reduce((sum, s) => sum + value(row, s.key), 0));
  const max = niceMax(Math.max(0, ...totals));
  const ticks = [0, max / 2, max];
  const plotW = width - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;
  const band = plotW / Math.max(data.length, 1);
  const barW = Math.min(24, band * 0.7);
  const y = (v: number) => PAD.top + plotH - (max ? (v / max) * plotH : 0);

  return (
    <figure className="chart">
      <ChartTools caption={caption} series={series} asTable={asTable} onToggle={() => setAsTable(!asTable)} />
      {asTable ? (
        <DataTable
          head={["", ...series.map((s) => s.label), ...(series.length > 1 ? ["Total"] : [])]}
          rows={data.map((row, i) => [longLabel(row), ...series.map((s) => format(value(row, s.key))), ...(series.length > 1 ? [format(totals[i])] : [])])}
        />
      ) : (
        <div className="chart-plot" onMouseLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={caption} preserveAspectRatio="none" style={{ height }}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className="chart-grid" />
                <text x={PAD.left - 8} y={y(t)} className="chart-axis" textAnchor="end" dominantBaseline="middle">{axisFormat(t)}</text>
              </g>
            ))}
            {data.map((row, i) => {
              const cx = PAD.left + band * i + band / 2;
              let acc = 0;
              const segments = series.map((s, si) => {
                const v = value(row, s.key);
                const top = y(acc + v);
                const bottom = y(acc);
                acc += v;
                const isTop = series.slice(si + 1).every((rest) => value(row, rest.key) === 0);
                // 2px surface gap between stacked segments.
                const h = Math.max(0, bottom - top - (si > 0 && v > 0 ? 2 : 0));
                if (v <= 0 || h <= 0) return null;
                return <path key={s.key} d={columnPath(cx - barW / 2, top, barW, h, isTop ? 4 : 0)} fill={s.color} />;
              });
              return (
                <g key={i} opacity={hover === null || hover === i ? 1 : 0.45}>
                  {segments}
                  {i % labelEvery === 0 && (
                    <text x={cx} y={height - 8} className="chart-axis" textAnchor="middle">{label(row)}</text>
                  )}
                  {/* Hit target: the whole band, taller than the mark. */}
                  <rect x={PAD.left + band * i} y={PAD.top} width={band} height={plotH} fill="transparent" onMouseEnter={() => setHover(i)} />
                </g>
              );
            })}
          </svg>
          {hover !== null && data[hover] && (
            <div className="chart-tip" style={{ left: `${((PAD.left + band * hover + band / 2) / width) * 100}%` }}>
              <strong>{longLabel(data[hover])}</strong>
              {series.map((s) => (
                <span key={s.key} className="chart-tip-row"><i style={{ background: s.color }} />{s.label}<b>{format(value(data[hover], s.key))}</b></span>
              ))}
              {series.length > 1 && <span className="chart-tip-row total">Total<b>{format(totals[hover])}</b></span>}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}

/** Horizontal bars with the value at the tip; one series. */
export function BarList<T>({
  data,
  label,
  value,
  format = (n) => n.toLocaleString("en-PH"),
  detail,
  color = "var(--series-1)",
  caption,
  empty = "No data yet.",
}: {
  data: T[];
  label: (row: T) => string;
  value: (row: T) => number;
  format?: (n: number) => string;
  detail?: (row: T) => ReactNode;
  color?: string;
  caption: string;
  empty?: string;
}) {
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(0, ...data.map(value));
  if (!data.length) return <p className="muted">{empty}</p>;
  return (
    <figure className="chart">
      <ChartTools caption={caption} asTable={asTable} onToggle={() => setAsTable(!asTable)} />
      {asTable ? (
        <DataTable head={["", "Value"]} rows={data.map((row) => [label(row), format(value(row))])} />
      ) : (
        <ul className="barlist">
          {data.map((row) => {
            const v = value(row);
            return (
              <li key={label(row)} title={`${label(row)}: ${format(v)}`}>
                <span className="barlist-label">{label(row)}</span>
                <span className="barlist-track">
                  <span className="barlist-bar" style={{ width: `${max ? Math.max((v / max) * 100, v > 0 ? 1.5 : 0) : 0}%`, background: color }} />
                  <span className="barlist-value">{format(v)}{detail && <small className="muted"> {detail(row)}</small>}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </figure>
  );
}

function ChartTools({ caption, series, asTable, onToggle }: { caption: string; series?: Series[]; asTable: boolean; onToggle: () => void }) {
  return (
    <figcaption className="chart-tools">
      <span className="sr-only">{caption}</span>
      {series && series.length > 1 && (
        <span className="chart-legend">
          {series.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.label}</span>)}
        </span>
      )}
      <button type="button" className="link" onClick={onToggle}>{asTable ? "Show chart" : "Show table"}</button>
    </figcaption>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="chart-table">
      <table className="table compact-table">
        <thead><tr>{head.map((h, i) => <th key={i} className={i ? "num" : undefined}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j ? "num" : undefined}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Column with a rounded top (data end) and a square base. */
function columnPath(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}

/** Rounds the axis maximum up to 1, 2 or 5 × 10^n so ticks are clean. */
function niceMax(v: number): number {
  if (v <= 0) return 4;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 5, 10]) if (v <= m * exp) return m * exp;
  return 10 * exp;
}
