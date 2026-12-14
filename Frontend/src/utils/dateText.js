// Date text helpers for DateInput: display format and Tally-style typed dates.
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const pad = (x) => String(x).padStart(2, "0");
export const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
export const todayKey = () => {
  const t = new Date();
  return key(t.getFullYear(), t.getMonth(), t.getDate());
};
const valid = (y, m, d) => y >= 1000 && y <= 9999 && m >= 0 && m < 12 && d >= 1 && d <= new Date(y, m + 1, 0).getDate();

export function formatDate(v, kind = "date") {
  if (!v) return "";
  const [y, m, rest = ""] = v.split("-");
  if (kind === "month") return `${MONTHS[Number(m) - 1] || ""} ${y}`;
  const [d, time] = rest.split("T");
  return `${d} ${MONTHS[Number(m) - 1] || ""} ${y}${kind === "datetime-local" && time ? `, ${time.slice(0, 5)}` : ""}`;
}

const yearOf = (s, base) => {
  if (s === undefined) return base;
  const y = Number(s);
  if (s.length <= 2) return 2000 + y;
  return y;
};
const monthOf = (s) => {
  if (/^\d+$/.test(s)) return Number(s) - 1;
  return MONTHS.findIndex((m) => m.toLowerCase() === s.slice(0, 3).toLowerCase());
};

// Typed text -> YYYY-MM-DD (or YYYY-MM for months); null when it can't be read.
export function parseTyped(text, kind = "date", ref = new Date()) {
  const s = String(text || "").trim();
  if (!s) return "";
  const baseY = ref.getFullYear();
  if (kind === "month") {
    let m = s.match(/^(\d{4})-(\d{1,2})$/);
    if (m) return valid(+m[1], +m[2] - 1, 1) ? `${m[1]}-${pad(m[2])}` : null;
    m = s.match(/^([a-z]+|\d{1,2})[\s/.,-]*(\d{2}|\d{4})?$/i);
    if (!m) return null;
    const mo = monthOf(m[1]);
    const y = yearOf(m[2], baseY);
    return valid(y, mo, 1) ? `${y}-${pad(mo + 1)}` : null;
  }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return valid(+m[1], +m[2] - 1, +m[3]) ? key(+m[1], +m[2] - 1, +m[3]) : null;
  m = s.match(/^(\d{1,2})(?:[\s/.-]+([a-z]+|\d{1,2})(?:[\s/.,-]+(\d{2}|\d{4}))?)?$/i);
  if (!m) return null;
  const d = Number(m[1]);
  const mo = m[2] === undefined ? ref.getMonth() : monthOf(m[2]);
  const y = yearOf(m[3], baseY);
  return valid(y, mo, d) ? key(y, mo, d) : null;
}
