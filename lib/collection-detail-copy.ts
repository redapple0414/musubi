import type { Locale } from './i18n';
export const collectionDetailCopy: Record<
  Locale,
  {
    share: string;
    saving: string;
    waiting: string;
    receive: string;
    ready: string;
    alreadyReceived: string;
  }
> = {
  ja: {
    share: '渡す',
    saving: '贈り物を追加しています…',
    waiting: '贈り物の追加を待っています。あとで自動で再試行します。',
    receive: '贈り物を受け取る',
    ready: '贈り物が届いています。',
    alreadyReceived: 'この贈り物は受け取り済みです。',
  },
  en: {
    share: 'Give',
    saving: 'Adding your gift…',
    waiting:
      'Your gift is waiting to be added. We will try again automatically.',
    receive: 'Receive this gift',
    ready: 'A gift is waiting for you.',
    alreadyReceived: 'This gift has already been received.',
  },
  es: {
    share: 'Regalar',
    saving: 'Añadiendo tu regalo…',
    waiting:
      'Tu regalo está pendiente. Lo intentaremos de nuevo automáticamente.',
    receive: 'Recibir este regalo',
    ready: 'Tienes un regalo esperando.',
    alreadyReceived: 'Este regalo ya ha sido recibido.',
  },
  pt: {
    share: 'Presentear',
    saving: 'Adicionando seu presente…',
    waiting:
      'Seu presente está pendente. Tentaremos novamente automaticamente.',
    receive: 'Receber este presente',
    ready: 'Um presente está esperando por você.',
    alreadyReceived: 'Este presente já foi recebido.',
  },
  hi: {
    share: 'उपहार दें',
    saving: 'आपका उपहार जोड़ा जा रहा है…',
    waiting: 'आपका उपहार जोड़ना बाकी है। हम अपने आप फिर कोशिश करेंगे।',
    receive: 'यह उपहार स्वीकार करें',
    ready: 'आपके लिए एक उपहार है।',
    alreadyReceived: 'यह उपहार पहले ही स्वीकार किया जा चुका है।',
  },
};
