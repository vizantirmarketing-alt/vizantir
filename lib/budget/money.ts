/**
 * Money for usage budgets: integer micro-dollars only (one millionth of a
 * dollar). Nothing here uses floating point for an amount. A product of
 * tokens and a price is formed in BigInt, so it cannot lose precision, and is
 * rounded up to the next whole micro-dollar (an estimate is never rounded in
 * the spender's favour). Sums are of whole micro-dollars, so adding many rows
 * has no drift. Self-contained: imports nothing outside lib/budget.
 */

/** One dollar in micro-dollars. */
export const MICROS_PER_DOLLAR = 1_000_000

/** A price is per million tokens. */
const TOKENS_PER_PRICE_UNIT = BigInt(1_000_000)

/** The largest amount kept in a number: anything above is refused rather than rounded. */
export function assertMicros(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('micro-dollar amounts are whole, non-negative and safe integers')
  return value
}

/** Tokens at a price per million tokens (in micro-dollars), rounded up to a whole micro-dollar. */
export function costMicros(tokens: number, pricePerMillionMicros: number): number {
  if (!Number.isSafeInteger(tokens) || tokens < 0) throw new RangeError('token counts are whole and non-negative')
  assertMicros(pricePerMillionMicros)
  const product = BigInt(tokens) * BigInt(pricePerMillionMicros)
  const rounded = (product + TOKENS_PER_PRICE_UNIT - BigInt(1)) / TOKENS_PER_PRICE_UNIT
  return assertMicros(Number(rounded))
}

/** A sum of whole micro-dollar amounts. */
export function sumMicros(values: readonly number[]): number {
  let total = 0
  for (const value of values) total = assertMicros(total + assertMicros(value))
  return total
}

const DOLLARS = /^(\d{1,7})(?:\.(\d{1,6}))?$/

/**
 * A dollar amount typed by the owner ("2", "0.5", "12.345678") as
 * micro-dollars, read digit by digit with no floating point. Null when it is
 * not a plain amount with at most six decimal places.
 */
export function parseDollars(text: string): number | null {
  const match = DOLLARS.exec(text.trim().replace(/^\$/, ''))
  if (match === null) return null
  const whole = Number(match[1])
  const fraction = Number((match[2] ?? '').padEnd(6, '0'))
  return assertMicros(whole * MICROS_PER_DOLLAR + fraction)
}

/**
 * Micro-dollars as dollars for reading: at least two decimal places, more
 * only when needed, never rounded ("$0.00", "$1.50", "$0.012345").
 */
export function formatDollars(micros: number): string {
  assertMicros(micros)
  const whole = Math.floor(micros / MICROS_PER_DOLLAR)
  const fraction = String(micros % MICROS_PER_DOLLAR).padStart(6, '0').replace(/0+$/, '').padEnd(2, '0')
  return `$${whole.toLocaleString('en-US')}.${fraction}`
}

/** Ten cents in micro-dollars: from here up, an amount is shown to the cent. */
const TEN_CENTS = 100_000

/**
 * Micro-dollars for display, rounded half up: to the cent from ten cents up
 * ("$0.52", "$5.00", "$1,234.57"), to four decimals below ten cents
 * ("$0.0088"), and "$0.00" for nothing. An amount above zero that would
 * round to nothing reads "under $0.0001", never "$0.0000". Stored values and
 * arithmetic stay in whole micro-dollars; formatDollars gives the exact
 * figure (for a title attribute, or a confirmation of what was typed).
 */
export function formatMoney(micros: number): string {
  assertMicros(micros)
  if (micros === 0) return '$0.00'
  if (micros >= TEN_CENTS) {
    const cents = Math.floor((micros + 5_000) / 10_000)
    return `$${Math.floor(cents / 100).toLocaleString('en-US')}.${String(cents % 100).padStart(2, '0')}`
  }
  const tenThousandths = Math.floor((micros + 50) / 100)
  if (tenThousandths === 0) return 'under $0.0001'
  return `$0.${String(tenThousandths).padStart(4, '0')}`
}

/** Micro-dollars as the plain dollar text a field is filled with ("2.50", "0.012345"): exact, no sign, no commas. */
export function dollarsFieldText(micros: number): string {
  return formatDollars(micros).slice(1).split(',').join('')
}
