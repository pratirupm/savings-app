import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { currentMonthKey, isValidMonthKey } from '@/domain/dates'

export function useSelectedMonth() {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawMonth = searchParams.get('m')
  const month = rawMonth && isValidMonthKey(rawMonth) ? rawMonth : currentMonthKey()

  useEffect(() => {
    if (rawMonth !== month) {
      const next = new URLSearchParams(searchParams)
      next.set('m', month)
      setSearchParams(next, { replace: true })
    }
  }, [month, rawMonth, searchParams, setSearchParams])

  function setMonth(nextMonth: string) {
    const next = new URLSearchParams(searchParams)
    next.set('m', nextMonth)
    setSearchParams(next)
  }

  return { month, setMonth, searchParams, setSearchParams }
}

export function withMonth(path: string, month: string): string {
  return `${path}?m=${encodeURIComponent(month)}`
}
