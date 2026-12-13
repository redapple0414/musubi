import type { Locale } from './i18n';

export const profileCopy: Record<
  Locale,
  { title: string; save: string; bio: string; likes: string }
> = {
  ja: {
    likes: '好きなもの',
    title: 'プロフィール',
    save: '保存する',
    bio: '自己紹介',
  },
  en: {
    likes: 'Things I like',
    title: 'Profile',
    save: 'Save',
    bio: 'About me',
  },
  es: {
    likes: 'Cosas que me gustan',
    title: 'Perfil',
    save: 'Guardar',
    bio: 'Sobre mí',
  },
  pt: {
    likes: 'Coisas de que gosto',
    title: 'Perfil',
    save: 'Salvar',
    bio: 'Sobre mim',
  },
  hi: {
    likes: 'मेरी पसंद',
    title: 'प्रोफ़ाइल',
    save: 'सहेजें',
    bio: 'मेरे बारे में',
  },
};
