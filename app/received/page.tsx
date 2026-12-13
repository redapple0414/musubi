import CollectionPage from '@/components/collection-pages';
export const metadata = {
  title: 'musubi · Received gifts',
  robots: { index: false, follow: false },
};
export default function Page() {
  return <CollectionPage kind="received" />;
}
