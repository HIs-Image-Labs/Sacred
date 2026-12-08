import type { Metadata } from 'next';
import {
  CONTACT_EMAIL,
  PRIVACY_POLICY_LAST_UPDATED,
  PRIVACY_POLICY_REVIEW_NOTICE,
  PRIVACY_POLICY_SECTIONS,
  formatPolicyDate,
} from '@/site';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'What Sacred stores, what stays on your iPhone, and what is never collected.',
};

const website = {
  id: 'website',
  heading: 'This website',
  paragraphs: [
    'This website sets no cookies and runs no analytics. The company that hosts it may keep standard server logs, such as IP addresses, to serve and protect the site.',
  ],
};

export default function Privacy() {
  const sections = [...PRIVACY_POLICY_SECTIONS, website];

  return (
    <article className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Privacy Policy</h1>
      <p className="mt-3 text-muted">Last updated {formatPolicyDate(PRIVACY_POLICY_LAST_UPDATED)}</p>
      <p className="mt-8 rounded-2xl border border-line bg-white p-5 text-sm leading-relaxed text-muted">{PRIVACY_POLICY_REVIEW_NOTICE}</p>
      {sections.map((section) => (
        <section key={section.id}>
          <h2 className="mt-12 text-2xl font-semibold tracking-tight">{section.heading}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} className="mt-4 leading-relaxed text-muted">
              {/* The app says "screen" where the web has a page. */}
              {paragraph.replace('at the top of this screen', 'at the top of this page')}
            </p>
          ))}
        </section>
      ))}
      {CONTACT_EMAIL && (
        <section>
          <h2 className="mt-12 text-2xl font-semibold tracking-tight">Contact</h2>
          <p className="mt-4 text-muted">
            Questions, or a request to delete your account and its data:{' '}
            <a className="text-teal-700 underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </p>
        </section>
      )}
    </article>
  );
}
