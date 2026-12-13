'use client';
import { Menu, MessageSquare, Settings, UserRound } from 'lucide-react';
import { NativeLink } from './native-link';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { messages, type Locale } from '@/lib/i18n';
import feedbackCopy from '@/lib/feedback-copy.json';
import BottomNavigation, { type NavigationPage } from './bottom-navigation';

const menuLabels: Record<Locale, string> = {
  en: 'Menu',
  ja: 'メニュー',
  es: 'Menú',
  pt: 'Menu',
  hi: 'मेन्यू',
};
const profileLabels: Record<Locale, string> = {
  en: 'Profile',
  ja: 'プロフィール',
  es: 'Perfil',
  pt: 'Perfil',
  hi: 'प्रोफ़ाइल',
};

export function HeaderActions({
  locale,
  current,
  onProfile,
  onSettings,
  disabled = false,
  onHome,
  onCreate,
  navigation,
}: {
  locale: Locale;
  onChange: (locale: Locale) => void;
  current?: 'people' | 'received' | 'sent';
  onProfile?: () => void;
  onSettings?: () => void;
  disabled?: boolean;
  onHome?: () => void;
  onCreate?: () => void;
  navigation?: NavigationPage | 'home' | 'map' | null;
}) {
  const active =
    navigation === undefined
      ? current || 'create'
      : navigation === 'home'
        ? 'create'
        : navigation === 'map'
          ? 'people'
          : navigation;
  return (
    <>
      <div
        className="header-actions unified-header"
        inert={disabled || undefined}
      >
        <DropdownMenu disabled={disabled}>
          <DropdownMenuTrigger
            className="compact-menu-trigger"
            disabled={disabled}
            aria-label={menuLabels[locale]}
            title={menuLabels[locale]}
          >
            <Menu size={19} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="global-navigation-menu"
            align="end"
            sideOffset={8}
            aria-label={menuLabels[locale]}
          >
            <DropdownMenuItem
              className="compact-menu-item"
              disabled={disabled}
              onClick={onProfile}
              render={
                onProfile ? undefined : (
                  <NativeLink href={'/?profile=1&lang=' + locale} />
                )
              }
            >
              <UserRound size={18} aria-hidden="true" />
              <span>{profileLabels[locale]}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              className="compact-menu-item"
              disabled={disabled}
              onClick={onSettings}
              render={
                onSettings ? undefined : (
                  <NativeLink href={'/?settings=1&lang=' + locale} />
                )
              }
            >
              <Settings size={18} aria-hidden="true" />
              <span>{messages[locale].connection}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              className="compact-menu-item"
              disabled={disabled}
              render={<NativeLink href={'/feedback?lang=' + locale} />}
            >
              <MessageSquare size={18} aria-hidden="true" />
              <span>{feedbackCopy[locale].button}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <BottomNavigation
        locale={locale}
        current={active}
        onCreate={onHome || onCreate}
        disabled={disabled}
      />
    </>
  );
}
