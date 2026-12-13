'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, MessageCircle } from 'lucide-react';
import { isLocale, languages, type Locale } from '@/lib/i18n';
import {
  focusedRecipientQuestion,
  recipientQuestions,
  type RecipientQuestionField,
} from '@/lib/recipient-questions';
import '@/app/recipient-question-guide.css';
/** This helper only explains how to ask; it never reads or changes recipient/profile data. */
export default function RecipientQuestionGuide({
  locale,
  language,
  onLanguageChange,
  disabled = false,
}: {
  locale: Locale;
  language: Locale;
  onLanguageChange: (language: Locale) => void;
  disabled?: boolean;
}) {
  const id = useId(),
    panel = useRef<HTMLDivElement>(null);
  const [field, setField] = useState<RecipientQuestionField>('name');
  const [open, setOpen] = useState(false);
  const t = recipientQuestions[locale];
  useEffect(() => {
    const scope = panel.current?.closest('fieldset');
    if (!scope) return;
    const focus = (event: FocusEvent) => {
      const question = focusedRecipientQuestion(event.target);
      if (question) setField(question);
    };
    scope.addEventListener('focusin', focus);
    return () => scope.removeEventListener('focusin', focus);
  }, []);
  return (
    <div className="recipient-question-guide" ref={panel} data-open={open}>
      <button
        type="button"
        className="recipient-question-toggle"
        aria-expanded={open}
        aria-controls={id + '-panel'}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
      >
        <MessageCircle size={16} aria-hidden="true" />
        <span>{t.help}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      <div id={id + '-panel'} hidden={!open}>
        {open && (
          <div className="recipient-question-panel">
            <label className="recipient-question-language" htmlFor={id}>
              <span>{t.askIn}</span>
              <select
                id={id}
                aria-label={t.language}
                value={language}
                disabled={disabled}
                onChange={(event) => {
                  if (isLocale(event.target.value))
                    onLanguageChange(event.target.value);
                }}
              >
                {Object.entries(languages).map(([value, name]) => (
                  <option key={value} value={value} lang={value}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <p
              className="recipient-question-text"
              lang={language}
              aria-live="polite"
              aria-atomic="true"
            >
              {recipientQuestions[language].questions[field]}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
