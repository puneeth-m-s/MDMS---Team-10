import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

export function useFormat() {
  const { i18n } = useTranslation()
  const locale = i18n.language?.startsWith('kn') ? 'kn-IN' : 'en-IN'
  return useMemo(() => ({
    locale,
    money: (amount: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount),
    date: (value: string) => new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' }),
    month: (value: string) => new Date(`${value}-01T00:00:00`).toLocaleDateString(locale, { month: 'long', year: 'numeric' }),
    short: (value: string) => new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'short' }),
    dateTime: (value: string) => new Date(value).toLocaleString(locale),
    number: (value: number) => value.toLocaleString(locale),
  }), [locale])
}