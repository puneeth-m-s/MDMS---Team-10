import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getSessionPolicy } from '../../services/sessionApi'

type LocaleSettings = { currency: string; timeZone: string }
const DEFAULT_SETTINGS: LocaleSettings = { currency: 'INR', timeZone: 'Asia/Kolkata' }

let cachedSettings: LocaleSettings | null = null
let pendingFetch: Promise<LocaleSettings> | null = null

export function formatMoney(amount: number, locale: string, currency: string): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: DEFAULT_SETTINGS.currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  }
}

export function formatDateValue(value: Date, locale: string, options: Intl.DateTimeFormatOptions, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(value)
  } catch {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: DEFAULT_SETTINGS.timeZone }).format(value)
  }
}

function loadLocaleSettings(): Promise<LocaleSettings> {
  if (cachedSettings) return Promise.resolve(cachedSettings)
  if (!pendingFetch) {
    pendingFetch = getSessionPolicy()
      .then((policy) => {
        cachedSettings = {
          currency: policy.currency || DEFAULT_SETTINGS.currency,
          timeZone: policy.timeZone || DEFAULT_SETTINGS.timeZone,
        }
        return cachedSettings
      })
      .catch(() => DEFAULT_SETTINGS)
      .finally(() => { pendingFetch = null })
  }
  return pendingFetch
}

export function useFormat() {
  const { i18n } = useTranslation()
  const locale = i18n.language?.startsWith('kn') ? 'kn-IN' : 'en-IN'
  const [settings, setSettings] = useState<LocaleSettings>(cachedSettings ?? DEFAULT_SETTINGS)

  useEffect(() => {
    let active = true
    loadLocaleSettings().then((loaded) => { if (active) setSettings(loaded) })
    return () => { active = false }
  }, [])

  const { currency, timeZone } = settings

  return useMemo(() => ({
    locale,
    currency,
    timeZone,
    money: (amount: number) => formatMoney(amount, locale, currency),
    date: (value: string) =>
      formatDateValue(new Date(`${value.slice(0, 10)}T00:00:00Z`), locale, { day: '2-digit', month: 'short', year: 'numeric' }, timeZone),
    month: (value: string) =>
      formatDateValue(new Date(`${value}-01T00:00:00Z`), locale, { month: 'long', year: 'numeric' }, timeZone),
    short: (value: string) =>
      formatDateValue(new Date(value), locale, { day: 'numeric', month: 'short' }, timeZone),
    dateTime: (value: string) =>
      formatDateValue(new Date(value), locale, { dateStyle: 'medium', timeStyle: 'short' }, timeZone),
    number: (value: number) => new Intl.NumberFormat(locale).format(value),
  }), [locale, currency, timeZone])
}
