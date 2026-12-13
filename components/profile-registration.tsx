'use client';
import { useEffect, useRef, useState } from 'react';
import '@/app/profile-registration.css';
import CountrySelect from './country-select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from './ui/dialog';
import type { OwnProfile } from '@/lib/own-profile';
import { countryCode } from '@/lib/country-language';
import { languages, type Locale } from '@/lib/i18n';
import { setDisplayLocale } from '@/lib/display-language';

const copy = {
  en: {
    chooseLanguage: 'Choose your language',
    languageDescription: 'Choose a language to continue.',
    changeLanguage: 'Change language',
    title: 'Your profile',
    description: 'Enter your name and country to continue.',
    name: 'Your name',
    country: 'Your country',
    save: 'Continue',
    saving: 'Saving…',
    failed: 'Could not save your profile. Please try again.',
  },
  ja: {
    chooseLanguage: '表示言語を選んでください',
    languageDescription: '使用する言語を選んでつづけてください。',
    changeLanguage: '言語を選び直す',
    title: 'あなたのプロフィール',
    description: '名前と国を入力してください。',
    name: 'あなたの名前',
    country: 'あなたの国',
    save: 'つづける',
    saving: '保存中…',
    failed: 'プロフィールを保存できませんでした。もう一度お試しください。',
  },
  es: {
    chooseLanguage: 'Elige tu idioma',
    languageDescription: 'Elige un idioma para continuar.',
    changeLanguage: 'Cambiar idioma',
    title: 'Tu perfil',
    description: 'Escribe tu nombre y selecciona tu país para continuar.',
    name: 'Tu nombre',
    country: 'Tu país',
    save: 'Continuar',
    saving: 'Guardando…',
    failed: 'No se pudo guardar el perfil. Inténtalo de nuevo.',
  },
  pt: {
    chooseLanguage: 'Escolha seu idioma',
    languageDescription: 'Escolha um idioma para continuar.',
    changeLanguage: 'Mudar idioma',
    title: 'Seu perfil',
    description: 'Informe seu nome e país para continuar.',
    name: 'Seu nome',
    country: 'Seu país',
    save: 'Continuar',
    saving: 'Salvando…',
    failed: 'Não foi possível salvar o perfil. Tente novamente.',
  },
  hi: {
    chooseLanguage: 'अपनी भाषा चुनें',
    languageDescription: 'आगे बढ़ने के लिए भाषा चुनें।',
    changeLanguage: 'भाषा बदलें',
    title: 'आपकी प्रोफ़ाइल',
    description: 'आगे बढ़ने के लिए अपना नाम और देश चुनें।',
    name: 'आपका नाम',
    country: 'आपका देश',
    save: 'आगे बढ़ें',
    saving: 'सहेजा जा रहा है…',
    failed: 'प्रोफ़ाइल नहीं सहेजी जा सकी। फिर कोशिश करें।',
  },
} satisfies Record<Locale, Record<string, string>>;

export default function ProfileRegistration({
  initial,
  locale,
  onSave,
}: {
  initial: OwnProfile | null;
  locale: Locale;
  onSave: (profile: OwnProfile) => Promise<void>;
}) {
  const [language, setLanguage] = useState<Locale | null>(null);
  const [name, setName] = useState(initial?.name || '');
  const [homeCountry, setHomeCountry] = useState(initial?.homeCountry || '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (language) nameInput.current?.focus();
  }, [language]);
  const displayLocale = language || locale;
  const t = copy[displayLocale];
  const countryOnly =
    !!initial?.name?.trim() && !countryCode(initial.homeCountry);
  const countryPrompt: Record<Locale, string> = {
    en: 'Select your country to continue.',
    ja: '国を選んでください。',
    es: 'Selecciona tu país para continuar.',
    pt: 'Selecione seu país para continuar.',
    hi: 'आगे बढ़ने के लिए अपना देश चुनें।',
  };
  return (
    <Dialog open>
      <DialogContent
        className="keepsake-dialog profile-registration"
        showCloseButton={false}
        lang={displayLocale}
      >
        <DialogTitle>{language ? t.title : t.chooseLanguage}</DialogTitle>
        <DialogDescription className={language ? undefined : 'sr-only'}>
          {language
            ? countryOnly
              ? countryPrompt[displayLocale]
              : t.description
            : t.languageDescription}
        </DialogDescription>
        {!language ? (
          <fieldset
            className="registration-languages"
            aria-label={t.chooseLanguage}
          >
            {(Object.entries(languages) as [Locale, string][]).map(
              ([value, label]) => (
                <button
                  key={value}
                  type="button"
                  lang={value}
                  onClick={() => {
                    setDisplayLocale(value);
                    setLanguage(value);
                  }}
                >
                  {label}
                </button>
              ),
            )}
          </fieldset>
        ) : (
          <>
            <button
              type="button"
              className="registration-change-language"
              disabled={busy}
              onClick={() => setLanguage(null)}
            >
              {languages[language]} · {t.changeLanguage}
            </button>
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                if (!name.trim() || !countryCode(homeCountry) || busy) return;
                setBusy(true);
                setFailed(false);
                try {
                  await onSave({
                    ...initial,
                    name: name.trim(),
                    homeCountry: countryCode(homeCountry),
                  });
                } catch {
                  setFailed(true);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <fieldset disabled={busy}>
                <label className="field">
                  <span>{t.name}</span>
                  <input
                    ref={nameInput}
                    type="text"
                    required
                    maxLength={60}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    disabled={busy}
                  />
                </label>
                <CountrySelect
                  value={homeCountry}
                  onChange={setHomeCountry}
                  locale={displayLocale}
                  label={t.country}
                />
              </fieldset>
              <button
                className="primary full"
                type="submit"
                disabled={busy || !name.trim() || !countryCode(homeCountry)}
              >
                {busy ? t.saving : t.save}
              </button>
              {failed && (
                <p className="inline-error" role="alert">
                  {t.failed}
                </p>
              )}
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
