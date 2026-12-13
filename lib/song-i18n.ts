import type { Locale } from './i18n';
const en = {
  title: 'Your Carnival Song',
  description:
    'A 30-second song that sings your name, your story and a message from your giver — with steelpan and a Soca-inspired rhythm.',
  intro: 'Your opening',
  verse: 'Your story',
  chorus: 'Your name',
  ending: 'From your giver',
  play: 'Play your song',
  pause: 'Pause',
  compose: 'Create the sung song',
  pending:
    'Your lyrics are ready. Your sung gift is complete when the music is ready.',
  song: 'Save full song · MP3',
  ringtone: 'Save chorus · ringtone',
  saving: 'Preparing audio…',
  error: 'The audio could not be played or saved. Please try again.',
  note: 'An original AI-generated song with vocals, inspired by Calypso, Steelpan and Soca. Ringtone setup depends on your device.',
  photo:
    'When photo reflection is on, this photo becomes the song’s cover and is included in the gift link.',
  connection:
    'Song creation needs OpenAI for lyrics and ElevenLabs for singing. Connect them in settings.',
  nickname: 'Your Calypso-inspired name',
};
export const songMessages: Record<Locale, typeof en> = {
  en,
  ja: {
    title: 'Your Carnival Song',
    description:
      'あなたの名前と出会いの物語、贈る人の気持ちを歌う30秒。SteelpanとSoca風のリズムに乗せた、歌声付きの一曲です。',
    intro: 'あなたの音',
    verse: '出会いの物語',
    chorus: '名前を歌うサビ',
    ending: '贈る人から',
    play: '曲を再生',
    pause: '一時停止',
    compose: '歌声付きの曲をつくる',
    pending:
      '歌詞ができました。楽曲の生成が完了すると、歌声付きの贈り物になります。',
    song: '完成曲を保存 · MP3',
    ringtone: 'サビを保存 · 着信音',
    saving: '音声を準備しています…',
    error: '音声を再生・保存できませんでした。もう一度お試しください。',
    note: 'Calypso・Steelpan・Socaに着想を得た、AIによるオリジナルの歌声付き楽曲です。着信音の設定方法は端末によって異なります。',
    photo:
      '写真の反映がオンの場合、この写真が曲のジャケットになり、贈り物のリンクにも含まれます。',
    connection:
      '歌詞にはOpenAI、歌声付きの楽曲にはElevenLabsの接続が必要です。設定から接続できます。',
    nickname: 'あなたのCalypso風の呼び名',
  },
  es: {
    title: 'Tu canción de Carnaval',
    description:
      'Una canción de 30 segundos que canta tu nombre, tu historia y un mensaje de quien te la regala, con steelpan y ritmo inspirado en Soca.',
    intro: 'Tu entrada',
    verse: 'Tu historia',
    chorus: 'Tu nombre',
    ending: 'De quien te la regala',
    play: 'Reproducir tu canción',
    pause: 'Pausar',
    compose: 'Crear la canción cantada',
    pending:
      'La letra está lista. Tu regalo estará completo cuando termine la música.',
    song: 'Guardar canción · MP3',
    ringtone: 'Guardar estribillo · tono',
    saving: 'Preparando audio…',
    error: 'No se pudo reproducir o guardar el audio. Inténtalo de nuevo.',
    note: 'Canción original con voz generada por IA, inspirada en Calypso, Steelpan y Soca. La configuración del tono depende del dispositivo.',
    photo:
      'Si activas el uso de la foto, será la portada y se incluirá en el enlace del regalo.',
    connection:
      'Conecta OpenAI para la letra y ElevenLabs para el canto en ajustes.',
    nickname: 'Tu apodo inspirado en Calypso',
  },
  pt: {
    title: 'Sua canção de Carnaval',
    description:
      'Uma canção de 30 segundos que canta seu nome, sua história e uma mensagem de quem presenteia, com steelpan e ritmo inspirado na Soca.',
    intro: 'Sua entrada',
    verse: 'Sua história',
    chorus: 'Seu nome',
    ending: 'De quem presenteia',
    play: 'Ouvir sua canção',
    pause: 'Pausar',
    compose: 'Criar a canção com voz',
    pending:
      'A letra está pronta. Seu presente estará completo quando a música ficar pronta.',
    song: 'Salvar canção · MP3',
    ringtone: 'Salvar refrão · toque',
    saving: 'Preparando áudio…',
    error: 'Não foi possível reproduzir ou salvar o áudio. Tente novamente.',
    note: 'Canção original com voz gerada por IA, inspirada em Calypso, Steelpan e Soca. A configuração do toque depende do aparelho.',
    photo:
      'Com o uso da foto ativado, ela será a capa e fará parte do link do presente.',
    connection:
      'Conecte OpenAI para a letra e ElevenLabs para o canto nos ajustes.',
    nickname: 'Seu apelido inspirado em Calypso',
  },
  hi: {
    title: 'आपका कार्निवल गीत',
    description:
      '30 सेकंड का गीत जिसमें आपका नाम, आपकी मुलाकात और देने वाले का संदेश गाया जाता है — steelpan और Soca से प्रेरित लय के साथ।',
    intro: 'आपकी शुरुआत',
    verse: 'आपकी कहानी',
    chorus: 'आपका नाम',
    ending: 'देने वाले से',
    play: 'अपना गीत सुनें',
    pause: 'रोकें',
    compose: 'गायन वाला गीत बनाएं',
    pending: 'बोल तैयार हैं। संगीत तैयार होने पर आपका उपहार पूरा होगा।',
    song: 'पूरा गीत सहेजें · MP3',
    ringtone: 'मुखड़ा सहेजें · रिंगटोन',
    saving: 'ऑडियो तैयार हो रहा है…',
    error: 'ऑडियो चलाया या सहेजा नहीं जा सका। फिर कोशिश करें।',
    note: 'Calypso, Steelpan और Soca से प्रेरित, AI द्वारा बनाया गया मौलिक गायन वाला गीत। रिंगटोन की सेटिंग डिवाइस पर निर्भर है।',
    photo:
      'फोटो का उपयोग चालू होने पर यह गीत का कवर बनेगी और उपहार लिंक में शामिल होगी।',
    connection: 'बोल के लिए OpenAI और गायन के लिए ElevenLabs को सेटिंग में जोड़ें।',
    nickname: 'आपका Calypso से प्रेरित उपनाम',
  },
};
