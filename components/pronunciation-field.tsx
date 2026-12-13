'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Mic, Square } from 'lucide-react';
import { messages, type Locale } from '@/lib/i18n';
import { simpleUi } from '@/lib/simple-ui';
import { createPronunciationRecording } from '@/lib/pronunciation-recording';
import { toPronunciationWav } from '@/lib/pronunciation-wav';
import type {
  PronunciationSpeechError,
  PronunciationSpeechStatus,
} from '@/lib/pronunciation-speech';
import {
  defaultSpeechLanguage,
  normalizeSpokenLanguage,
  readSpokenLanguagePreference,
  rememberSpokenLanguage,
  speechLanguages,
} from '@/lib/spoken-language';
import { collectionFetch, collectionKey } from '@/lib/keepsakes';

const copy = {
  ja: {
    limit: '少し待ってから、もう一度お試しください。',
    unavailable: '音声入力は一時的に利用できません。手入力してください。',
    timeout:
      '音声入力に時間がかかっています。もう一度試すか、手入力してください。',
    language: '話す言語',
    start: '名前を話す',
    stop: '名前入力を停止',
    startLabel: '名前の読み方を音声入力',
    stopLabel: '名前の音声入力を停止',
    starting: '名前の録音を準備中…',
    listening: '名前を話してください…',
    stopping: '聞き取った名前を確認中…',
    unsupported:
      'このブラウザでは音声入力を使えません。キーボードで入力してください。',
    permission: 'マイクの使用を許可して、もう一度お試しください。',
    microphone: 'マイクを使えません。接続や設定を確認してください。',
    network: '音声入力に接続できませんでした。もう一度お試しください。',
    noSpeech: '名前を聞き取れませんでした。もう一度お話しください。',
    languageError:
      '選んだ言語の音声入力は利用できません。手入力するか、別の言語を選んでください。',
    tooLong: '80文字以内の名前をお話しください。',
    failed: '音声入力を完了できませんでした。もう一度お試しください。',
  },
  en: {
    limit: 'Please wait a little and try voice input again.',
    unavailable:
      'Voice input is temporarily unavailable. You can type instead.',
    timeout: 'Voice input took too long. Try again or type the name.',
    language: 'Spoken language',
    start: 'Speak name',
    stop: 'Stop name input',
    startLabel: 'Speak the name pronunciation',
    stopLabel: 'Stop name voice input',
    starting: 'Preparing name recording…',
    listening: 'Say the name…',
    stopping: 'Recognizing the name…',
    unsupported:
      'Voice input is unavailable in this browser. You can type instead.',
    permission: 'Allow microphone access and try again.',
    microphone:
      'The microphone is unavailable. Check its connection and settings.',
    network: 'Voice input could not connect. Please try again.',
    noSpeech: 'The name was not recognized. Please say it again.',
    languageError:
      'Voice input is unavailable for this language. Type the name or choose another language.',
    tooLong: 'Please say a name of up to 80 characters.',
    failed: 'Voice input could not finish. Please try again.',
  },
  es: {
    limit: 'Espera un momento y vuelve a intentarlo.',
    unavailable:
      'La entrada de voz no está disponible temporalmente. Puedes escribir el nombre.',
    timeout:
      'La entrada de voz tardó demasiado. Reinténtalo o escribe el nombre.',
    language: 'Idioma hablado',
    start: 'Decir nombre',
    stop: 'Detener grabación',
    startLabel: 'Decir la pronunciación del nombre',
    stopLabel: 'Detener la entrada de voz del nombre',
    starting: 'Preparando la grabación del nombre…',
    listening: 'Di el nombre…',
    stopping: 'Reconociendo el nombre…',
    unsupported:
      'Este navegador no admite la entrada de voz. Puedes escribir el nombre.',
    permission: 'Permite el acceso al micrófono e inténtalo de nuevo.',
    microphone:
      'El micrófono no está disponible. Revisa la conexión y los ajustes.',
    network: 'No se pudo conectar la entrada de voz. Inténtalo de nuevo.',
    noSpeech: 'No se reconoció el nombre. Dilo de nuevo.',
    languageError:
      'La entrada de voz no está disponible para este idioma. Escribe el nombre o elige otro idioma.',
    tooLong: 'Di un nombre de hasta 80 caracteres.',
    failed: 'No se pudo completar la entrada de voz. Inténtalo de nuevo.',
  },
  pt: {
    limit: 'Aguarde um pouco e tente novamente.',
    unavailable:
      'A entrada de voz está temporariamente indisponível. Você pode digitar o nome.',
    timeout:
      'A entrada de voz demorou demais. Tente novamente ou digite o nome.',
    language: 'Idioma falado',
    start: 'Falar nome',
    stop: 'Parar gravação',
    startLabel: 'Falar a pronúncia do nome',
    stopLabel: 'Parar a entrada de voz do nome',
    starting: 'Preparando a gravação do nome…',
    listening: 'Diga o nome…',
    stopping: 'Reconhecendo o nome…',
    unsupported:
      'A entrada de voz não está disponível neste navegador. Você pode digitar o nome.',
    permission: 'Permita o acesso ao microfone e tente novamente.',
    microphone:
      'O microfone não está disponível. Verifique a conexão e as configurações.',
    network: 'Não foi possível conectar a entrada de voz. Tente novamente.',
    noSpeech: 'O nome não foi reconhecido. Diga novamente.',
    languageError:
      'A entrada de voz não está disponível para este idioma. Digite o nome ou escolha outro idioma.',
    tooLong: 'Diga um nome com até 80 caracteres.',
    failed: 'Não foi possível concluir a entrada de voz. Tente novamente.',
  },
  hi: {
    limit: 'थोड़ी देर रुककर फिर कोशिश करें।',
    unavailable: 'वॉइस इनपुट अभी उपलब्ध नहीं है। आप नाम टाइप कर सकते हैं।',
    timeout: 'वॉइस इनपुट में अधिक समय लगा। फिर कोशिश करें या नाम टाइप करें।',
    language: 'बोली जाने वाली भाषा',
    start: 'नाम बोलें',
    stop: 'नाम रिकॉर्डिंग रोकें',
    startLabel: 'नाम का उच्चारण बोलकर दर्ज करें',
    stopLabel: 'नाम का वॉइस इनपुट रोकें',
    starting: 'नाम की रिकॉर्डिंग तैयार हो रही है…',
    listening: 'नाम बोलें…',
    stopping: 'नाम पहचाना जा रहा है…',
    unsupported: 'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है। आप नाम टाइप कर सकते हैं।',
    permission: 'माइक्रोफ़ोन की अनुमति दें और फिर कोशिश करें।',
    microphone: 'माइक्रोफ़ोन उपलब्ध नहीं है। कनेक्शन और सेटिंग जाँचें।',
    network: 'वॉइस इनपुट कनेक्ट नहीं हो सका। फिर कोशिश करें।',
    noSpeech: 'नाम पहचाना नहीं गया। कृपया फिर से बोलें।',
    languageError:
      'इस भाषा में वॉइस इनपुट उपलब्ध नहीं है। नाम टाइप करें या दूसरी भाषा चुनें।',
    tooLong: 'कृपया 80 अक्षरों तक का नाम बोलें।',
    failed: 'वॉइस इनपुट पूरा नहीं हो सका। फिर कोशिश करें।',
  },
} satisfies Record<Locale, Record<string, string>>;

