import '@/app/sender-profile.css';
/* oxlint-disable next/no-img-element -- Small private profile data URLs do not use a remote image optimizer. */
import { UserRound } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { safeSenderProfile, type SenderProfile } from '@/lib/sender-profile';

const headings: Record<Locale, string> = {
  ja: '贈り主',
  en: 'Sender',
  es: 'De',
  pt: 'De',
  hi: 'भेजने वाला',
};

export function SenderProfileCard({
  profile,
  name,
  locale,
}: {
  profile: SenderProfile | undefined;
  name?: string;
  locale: Locale;
}) {
  const sender = safeSenderProfile(profile);
  if (!sender) return null;
  const heading = headings[locale];
  return (
    <section className="sender-profile-card" aria-label={heading}>
      <h2>{heading}</h2>
      <div className="sender-profile-content">
        <div className="sender-profile-avatar" aria-hidden="true">
          {sender.avatar ? (
            <img src={sender.avatar} alt="" width={64} height={64} />
          ) : (
            <UserRound size={28} />
          )}
        </div>
        <div className="sender-profile-text">
          {name && <strong>{name}</strong>}
          {sender.bio && <p>{sender.bio}</p>}
        </div>
      </div>
    </section>
  );
}

export default SenderProfileCard;
