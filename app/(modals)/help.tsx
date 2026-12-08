import React from 'react';
import { InfoScreen } from '@/components/settings/InfoScreen';
import { FaqList } from '@/components/settings/FaqList';
import { FAQ_ITEMS } from '@/lib/legal';

/**
 * Help & Support: the questions this app actually produces, answered here.
 *
 * Deliberately no contact address. There is no inbox anyone is committed to
 * reading, and a support address that goes unanswered is a worse experience
 * than an honest page of answers.
 */
export default function HelpScreen() {
  return (
    <InfoScreen title="Help & Support" subtitle="Tap a question to read the answer">
      <FaqList items={FAQ_ITEMS} />
    </InfoScreen>
  );
}
