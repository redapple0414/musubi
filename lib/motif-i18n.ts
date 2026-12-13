import type { Locale } from './i18n';
const en = {
  title: 'Your name → Steelpan notes',
  detail:
    'Musubi assigns the same note to the same letter. Tap a letter to hear its note. Up to eight letters form the motif that AI uses to arrange your intro.',
  note: 'Play note',
  error: 'This note could not play. Please tap again.',
};
export const motifMessages: Record<Locale, typeof en> = {
  en,
  ja: {
    title: 'あなたの名前 → Steelpanの音',
    detail:
      'musubiでは同じ文字に同じ音を割り当てます。文字をタップすると、その音を聴けます。先頭から最大8文字の音列をもとに、AIがイントロを編曲します。',
    note: '音を聴く',
    error: '音を再生できませんでした。もう一度タップしてください。',
  },
  es: {
    title: 'Tu nombre → notas de Steelpan',
    detail:
      'Musubi asigna la misma nota a la misma letra. Toca una letra para oírla. Hasta ocho letras forman el motivo que la IA usa para crear tu introducción.',
    note: 'Escuchar nota',
    error: 'No se pudo reproducir la nota. Toca de nuevo.',
  },
  pt: {
    title: 'Seu nome → notas de Steelpan',
    detail:
      'O musubi associa a mesma nota à mesma letra. Toque em uma letra para ouvi-la. Até oito letras formam o motivo que a IA usa para criar sua introdução.',
    note: 'Ouvir nota',
    error: 'Não foi possível tocar a nota. Toque novamente.',
  },
  hi: {
    title: 'आपका नाम → Steelpan के सुर',
    detail:
      'musubi में एक जैसे अक्षर को एक जैसा सुर मिलता है। अक्षर छूकर उसका सुर सुनें। पहले आठ अक्षरों तक की धुन से AI आपके गीत की शुरुआत सजाता है।',
    note: 'सुर सुनें',
    error: 'सुर नहीं बज सका। फिर छुएँ।',
  },
};
