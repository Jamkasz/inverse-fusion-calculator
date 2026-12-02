/**
 * Fixed `en-US` grouping so costs read the same on every machine and tests do
 * not depend on the browser's locale. The yen sign is prefixed by hand because
 * `Intl`'s `currency` style would use the locale's symbol (for `en-US`, `$`).
 */
const YEN_FORMAT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** Formats an amount as an approximate yen cost: `682901` -> `¥682,901`. */
export function formatYen(amount: number): string {
  return `¥${YEN_FORMAT.format(amount)}`
}
