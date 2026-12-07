import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { en } from './locales/en'
import { kn } from './locales/kn'

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: { en: { translation: en }, kn: { translation: kn } },
    lng: 'en',
    fallbackLng: 'en', // anything not translated yet shows in English
    interpolation: { escapeValue: false }, // React already escapes
  })
}
export default i18n