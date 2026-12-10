export const usd = (n) => (n == null ? '–' : `$${n.toFixed(n < 0.01 ? 5 : 3)}`);
export const ms = (n) => (n == null ? '–' : n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${Math.round(n)} ms`);
export const pct = (x) => (x == null ? '–' : `${Math.round(x * 100)}%`);
export const when = (iso) => new Date(iso).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });