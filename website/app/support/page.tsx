import type { Metadata } from 'next';
import { Faq } from '@/components/Faq';
import { CONTACT_EMAIL, FAQ_ITEMS, HIDDEN_FAQ_IDS } from '@/site';

export const metadata: Metadata = {
  title: 'Support',
  description: 'Answers about app pausing, prayer times, streaks and your data in Sacred.',
};

export default function Support() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Support</h1>
      <p className="mt-3 mb-10 text-muted">Answers to common questions.</p>
      <Faq items={FAQ_ITEMS.filter((item) => !HIDDEN_FAQ_IDS.includes(item.id))} />
      {CONTACT_EMAIL && (
        <p className="mt-10 text-muted">
          Still stuck? Email{' '}
          <a className="text-teal-700 underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      )}
    </div>
  );
}
