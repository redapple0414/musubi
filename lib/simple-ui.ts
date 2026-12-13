import type { Locale } from './i18n';

export const extraWithoutPhoto: Record<Locale, string> = {
  ja: '追加情報（任意）',
  en: 'More details (optional)',
  es: 'Más detalles (opcional)',
  pt: 'Mais detalhes (opcional)',
  hi: 'अन्य जानकारी (वैकल्पिक)',
};

export const cultureDetails: Record<Locale, string> = {
  ja: '文化の背景を知る',
  en: 'Explore the culture',
  es: 'Conocer la cultura',
  pt: 'Conhecer a cultura',
  hi: 'संस्कृति के बारे में जानें',
};

export const simpleUi: Record<
  Locale,
  {
    next: string;
    you: string;
    recipient: string;
    extra: string;
    meaning: string;
    culture: string;
    other: string;
    collection: string;
    nameHint: string;
    likesHint: string;
    placeHint: string;
    pronunciationHint: string;
    wishHint: string;
  }
> = {
  ja: {
    next: '次へ',
    you: '贈る人',
    recipient: '贈る相手',
    extra: '写真・追加情報（任意）',
    meaning: '作品の意味',
    culture: '文化とサンプル',
    other: 'その他',
    collection: '出会った人の記録',
    nameHint: '例：Alex',
    likesHint: '例：猫、海',
    placeHint: '例：AFSの交流会',
    pronunciationHint: '例：アレックス',
    wishHint: '例：留学の成功',
  },
  en: {
    next: 'Continue',
    you: 'From you',
    recipient: 'For them',
    extra: 'Photo & more (optional)',
    meaning: 'Meaning of this gift',
    culture: 'Culture & samples',
    other: 'More',
    collection: 'Record this person',
    nameHint: 'e.g. Alex',
    likesHint: 'e.g. cats, football, the sea',
    placeHint: 'e.g. a school in New York',
    pronunciationHint: 'e.g. Alex: AL-eks',
    wishHint: 'e.g. Enjoy your next adventure',
  },
  es: {
    next: 'Continuar',
    you: 'De tu parte',
    recipient: 'Para esa persona',
    extra: 'Foto y más (opcional)',
    meaning: 'Significado del regalo',
    culture: 'Cultura y ejemplos',
    other: 'Más',
    collection: 'Guardar a esta persona',
    nameHint: 'Ej.: Alex',
    likesHint: 'Ej.: gatos, fútbol, el mar',
    placeHint: 'Ej.: una escuela en Nueva York',
    pronunciationHint: 'Ej.: Alex: Á-leks',
    wishHint: 'Ej.: Que disfrutes tu próxima aventura',
  },
  pt: {
    next: 'Continuar',
    you: 'De você',
    recipient: 'Para a pessoa',
    extra: 'Foto e mais (opcional)',
    meaning: 'Significado do presente',
    culture: 'Cultura e exemplos',
    other: 'Mais',
    collection: 'Registrar esta pessoa',
    nameHint: 'Ex.: Alex',
    likesHint: 'Ex.: gatos, futebol, o mar',
    placeHint: 'Ex.: uma escola em Nova York',
    pronunciationHint: 'Ex.: Alex: Á-leks',
    wishHint: 'Ex.: Que você aproveite sua próxima aventura',
  },
  hi: {
    next: 'आगे बढ़ें',
    you: 'आपकी ओर से',
    recipient: 'किसके लिए',
    extra: 'फोटो और अन्य जानकारी (वैकल्पिक)',
    meaning: 'उपहार का अर्थ',
    culture: 'संस्कृति और उदाहरण',
    other: 'अन्य',
    collection: 'इस व्यक्ति को सहेजें',
    nameHint: 'जैसे: Alex',
    likesHint: 'जैसे: बिल्ली, फुटबॉल, समुद्र',
    placeHint: 'जैसे: न्यूयॉर्क का कोई स्कूल',
    pronunciationHint: 'जैसे: Alex: ऐलेक्स',
    wishHint: 'जैसे: तुम्हारा अगला सफ़र खुशियों से भरा हो',
  },
};
