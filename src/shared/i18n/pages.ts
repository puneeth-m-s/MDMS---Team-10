import i18next from 'i18next'
import './index' // makes sure i18n is initialised before the page texts are added
import { enPages } from './locales/pages.en'
import { knPages } from './locales/pages.kn'
import { enStaff } from './locales/staff.en'
import { knStaff } from './locales/staff.kn'
i18next.addResourceBundle('en', 'staff', enStaff, true, true)
i18next.addResourceBundle('kn', 'staff', knStaff, true, true)
i18next.addResourceBundle('en', 'pages', enPages, true, true)
i18next.addResourceBundle('kn', 'pages', knPages, true, true)