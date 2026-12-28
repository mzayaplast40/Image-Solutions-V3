import type { Language } from '../types/tools.ts';

export interface EcosystemStrings {
  // Smart Tool Chaining
  nextStepTitle: string;
  nextStepSubtitle: string;
  readyFileLabel: string;
  openWithFileCta: string;
  dismissLabel: string;
  chainedBannerPrefix: string;
  clearChainOutput: string;
  // Ecosystem App Switcher
  switcherAriaLabel: string;
  switcherTitle: string;
  switcherSubtitle: string;
  currentPlatformTitle: string;
  currentPlatformDesc: (total: number, local: number, cloud: number) => string;
  activeNowBadge: string;
  openPlatformLabel: string;
  footerStatsSummary: (total: number, local: number, cloud: number) => string;
}

export const ECOSYSTEM_STRINGS: Record<Language, EcosystemStrings> = {
  ar: {
    nextStepTitle: 'الخطوة التالية المقترحة',
    nextStepSubtitle: 'مرّر الملف الناتج مباشرة إلى الأداة التالية دون إعادة تحميله أو رفعه يدوياً.',
    readyFileLabel: 'الملف الجاهز للتمرير',
    openWithFileCta: 'افتح بالملف جاهزاً',
    dismissLabel: 'إغلاق',
    chainedBannerPrefix: 'الملف جاهز تلقائياً داخل الأداة:',
    clearChainOutput: 'مسح الملف المحفوظ',
    switcherAriaLabel: 'التبديل بين منصات منظومة Functivo',
    switcherTitle: 'منظومة Functivo',
    switcherSubtitle: 'انتقل بسرعة بين منصاتنا المتكاملة',
    currentPlatformTitle: 'حلول الصور والملفات',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} أداة متخصصة (${local} محلية داخل المتصفح + ${
        cloud === 2 ? 'أداتان سحابيتان' : `${cloud} سحابية`
      }).`,
    activeNowBadge: 'نشط الآن',
    openPlatformLabel: 'فتح المنصة',
    footerStatsSummary: (total, local, cloud) =>
      `${total} أداة فعالة · ${local} معالجة محلية · ${
        cloud === 2 ? 'أداتان سحابيتان' : `${cloud} أدوات سحابية`
      }`,
  },
  en: {
    nextStepTitle: 'Suggested Next Step',
    nextStepSubtitle: 'Pass your output file straight into the next tool without downloading and re-uploading.',
    readyFileLabel: 'Ready to pass',
    openWithFileCta: 'Open with file ready',
    dismissLabel: 'Dismiss',
    chainedBannerPrefix: 'File ready automatically:',
    clearChainOutput: 'Clear saved file',
    switcherAriaLabel: 'Switch between Functivo ecosystem platforms',
    switcherTitle: 'Functivo Ecosystem',
    switcherSubtitle: 'Move quickly across our connected platforms',
    currentPlatformTitle: 'Image & File Solutions',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} specialized tools (${local} browser-local + ${cloud} cloud-assisted).`,
    activeNowBadge: 'Active now',
    openPlatformLabel: 'Open platform',
    footerStatsSummary: (total, local, cloud) =>
      `${total} active tools · ${local} local · ${cloud} cloud`,
  },
  es: {
    nextStepTitle: 'Siguiente paso sugerido',
    nextStepSubtitle: 'Pasa el archivo generado directamente a la siguiente herramienta sin descargarlo ni volver a subirlo.',
    readyFileLabel: 'Listo para pasar',
    openWithFileCta: 'Abrir con el archivo',
    dismissLabel: 'Cerrar',
    chainedBannerPrefix: 'Archivo listo automáticamente:',
    clearChainOutput: 'Limpiar archivo guardado',
    switcherAriaLabel: 'Cambiar entre plataformas del ecosistema Functivo',
    switcherTitle: 'Ecosistema Functivo',
    switcherSubtitle: 'Accede rápidamente a nuestras plataformas conectadas',
    currentPlatformTitle: 'Soluciones de Imagen y Archivos',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} herramientas especializadas (${local} locales en el navegador + ${cloud} en la nube).`,
    activeNowBadge: 'Activo ahora',
    openPlatformLabel: 'Abrir plataforma',
    footerStatsSummary: (total, local, cloud) =>
      `${total} herramientas activas · ${local} locales · ${cloud} en la nube`,
  },
  fr: {
    nextStepTitle: 'Étape suivante suggérée',
    nextStepSubtitle: 'Transférez directement votre fichier généré vers l’outil suivant sans téléchargement ni renvoi manuel.',
    readyFileLabel: 'Prêt à transférer',
    openWithFileCta: 'Ouvrir avec le fichier',
    dismissLabel: 'Fermer',
    chainedBannerPrefix: 'Fichier prêt automatiquement :',
    clearChainOutput: 'Effacer le fichier enregistré',
    switcherAriaLabel: 'Basculer entre les plateformes de l’écosystème Functivo',
    switcherTitle: 'Écosystème Functivo',
    switcherSubtitle: 'Accédez rapidement à nos plateformes connectées',
    currentPlatformTitle: 'Solutions Image & Fichiers',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} outils spécialisés (${local} locaux dans le navigateur + ${cloud} cloud).`,
    activeNowBadge: 'Actif',
    openPlatformLabel: 'Ouvrir',
    footerStatsSummary: (total, local, cloud) =>
      `${total} outils actifs · ${local} locaux · ${cloud} cloud`,
  },
  de: {
    nextStepTitle: 'Empfohlener nächster Schritt',
    nextStepSubtitle: 'Übergeben Sie die erzeugte Datei direkt an das nächste Tool ohne erneutes Hochladen.',
    readyFileLabel: 'Bereit zur Übergabe',
    openWithFileCta: 'Mit Datei öffnen',
    dismissLabel: 'Schließen',
    chainedBannerPrefix: 'Datei automatisch bereit:',
    clearChainOutput: 'Gespeicherte Datei löschen',
    switcherAriaLabel: 'Zwischen Functivo-Plattformen wechseln',
    switcherTitle: 'Functivo-Ökosystem',
    switcherSubtitle: 'Schnell zwischen unseren Plattformen wechseln',
    currentPlatformTitle: 'Bild- & Dateilösungen',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} spezialisierte Tools (${local} lokal im Browser + ${cloud} Cloud).`,
    activeNowBadge: 'Aktiv',
    openPlatformLabel: 'Öffnen',
    footerStatsSummary: (total, local, cloud) =>
      `${total} aktive Tools · ${local} lokal · ${cloud} Cloud`,
  },
  it: {
    nextStepTitle: 'Passaggio successivo suggerito',
    nextStepSubtitle: 'Invia subito il file generato allo strumento successivo senza scaricarlo e ricaricarlo.',
    readyFileLabel: 'Pronto per il passaggio',
    openWithFileCta: 'Apri con il file',
    dismissLabel: 'Chiudi',
    chainedBannerPrefix: 'File pronto automaticamente:',
    clearChainOutput: 'Cancella file salvato',
    switcherAriaLabel: 'Passa tra le piattaforme dell’ecosistema Functivo',
    switcherTitle: 'Ecosistema Functivo',
    switcherSubtitle: 'Naviga rapidamente tra le nostre piattaforme',
    currentPlatformTitle: 'Soluzioni Immagini e File',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} strumenti specializzati (${local} locali nel browser + ${cloud} cloud).`,
    activeNowBadge: 'Attivo',
    openPlatformLabel: 'Apri',
    footerStatsSummary: (total, local, cloud) =>
      `${total} strumenti attivi · ${local} locali · ${cloud} cloud`,
  },
  pt: {
    nextStepTitle: 'Próxima etapa sugerida',
    nextStepSubtitle: 'Envie o arquivo gerado diretamente para a próxima ferramenta sem baixar e reenviar.',
    readyFileLabel: 'Pronto para enviar',
    openWithFileCta: 'Abrir com o arquivo',
    dismissLabel: 'Fechar',
    chainedBannerPrefix: 'Arquivo pronto automaticamente:',
    clearChainOutput: 'Limpar arquivo salvo',
    switcherAriaLabel: 'Alternar entre plataformas do ecossistema Functivo',
    switcherTitle: 'Ecossistema Functivo',
    switcherSubtitle: 'Navegue rapidamente entre nossas plataformas',
    currentPlatformTitle: 'Soluções de Imagem e Arquivos',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} ferramentas especializadas (${local} locais no navegador + ${cloud} na nuvem).`,
    activeNowBadge: 'Ativo agora',
    openPlatformLabel: 'Abrir',
    footerStatsSummary: (total, local, cloud) =>
      `${total} ferramentas ativas · ${local} locais · ${cloud} na nuvem`,
  },
  ru: {
    nextStepTitle: 'Рекомендуемый следующий шаг',
    nextStepSubtitle: 'Передайте готовый файл сразу в следующий инструмент без повторного скачивания и загрузки.',
    readyFileLabel: 'Готово к передаче',
    openWithFileCta: 'Открыть с файлом',
    dismissLabel: 'Закрыть',
    chainedBannerPrefix: 'Файл готов автоматически:',
    clearChainOutput: 'Очистить сохранённый файл',
    switcherAriaLabel: 'Переключение между платформами экосистемы Functivo',
    switcherTitle: 'Экосистема Functivo',
    switcherSubtitle: 'Быстрый переход между нашими платформами',
    currentPlatformTitle: 'Решения для изображений и файлов',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} инструментов (${local} локально в браузере + ${cloud} облачных).`,
    activeNowBadge: 'Активно',
    openPlatformLabel: 'Открыть',
    footerStatsSummary: (total, local, cloud) =>
      `${total} инструментов · ${local} локально · ${cloud} в облаке`,
  },
  zh: {
    nextStepTitle: '推荐的下一步',
    nextStepSubtitle: '将生成的文件直接传递到下一个工具，无需手动下载再重新上传。',
    readyFileLabel: '待传递文件',
    openWithFileCta: '携带文件打开',
    dismissLabel: '关闭',
    chainedBannerPrefix: '文件已自动就绪：',
    clearChainOutput: '清除已保存文件',
    switcherAriaLabel: '切换 Functivo 生态平台',
    switcherTitle: 'Functivo 生态',
    switcherSubtitle: '在我们的集成平台间快速切换',
    currentPlatformTitle: '图像与文件解决方案',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} 款专业工具（${local} 款浏览器本地 + ${cloud} 款云端协作）。`,
    activeNowBadge: '当前使用',
    openPlatformLabel: '打开平台',
    footerStatsSummary: (total, local, cloud) =>
      `${total} 款可用工具 · ${local} 本地 · ${cloud} 云端`,
  },
  ja: {
    nextStepTitle: 'おすすめの次のステップ',
    nextStepSubtitle: '出力ファイルを再ダウンロード・再アップロードせずに次のツールへ直接渡せます。',
    readyFileLabel: '受け渡し準備完了',
    openWithFileCta: 'ファイルを渡して開く',
    dismissLabel: '閉じる',
    chainedBannerPrefix: 'ファイルが自動で準備されました：',
    clearChainOutput: '保存ファイルをクリア',
    switcherAriaLabel: 'Functivo エコシステムのプラットフォーム切替',
    switcherTitle: 'Functivo エコシステム',
    switcherSubtitle: '連携プラットフォーム間を素早く移動',
    currentPlatformTitle: '画像・ファイルソリューション',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} 種類の専門ツール（ローカル ${local} + クラウド ${cloud}）。`,
    activeNowBadge: '使用中',
    openPlatformLabel: '開く',
    footerStatsSummary: (total, local, cloud) =>
      `${total} ツール稼働中 · ローカル ${local} · クラウド ${cloud}`,
  },
  ko: {
    nextStepTitle: '추천 다음 단계',
    nextStepSubtitle: '결과 파일을 내려받아 다시 올릴 필요 없이 다음 도구로 바로 전달하세요.',
    readyFileLabel: '전달 준비됨',
    openWithFileCta: '파일 포함해 열기',
    dismissLabel: '닫기',
    chainedBannerPrefix: '파일이 자동으로 준비되었습니다:',
    clearChainOutput: '저장된 파일 지우기',
    switcherAriaLabel: 'Functivo 생태계 플랫폼 전환',
    switcherTitle: 'Functivo 생태계',
    switcherSubtitle: '연결된 플랫폼 간 빠르게 이동하세요',
    currentPlatformTitle: '이미지 및 파일 솔루션',
    currentPlatformDesc: (total, local, cloud) =>
      `${total}개의 전문 도구(브라우저 로컬 ${local}개 + 클라우드 ${cloud}개).`,
    activeNowBadge: '현재 사용 중',
    openPlatformLabel: '열기',
    footerStatsSummary: (total, local, cloud) =>
      `활성 도구 ${total}개 · 로컬 ${local} · 클라우드 ${cloud}`,
  },
  hi: {
    nextStepTitle: 'सुझाया गया अगला चरण',
    nextStepSubtitle: 'तैयार फ़ाइल को दोबारा डाउनलोड और अपलोड किए बिना सीधे अगले टूल में भेजें।',
    readyFileLabel: 'भेजने के लिए तैयार',
    openWithFileCta: 'फ़ाइल के साथ खोलें',
    dismissLabel: 'बंद करें',
    chainedBannerPrefix: 'फ़ाइल स्वतः तैयार है:',
    clearChainOutput: 'सहेजी गई फ़ाइल हटाएँ',
    switcherAriaLabel: 'Functivo इकोसिस्टम प्लेटफ़ॉर्म के बीच बदलें',
    switcherTitle: 'Functivo इकोसिस्टम',
    switcherSubtitle: 'हमारे जुड़े हुए प्लेटफ़ॉर्म पर तुरंत जाएँ',
    currentPlatformTitle: 'इमेज और फ़ाइल समाधान',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} विशेष टूल (${local} लोकल ब्राउज़र + ${cloud} क्लाउड)।`,
    activeNowBadge: 'अभी सक्रिय',
    openPlatformLabel: 'खोलें',
    footerStatsSummary: (total, local, cloud) =>
      `${total} सक्रिय टूल · ${local} लोकल · ${cloud} क्लाउड`,
  },
  bn: {
    nextStepTitle: 'প্রস্তাবিত পরবর্তী ধাপ',
    nextStepSubtitle: 'আউটপুট ফাইলটি ডাউনলোড ও পুনরায় আপলোড না করেই সরাসরি পরবর্তী টুলে পাঠান।',
    readyFileLabel: 'পাঠানোর জন্য প্রস্তুত',
    openWithFileCta: 'ফাইলসহ খুলুন',
    dismissLabel: 'বন্ধ করুন',
    chainedBannerPrefix: 'ফাইলটি স্বয়ংক্রিয়ভাবে প্রস্তুত:',
    clearChainOutput: 'সংরক্ষিত ফাইল মুছুন',
    switcherAriaLabel: 'Functivo ইকোসিস্টেম প্ল্যাটফর্ম পরিবর্তন করুন',
    switcherTitle: 'Functivo ইকোসিস্টেম',
    switcherSubtitle: 'আমাদের সংযুক্ত প্ল্যাটফর্মগুলোতে দ্রুত যান',
    currentPlatformTitle: 'ইমেজ ও ফাইল সমাধান',
    currentPlatformDesc: (total, local, cloud) =>
      `${total}টি বিশেষ টুল (${local}টি ব্রাউজার লোকাল + ${cloud}টি ক্লাউড)।`,
    activeNowBadge: 'এখন সক্রিয়',
    openPlatformLabel: 'খুলুন',
    footerStatsSummary: (total, local, cloud) =>
      `${total}টি সক্রিয় টুল · ${local}টি লোকাল · ${cloud}টি ক্লাউড`,
  },
  tr: {
    nextStepTitle: 'Önerilen Sonraki Adım',
    nextStepSubtitle: 'Oluşturulan dosyayı indirip yeniden yüklemeden doğrudan bir sonraki araca aktarın.',
    readyFileLabel: 'Aktarıma hazır',
    openWithFileCta: 'Dosyayla aç',
    dismissLabel: 'Kapat',
    chainedBannerPrefix: 'Dosya otomatik olarak hazır:',
    clearChainOutput: 'Kaydedilen dosyayı temizle',
    switcherAriaLabel: 'Functivo ekosistemi platformları arasında geçiş yap',
    switcherTitle: 'Functivo Ekosistemi',
    switcherSubtitle: 'Bağlı platformlarımız arasında hızla geçin',
    currentPlatformTitle: 'Görsel ve Dosya Çözümleri',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} özel araç (${local} yerel tarayıcı + ${cloud} bulut).`,
    activeNowBadge: 'Şu an aktif',
    openPlatformLabel: 'Aç',
    footerStatsSummary: (total, local, cloud) =>
      `${total} aktif araç · ${local} yerel · ${cloud} bulut`,
  },
  id: {
    nextStepTitle: 'Langkah Berikutnya yang Disarankan',
    nextStepSubtitle: 'Teruskan file hasil langsung ke alat berikutnya tanpa unduh dan unggah ulang.',
    readyFileLabel: 'Siap diteruskan',
    openWithFileCta: 'Buka dengan file siap',
    dismissLabel: 'Tutup',
    chainedBannerPrefix: 'File siap otomatis:',
    clearChainOutput: 'Hapus file tersimpan',
    switcherAriaLabel: 'Beralih antar platform ekosistem Functivo',
    switcherTitle: 'Ekosistem Functivo',
    switcherSubtitle: 'Pindah cepat di antara platform terhubung kami',
    currentPlatformTitle: 'Solusi Gambar & File',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} alat khusus (${local} lokal di browser + ${cloud} cloud).`,
    activeNowBadge: 'Aktif sekarang',
    openPlatformLabel: 'Buka',
    footerStatsSummary: (total, local, cloud) =>
      `${total} alat aktif · ${local} lokal · ${cloud} cloud`,
  },
  ur: {
    nextStepTitle: 'تجویز کردہ اگلا مرحلہ',
    nextStepSubtitle: 'تیار شدہ فائل کو دوبارہ ڈاؤن لوڈ اور اپ لوڈ کیے بغیر براہِ راست اگلے ٹول میں بھیجیں۔',
    readyFileLabel: 'منتقل کرنے کے لیے تیار',
    openWithFileCta: 'فائل کے ساتھ کھولیں',
    dismissLabel: 'بند کریں',
    chainedBannerPrefix: 'فائل خودکار طور پر تیار ہے:',
    clearChainOutput: 'محفوظ شدہ فائل صاف کریں',
    switcherAriaLabel: 'Functivo ایکو سسٹم کے پلیٹ فارمز کے درمیان سوئچ کریں',
    switcherTitle: 'Functivo ایکو سسٹم',
    switcherSubtitle: 'ہمارے منسلک پلیٹ فارمز پر تیزی سے جائیں',
    currentPlatformTitle: 'تصاویر اور فائلوں کے حل',
    currentPlatformDesc: (total, local, cloud) =>
      `${total} مخصوص ٹولز (${local} براؤزر میں مقامی + ${cloud} کلاؤڈ معاون)۔`,
    activeNowBadge: 'ابھی فعال',
    openPlatformLabel: 'پلیٹ فارم کھولیں',
    footerStatsSummary: (total, local, cloud) =>
      `${total} فعال ٹولز · ${local} مقامی · ${cloud} کلاؤڈ`,
  },
};
