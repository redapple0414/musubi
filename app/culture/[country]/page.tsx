import { notFound } from 'next/navigation';
import CultureStory from '@/components/culture-story';
import { gifts, type Country } from '@/lib/gifts';
export const metadata = { title: 'The stories behind the gifts · musubi' };
export default async function Page({
  params,
}: {
  params: Promise<{ country: string }>;
}) {
  const { country } = await params;
  if (!gifts.some((gift) => gift.id === country)) notFound();
  return <CultureStory country={country as Country} />;
}
