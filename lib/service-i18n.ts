import type { Locale } from './i18n';
const en = {
  settings: 'Settings',
  managed:
    'Your inputs are sent to AI services to generate artwork, text and music.',
  visual: 'Artwork & stories',
  music: 'Sung music',
  ready: 'Ready',
  unavailableShort: 'Temporarily unavailable',
  checking: 'Checking…',
  unavailable:
    'The gift studio is temporarily unavailable. Your details are still here. Please try again later.',
  musicUnavailable:
    'The song studio is temporarily unavailable. You can still create gifts from the other cultures.',
  limit:
    'The studio is busy or has reached its daily limit. Please try again later.',
};
export const serviceMessages: Record<Locale, typeof en> = {
  en,
  ja: {
    settings: '設定',
    managed: '入力情報は、画像・文章・音楽のAI生成サービスへ送信されます。',
    visual: 'アート・物語',
    music: '歌声付きの音楽',
    ready: '利用できます',
    unavailableShort: '一時休止中',
    checking: '確認中…',
    unavailable:
      '生成サービスが一時的に利用できません。入力内容は残っています。時間をおいてお試しください。',
    musicUnavailable:
      '音楽の生成サービスが一時的に利用できません。他の文化の贈り物は作成できます。',
    limit:
      'ただいま混み合っているか、本日の生成上限に達しました。時間をおいてお試しください。',
  },
  es: {
    settings: 'Ajustes',
    managed:
      'Tus datos se envían a servicios de IA para generar imágenes, texto y música.',
    visual: 'Arte e historias',
    music: 'Música cantada',
    ready: 'Disponible',
    unavailableShort: 'No disponible temporalmente',
    checking: 'Comprobando…',
    unavailable:
      'El estudio no está disponible temporalmente. Tus datos se conservan. Inténtalo más tarde.',
    musicUnavailable:
      'El estudio musical no está disponible temporalmente. Puedes crear regalos de otras culturas.',
    limit:
      'El estudio está ocupado o ha alcanzado su límite diario. Inténtalo más tarde.',
  },
  pt: {
    settings: 'Configurações',
    managed:
      'Seus dados são enviados a serviços de IA para gerar imagens, texto e música.',
    visual: 'Arte e histórias',
    music: 'Música cantada',
    ready: 'Disponível',
    unavailableShort: 'Temporariamente indisponível',
    checking: 'Verificando…',
    unavailable:
      'O estúdio está temporariamente indisponível. Seus dados estão salvos na tela. Tente mais tarde.',
    musicUnavailable:
      'O estúdio musical está temporariamente indisponível. Você pode criar presentes de outras culturas.',
    limit:
      'O estúdio está ocupado ou atingiu o limite diário. Tente mais tarde.',
  },
  hi: {
    settings: 'सेटिंग',
    managed: 'आपकी जानकारी चित्र, लेखन और संगीत बनाने वाली AI सेवाओं को भेजी जाती है।',
    visual: 'कला और कहानियाँ',
    music: 'गायन वाला संगीत',
    ready: 'उपलब्ध',
    unavailableShort: 'अभी उपलब्ध नहीं',
    checking: 'जाँच जारी…',
    unavailable:
      'उपहार बनाने की सेवा अभी उपलब्ध नहीं है। आपकी जानकारी मौजूद है। कृपया बाद में प्रयास करें।',
    musicUnavailable:
      'गीत बनाने की सेवा अभी उपलब्ध नहीं है। आप दूसरी संस्कृतियों के उपहार बना सकते हैं।',
    limit: 'सेवा व्यस्त है या आज की सीमा पूरी हो गई है। कृपया बाद में प्रयास करें।',
  },
};
