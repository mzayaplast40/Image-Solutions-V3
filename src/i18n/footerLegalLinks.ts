import type { Language } from '../types/tools.ts';

export interface FooterLegalLabels {
  privacy: string;
  terms: string;
  about: string;
}

/**
 * Lightweight subset of legal navigation labels for the global Footer so
 * the full 16-language legalContent.ts bundle stays lazy-loaded inside
 * PrivacyPolicyPage, TermsPage, and AboutContactPage.
 */
export const FOOTER_LEGAL_LABELS: Record<Language, FooterLegalLabels> = {
  ar: { privacy: 'سياسة الخصوصية', terms: 'شروط الاستخدام', about: 'عن المنصة وتواصل معنا' },
  en: { privacy: 'Privacy Policy', terms: 'Terms of Use', about: 'About & Contact' },
  es: { privacy: 'Política de privacidad', terms: 'Términos de uso', about: 'Acerca de y Contacto' },
  fr: { privacy: 'Politique de confidentialité', terms: 'Conditions d’utilisation', about: 'À propos et Contact' },
  de: { privacy: 'Datenschutz', terms: 'Nutzungsbedingungen', about: 'Über uns & Kontakt' },
  pt: { privacy: 'Política de Privacidade', terms: 'Termos de Uso', about: 'Sobre e Contato' },
  hi: { privacy: 'गोपनीयता नीति', terms: 'उपयोग की शर्तें', about: 'हमारे बारे में और संपर्क' },
  ru: { privacy: 'Политика конфиденциальности', terms: 'Условия использования', about: 'О нас и контакты' },
  zh: { privacy: '隐私政策', terms: '使用条款', about: '关于与联系' },
  ja: { privacy: 'プライバシーポリシー', terms: '利用規約', about: '当サイトについて・お問い合わせ' },
  ko: { privacy: '개인정보처리방침', terms: '이용약관', about: '소개 및 문의' },
  tr: { privacy: 'Gizlilik Politikası', terms: 'Kullanım Koşulları', about: 'Hakkımızda ve İletişim' },
  it: { privacy: 'Informativa sulla privacy', terms: 'Termini di utilizzo', about: 'Chi siamo e contatti' },
  bn: { privacy: 'গোপনীয়তা নীতি', terms: 'ব্যবহারের শর্তাবলি', about: 'আমাদের সম্পর্কে ও যোগাযোগ' },
  id: { privacy: 'Kebijakan Privasi', terms: 'Ketentuan Penggunaan', about: 'Tentang & Kontak' },
  ur: { privacy: 'رازداری کی پالیسی', terms: 'استعمال کی شرائط', about: 'تعارف اور رابطہ' },
};
