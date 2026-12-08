const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

export const money = (value: number | null | undefined) =>
  value === null || value === undefined ? "-" : peso.format(value);

export function salaryRange(min: number | null, max: number | null): string | null {
  if (min === null && max === null) return null;
  if (min !== null && max !== null) return min === max ? money(min) : `${money(min)} to ${money(max)}`;
  return min !== null ? `From ${money(min)}` : `Up to ${money(max)}`;
}

const PLAIN_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  // Plain dates (YYYY-MM-DD) are calendar days, not instants: don't shift them by timezone.
  const date = PLAIN_DATE.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return date.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  return new Date(value).toLocaleString("en-PH", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function timeAgo(value: string | null | undefined): string {
  if (!value) return "";
  const ms = Date.now() - new Date(value).getTime();
  if (!PLAIN_DATE.test(value) && ms < 86_400_000) {
    const mins = Math.max(0, Math.floor(ms / 60_000));
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.floor(mins / 60);
    return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  }
  const days = Math.floor(ms / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return weeks === 1 ? "1 week ago" : `${weeks} weeks ago`;
  return formatDate(value);
}

/** "Juan dela Cruz" -> "Juan". */
export const firstName = (full: string) => full.trim().split(/\s+/)[0] ?? full;

export function initials(full: string): string {
  const parts = full.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}
