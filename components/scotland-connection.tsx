'use client';
import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Search, ChevronDown } from 'lucide-react';
import {
  findClan,
  clanConnections,
  normalizeClan,
  type ScottishConnection,
} from '@/lib/scotland';
import { scotlandMessages } from '@/lib/scotland-i18n';
import { clanUI } from '@/lib/clan-ui-i18n';
import { TartanSignature, weaveCopy } from './tartan-signature';
import NameVoiceField from './name-voice-field';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from './ui/dialog';

function ClanPalette({ clan, locale }: { clan: string; locale: Locale }) {
  const selected = findClan(clan),
    t = clanUI[locale];
  return (
    <div className="clan-palette-note">
      {selected?.palette && (
        <>
          <div className="clan-swatches" aria-label={t.palette}>
            {selected.palette.map((color) => (
              <i key={color} style={{ background: color }} />
            ))}
          </div>
          <strong>{selected.recordLabel}</strong>
        </>
      )}
      <p>{selected?.palette ? t.reference : t.custom}</p>
      {selected && (
        <a href={selected.source} target="_blank" rel="noreferrer">
          {scotlandMessages[locale].source}
        </a>
      )}
    </div>
  );
}
export function ScotlandFields({
  value,
  onChange,
  locale,
}: {
  value: ScottishConnection;
  onChange: (value: ScottishConnection) => void;
  locale: Locale;
}) {
  const t = scotlandMessages[locale],
    match = findClan(value.surname || ''),
    ui = clanUI[locale];
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState('');
  const search = normalizeClan(query);
  const options = clanConnections.filter((c) =>
    [c.name, ...c.aliases].some((name) => normalizeClan(name).includes(search)),
  );
  function choose(clan: string) {
    onChange({ ...value, clan, weave: 'personal-v2' });
    setOpen(false);
    setQuery('');
  }
  return (
    <section className="scotland-connection">
      <div className="clan-picker-heading">
        <h3>{ui.choose}</h3>
        <span>{t.optional}</span>
      </div>
      <button
        className="clan-picker-trigger"
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <span>{value.clan || ui.none}</span>
        <ChevronDown size={18} />
      </button>
      {value.clan && (
        <div className="clan-chosen-details">
          <ClanPalette clan={value.clan} locale={locale} />
          <p className="profile-note">
            {value.weave === 'personal-v2'
              ? weaveCopy[locale].detail
              : ui.personal}
          </p>
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="clan-picker-dialog">
          <DialogTitle>{ui.choose}</DialogTitle>
          <DialogDescription className="sr-only">{t.hint}</DialogDescription>
          <label className="clan-search">
            <Search size={18} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={ui.search}
              aria-label={ui.search}
            />
          </label>
          <div className="clan-option-list">
            <button
              type="button"
              aria-pressed={!value.clan}
              onClick={() => choose('')}
            >
              {ui.clear}
            </button>
            {options.map((clan) => (
              <button
                type="button"
                key={clan.name}
                aria-pressed={findClan(value.clan || '')?.name === clan.name}
                onClick={() => choose(clan.name)}
              >
                <span>{clan.name}</span>
                {clan.palette && (
                  <span className="clan-option-colors" aria-hidden="true">
                    {clan.palette.slice(0, 3).map((color) => (
                      <i key={color} style={{ background: color }} />
                    ))}
                  </span>
                )}
              </button>
            ))}
            {!options.length && <p>{ui.empty}</p>}
          </div>
          <button
            type="button"
            className="ghost"
            onClick={() => setOpen(false)}
          >
            {ui.close}
          </button>
        </DialogContent>
      </Dialog>
      <details className="flow-details">
        <summary>
          {t.surname} · {t.region}
        </summary>
        <NameVoiceField
          label={t.surname}
          optional
          optionalLabel={t.optional}
          maxLength={80}
          value={value.surname || ''}
          onChange={(surname) => onChange({ ...value, surname })}
          autoComplete="off"
          locale={locale}
        />
        {!!value.surname?.trim() && (
          <div className="clan-match" aria-live="polite">
            {match ? (
              <>
                <p>
                  {t.found} <strong>{match.name}</strong>
                </p>
                <div className="connection-actions">
                  <button
                    className="ghost"
                    type="button"
                    aria-pressed={value.clan === match.name}
                    onClick={() =>
                      onChange({
                        ...value,
                        clan: value.clan === match.name ? '' : match.name,
                        weave: 'personal-v2',
                      })
                    }
                  >
                    {value.clan === match.name ? t.chosen : t.use}
                  </button>
                  <a href={match.source} target="_blank" rel="noreferrer">
                    {t.source}
                  </a>
                </div>
              </>
            ) : (
              <p>{t.none}</p>
            )}
          </div>
        )}
        <label className="field">
          <span>
            {t.clan}
            <small>{t.optional}</small>
          </span>
          <input
            maxLength={80}
            value={value.clan || ''}
            onChange={(e) =>
              onChange({ ...value, clan: e.target.value, weave: 'personal-v2' })
            }
          />
        </label>
        <label className="field">
          <span>
            {t.region}
            <small>{t.optional}</small>
          </span>
          <input
            maxLength={80}
            value={value.region || ''}
            onChange={(e) => onChange({ ...value, region: e.target.value })}
            placeholder={t.regionHint}
          />
        </label>
      </details>
    </section>
  );
}
export function ScotlandStory({
  connection,
  locale,
  name,
  giver,
  colors,
}: {
  name?: string;
  giver?: string;
  colors?: string[];
  connection?: ScottishConnection;
  locale: Locale;
}) {
  const t = scotlandMessages[locale],
    match = findClan(connection?.clan || '');
  return (
    <div className="scotland-story form-card">
      {connection?.weave === 'personal-v2' && name && giver && colors && (
        <TartanSignature
          name={name}
          giver={giver}
          colorA={colors[0]}
          colorB={colors[1]}
          locale={locale}
        />
      )}
      <h3>{t.selected}</h3>
      {connection?.clan && (
        <p>
          {t.clan}: <strong>{connection.clan}</strong>
        </p>
      )}
      {connection?.region && (
        <p>
          {t.region}: <strong>{connection.region}</strong>
        </p>
      )}
      {connection?.clan &&
      (connection.weave === 'clan-v1' || connection.weave === 'personal-v2') ? (
        <>
          <ClanPalette clan={connection.clan} locale={locale} />
          {connection.weave !== 'personal-v2' && (
            <p>{clanUI[locale].personal}</p>
          )}
        </>
      ) : (
        match && (
          <a href={match.source} target="_blank" rel="noreferrer">
            {t.source}
          </a>
        )
      )}
      <p className="profile-note">{t.original}</p>
    </div>
  );
}
