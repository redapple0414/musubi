import type { Metadata } from 'next';
import GiftReceiver from '@/components/gift-receiver';
export const metadata: Metadata = {
  title: 'A gift for you · musubi',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
export default async function GiftPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <GiftReceiver id={(await params).id} />;
}
