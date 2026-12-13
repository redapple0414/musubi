import type { Locale } from './i18n';

const en = {
  menu: 'Gift options',
  delete: 'Remove from collection',
  confirmRemoval: 'Remove this gift from your collection?',
  confirmDelete:
    'Its shared link will stop working. Copies already saved by recipients will remain.',
  cancel: 'Cancel',
  deleting: 'Removing…',
  deleteError: 'Could not remove the gift. Please try again.',
  empty: 'The gifts you create will appear here.',
  create: 'Create a gift',
  to: 'Given to',
  loadError:
    'Some gifts could not be loaded. Gifts saved on this device are still shown.',
  imageUnavailable: 'Artwork unavailable',
};

export const createdGiftCopy: Record<Locale, typeof en> = {
  en,
  ja: {
    menu: '贈り物のメニュー',
    delete: '一覧から外す',
    confirmRemoval: 'この贈り物を一覧から外しますか？',
    confirmDelete:
      '共有リンクも使えなくなります。相手が保存した贈り物は残ります。',
    cancel: 'キャンセル',
    deleting: '一覧から外しています…',
    deleteError: '一覧から外せませんでした。もう一度お試しください。',
    empty: '作った贈り物がここに並びます。',
    create: '贈り物をつくる',
    to: '贈った人',
    loadError:
      '一部の贈り物を読み込めませんでした。この端末に保存した贈り物は表示しています。',
    imageUnavailable: '画像を読み込めませんでした',
  },
  es: {
    menu: 'Opciones del regalo',
    delete: 'Quitar de la colección',
    confirmRemoval: '¿Quitar este regalo de tu colección?',
    confirmDelete:
      'El enlace compartido dejará de funcionar. Las copias que los destinatarios ya guardaron se conservarán.',
    cancel: 'Cancelar',
    deleting: 'Quitando…',
    deleteError: 'No se pudo quitar el regalo. Inténtalo de nuevo.',
    empty: 'Los regalos que crees aparecerán aquí.',
    create: 'Crear un regalo',
    to: 'Regalado a',
    loadError:
      'No se pudieron cargar algunos regalos. Los guardados en este dispositivo siguen visibles.',
    imageUnavailable: 'La imagen no está disponible',
  },
  pt: {
    menu: 'Opções do presente',
    delete: 'Remover da coleção',
    confirmRemoval: 'Remover este presente da sua coleção?',
    confirmDelete:
      'O link compartilhado deixará de funcionar. As cópias já salvas pelos destinatários serão mantidas.',
    cancel: 'Cancelar',
    deleting: 'Removendo…',
    deleteError: 'Não foi possível remover o presente. Tente novamente.',
    empty: 'Os presentes que você criar aparecerão aqui.',
    create: 'Criar um presente',
    to: 'Dado a',
    loadError:
      'Não foi possível carregar alguns presentes. Os salvos neste dispositivo continuam visíveis.',
    imageUnavailable: 'Imagem indisponível',
  },
  hi: {
    menu: 'उपहार के विकल्प',
    delete: 'संग्रह से हटाएँ',
    confirmRemoval: 'इस उपहार को अपने संग्रह से हटाएँ?',
    confirmDelete:
      'इसका साझा लिंक काम करना बंद कर देगा। प्राप्तकर्ताओं द्वारा पहले से सहेजी गई प्रतियाँ बनी रहेंगी।',
    cancel: 'रद्द करें',
    deleting: 'हटाया जा रहा है…',
    deleteError: 'उपहार हटाया नहीं जा सका। कृपया फिर कोशिश करें।',
    empty: 'आपके बनाए उपहार यहाँ दिखाई देंगे।',
    create: 'उपहार बनाएँ',
    to: 'जिन्हें दिया',
    loadError:
      'कुछ उपहार लोड नहीं हो सके। इस डिवाइस पर सहेजे गए उपहार अभी भी दिखाई दे रहे हैं।',
    imageUnavailable: 'चित्र उपलब्ध नहीं है',
  },
};
