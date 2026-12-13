import type { Locale } from './i18n';

const en = {
  menu: 'Gift options',
  remove: 'Remove from collection',
  confirm: 'Remove this gift from your collection?',
  description:
    'Only your saved copy will be removed. The sender’s gift will remain.',
  cancel: 'Cancel',
  removing: 'Removing…',
  failed: 'Could not remove the gift. Please try again.',
};

export const receivedRemovalCopy: Record<Locale, typeof en> = {
  en,
  ja: {
    menu: '贈り物のメニュー',
    remove: '一覧から外す',
    confirm: 'この贈り物を一覧から外しますか？',
    description: '自分の一覧から外します。贈った人の作品は残ります。',
    cancel: 'キャンセル',
    removing: '一覧から外しています…',
    failed: '一覧から外せませんでした。もう一度お試しください。',
  },
  es: {
    menu: 'Opciones del regalo',
    remove: 'Quitar de la colección',
    confirm: '¿Quitar este regalo de tu colección?',
    description:
      'Solo se quitará tu copia guardada. El regalo de quien lo envió se conservará.',
    cancel: 'Cancelar',
    removing: 'Quitando…',
    failed: 'No se pudo quitar el regalo. Inténtalo de nuevo.',
  },
  pt: {
    menu: 'Opções do presente',
    remove: 'Remover da coleção',
    confirm: 'Remover este presente da sua coleção?',
    description:
      'Apenas a sua cópia salva será removida. O presente de quem enviou será mantido.',
    cancel: 'Cancelar',
    removing: 'Removendo…',
    failed: 'Não foi possível remover o presente. Tente novamente.',
  },
  hi: {
    menu: 'उपहार के विकल्प',
    remove: 'संग्रह से हटाएँ',
    confirm: 'इस उपहार को अपने संग्रह से हटाएँ?',
    description: 'केवल आपकी सहेजी हुई प्रति हटेगी। भेजने वाले का उपहार बना रहेगा।',
    cancel: 'रद्द करें',
    removing: 'हटाया जा रहा है…',
    failed: 'उपहार हटाया नहीं जा सका। कृपया फिर कोशिश करें।',
  },
};
