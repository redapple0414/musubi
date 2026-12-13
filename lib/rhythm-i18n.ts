import type { Locale } from './i18n';
const en = {
  title: 'Your Name in Rhythm',
  story:
    'One musical gift: a playful Calypso-style nickname, your name in steelpan-inspired notes, and a Soca-inspired rhythm shaped by your dance energy.',
  giver: 'The final two notes are a musical reply from the giver’s name:',
  name: 'Your name',
  rhythm: 'Your rhythm',
  closing: 'From your giver',
  save: 'Save your song · WAV',
  nickname: 'Your original Calypso-style name',
  nicknameNote:
    'An invented name for this gift, inspired by your name and likes.',
};
export const rhythmMessages: Record<Locale, typeof en> = {
  en,
  ja: {
    title: 'Your Name in Rhythm',
    story:
      'Calypso風の呼び名、名前を音にしたSteelpan風のメロディ、踊り方の好みを映したSoca風のリズム。一つの音楽ギフトに込めます。',
    giver: '最後の2音は、贈る人の名前から作った返事です：',
    name: 'あなたの名前',
    rhythm: 'あなたのリズム',
    closing: '贈る人から',
    save: '曲を保存 · WAV',
    nickname: 'あなたのCalypso風の呼び名',
    nicknameNote: '名前と好きなものから、この贈り物のために作った呼び名です。',
  },
  es: {
    title: 'Tu nombre en ritmo',
    story:
      'Un solo regalo musical: un apodo al estilo Calypso, tu nombre en notas inspiradas en el steelpan y un ritmo inspirado en la Soca según tu energía al bailar.',
    giver:
      'Las dos notas finales responden con el nombre de quien te lo regala:',
    name: 'Tu nombre',
    rhythm: 'Tu ritmo',
    closing: 'De quien te lo regala',
    save: 'Guardar tu canción · WAV',
    nickname: 'Tu apodo original al estilo Calypso',
    nicknameNote:
      'Un apodo inventado para este regalo, inspirado en tu nombre y tus gustos.',
  },
  pt: {
    title: 'Seu nome em ritmo',
    story:
      'Um único presente musical: um apelido no estilo Calypso, seu nome em notas inspiradas no steelpan e um ritmo inspirado na Soca conforme sua energia ao dançar.',
    giver: 'As duas notas finais respondem com o nome de quem presenteia:',
    name: 'Seu nome',
    rhythm: 'Seu ritmo',
    closing: 'De quem presenteia',
    save: 'Salvar sua música · WAV',
    nickname: 'Seu apelido original no estilo Calypso',
    nicknameNote:
      'Um apelido criado para este presente, inspirado no seu nome e nos seus gostos.',
  },
  hi: {
    title: 'आपका नाम, आपकी लय',
    story:
      'एक संगीत उपहार: Calypso शैली का उपनाम, आपके नाम से steelpan से प्रेरित धुन और आपके नृत्य के अंदाज़ पर बनी Soca से प्रेरित लय।',
    giver: 'अंतिम दो सुर उपहार देने वाले के नाम से बना जवाब हैं:',
    name: 'आपका नाम',
    rhythm: 'आपकी लय',
    closing: 'उपहार देने वाले से',
    save: 'अपना संगीत सहेजें · WAV',
    nickname: 'आपका नया Calypso शैली का नाम',
    nicknameNote: 'आपके नाम और पसंद से प्रेरित, इस उपहार के लिए बनाया गया उपनाम।',
  },
};
