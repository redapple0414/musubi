import Home from '../page';
export const metadata = {
  title: 'musubi · Created gifts',
  robots: { index: false, follow: false },
};
export default function Page() {
  return <Home initialView="saved" />;
}
