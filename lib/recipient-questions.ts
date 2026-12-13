import type { Locale } from './i18n';
export const recipientQuestionFields = [
  'name',
  'pronunciation',
  'country',
  'likes',
  'place',
  'wish',
  'goal',
  'photo',
  'giftLanguage',
  'scotland',
] as const;
export type RecipientQuestionField = (typeof recipientQuestionFields)[number];
export function isRecipientQuestionField(
  raw: unknown,
): raw is RecipientQuestionField {
  return (
    typeof raw === 'string' &&
    (recipientQuestionFields as readonly string[]).includes(raw)
  );
}
export function focusedRecipientQuestion(
  target: EventTarget | null,
): RecipientQuestionField | undefined {
  if (!target || typeof (target as Element).closest !== 'function')
    return undefined;
  const field = (target as Element).closest<HTMLElement>(
    '[data-recipient-question]',
  )?.dataset.recipientQuestion;
  return isRecipientQuestionField(field) ? field : undefined;
}
export const recipientQuestions: Record<
  Locale,
  {
    help: string;
    askIn: string;
    language: string;
    questions: Record<RecipientQuestionField, string>;
  }
> = {
  en: {
    help: 'Not sure how to ask?',
    askIn: 'Ask in',
    language: 'Question language',
    questions: {
      name: 'What is your name?',
      pronunciation: 'How do you pronounce your name?',
      country: 'Where are you from?',
      likes: 'What do you like?',
      place: 'Where did we meet?',
      wish: 'What would you like to wish for?',
      goal: 'What goal would you like to achieve?',
      photo: 'May I use your photo to make this gift?',
      giftLanguage: 'Which language would you like for your gift?',
      scotland:
        'Are there any family or Scottish roots you would like to include?',
    },
  },
  ja: {
    help: '聞き方に迷ったら',
    askIn: '相手に聞く',
    language: '質問の言語',
    questions: {
      name: '名前を教えてもらえますか？',
      pronunciation: '名前はどう発音しますか？',
      country: 'どこの出身ですか？',
      likes: '好きなものは何ですか？',
      place: '私たちはどこで出会いましたか？',
      wish: 'どんな願いを込めたいですか？',
      goal: 'かなえたい目標はありますか？',
      photo: 'この贈り物を作るために、写真を使ってもいいですか？',
      giftLanguage: '贈り物は何語がいいですか？',
      scotland: '取り入れたい家族やスコットランドとのつながりはありますか？',
    },
  },
  es: {
    help: '¿No sabes cómo preguntar?',
    askIn: 'Preguntar en',
    language: 'Idioma de las preguntas',
    questions: {
      name: '¿Cómo te llamas?',
      pronunciation: '¿Cómo se pronuncia tu nombre?',
      country: '¿De dónde eres?',
      likes: '¿Qué te gusta?',
      place: '¿Dónde nos conocimos?',
      wish: '¿Qué te gustaría desear?',
      goal: '¿Qué meta te gustaría alcanzar?',
      photo: '¿Puedo usar tu foto para crear este regalo?',
      giftLanguage: '¿En qué idioma te gustaría recibir tu regalo?',
      scotland:
        '¿Hay alguna conexión familiar o con Escocia que te gustaría incluir?',
    },
  },
  pt: {
    help: 'Não sabe como perguntar?',
    askIn: 'Perguntar em',
    language: 'Idioma das perguntas',
    questions: {
      name: 'Qual é o seu nome?',
      pronunciation: 'Como se pronuncia o seu nome?',
      country: 'De onde você é?',
      likes: 'Do que você gosta?',
      place: 'Onde nos conhecemos?',
      wish: 'Que desejo você gostaria de fazer?',
      goal: 'Que objetivo você gostaria de alcançar?',
      photo: 'Posso usar sua foto para criar este presente?',
      giftLanguage: 'Em que idioma você gostaria de receber seu presente?',
      scotland:
        'Há alguma ligação familiar ou com a Escócia que você gostaria de incluir?',
    },
  },
  hi: {
    help: 'कैसे पूछें?',
    askIn: 'इस भाषा में पूछें',
    language: 'सवालों की भाषा',
    questions: {
      name: 'आपका नाम क्या है?',
      pronunciation: 'आपके नाम का उच्चारण कैसे होता है?',
      country: 'आप कहाँ से हैं?',
      likes: 'आपको क्या पसंद है?',
      place: 'हम कहाँ मिले थे?',
      wish: 'आप क्या कामना करना चाहेंगे?',
      goal: 'आप कौन-सा लक्ष्य हासिल करना चाहेंगे?',
      photo: 'क्या मैं यह उपहार बनाने के लिए आपकी फ़ोटो इस्तेमाल कर सकती हूँ?',
      giftLanguage: 'आप अपना उपहार किस भाषा में चाहेंगे?',
      scotland: 'क्या आप अपने परिवार या स्कॉटलैंड से जुड़ी कोई बात शामिल करना चाहेंगे?',
    },
  },
};
