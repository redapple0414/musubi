'use client';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import {
  socialServices,
  socialProfileUrl,
  type SocialLink,
  type SocialService,
} from '@/lib/social-links';
import type { Locale } from '@/lib/i18n';

export const socialEditorCopy = {
  ja: {
    title: 'SNS（任意）',
    add: 'SNSを追加',
    service: 'SNSの種類',
    username: 'ユーザー名 または プロフィールURL',
    url: 'プロフィール・友だち追加URL',
    remove: '削除',
    open: 'プロフィールを開く',
    note: '登録したSNSは、これから渡す贈り物に表示されます。',
    invalid: 'SNSとユーザー名、またはプロフィールURLを確認してください。',
  },
  en: {
    title: 'Social profiles (optional)',
    add: 'Add a social profile',
    service: 'Social network',
    username: 'Username or profile URL',
    url: 'Profile or friend invitation URL',
    remove: 'Remove',
    open: 'Open profile',
    note: 'Your social profiles will be shown on gifts you share from now on.',
    invalid: 'Check the social network and username or profile URL.',
  },
  es: {
    title: 'Redes sociales (opcional)',
    add: 'Añadir red social',
    service: 'Red social',
    username: 'Usuario o URL del perfil',
    url: 'URL del perfil o invitación',
    remove: 'Eliminar',
    open: 'Abrir perfil',
    note: 'Tus redes aparecerán en los regalos que compartas a partir de ahora.',
    invalid: 'Revisa la red social y el usuario o la URL del perfil.',
  },
  pt: {
    title: 'Redes sociais (opcional)',
    add: 'Adicionar rede social',
    service: 'Rede social',
    username: 'Usuário ou URL do perfil',
    url: 'URL do perfil ou convite',
    remove: 'Remover',
    open: 'Abrir perfil',
    note: 'Suas redes aparecerão nos presentes que compartilhar a partir de agora.',
    invalid: 'Confira a rede social e o usuário ou a URL do perfil.',
  },
  hi: {
    title: 'सोशल प्रोफ़ाइल (वैकल्पिक)',
    add: 'सोशल प्रोफ़ाइल जोड़ें',
    service: 'सोशल नेटवर्क',
    username: 'यूज़रनेम या प्रोफ़ाइल URL',
    url: 'प्रोफ़ाइल या मित्र आमंत्रण URL',
    remove: 'हटाएँ',
    open: 'प्रोफ़ाइल खोलें',
    note: 'अब से साझा किए जाने वाले उपहारों पर आपकी सोशल प्रोफ़ाइल दिखेंगी।',
    invalid: 'सोशल नेटवर्क और यूज़रनेम या प्रोफ़ाइल URL जाँचें।',
  },
};

export default function SocialProfilesEditor({
  value,
  onChange,
  locale,
  showNote = true,
}: {
  value: SocialLink[];
  onChange: (value: SocialLink[]) => void;
  locale: Locale;
  showNote?: boolean;
}) {
  const t = socialEditorCopy[locale];
  return (
    <section className="social-profiles-editor" aria-label={t.title}>
      <h2>{t.title}</h2>
      {showNote && <p>{t.note}</p>}
      <div className="social-profile-rows">
        {value.map((entry, index) => {
          const service =
            socialServices.find((item) => item.id === entry.service) ||
            socialServices[0];
          const url = socialProfileUrl(entry);
          return (
            <div className="social-profile-row" key={index}>
              <div className="social-profile-row-heading">
                <label>
                  <span className="sr-only">
                    {t.service} {index + 1}
                  </span>
                  <select
                    aria-label={`${t.service} ${index + 1}`}
                    value={entry.service}
                    onChange={(event) =>
                      onChange(
                        value.map((item, position) =>
                          position === index
                            ? {
                                service: event.target.value as SocialService,
                                username: '',
                              }
                            : item,
                        ),
                      )
                    }
                  >
                    {socialServices.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="text-action"
                  aria-label={`${service.label} · ${t.remove}`}
                  onClick={() =>
                    onChange(value.filter((_, position) => position !== index))
                  }
                >
                  <Trash2 size={17} />
                </button>
              </div>
              <label className="field">
                <span>{service.supportsUsername ? t.username : t.url}</span>
                <input
                  type="text"
                  value={entry.username}
                  maxLength={300}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={service.hint}
                  onChange={(event) =>
                    onChange(
                      value.map((item, position) =>
                        position === index
                          ? { ...item, username: event.target.value }
                          : item,
                      ),
                    )
                  }
                />
              </label>
              {url && (
                <a
                  className="social-profile-preview"
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink size={15} />
                  {t.open}
                </a>
              )}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="ghost"
        disabled={value.length >= 10}
        onClick={() =>
          onChange([...value, { service: 'instagram', username: '' }])
        }
      >
        <Plus size={17} />
        {t.add}
      </button>
    </section>
  );
}
