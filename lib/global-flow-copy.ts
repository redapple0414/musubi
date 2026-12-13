import type { Locale } from './i18n';
export const globalFlowCopy: Record<
  Locale,
  {
    choose: string;
    bio: string;
    what: string;
    make: string;
    next: string;
    back: string;
    explanation: string;
    nameHint: string;
    likesHint: string;
    placeHint: string;
    wishHint: string;
    retryAudio: string;
    insufficientCredits: string;
    supportedCountries: string;
  }
> = {
  ja: {
    supportedCountries: '現在対応している国',
    insufficientCredits: 'この贈り物をつくるための残り回数が足りません。',
    retryAudio: '音声をもう一度つくる',
    choose: '贈り物を選ぶ',
    bio: '自己紹介',
    what: 'どんな文化？',
    make: 'つくれる贈り物',
    next: '情報を入力へ',
    back: '贈り物を選び直す',
    explanation: '贈り物の表示言語',
    nameHint: '例：Alex',
    likesHint: '例：猫、海',
    placeHint: '例：AFSの交流会',
    wishHint: '例：留学の成功',
  },
  en: {
    supportedCountries: 'Currently supported countries',
    insufficientCredits:
      'You do not have enough generations left for this gift.',
    retryAudio: 'Try creating the audio again',
    choose: 'Choose a gift',
    bio: 'Introduction',
    what: 'About this culture',
    make: 'Your gift',
    next: 'Continue to details',
    back: 'Choose another gift',
    explanation: 'Gift display language',
    nameHint: 'e.g. Alex',
    likesHint: 'e.g. cats, the sea',
    placeHint: 'e.g. an AFS exchange event',
    wishHint: 'e.g. a wonderful exchange year',
  },
  es: {
    supportedCountries: 'Países disponibles actualmente',
    insufficientCredits: 'No quedan suficientes generaciones para este regalo.',
    retryAudio: 'Volver a crear el audio',
    choose: 'Elige un regalo',
    bio: 'Presentación',
    what: 'Sobre esta cultura',
    make: 'Tu regalo',
    next: 'Continuar a los datos',
    back: 'Elegir otro regalo',
    explanation: 'Idioma de visualización del regalo',
    nameHint: 'p. ej. Alex',
    likesHint: 'p. ej. gatos, el mar',
    placeHint: 'p. ej. un encuentro de AFS',
    wishHint: 'p. ej. un gran intercambio',
  },
  pt: {
    supportedCountries: 'Países disponíveis atualmente',
    insufficientCredits:
      'Você não tem gerações suficientes para este presente.',
    retryAudio: 'Criar o áudio novamente',
    choose: 'Escolha um presente',
    bio: 'Apresentação',
    what: 'Sobre esta cultura',
    make: 'Seu presente',
    next: 'Continuar para os detalhes',
    back: 'Escolher outro presente',
    explanation: 'Idioma de exibição do presente',
    nameHint: 'ex.: Alex',
    likesHint: 'ex.: gatos, o mar',
    placeHint: 'ex.: um encontro da AFS',
    wishHint: 'ex.: um ótimo intercâmbio',
  },
  hi: {
    supportedCountries: 'फ़िलहाल उपलब्ध देश',
    insufficientCredits: 'इस उपहार के लिए पर्याप्त निर्माण शेष नहीं हैं।',
    retryAudio: 'ऑडियो फिर से बनाएँ',
    choose: 'एक उपहार चुनें',
    bio: 'परिचय',
    what: 'इस संस्कृति के बारे में',
    make: 'आपका उपहार',
    next: 'जानकारी भरें',
    back: 'दूसरा उपहार चुनें',
    explanation: 'उपहार दिखाने की भाषा',
    nameHint: 'जैसे: Alex',
    likesHint: 'जैसे: बिल्लियाँ, समुद्र',
    placeHint: 'जैसे: AFS कार्यक्रम',
    wishHint: 'जैसे: सफल छात्र आदान-प्रदान',
  },
};
