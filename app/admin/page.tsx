import AdminDashboard from '@/components/admin-dashboard';
import { getChatGPTUser, chatGPTSignInPath } from '@/app/chatgpt-auth';
import { isAdministrator } from '@/lib/admin-access';
import { adminSnapshot } from '@/lib/app-usage';
import { isLocale } from '@/lib/i18n';
import copy from '@/lib/admin-copy.json';
export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'musubi · Administration',
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const query = await searchParams,
    locale = isLocale(query.lang) ? query.lang : 'ja',
    t = copy[locale],
    user = await getChatGPTUser();
  if (!user || !isAdministrator(user.email, user.userId))
    return (
      <main className="culture-shell culture-neutral admin-access">
        <a className="brand" href="/">
          musubi
        </a>
        <section className="admin-panel">
          <h1>{t.title}</h1>
          <p>{t.restricted}</p>
          {!user && (
            <a
              className="primary"
              target="_top"
              href={chatGPTSignInPath('/admin?lang=' + locale)}
            >
              {t.signIn}
            </a>
          )}
          <a className="back" href="/">
            musubi
          </a>
        </section>
      </main>
    );
  return <AdminDashboard initial={await adminSnapshot()} language={locale} />;
}
