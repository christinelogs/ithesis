const MILLIS_PER_MINUTE = 60 * 1000
const MILLIS_PER_DAY = 24 * 60 * 60 * 1000

export const MANILA_OFFSET_MINUTES = 8 * 60

/**
 * Returns true when the provided date string falls within the most recent
 * N days, measured using the provided timezone offset (default: UTC+08:00
 * for Manila/Philippines). Falls back safely when the value is missing or
 * invalid to avoid false "New" labels.
 */
export function isWithinLastDays(
  dateInput?: string | null,
  days = 7,
  timezoneOffsetMinutes = MANILA_OFFSET_MINUTES
): boolean {
  if (!dateInput) return false

  const parsed = new Date(dateInput)
  if (Number.isNaN(parsed.getTime())) return false

  const normalizeToOffset = (date: Date) =>
    date.getTime() + (timezoneOffsetMinutes + date.getTimezoneOffset()) * MILLIS_PER_MINUTE

  const now = new Date()
  const diffMs = normalizeToOffset(now) - normalizeToOffset(parsed)

  return diffMs >= 0 && diffMs <= days * MILLIS_PER_DAY
}
