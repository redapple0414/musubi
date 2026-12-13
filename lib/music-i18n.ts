import type { Locale } from './i18n';
const en = {
  choose: 'Choose their sound',
  steelpan: 'Name in Steelpan Notes',
  soca: 'Soca Personality Playlist',
  calypso: 'Calypso · AI song',
  birthday: 'Birthday (optional)',
  time: 'Morning person or night owl?',
  morning: 'Morning',
  night: 'Night',
  dance: 'How do you like to dance?',
  sway: 'A gentle sway',
  jump: 'Jump into the party',
  panStory:
    'Each letter becomes a note in your own short melody. Tap the letters to hear the connection.',
  socaStory:
    'Three short original Soca-inspired instrumentals, shaped by your answers and your name.',
  giverStory: 'The closing note and arrangement carry a little of the giver:',
  playAll: 'Play all three',
  download: 'Save WAV',
  notification: 'Save short notification sound',
  note: 'Synthesized sounds inspired by steelpan and Soca; these are original app compositions, not recordings of a steelband or existing songs.',
  ringtone:
    'Save the audio, then set it as a ringtone or notification sound using your device’s options. Available settings vary by device.',
  first: 'Your opening',
  second: 'Your dance floor',
  third: 'Your closing',
  about: 'Discover the music',
  source:
    'Steelpan is the national instrument of Trinidad and Tobago. Soca emerged in the 1970s through Lord Shorty’s experiments with calypso and East Indian rhythms.',
  blocked:
    'The image service declined this photo or gift description in its safety check. It does not reveal the exact reason. Please review the photo and description before making a new request.',
  edit: 'Review photo and details',
  photoMusic:
    'These sounds use the name, birthday and music preferences. The photo stays in the encounter record.',
  playError: 'Audio could not play. Try the play control or save the WAV file.',
};
export const musicMessages: Record<Locale, typeof en> = {
  en,
  ja: {
    choose: '贈る音を選ぶ',
    steelpan: 'Name in Steelpan Notes',
    soca: 'Soca Personality Playlist',
    calypso: 'Calypso · AIの歌',
    birthday: '誕生日（任意）',
    time: '朝型？ 夜型？',
    morning: '朝型',
    night: '夜型',
    dance: 'どんなダンスが好き？',
    sway: 'ゆったり揺れる',
    jump: '元気に踊る',
    panStory:
      '名前の一文字ずつが音符になり、あなただけの短いメロディを作ります。文字に触れて音を聴いてみてください。',
    socaStory:
      '名前と2つの回答から作る、Socaに着想を得た短いオリジナルのインストゥルメンタル3曲。',
    giverStory: '最後の音やアレンジには、贈る人らしさも込めています：',
    playAll: '3曲続けて再生',
    download: 'WAVを保存',
    notification: '短い通知音を保存',
    note: 'SteelpanとSocaに着想を得た合成音によるオリジナル曲です。実際の楽団の録音や既存の楽曲ではありません。',
    ringtone:
      '音声を保存した後、端末の機能で着信音・通知音に設定できます。利用できる設定は端末によって異なります。',
    first: 'あなたのオープニング',
    second: 'あなたのダンスフロア',
    third: 'あなたのエンディング',
    about: '音楽の背景を知る',
    source:
      'Steelpanはトリニダード・トバゴの国民楽器。Socaは1970年代、Lord Shortyがカリプソと東インド系のリズムを組み合わせる中で生まれました。',
    blocked:
      '画像生成サービスの安全判定により、この写真または贈り物の説明は受け付けられませんでした。詳しい理由は返されていません。写真と説明を確認してから、新しく作成してください。',
    edit: '写真と内容を見直す',
    photoMusic:
      'この音楽では名前・誕生日・音楽の好みを使います。写真は出会いの記録に保存します。',
    playError:
      '音声を再生できませんでした。再生ボタンを押すか、WAVを保存してください。',
  },
  es: {
    choose: 'Elige su sonido',
    steelpan: 'Name in Steelpan Notes',
    soca: 'Soca Personality Playlist',
    calypso: 'Calypso · Canción con IA',
    birthday: 'Cumpleaños (opcional)',
    time: '¿De mañana o de noche?',
    morning: 'Mañana',
    night: 'Noche',
    dance: '¿Cómo te gusta bailar?',
    sway: 'Con suavidad',
    jump: 'Con mucha energía',
    panStory:
      'Cada letra se convierte en una nota de tu melodía. Toca las letras para escucharlas.',
    socaStory:
      'Tres instrumentales breves originales inspirados en Soca, creados con tu nombre y tus respuestas.',
    giverStory: 'La nota final y el arreglo también reflejan a quien regala:',
    playAll: 'Reproducir las tres',
    download: 'Guardar WAV',
    notification: 'Guardar sonido breve',
    note: 'Sonidos sintetizados inspirados en steelpan y Soca. Son composiciones originales de la app, no grabaciones ni canciones existentes.',
    ringtone:
      'Guarda el audio y utiliza las opciones de tu dispositivo para configurarlo como tono o notificación. Las opciones varían.',
    first: 'Tu apertura',
    second: 'Tu pista de baile',
    third: 'Tu cierre',
    about: 'Conoce la música',
    source:
      'El steelpan es el instrumento nacional de Trinidad y Tobago. Soca surgió en los años 70 de los experimentos de Lord Shorty con calypso y ritmos de la India.',
    blocked:
      'La revisión de seguridad del servicio rechazó la foto o descripción. No se proporciona el motivo exacto. Revisa ambos antes de crear una nueva solicitud.',
    edit: 'Revisar foto y detalles',
    photoMusic:
      'Estos sonidos usan el nombre, cumpleaños y preferencias musicales. La foto permanece en el encuentro.',
    playError:
      'No se pudo reproducir. Usa el control de audio o guarda el WAV.',
  },
  pt: {
    choose: 'Escolha o som',
    steelpan: 'Name in Steelpan Notes',
    soca: 'Soca Personality Playlist',
    calypso: 'Calypso · Música com IA',
    birthday: 'Aniversário (opcional)',
    time: 'Manhã ou noite?',
    morning: 'Manhã',
    night: 'Noite',
    dance: 'Como gosta de dançar?',
    sway: 'Balançar suavemente',
    jump: 'Com muita energia',
    panStory:
      'Cada letra vira uma nota da sua melodia. Toque nas letras para ouvir.',
    socaStory:
      'Três instrumentais curtos e originais inspirados em Soca, criados com seu nome e suas respostas.',
    giverStory: 'A nota final e o arranjo também refletem quem presenteia:',
    playAll: 'Tocar as três',
    download: 'Salvar WAV',
    notification: 'Salvar som curto',
    note: 'Sons sintetizados inspirados em steelpan e Soca. São composições originais do app, não gravações ou músicas existentes.',
    ringtone:
      'Salve o áudio e use as opções do aparelho para defini-lo como toque ou notificação. As opções variam.',
    first: 'Sua abertura',
    second: 'Sua pista de dança',
    third: 'Seu encerramento',
    about: 'Conheça a música',
    source:
      'Steelpan é o instrumento nacional de Trinidad e Tobago. Soca surgiu nos anos 70 das experiências de Lord Shorty com calypso e ritmos indianos.',
    blocked:
      'A análise de segurança do serviço recusou a foto ou descrição. O motivo exato não foi informado. Revise os dados antes de criar um novo pedido.',
    edit: 'Revisar foto e detalhes',
    photoMusic:
      'Estes sons usam nome, aniversário e preferências musicais. A foto fica no registro do encontro.',
    playError:
      'Não foi possível tocar. Use o controle de áudio ou salve o WAV.',
  },
  hi: {
    choose: 'उनके लिए धुन चुनें',
    steelpan: 'Name in Steelpan Notes',
    soca: 'Soca Personality Playlist',
    calypso: 'Calypso · AI गीत',
    birthday: 'जन्मदिन (वैकल्पिक)',
    time: 'सुबह पसंद है या रात?',
    morning: 'सुबह',
    night: 'रात',
    dance: 'कैसा नृत्य पसंद है?',
    sway: 'हल्का झूमना',
    jump: 'जोश से नाचना',
    panStory: 'नाम का हर अक्षर आपकी धुन का एक सुर बनता है। अक्षरों को छूकर सुनें।',
    socaStory: 'आपके नाम और उत्तरों से बनी Soca से प्रेरित तीन छोटी मौलिक वाद्य धुनें।',
    giverStory: 'आखिरी सुर और संगीत में देने वाले की भी झलक है:',
    playAll: 'तीनों सुनें',
    download: 'WAV सहेजें',
    notification: 'छोटी सूचना धुन सहेजें',
    note: 'Steelpan और Soca से प्रेरित संश्लेषित ध्वनियाँ। ये ऐप की मौलिक रचनाएँ हैं, किसी बैंड की रिकॉर्डिंग या मौजूदा गीत नहीं।',
    ringtone:
      'ऑडियो सहेजकर अपने उपकरण के विकल्पों से रिंगटोन या सूचना ध्वनि बनाएँ। विकल्प उपकरण पर निर्भर हैं।',
    first: 'आपकी शुरुआत',
    second: 'आपका डांस फ़्लोर',
    third: 'आपका समापन',
    about: 'संगीत को जानें',
    source:
      'Steelpan त्रिनिदाद और टोबैगो का राष्ट्रीय वाद्य है। Soca 1970 के दशक में Lord Shorty के calypso और भारतीय ताल के प्रयोगों से उभरा।',
    blocked:
      'चित्र सेवा की सुरक्षा जाँच ने फोटो या विवरण स्वीकार नहीं किया। सटीक कारण नहीं दिया गया। नया अनुरोध बनाने से पहले फोटो और विवरण जाँचें।',
    edit: 'फोटो और विवरण जाँचें',
    photoMusic:
      'ये धुनें नाम, जन्मदिन और संगीत पसंद से बनती हैं। फोटो मुलाकात के रिकॉर्ड में रहती है।',
    playError: 'ऑडियो नहीं चला। प्ले दबाएँ या WAV सहेजें।',
  },
};
