export type Theme = 'light' | 'dark'
export type Language = 'en' | 'kn'
export const LANGUAGES: Array<{ code: Language; label: string }> = [{ code: 'en', label: 'English' }, { code: 'kn', label: 'ಕನ್ನಡ' }]

const read = (key: string) => { try { return window.localStorage.getItem(key) } catch { return null } }
const write = (key: string, value: string) => { try { window.localStorage.setItem(key, value) } catch { /* storage may be blocked */ } }
const userKey = (userId: string, name: string) => `mdms-pref:${userId}:${name}`

// The user's own choice first, then the last choice made in this browser, then the default.
export function loadTheme(userId: string): Theme {
  const value = (userId ? read(userKey(userId, 'theme')) : null) ?? read('mdms-theme')
  return value === 'dark' ? 'dark' : 'light'
}
export function loadLanguage(userId: string): Language {
  const value = (userId ? read(userKey(userId, 'language')) : null) ?? read('mdms-language')
  return LANGUAGES.some((language) => language.code === value) ? (value as Language) : 'en'
}
export function saveTheme(userId: string, theme: Theme) {
  write('mdms-theme', theme)
  if (userId) write(userKey(userId, 'theme'), theme)
}
export function saveLanguage(userId: string, language: Language) {
  write('mdms-language', language)
  if (userId) write(userKey(userId, 'language'), language)
}