const nameCopy = {
  ja: {
    startLabel: '名前を音声入力',
    tooLong: (max: number) => `${max}文字以内の名前をお話しください。`,
  },
  en: {
    startLabel: 'Enter the name by voice',
    tooLong: (max: number) => `Please say a name of up to ${max} characters.`,
  },
  es: {
    startLabel: 'Introducir el nombre por voz',
    tooLong: (max: number) => `Di un nombre de hasta ${max} caracteres.`,
  },
  pt: {
    startLabel: 'Inserir o nome por voz',
    tooLong: (max: number) => `Diga um nome com até ${max} caracteres.`,
  },
  hi: {
    startLabel: 'नाम बोलकर दर्ज करें',
    tooLong: (max: number) => `कृपया ${max} अक्षरों तक का नाम बोलें।`,
  },
} satisfies Record<
  Locale,
  { startLabel: string; tooLong: (max: number) => string }
>;

export type VoiceNameFieldProps = {
  value: string;
  onChange: (value: string) => void;
  locale: Locale;
  label?: ReactNode;
  required?: boolean;
  optional?: boolean;
  optionalLabel?: string;
  placeholder?: string;
  autoComplete?: string;
  maxLength?: number;
  disabled?: boolean;
  spokenLanguage?: string;
  onSpokenLanguageChange?: (value: string) => void;
  onBusy?: (busy: boolean) => void;
};

