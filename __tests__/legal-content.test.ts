/**
 * The privacy policy and FAQ content are data, so the rules they have to obey
 * can be checked directly: the policy must not drift into claims nobody has
 * verified, and the FAQ must keep answering the questions the app actually
 * raises.
 */
import {
  FAQ_ITEMS,
  PRIVACY_POLICY_LAST_UPDATED,
  PRIVACY_POLICY_REVIEW_NOTICE,
  PRIVACY_POLICY_SECTIONS,
  faqPlainText,
  formatPolicyDate,
  policyPlainText,
  toggleFaqItem,
} from '@/lib/legal';

describe('the policy date', () => {
  it('reads the stored constant as a date a person can read', () => {
    expect(formatPolicyDate('2026-12-07')).toBe('7 December 2026');
  });

  it('returns null rather than inventing a date when the constant is unusable', () => {
    expect(formatPolicyDate('')).toBeNull();
    expect(formatPolicyDate('last Tuesday')).toBeNull();
    expect(formatPolicyDate(undefined)).toBeNull();
  });

  it('carries a last-updated constant the screen can format', () => {
    expect(formatPolicyDate(PRIVACY_POLICY_LAST_UPDATED)).not.toBeNull();
  });
});

describe('the privacy policy', () => {
  it('gives every section a unique id, a heading and something to read', () => {
    const ids = PRIVACY_POLICY_SECTIONS.map((section) => section.id);

    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    for (const section of PRIVACY_POLICY_SECTIONS) {
      expect(section.heading.trim()).not.toBe('');
      expect(section.paragraphs.length).toBeGreaterThan(0);
      for (const paragraph of section.paragraphs) {
        expect(paragraph.trim()).not.toBe('');
      }
    }
  });

  it('says plainly that nothing in the app tracks or profiles the user', () => {
    expect(policyPlainText()).toMatch(/no analytics/i);
  });

  it('says the Screen Time selection never leaves the device', () => {
    const text = policyPlainText();

    expect(text).toMatch(/screen time/i);
    expect(text).toMatch(/never (leaves|leave) (your|the) (device|iphone)/i);
  });

  it('says honestly that an account cannot be deleted inside the app', () => {
    expect(policyPlainText()).toMatch(/cannot delete your account/i);
  });

  /**
   * These are the claims the owner is not in a position to make: a compliance
   * claim, a company, an address or a retention period written into the app
   * would be a legal promise nobody checked. The guard matters more than it
   * looks, because padding a policy with that boilerplate is the single most
   * likely way this file gets "improved" later.
   */
  it('claims no compliance regime, company, contact address or retention period', () => {
    const text = policyPlainText();

    expect(text).not.toMatch(/GDPR|CCPA|COPPA|HIPAA/i);
    expect(text).not.toMatch(/governing law|jurisdiction|data protection officer/i);
    expect(text).not.toMatch(/\b[\w.+-]+@[\w-]+\.[a-z]{2,}\b/i);
    expect(text).not.toMatch(/\b(Inc|LLC|Ltd|GmbH)\b/);
    expect(text).not.toMatch(/\b\d+\s+(days|months|years)\b/i);
  });

  it('flags that it still needs a qualified review before it is published', () => {
    expect(PRIVACY_POLICY_REVIEW_NOTICE).toMatch(/review/i);
    expect(PRIVACY_POLICY_REVIEW_NOTICE).toMatch(/qualified|lawyer|legal/i);
  });
});

describe('the FAQ', () => {
  it('gives every entry a unique id, a question and an answer', () => {
    const ids = FAQ_ITEMS.map((item) => item.id);

    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of FAQ_ITEMS) {
      expect(item.question.trim()).not.toBe('');
      expect(item.answer.length).toBeGreaterThan(0);
      for (const paragraph of item.answer) {
        expect(paragraph.trim()).not.toBe('');
      }
    }
  });

  it('every question ends in a question mark, so the list reads as questions', () => {
    for (const item of FAQ_ITEMS) {
      expect(item.question.endsWith('?')).toBe(true);
    }
  });

  /**
   * The support questions this app actually generates. Each one is something a
   * tester hits in the first week: without Screen Time nothing blocks at all,
   * the Simulator can never block, and iOS hands over opaque tokens so the app
   * can only ever show counts.
   */
  it.each([
    ['Screen Time permission', /screen time/i],
    ['the Simulator never blocking', /simulator/i],
    ['needing a physical iPhone', /physical iphone|real iphone/i],
    ['counts instead of app names', /count/i],
    ['where prayer times and durations are changed', /prayer schedule/i],
    ['what grace days do', /grace day/i],
    ['turning reminders off', /reminder/i],
  ])('answers the question about %s', (_topic, pattern) => {
    expect(faqPlainText()).toMatch(pattern);
  });

  it('offers no contact address, because there is no inbox to answer one', () => {
    expect(faqPlainText()).not.toMatch(/\b[\w.+-]+@[\w-]+\.[a-z]{2,}\b/i);
  });
});

describe('opening one FAQ answer', () => {
  it('opens the item that was tapped', () => {
    expect(toggleFaqItem(null, 'blocking')).toBe('blocking');
  });

  it('closes it again when the same item is tapped twice', () => {
    expect(toggleFaqItem('blocking', 'blocking')).toBeNull();
  });

  /**
   * One answer at a time: a list where every answer can be left open scrolls
   * away from the question the reader is on.
   */
  it('closes the open item when another is tapped', () => {
    expect(toggleFaqItem('blocking', 'streaks')).toBe('streaks');
  });
});
