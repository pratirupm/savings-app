import {
  addMonths,
  differenceInCalendarDays,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
} from 'date-fns'

export const MAX_PAISE = 1_000_000_000_000

export function nowISO(): string {
  return new Date().toISOString()
}

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

export function todayMonthKey(): string {
  return format(new Date(), 'yyyy-MM')
}

export const currentMonthKey = todayMonthKey

export function monthKeyFromDate(date: Date | string): string {
  return format(typeof date === 'string' ? parseISO(date) : date, 'yyyy-MM')
}

export function dateFromMonthKey(month: string): Date {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(year, monthNumber - 1, 1)
}

export function monthLabel(month: string): string {
  return format(dateFromMonthKey(month), 'MMMM yyyy')
}

export function shortMonthLabel(month: string): string {
  return format(dateFromMonthKey(month), 'MMM')
}

export function shortDate(date: string): string {
  return format(parseISO(date), 'd MMM')
}

export function longDate(date: string): string {
  return format(parseISO(date), 'd MMM yyyy')
}

export function addMonthsToKey(month: string, amount: number): string {
  return format(addMonths(dateFromMonthKey(month), amount), 'yyyy-MM')
}

export function compareMonthKeys(left: string, right: string): number {
  return left.localeCompare(right)
}

export function daysInMonthKey(month: string): number {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(year, monthNumber, 0).getDate()
}

export function clampDayToMonth(month: string, day: number): number {
  return Math.min(Math.max(1, Math.trunc(day)), daysInMonthKey(month))
}

export function dateForMonthDay(month: string, day: number): string {
  return `${month}-${String(clampDayToMonth(month, day)).padStart(2, '0')}`
}

export function isPastMonth(month: string): boolean {
  return month < todayMonthKey()
}

export function isFutureMonth(month: string): boolean {
  return month > todayMonthKey()
}

export function isCurrentMonth(month: string): boolean {
  return month === todayMonthKey()
}

export function daysLeftInMonth(month: string, today = todayISO()): number {
  if (month !== todayMonthKey()) return 0
  const todayDate = parseISO(today)
  const end = new Date(todayDate.getFullYear(), todayDate.getMonth() + 1, 0)
  return Math.max(1, differenceInCalendarDays(end, todayDate) + 1)
}

export function isDateInMonth(date: string, month: string): boolean {
  return date.slice(0, 7) === month
}

export function monthRange(count: number, endMonth = todayMonthKey()): string[] {
  return Array.from({ length: count }, (_, index) =>
    addMonthsToKey(endMonth, index - count + 1),
  )
}

export function isValidMonthKey(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return false
  const parsed = parseISO(value)
  return !Number.isNaN(parsed.getTime()) && format(parsed, 'yyyy-MM-dd') === value
}

export function sameMonth(date: Date, month: string): boolean {
  return isSameMonth(date, dateFromMonthKey(month))
}

export function startOfMonthDate(month: string): Date {
  return startOfMonth(dateFromMonthKey(month))
}
