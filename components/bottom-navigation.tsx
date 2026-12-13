'use client';
import { Gift, Heart, Sparkles, UsersRound } from 'lucide-react';
import { NativeLink } from './native-link';
import { collectionMessages } from '@/lib/collection-i18n';
import type { Locale } from '@/lib/i18n';

export type NavigationPage = 'create' | 'people' | 'received' | 'sent';

const copy: Record<Locale, { create: string; navigation: string }> = {
  ja: { create: 'つくる', navigation: 'ナビゲーション' },
  en: { create: 'Create', navigation: 'Navigation' },
  es: { create: 'Crear', navigation: 'Navegación' },
  pt: { create: 'Criar', navigation: 'Navegação' },
  hi: { create: 'बनाएँ', navigation: 'नेविगेशन' },
};

export default function BottomNavigation({
  locale,
  current = 'create',
  onCreate,
  disabled = false,
}: {
  locale: Locale;
  current?: NavigationPage | null;
  onCreate?: () => void;
  disabled?: boolean;
}) {
  const t = collectionMessages[locale];
  const items = [
    { key: 'create', href: '/', label: copy[locale].create, Icon: Sparkles },
    {
      key: 'people',
      href: '/encounters',
      label: t.encounters,
      Icon: UsersRound,
    },
    {
      key: 'received',
      href: '/received',
      label: t.received,
      Icon: Gift,
    },
    {
      key: 'sent',
      href: '/created',
      label: t.sent,
      Icon: Heart,
    },
  ] as const;
  return (
    <nav
      className="musubi-bottom-nav"
      aria-label={copy[locale].navigation}
      inert={disabled || undefined}
    >
      {items.map(({ key, href, label, Icon }) => {
        const content = (
          <>
            <Icon size={22} aria-hidden="true" />
            <span>{label}</span>
          </>
        );
        const active = current === key;
        return key === 'create' && onCreate ? (
          <button
            key={key}
            type="button"
            onClick={onCreate}
            disabled={disabled}
            className={active ? 'is-active' : ''}
            aria-current={active ? 'page' : undefined}
          >
            {content}
          </button>
        ) : (
          <NativeLink
            key={key}
            href={href + '?lang=' + locale}
            className={active ? 'is-active' : ''}
            aria-current={active ? 'page' : undefined}
            aria-label={
              key === 'people'
                ? t.encounters
                : key === 'received'
                  ? t.received
                  : key === 'sent'
                    ? t.sent
                    : copy[locale].create
            }
          >
            {content}
          </NativeLink>
        );
      })}
    </nav>
  );
}
