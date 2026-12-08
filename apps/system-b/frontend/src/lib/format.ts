const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "13:05:00" -> "1:05 PM". */
export function formatTime(value: string | null | undefined): string {
  if (!value) return "—";
  const [h, m] = value.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** Today's date as YYYY-MM-DD in the viewer's timezone. */
export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export { HRMS_ROLE_LABELS as ROLE_LABELS } from "@bluetech/shared";

export const money = (value: number | null | undefined) =>
  value === null || value === undefined ? "—" : peso.format(value);

export function salaryRange(min: number | null, max: number | null): string | null {
  if (min === null && max === null) return null;
  if (min !== null && max !== null) return min === max ? money(min) : `${money(min)} – ${money(max)}`;
  return min !== null ? `From ${money(min)}` : `Up to ${money(max)}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  // Plain dates (YYYY-MM-DD) are calendar days, not instants: don't shift them by timezone.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return date.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function timeAgo(value: string | null | undefined): string {
  if (!value) return "";
  const ms = Date.now() - new Date(value).getTime();
  // Plain dates have no time of day.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) && ms < 86_400_000) {
    const mins = Math.max(0, Math.floor(ms / 60_000));
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.floor(mins / 60);
    return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  }
  const days = Math.floor(ms / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "1 day ago";
  if (days < 7) return `${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return weeks === 1 ? "1 week ago" : `${weeks} weeks ago`;
  return formatDate(value);
}

/** "2026-12" -> "Dec 2026". */
export function formatMonth(value: string): string {
  const [y, m] = value.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-PH", { month: "short", year: "numeric" });
}

/** Compact peso for chart axes: 1250000 -> "₱1.25M". */
export function compactMoney(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `₱${Number((value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 2))}M`;
  if (Math.abs(value) >= 10_000) return `₱${Math.round(value / 1000)}K`;
  return `₱${value.toLocaleString("en-PH")}`;
}

/** datetime-local input value <-> ISO. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
