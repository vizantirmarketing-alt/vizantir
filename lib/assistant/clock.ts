/**
 * The current date and time for the assistant, written out in code in
 * America/Los_Angeles. Pure; the instant is injected (deps.now).
 *
 * The model has no clock. Without this it guesses the time of day from the
 * data in front of it: a briefing generated at 7:00 AM read at 8:00 PM came
 * back as "Good morning". Every answering call now carries this block, and
 * "what day is it?" is answered from it directly, with no model call.
 */

export const ASSISTANT_TIME_ZONE = 'America/Los_Angeles'

export type PartOfDay = 'morning' | 'afternoon' | 'evening' | 'night'

export type CurrentTime = {
  /** For example "Saturday, November 28, 2026". */
  date: string
  /** For example "8:17 PM". */
  time: string
  partOfDay: PartOfDay
  timeZone: string
}

function part(date: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: ASSISTANT_TIME_ZONE, ...options }).format(date)
}

/** Morning 5:00 to 11:59, afternoon 12:00 to 16:59, evening 17:00 to 20:59, night otherwise. */
export function partOfDay(hour: number): PartOfDay {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 21) return 'evening'
  return 'night'
}

export function currentTime(now: Date): CurrentTime {
  const hour = Number(part(now, { hour: 'numeric', hourCycle: 'h23' })) % 24
  return {
    date: part(now, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
    time: part(now, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/ /g, ' '),
    partOfDay: partOfDay(hour),
    timeZone: 'Los Angeles time',
  }
}

/** The reply to "what day is it?" and "what time is it?", from code. */
export function currentTimeLine(now: Date): string {
  const current = currentTime(now)
  return `It is ${current.date}, ${current.time} ${current.timeZone}.`
}

/** The block every answering call carries. */
export function nowBlock(now: Date) {
  const current = currentTime(now)
  return {
    meaning:
      'The current date and time, set by the server. This is the only source for what today is and what time it is. Stored data, such as a briefing, was produced earlier and carries its own dates.',
    ...current,
  }
}

const GREETING = /\bgood\s+(morning|afternoon|evening|night)\b/gi

/** A time-of-day greeting that does not match the current part of the day, or null. */
export function wrongGreeting(answer: string, now: Date): string | null {
  const current = partOfDay(Number(part(now, { hour: 'numeric', hourCycle: 'h23' })) % 24)
  for (const match of answer.matchAll(GREETING)) {
    if (match[1]!.toLowerCase() !== current) return match[0]
  }
  return null
}
