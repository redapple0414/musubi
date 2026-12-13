'use client';
import { useState } from 'react';
import PronunciationField, {
  type VoiceNameFieldProps,
} from './pronunciation-field';
import '@/app/pronunciation-field.css';

/** Dictates the name itself; pronunciation remains a separate optional field. */
export default function NameVoiceField({
  spokenLanguage,
  onSpokenLanguageChange,
  ...props
}: VoiceNameFieldProps) {
  const [localLanguage, setLocalLanguage] = useState<string | undefined>();
  return (
    <PronunciationField
      {...props}
      mode="name"
      spokenLanguage={
        onSpokenLanguageChange
          ? spokenLanguage
          : localLanguage || spokenLanguage
      }
      onSpokenLanguageChange={(language) => {
        if (onSpokenLanguageChange) onSpokenLanguageChange(language);
        else setLocalLanguage(language);
      }}
    />
  );
}
