import '@/app/social-links.css';
import { ExternalLink } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import {
  safeSocialLinks,
  socialLinkDisplay,
  socialProfileUrl,
  socialServices,
  type SocialLink,
} from '@/lib/social-links';

const copy: Record<Locale, { heading: string; opens: string }> = {
  ja: { heading: '贈り主のSNS', opens: '新しいタブで開く' },
  en: { heading: "Sender's social profiles", opens: 'Open in a new tab' },
  es: {
    heading: 'Redes sociales de quien lo envía',
    opens: 'Abrir en una pestaña nueva',
  },
  pt: {
    heading: 'Redes sociais de quem enviou',
    opens: 'Abrir em uma nova aba',
  },
  hi: { heading: 'भेजने वाले की सोशल प्रोफ़ाइल', opens: 'नए टैब में खोलें' },
};

export function SocialLinks({
  links,
  locale,
  heading,
}: {
  links: SocialLink[] | undefined;
  locale: Locale;
  heading?: string;
}) {
  const profiles = safeSocialLinks(links);
  if (!profiles.length) return null;
  const t = copy[locale];
  return (
    <section className="social-profiles" aria-label={heading || t.heading}>
      <h2>{heading || t.heading}</h2>
      <div className="social-profile-links">
        {profiles.map((link) => {
          const href = socialProfileUrl(link);
          if (!href) return null;
          const label =
            socialServices.find((service) => service.id === link.service)
              ?.label || link.service;
          const display = socialLinkDisplay(link);
          return (
            <a
              key={link.service + ':' + link.username}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${label} ${display} · ${t.opens}`}
            >
              <span className="social-profile-copy">
                <strong>{label}</strong>
                <span>{display}</span>
              </span>
              <ExternalLink size={16} aria-hidden="true" />
            </a>
          );
        })}
      </div>
    </section>
  );
}

export default SocialLinks;
