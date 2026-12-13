'use client';
import { useState } from 'react';
import { PanelsTopLeft } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { isLocale, languages, type Locale, type Messages } from '@/lib/i18n';
export function LanguagePicker({
  value,
  onChange,
  label,
  disabled = false,
  compact = false,
}: {
  value: Locale;
  onChange: (s: Locale) => void;
  label: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <Select
      value={value}
      onValueChange={(v) => {
        if (isLocale(v)) onChange(v);
      }}
      disabled={disabled}
    >
      <SelectTrigger aria-label={label} className="language-picker">
        <SelectValue>
          {compact ? value.toUpperCase() : languages[value]}
        </SelectValue>
      </SelectTrigger>
      <SelectContent className="musubi-language-menu">
        {Object.entries(languages).map(([id, name]) => (
          <SelectItem key={id} value={id}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export function Kaavad({ url, t }: { url: string; t: Messages }) {
  const [opened, setOpened] = useState<boolean[]>([false, false, false]);
  return (
    <div className="kaavad">
      <p>{t.kaavadHint}</p>
      <div className="kaavad-panels">
        {opened.map((open, index) => (
          <div className="kaavad-panel" key={index}>
            <div
              className="kaavad-scene"
              aria-hidden={!open}
              style={{
                backgroundImage: `url("${url}")`,
                backgroundPosition: `${index * 50}% center`,
              }}
            >
              <span className="sr-only">
                {t.scene} {index + 1}
              </span>
            </div>
            <button
              type="button"
              className={'kaavad-door ' + (open ? 'is-open' : '')}
              onClick={() =>
                setOpened((v) => v.map((x, i) => (i === index ? !x : x)))
              }
              aria-label={`${t.open} ${index + 1}`}
              aria-expanded={open}
            >
              <PanelsTopLeft size={24} />
              <span>{index + 1}</span>
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="ghost"
        onClick={() => setOpened([false, false, false])}
      >
        {t.close}
      </button>
    </div>
  );
}
