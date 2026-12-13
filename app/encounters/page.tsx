import CollectionPage from '@/components/collection-pages';
export const metadata = {
  title: 'musubi · Encounters',
  robots: { index: false, follow: false },
};
export default function Page() {
  return <CollectionPage kind="people" />;
}
