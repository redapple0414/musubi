import FeedbackPage from '@/components/feedback-form';
export const metadata = {
  title: 'musubi · Feedback',
  robots: { index: false, follow: false },
};
export default function Page() {
  return <FeedbackPage />;
}
