import CreatedGiftView from '@/components/created-gift-view';
export const metadata = {
  title: 'Created gift · musubi',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <CreatedGiftView id={(await params).id} />;
}
