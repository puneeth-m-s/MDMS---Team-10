import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Language = 'en' | 'kn' | 'hi'

const labels: Record<Language, Record<string, string>> = {
  en: {},
  kn: {
    'Workspace': 'ಕಾರ್ಯಕ್ಷೇತ್ರ', 'WORKSPACE': 'ಕಾರ್ಯಕ್ಷೇತ್ರ', 'workspace': 'ಕಾರ್ಯಕ್ಷೇತ್ರ', 'Language': 'ಭಾಷೆ', 'unread': 'ಓದದ', 'overview': 'ಅವಲೋಕನ', 'METER DATA MANAGEMENT': 'ಮೀಟರ್ ಡೇಟಾ ನಿರ್ವಹಣೆ', 'Chart time range': 'ಚಾರ್ಟ್ ಅವಧಿ', 'of': 'ರಲ್ಲಿ', 'Page': 'ಪುಟ', 'Select': 'ಆಯ್ಕೆಮಾಡಿ',
    'Dashboard': 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್', 'Bills & Payments': 'ಬಿಲ್‌ಗಳು ಮತ್ತು ಪಾವತಿಗಳು', 'Meter Data': 'ಮೀಟರ್ ಡೇಟಾ',
    'Meter Management': 'ಮೀಟರ್ ನಿರ್ವಹಣೆ', 'User Management': 'ಬಳಕೆದಾರ ನಿರ್ವಹಣೆ', 'User & Role Management': 'ಬಳಕೆದಾರ ಮತ್ತು ಪಾತ್ರ ನಿರ್ವಹಣೆ', 'Owner': 'ಮಾಲೀಕರು', 'Assigned admin': 'ನಿಯೋಜಿತ ನಿರ್ವಾಹಕರು', 'Meters': 'ಮೀಟರ್‌ಗಳು', 'Zone ID': 'ವಲಯ ID', 'Zone name': 'ವಲಯದ ಹೆಸರು', 'Last reading': 'ಕೊನೆಯ ರೀಡಿಂಗ್', 'Last updated': 'ಕೊನೆಯ ನವೀಕರಣ', 'Type': 'ಪ್ರಕಾರ', 'Notification': 'ಅಧಿಸೂಚನೆ', 'Received': 'ಸ್ವೀಕರಿಸಲಾಗಿದೆ', 'Read': 'ಓದಲಾಗಿದೆ', 'Unread': 'ಓದಿಲ್ಲ', 'Active': 'ಸಕ್ರಿಯ', 'Deactivated': 'ನಿಷ್ಕ್ರಿಯ', 'Pending': 'ಬಾಕಿ', 'Paid': 'ಪಾವತಿಸಲಾಗಿದೆ', 'Overdue': 'ಅವಧಿ ಮೀರಿದೆ', 'Critical': 'ಗಂಭೀರ', 'Open': 'ತೆರೆದಿದೆ',
    'Zone Management': 'ವಲಯ ನಿರ್ವಹಣೆ', 'Reports & Analytics': 'ವರದಿಗಳು ಮತ್ತು ವಿಶ್ಲೇಷಣೆ', 'Alerts': 'ಎಚ್ಚರಿಕೆಗಳು', 'Settings': 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು', 'Audit Logs': 'ಆಡಿಟ್ ದಾಖಲೆಗಳು',
    'Enterprise': 'ಎಂಟರ್‌ಪ್ರೈಸ್', 'Zone admin': 'ವಲಯ ನಿರ್ವಾಹಕ', 'End-user': 'ಅಂತಿಮ ಬಳಕೆದಾರ', 'Profile & Settings': 'ಪ್ರೊಫೈಲ್ ಮತ್ತು ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
    'Notifications': 'ಅಧಿಸೂಚನೆಗಳು', 'Mark all read': 'ಎಲ್ಲವನ್ನೂ ಓದಿದಂತೆ ಗುರುತಿಸಿ', 'View all notifications': 'ಎಲ್ಲಾ ಅಧಿಸೂಚನೆಗಳನ್ನು ನೋಡಿ', 'You’re all caught up.': 'ನೀವು ಎಲ್ಲಾ ಅಧಿಸೂಚನೆಗಳನ್ನು ಓದಿದ್ದೀರಿ.',
    'Log out': 'ಲಾಗ್ ಔಟ್', 'Profile': 'ಪ್ರೊಫೈಲ್', 'Security': 'ಭದ್ರತೆ', 'Save changes': 'ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ', 'Current password': 'ಪ್ರಸ್ತುತ ಪಾಸ್‌ವರ್ಡ್', 'New password': 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್',
    'Confirm new password': 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ದೃಢೀಕರಿಸಿ', 'Update password': 'ಪಾಸ್‌ವರ್ಡ್ ನವೀಕರಿಸಿ', 'Email notifications': 'ಇಮೇಲ್ ಅಧಿಸೂಚನೆಗಳು', 'SMS notifications': 'SMS ಅಧಿಸೂಚನೆಗಳು',
    'Save preferences': 'ಆದ್ಯತೆಗಳನ್ನು ಉಳಿಸಿ', 'Meter': 'ಮೀಟರ್', 'Date': 'ದಿನಾಂಕ', 'Status': 'ಸ್ಥಿತಿ', 'Actions': 'ಕ್ರಿಯೆಗಳು', 'Search': 'ಹುಡುಕಿ', 'Filter': 'ಫಿಲ್ಟರ್', 'All': 'ಎಲ್ಲಾ',
    'Export CSV': 'CSV ರಫ್ತು ಮಾಡಿ', 'Previous': 'ಹಿಂದಿನದು', 'Next': 'ಮುಂದಿನದು', 'Cancel': 'ರದ್ದುಮಾಡಿ', 'Confirm': 'ದೃಢೀಕರಿಸಿ', 'Close dialog': 'ಸಂವಾದ ಮುಚ್ಚಿ',
    'Nothing to show yet': 'ತೋರಿಸಲು ಏನೂ ಇಲ್ಲ', 'Try changing your filters or check again later.': 'ಫಿಲ್ಟರ್‌ಗಳನ್ನು ಬದಲಾಯಿಸಿ ಅಥವಾ ನಂತರ ಮತ್ತೆ ಪರಿಶೀಲಿಸಿ.', 'Loading data': 'ಡೇಟಾ ಲೋಡ್ ಆಗುತ್ತಿದೆ',
    'No chart data': 'ಚಾರ್ಟ್ ಡೇಟಾ ಇಲ್ಲ', 'Consumption': 'ಬಳಕೆ', 'Day': 'ದಿನ', 'Week': 'ವಾರ', 'Month': 'ತಿಂಗಳು', 'Year': 'ವರ್ಷ', 'Show': 'ತೋರಿಸಿ', 'Hide': 'ಮರೆಮಾಡಿ',
    'Enterprise overview': 'ಎಂಟರ್‌ಪ್ರೈಸ್ ಅವಲೋಕನ', 'A clear view across every service zone.': 'ಪ್ರತಿ ಸೇವಾ ವಲಯದ ಸ್ಪಷ್ಟ ನೋಟ.', 'Total zones': 'ಒಟ್ಟು ವಲಯಗಳು', 'Service areas': 'ಸೇವಾ ಪ್ರದೇಶಗಳು',
    'Total meters': 'ಒಟ್ಟು ಮೀಟರ್‌ಗಳು', 'Across all zones': 'ಎಲ್ಲಾ ವಲಯಗಳಲ್ಲಿ', 'Critical alerts': 'ಗಂಭೀರ ಎಚ್ಚರಿಕೆಗಳು', 'Open across the organisation': 'ಸಂಸ್ಥೆಯಾದ್ಯಂತ ತೆರೆದಿವೆ',
    'Average consumption by zone': 'ವಲಯವಾರು ಸರಾಸರಿ ಬಳಕೆ', 'Recent critical alerts': 'ಇತ್ತೀಚಿನ ಗಂಭೀರ ಎಚ್ಚರಿಕೆಗಳು', 'Needs attention across the organisation.': 'ಸಂಸ್ಥೆಯಾದ್ಯಂತ ಗಮನ ಅಗತ್ಯವಿದೆ.', 'View all': 'ಎಲ್ಲವನ್ನೂ ನೋಡಿ',
    'Zone overview': 'ವಲಯ ಅವಲೋಕನ', 'Active meters': 'ಸಕ್ರಿಯ ಮೀಟರ್‌ಗಳು', 'Across your zone': 'ನಿಮ್ಮ ವಲಯದಲ್ಲಿ', 'Average usage': 'ಸರಾಸರಿ ಬಳಕೆ', 'Pending alerts': 'ಬಾಕಿ ಎಚ್ಚರಿಕೆಗಳು',
    'Zone consumption': 'ವಲಯ ಬಳಕೆ', 'Zone actions': 'ವಲಯ ಕ್ರಿಯೆಗಳು', 'Common tasks for your area.': 'ನಿಮ್ಮ ಪ್ರದೇಶದ ಸಾಮಾನ್ಯ ಕಾರ್ಯಗಳು.', 'Manage meters': 'ಮೀಟರ್‌ಗಳನ್ನು ನಿರ್ವಹಿಸಿ', 'View customers': 'ಗ್ರಾಹಕರನ್ನು ನೋಡಿ', 'Generate report': 'ವರದಿ ರಚಿಸಿ',
    'Your energy overview': 'ನಿಮ್ಮ ವಿದ್ಯುತ್ ಬಳಕೆಯ ಅವಲೋಕನ', 'Welcome back,': 'ಮರಳಿ ಸ್ವಾಗತ,', 'Your energy, made easier to understand.': 'ನಿಮ್ಮ ವಿದ್ಯುತ್ ಬಳಕೆಯನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳುವುದು ಈಗ ಸುಲಭ.',
    'Last synced': 'ಕೊನೆಯ ಸಿಂಕ್', 'Data source': 'ಡೇಟಾ ಮೂಲ', 'Current consumption': 'ಪ್ರಸ್ತುತ ಬಳಕೆ', 'Latest daily usage': 'ಇತ್ತೀಚಿನ ದೈನಂದಿನ ಬಳಕೆ',
    'This month’s bill': 'ಈ ತಿಂಗಳ ಬಿಲ್', 'Outstanding balance': 'ಬಾಕಿ ಮೊತ್ತ', 'Last payment': 'ಕೊನೆಯ ಪಾವತಿ', 'Consumption overview': 'ಬಳಕೆಯ ಅವಲೋಕನ', 'Quick actions': 'ತ್ವರಿತ ಕ್ರಿಯೆಗಳು',
    'Jump to the things you need most.': 'ನಿಮಗೆ ಅಗತ್ಯವಿರುವ ಕಾರ್ಯಗಳಿಗೆ ಹೋಗಿ.', 'View bills': 'ಬಿಲ್‌ಗಳನ್ನು ನೋಡಿ', 'View bill history': 'ಬಿಲ್ ಇತಿಹಾಸ ನೋಡಿ', 'View detailed usage': 'ವಿವರವಾದ ಬಳಕೆ ನೋಡಿ', 'Manage notifications': 'ಅಧಿಸೂಚನೆಗಳನ್ನು ನಿರ್ವಹಿಸಿ',
    'My bills': 'ನನ್ನ ಬಿಲ್‌ಗಳು', 'Review your billing history and payment status.': 'ನಿಮ್ಮ ಬಿಲ್ ಇತಿಹಾಸ ಮತ್ತು ಪಾವತಿ ಸ್ಥಿತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ.', 'Billing month': 'ಬಿಲ್ಲಿಂಗ್ ತಿಂಗಳು', 'Amount': 'ಮೊತ್ತ', 'Due date': 'ಕೊನೆಯ ದಿನಾಂಕ',
    'Bill details': 'ಬಿಲ್ ವಿವರಗಳು', 'Bill summary': 'ಬಿಲ್ ಸಾರಾಂಶ', 'Daily usage & charges': 'ದೈನಂದಿನ ಬಳಕೆ ಮತ್ತು ಶುಲ್ಕಗಳು', 'Meter readings recorded during this billing month.': 'ಈ ಬಿಲ್ಲಿಂಗ್ ತಿಂಗಳಲ್ಲಿ ದಾಖಲಾದ ಮೀಟರ್ ರೀಡಿಂಗ್‌ಗಳು.',
    'Meter data': 'ಮೀಟರ್ ಡೇಟಾ', 'Explore readings and consumption for your meters.': 'ನಿಮ್ಮ ಮೀಟರ್‌ಗಳ ರೀಡಿಂಗ್ ಮತ್ತು ಬಳಕೆಯನ್ನು ಪರಿಶೀಲಿಸಿ.', 'Consumption trend': 'ಬಳಕೆಯ ಪ್ರವೃತ್ತಿ', 'Reading history': 'ರೀಡಿಂಗ್ ಇತಿಹಾಸ',
    'Alerts & notifications': 'ಎಚ್ಚರಿಕೆಗಳು ಮತ್ತು ಅಧಿಸೂಚನೆಗಳು', 'Updates about your bills, usage and service.': 'ನಿಮ್ಮ ಬಿಲ್‌ಗಳು, ಬಳಕೆ ಮತ್ತು ಸೇವೆಯ ನವೀಕರಣಗಳು.',
  },
  hi: {
    'Workspace': 'कार्यक्षेत्र', 'WORKSPACE': 'कार्यक्षेत्र', 'workspace': 'कार्यक्षेत्र', 'Language': 'भाषा', 'unread': 'अपठित', 'overview': 'अवलोकन', 'METER DATA MANAGEMENT': 'मीटर डेटा प्रबंधन', 'Chart time range': 'चार्ट समय सीमा', 'of': 'में से', 'Page': 'पृष्ठ', 'Select': 'चुनें',
    'Dashboard': 'डैशबोर्ड', 'Bills & Payments': 'बिल और भुगतान', 'Meter Data': 'मीटर डेटा', 'Meter Management': 'मीटर प्रबंधन', 'Owner': 'मालिक', 'Assigned admin': 'नियुक्त व्यवस्थापक', 'Meters': 'मीटर', 'Zone ID': 'ज़ोन ID', 'Zone name': 'ज़ोन का नाम', 'Last reading': 'अंतिम रीडिंग', 'Last updated': 'अंतिम अपडेट', 'Type': 'प्रकार', 'Notification': 'सूचना', 'Received': 'प्राप्त', 'Read': 'पढ़ा हुआ', 'Unread': 'अपठित', 'Active': 'सक्रिय', 'Deactivated': 'निष्क्रिय', 'Pending': 'लंबित', 'Paid': 'भुगतान किया', 'Overdue': 'बकाया', 'Critical': 'गंभीर', 'Open': 'खुला',
    'User Management': 'उपयोगकर्ता प्रबंधन', 'User & Role Management': 'उपयोगकर्ता और भूमिका प्रबंधन', 'Zone Management': 'ज़ोन प्रबंधन', 'Reports & Analytics': 'रिपोर्ट और विश्लेषण',
    'Alerts': 'अलर्ट', 'Settings': 'सेटिंग्स', 'Audit Logs': 'ऑडिट लॉग', 'Enterprise': 'एंटरप्राइज़', 'Zone admin': 'ज़ोन व्यवस्थापक', 'End-user': 'अंतिम उपयोगकर्ता',
    'Profile & Settings': 'प्रोफ़ाइल और सेटिंग्स', 'Notifications': 'सूचनाएँ', 'Mark all read': 'सभी को पढ़ा हुआ चिह्नित करें', 'View all notifications': 'सभी सूचनाएँ देखें',
    'You’re all caught up.': 'आपने सभी सूचनाएँ पढ़ ली हैं।', 'Log out': 'लॉग आउट', 'Profile': 'प्रोफ़ाइल', 'Security': 'सुरक्षा', 'Save changes': 'बदलाव सहेजें',
    'Current password': 'वर्तमान पासवर्ड', 'New password': 'नया पासवर्ड', 'Confirm new password': 'नए पासवर्ड की पुष्टि करें', 'Update password': 'पासवर्ड अपडेट करें',
    'Email notifications': 'ईमेल सूचनाएँ', 'SMS notifications': 'SMS सूचनाएँ', 'Save preferences': 'प्राथमिकताएँ सहेजें', 'Meter': 'मीटर', 'Date': 'तारीख', 'Status': 'स्थिति',
    'Actions': 'कार्रवाइयाँ', 'Search': 'खोजें', 'Filter': 'फ़िल्टर', 'All': 'सभी', 'Export CSV': 'CSV निर्यात करें', 'Previous': 'पिछला', 'Next': 'अगला', 'Cancel': 'रद्द करें',
    'Confirm': 'पुष्टि करें', 'Close dialog': 'डायलॉग बंद करें', 'Nothing to show yet': 'अभी दिखाने के लिए कुछ नहीं', 'Try changing your filters or check again later.': 'फ़िल्टर बदलें या बाद में फिर देखें।',
    'Loading data': 'डेटा लोड हो रहा है', 'No chart data': 'चार्ट डेटा उपलब्ध नहीं', 'Consumption': 'खपत', 'Day': 'दिन', 'Week': 'सप्ताह', 'Month': 'महीना', 'Year': 'वर्ष', 'Show': 'दिखाएँ', 'Hide': 'छिपाएँ',
    'Enterprise overview': 'एंटरप्राइज़ अवलोकन', 'A clear view across every service zone.': 'हर सेवा ज़ोन का स्पष्ट दृश्य।', 'Total zones': 'कुल ज़ोन', 'Service areas': 'सेवा क्षेत्र',
    'Total meters': 'कुल मीटर', 'Across all zones': 'सभी ज़ोन में', 'Critical alerts': 'गंभीर अलर्ट', 'Open across the organisation': 'संगठन में खुले अलर्ट', 'Average consumption by zone': 'ज़ोन के अनुसार औसत खपत',
    'Recent critical alerts': 'हाल के गंभीर अलर्ट', 'Needs attention across the organisation.': 'संगठन में ध्यान देने की आवश्यकता है।', 'View all': 'सभी देखें', 'Zone overview': 'ज़ोन अवलोकन',
    'Active meters': 'सक्रिय मीटर', 'Across your zone': 'आपके ज़ोन में', 'Average usage': 'औसत उपयोग', 'Pending alerts': 'लंबित अलर्ट', 'Zone consumption': 'ज़ोन की खपत',
    'Zone actions': 'ज़ोन कार्रवाइयाँ', 'Common tasks for your area.': 'आपके क्षेत्र के सामान्य कार्य।', 'Manage meters': 'मीटर प्रबंधित करें', 'View customers': 'ग्राहक देखें', 'Generate report': 'रिपोर्ट बनाएँ',
    'Your energy overview': 'आपकी ऊर्जा का अवलोकन', 'Welcome back,': 'वापस स्वागत है,', 'Your energy, made easier to understand.': 'आपकी ऊर्जा जानकारी अब समझना आसान है।', 'Last synced': 'अंतिम सिंक', 'Data source': 'डेटा स्रोत',
    'Current consumption': 'वर्तमान खपत', 'Latest daily usage': 'नवीनतम दैनिक उपयोग', 'This month’s bill': 'इस महीने का बिल', 'Outstanding balance': 'बकाया राशि', 'Last payment': 'अंतिम भुगतान',
    'Consumption overview': 'खपत का अवलोकन', 'Quick actions': 'त्वरित कार्रवाइयाँ', 'Jump to the things you need most.': 'अपने ज़रूरी कार्यों पर जाएँ।', 'View bills': 'बिल देखें', 'View bill history': 'बिल इतिहास देखें',
    'View detailed usage': 'विस्तृत उपयोग देखें', 'Manage notifications': 'सूचनाएँ प्रबंधित करें', 'My bills': 'मेरे बिल', 'Review your billing history and payment status.': 'अपना बिल इतिहास और भुगतान स्थिति देखें।',
    'Billing month': 'बिलिंग महीना', 'Amount': 'राशि', 'Due date': 'नियत तारीख', 'Bill details': 'बिल विवरण', 'Bill summary': 'बिल सारांश', 'Daily usage & charges': 'दैनिक उपयोग और शुल्क',
    'Meter readings recorded during this billing month.': 'इस बिलिंग महीने में दर्ज मीटर रीडिंग।', 'Meter data': 'मीटर डेटा', 'Explore readings and consumption for your meters.': 'अपने मीटर की रीडिंग और खपत देखें।',
    'Consumption trend': 'खपत का रुझान', 'Reading history': 'रीडिंग इतिहास', 'Alerts & notifications': 'अलर्ट और सूचनाएँ', 'Updates about your bills, usage and service.': 'आपके बिल, उपयोग और सेवा के अपडेट।',
  },
}

interface LanguageContextValue { language: Language; setLanguage: (language: Language) => void; t: (text: string) => string }
const LanguageContext = createContext<LanguageContextValue | null>(null)

function initialLanguage(): Language {
  const saved = window.localStorage.getItem('mdms-language')
  return saved === 'kn' || saved === 'hi' ? saved : 'en'
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(initialLanguage)
  const t = useCallback((text: string) => labels[language][text] ?? text, [language])
  useEffect(() => {
    window.localStorage.setItem('mdms-language', language)
    document.documentElement.lang = language
  }, [language])
  const value = useMemo(() => ({ language, setLanguage, t }), [language, t])
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const value = useContext(LanguageContext)
  if (!value) throw new Error('useLanguage must be used inside LanguageProvider')
  return value
}
