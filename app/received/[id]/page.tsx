import GiftReceiver from '@/components/gift-receiver';
export const metadata = {
  title: 'musubi · My keepsake',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <GiftReceiver id={(await params).id} privateCopy />;
}