export default function PronunciationField({
  value,
  onChange,
  locale,
  disabled = false,
  spokenLanguage,
  onSpokenLanguageChange,
  mode = 'pronunciation',
  label,
  required = false,
  optional = mode === 'pronunciation',
  optionalLabel,
  placeholder,
  autoComplete = 'off',
  maxLength = mode === 'name' ? 60 : 80,
  onBusy,
}: VoiceNameFieldProps & {
  mode?: 'name' | 'pronunciation';
  onSpokenLanguageChange: (value: string) => void;
}) {
  const inputId = useId();
  const languageId = useId();
  const statusId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const controllerRef = useRef<ReturnType<
    typeof createPronunciationRecording
  > | null>(null);
  const changeRef = useRef(onChange);
  const disabledRef = useRef(disabled);
  useEffect(() => {
    changeRef.current = onChange;
    disabledRef.current = disabled;
  }, [onChange, disabled]);
  const [preferredLanguage, setPreferredLanguage] = useState<string>();
  useEffect(() => {
    setPreferredLanguage(readSpokenLanguagePreference());
  }, []);
  const language =
    normalizeSpokenLanguage(spokenLanguage) ||
    preferredLanguage ||
    defaultSpeechLanguage(locale);
  const [status, setStatus] = useState<PronunciationSpeechStatus>('idle');
  const [error, setError] = useState<PronunciationSpeechError | null>(null);
  const active = status !== 'idle';
  const characterLimit = Number.isFinite(maxLength)
    ? Math.max(1, Math.min(80, Math.floor(maxLength)))
    : mode === 'name'
      ? 60
      : 80;
  const t = {
    ...copy[locale],
    ...(mode === 'name'
      ? {
          startLabel: nameCopy[locale].startLabel,
          tooLong: nameCopy[locale].tooLong(characterLimit),
        }
      : {}),
  };
  const busyRef = useRef(onBusy);
  useEffect(() => {
    busyRef.current = onBusy;
  }, [onBusy]);
  useEffect(() => {
    busyRef.current?.(active);
  }, [active]);
  useEffect(
    () => () => {
      busyRef.current?.(false);
    },
    [],
  );

  useEffect(() => {
    const cancel = () => controllerRef.current?.abort();
    const cancelWhenHidden = () => {
      if (document.visibilityState === 'hidden') cancel();
    };
    document.addEventListener('visibilitychange', cancelWhenHidden);
    window.addEventListener('pagehide', cancel);
    return () => {
      document.removeEventListener('visibilitychange', cancelWhenHidden);
      window.removeEventListener('pagehide', cancel);
      controllerRef.current?.dispose();
    };
  }, []);
  useEffect(() => {
    if (disabled) controllerRef.current?.abort();
  }, [disabled]);

  useEffect(() => {
    controllerRef.current?.abort();
  }, [value, language]);

  function startOrStop() {
    if (disabled) return;
    if (active) {
      if (status === 'stopping') controllerRef.current?.abort();
      else controllerRef.current?.stop();
      return;
    }
    controllerRef.current?.dispose();
    setError(null);
    const owner = collectionKey();
    const initialValue = value;
    const controller = createPronunciationRecording({
      language,
      maxLength: characterLimit,
      transcribe: async (audio, language, durationMs, signal) => {
        if (owner !== collectionKey() || signal.aborted)
          throw new Error('cancelled');
        const wav = await toPronunciationWav(audio, signal);
        const form = new FormData();
        form.set('file', wav, 'name.wav');
        form.set('language', language);
        form.set('durationMs', String(durationMs));
        if (owner !== collectionKey() || signal.aborted)
          throw new Error('cancelled');
        const response = await collectionFetch('/api/transcribe', {
          method: 'POST',
          body: form,
          signal,
        });
        const result = (await response.json()) as {
          text?: unknown;
          code?: unknown;
        };
        if (owner !== collectionKey() || signal.aborted)
          throw new Error('cancelled');
        if (!response.ok || typeof result.text !== 'string')
          throw new Error(
            typeof result.code === 'string' ? result.code : 'network',
          );
        return result.text;
      },
      onText: (text) => {
        if (
          disabledRef.current ||
          inputRef.current?.disabled ||
          owner !== collectionKey() ||
          controllerRef.current !== controller ||
          (inputRef.current && inputRef.current.value !== initialValue)
        )
          return;
        changeRef.current(text);
        inputRef.current?.focus();
      },
      onStatus: setStatus,
      onError: setError,
    });
    controllerRef.current = controller;
    if (controller.start()) {
      rememberSpokenLanguage(language);
      setPreferredLanguage(language);
      onSpokenLanguageChange(language);
    }
  }

  const errorText =
    error === 'limit'
      ? t.limit
      : error === 'unavailable'
        ? t.unavailable
        : error === 'timeout'
          ? t.timeout
          : error === 'unsupported'
            ? t.unsupported
            : error === 'not-allowed'
              ? t.permission
              : error === 'audio-capture'
                ? t.microphone
                : error === 'network'
                  ? t.network
                  : error === 'language-not-supported'
                    ? t.languageError
                    : error === 'too-long'
                      ? t.tooLong
                      : error === 'no-speech' || error === 'no-match'
                        ? t.noSpeech
                        : error
                          ? t.failed
                          : '';
  const statusText =
    errorText ||
    (status === 'starting'
      ? t.starting
      : status === 'listening'
        ? t.listening
        : status === 'stopping'
          ? t.stopping
          : '');

  return (
    <div
      className={
        'field pronunciation-field' +
        (mode === 'name' ? ' name-voice-field' : '')
      }
    >
      <label className="field-label" htmlFor={inputId}>
        {label ||
          (mode === 'name'
            ? messages[locale].theirName
            : messages[locale].pronunciation)}
        {optional && (
          <small>{optionalLabel || messages[locale].optional}</small>
        )}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        value={value}
        onChange={(event) => {
          controllerRef.current?.abort();
          setError(null);
          onChange(event.target.value);
        }}
        disabled={disabled}
        placeholder={
          placeholder ??
          (mode === 'name'
            ? simpleUi[locale].nameHint
            : simpleUi[locale].pronunciationHint)
        }
        maxLength={characterLimit}
        required={required}
        autoComplete={autoComplete}
        autoCapitalize={mode === 'name' ? 'words' : 'off'}
        spellCheck={false}
        dir="auto"
        aria-describedby={statusText ? statusId : undefined}
      />
      <div className="pronunciation-voice-controls">
        <label className="pronunciation-language" htmlFor={languageId}>
          <span>{t.language}</span>
          <select
            id={languageId}
            aria-label={t.language}
            value={language}
            disabled={disabled}
            dir="auto"
            onChange={(event) => {
              controllerRef.current?.abort();
              setError(null);
              rememberSpokenLanguage(event.target.value);
              setPreferredLanguage(event.target.value);
              onSpokenLanguageChange(event.target.value);
            }}
          >
            {speechLanguages.map(([code, name]) => (
              <option key={code} value={code} lang={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button
          className="pronunciation-mic"
          type="button"
          onClick={startOrStop}
          disabled={disabled}
          aria-label={active ? t.stopLabel : t.startLabel}
          aria-pressed={active}
          aria-describedby={statusText ? statusId : undefined}
        >
          {active ? (
            <Square size={16} aria-hidden="true" />
          ) : (
            <Mic size={18} aria-hidden="true" />
          )}
          <span className="pronunciation-mic-label">
            {active ? t.stop : t.start}
          </span>
        </button>
      </div>
      <output className="pronunciation-status" id={statusId} aria-live="polite">
        {statusText}
      </output>
    </div>
  );
}
