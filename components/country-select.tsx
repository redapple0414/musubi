'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import codes from '@/lib/country-options.json';
import type { Locale } from '@/lib/i18n';
import { countryFlagSource } from '@/lib/country-flag';
import CountryFlag from './country-flag';
import {
  countrySearchTerms,
  matchesCountrySearch,
  normalizeCountrySearch,
} from '@/lib/country-search';
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty,
  ComboboxTrigger,
} from '@/components/ui/combobox';

const scotland: Record<Locale, string> = {
  ja: 'スコットランド',
  en: 'Scotland',
  es: 'Escocia',
  pt: 'Escócia',
  hi: 'स्कॉटलैंड',
};
const choose: Record<Locale, string> = {
  ja: '国名を検索',
  en: 'Search and select a country',
  es: 'Busca y selecciona un país',
  pt: 'Busque e selecione um país',
  hi: 'देश खोजें और चुनें',
};
const clear: Record<Locale, string> = {
  ja: '国の選択を解除',
  en: 'Clear selected country',
  es: 'Borrar país seleccionado',
  pt: 'Limpar país selecionado',
  hi: 'चुना गया देश हटाएँ',
};
const empty: Record<Locale, string> = {
  ja: '該当する国がありません',
  en: 'No countries found',
  es: 'No se encontraron países',
  pt: 'Nenhum país encontrado',
  hi: 'कोई देश नहीं मिला',
};
const locales: Locale[] = ['ja', 'en', 'es', 'pt', 'hi'];
const regionNames = Object.fromEntries(
  locales.map((locale) => [
    locale,
    new Intl.DisplayNames([locale], { type: 'region' }),
  ]),
) as Record<Locale, Intl.DisplayNames>;
type CountryOption = { code: string; label: string; search: string[] };
function name(code: string, locale: Locale) {
  return code === 'GB-SCT'
    ? scotland[locale]
    : regionNames[locale].of(code) || code;
}

export default function CountrySelect({
  value,
  onChange,
  locale,
  label,
  optionalLabel,
  showSelectedFlag = true,
}: {
  value: string;
  onChange: (value: string) => void;
  locale: Locale;
  label: string;
  optionalLabel?: string;
  showSelectedFlag?: boolean;
}) {
  const labelId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const { options, aliases } = useMemo(() => {
    const aliases = new Map<string, string>();
    const options = codes
      .map((code) => {
        const search = countrySearchTerms(
          code,
          locales.map((locale) => name(code, locale)),
        );
        for (const alias of search) aliases.set(alias, code);
        return { code, label: name(code, locale), search };
      })
      .sort((a, b) => a.label.localeCompare(b.label, locale));
    return { options, aliases };
  }, [locale]);
  const selected = value
    ? options.find(
        (option) => option.code === aliases.get(normalizeCountrySearch(value)),
      ) || {
        code: '__legacy',
        label: value,
        search: [normalizeCountrySearch(value)],
      }
    : null;
  const items =
    selected?.code === '__legacy' ? [selected, ...options] : options;
  const selectedLabel = selected?.label || '';
  const committed = useRef(selectedLabel);
  const [query, setQuery] = useState(selectedLabel);
  useEffect(() => {
    committed.current = selectedLabel;
    // oxlint-disable-next-line react/react-compiler -- External selection or language changes reset the editable search text.
    setQuery(selectedLabel);
  }, [value, locale, selectedLabel]);
  function commit(option: CountryOption | null) {
    const next = option?.label || '';
    committed.current = next;
    setQuery(next);
    onChange(next);
  }
  return (
    <div className="field country-select-field">
      <span id={labelId}>
        {label}
        {optionalLabel && <small>{optionalLabel}</small>}
      </span>
      <Combobox<CountryOption>
        items={items}
        value={selected}
        onValueChange={commit}
        inputValue={query}
        onInputValueChange={setQuery}
        onOpenChange={(open) => {
          if (!open) setQuery(committed.current);
        }}
        itemToStringLabel={(option) => option.label}
        isItemEqualToValue={(option, current) => option.code === current.code}
        filter={(option, query) => matchesCountrySearch(option.search, query)}
        autoHighlight
      >
        <ComboboxInput
          ref={inputRef}
          className="country-search-input"
          aria-labelledby={labelId}
          aria-label={label}
          placeholder={choose[locale]}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={80}
          showTrigger={false}
          onBlur={(event) => {
            const next = event.relatedTarget;
            if (
              next instanceof HTMLElement &&
              (event.currentTarget
                .closest('.country-select-field')
                ?.contains(next) ||
                next.closest('.country-select-popup'))
            )
              return;
            setQuery(committed.current);
          }}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            if (
              composing.current ||
              event.nativeEvent.isComposing ||
              // oxlint-disable-next-line typescript/no-deprecated -- Safari can end composition before the confirming Enter and report only keyCode 229.
              event.nativeEvent.keyCode === 229
            ) {
              event.preventBaseUIHandler();
              return;
            }
          }}
        >
          {showSelectedFlag &&
            selected &&
            query === selectedLabel &&
            countryFlagSource(selected.code) && (
              <span className="country-search-flag" aria-hidden="true">
                <CountryFlag code={selected.code} />
              </span>
            )}
          <div className="country-search-controls">
            {selected ? (
              <button
                type="button"
                className="country-search-clear"
                aria-label={clear[locale]}
                onClick={() => {
                  commit(null);
                  inputRef.current?.focus();
                }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            ) : (
              <ComboboxTrigger
                type="button"
                className="country-search-toggle"
                aria-label={choose[locale]}
              />
            )}
          </div>
        </ComboboxInput>
        <ComboboxContent className="country-select-popup" sideOffset={4}>
          <ComboboxEmpty className="country-search-empty">
            {empty[locale]}
          </ComboboxEmpty>
          <ComboboxList className="country-search-list">
            {(option: CountryOption) => (
              <ComboboxItem
                key={option.code}
                value={option}
                className="country-search-option"
              >
                <CountryFlag code={option.code} />
                {option.label}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  );
}
