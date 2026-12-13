import type { Metadata } from 'next';
import './globals.css';
import './studio.css';
import './craft.css';
import './keepsakes.css';
import './atlas.css';
import './music.css';
import './flow.css';
import './culture-stories.css';
import './feedback.css';
import './admin.css';
import './global-flow.css';
import './country-backgrounds.css';
import './country-select.css';
import './pronunciation-field.css';
import './ui-palette.css';
import './back-control.css';
import AppProfileGate from '@/components/app-profile-gate';
import VisitorTracker from '@/components/visitor-tracker';
import AccountBoundary from '@/components/account-boundary';
export const metadata: Metadata = {
  title: 'musubi — culture gifts from your story',
  description:
    'culture gifts from your story. Create personal gifts inspired by Japan, Scotland, India, Mexico, and Trinidad & Tobago.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/musubi-knot.png', apple: '/musubi-knot.png' },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <VisitorTracker />
        <AccountBoundary>
          <AppProfileGate>{children}</AppProfileGate>
        </AccountBoundary>
      </body>
    </html>
  );
}
