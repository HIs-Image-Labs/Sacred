/**
 * The words behind the Privacy, Help & Support and About screens.
 *
 * Content lives here as data rather than inside JSX for the same reason the
 * rest of the app keeps its rules in lib/: it can then be tested. The tests in
 * __tests__/legal-content.test.ts hold this file to the claims that were
 * actually verified in the codebase, and — more importantly — guard against
 * the claims that were not. Every sentence below describes something that is
 * true of this build; nothing here is aspirational.
 */

/** A headed block of prose. Used by the privacy and about screens alike. */
export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: string[];
}

/** One collapsible question. `answer` is paragraphs, not one long string. */
export interface FaqItem {
  id: string;
  question: string;
  answer: string[];
}

/**
 * When the policy text below was last edited, as YYYY-MM-DD.
 *
 * A constant rather than `new Date()`: the date has to say when the *words*
 * changed, and a policy that silently claims to have been updated today every
 * time the app is opened is worse than no date at all. Whoever edits the
 * sections below edits this line in the same change.
 */
export const PRIVACY_POLICY_LAST_UPDATED = '2026-12-07';

/**
 * Shown at the top of the policy, not buried at the bottom.
 *
 * The policy was written from the code, which makes it accurate about what the
 * app does; that is not the same as being adequate as a legal document. Saying
 * so in the app itself is the honest position while Sacred is in testing, and
 * it stops the text being mistaken for something a lawyer signed off.
 */
export const PRIVACY_POLICY_REVIEW_NOTICE =
  'Draft: this policy describes what the current build of Sacred does, and it has not yet been reviewed by anyone qualified to review it. It needs that review before Sacred is released publicly.';

export const PRIVACY_POLICY_SECTIONS: LegalSection[] = [
  {
    id: 'summary',
    heading: 'The short version',
    paragraphs: [
      'Sacred keeps your prayer practice — your schedule, your sessions and anything you write — in an account, so it is still there when you sign in again.',
      'There are no analytics, no tracking, no advertising and no crash-reporting services in the app. Nothing measures how you use Sacred.',
      'Your choice of which apps to pause never leaves your iPhone.',
    ],
  },
  {
    id: 'signing-in',
    heading: 'Signing in',
    paragraphs: [
      'You can sign in with Apple, with Google, or with an email address and password. Sign-in is handled by Supabase, the hosted service that runs Sacred’s database and authentication.',
      'Sacred stores your email address, and your name when the sign-in method hands one over, so the app can show you which account you are in. Passwords are held by the authentication service, not by Sacred, and the app never sees them.',
    ],
  },
  {
    id: 'what-is-stored',
    heading: 'What is stored in your account',
    paragraphs: [
      'Your profile: your email address and, if the sign-in provided it, your name.',
      'Your settings: your daily goal, whether prayer reminders are on, and your grace-day preferences.',
      'Your prayer schedule: the name, time and length of each prayer you have set.',
      'Your prayer sessions: when each prayer started and ended, how long it lasted, how you prayed, and the intention, journal entry and tags you chose to add.',
      'Your statistics: streaks, totals and the grace days a streak has used.',
      'Your prayers, prayer collections and scripture reflections, including the text you wrote in them.',
    ],
  },
  {
    id: 'your-own-words',
    heading: 'The things you write',
    paragraphs: [
      'Intentions, journal entries, tags and scripture reflections are free text. They are stored as you typed them, in your account, so the app can show them back to you in Journey and in your prayer history.',
      'They are not sent anywhere else, not shown to other users, not used to train anything, and not read for any purpose beyond showing them to you. They do sit on the hosting provider’s servers, because that is where your account lives.',
    ],
  },
  {
    id: 'screen-time',
    heading: 'Which apps you pause',
    paragraphs: [
      'App pausing uses Apple’s Screen Time (Family Controls). When you pick apps, iOS hands Sacred opaque tokens rather than names: the app cannot tell which apps you chose, only how many.',
      'Those tokens are kept on the device, in a storage area shared between Sacred and its blocking extensions, and they never leave your device. Nothing about your app choices is uploaded to your account.',
      'The database does contain a blocked_apps table left over from an earlier design of the app. The current build never writes to it.',
    ],
  },
  {
    id: 'no-tracking',
    heading: 'What is not collected',
    paragraphs: [
      'Sacred contains no analytics, no crash reporting, no advertising and no attribution or tracking code. There is no third-party software development kit of that sort anywhere in the project — no Firebase, Sentry, Amplitude, Mixpanel or Facebook SDK.',
      'There is no advertising identifier, no device fingerprint and no profile of your behaviour, because there is nothing in the app that would build one.',
    ],
  },
  {
    id: 'notifications',
    heading: 'Prayer reminders',
    paragraphs: [
      'Prayer reminders are local notifications. Your iPhone schedules and delivers them from your prayer schedule; they are not pushed from a server, and nothing leaves the device to produce them.',
      'You can turn reminders off under Prayer in Settings. The schedule itself keeps working: it is what app pausing runs from.',
    ],
  },
  {
    id: 'security',
    heading: 'Who can reach your data',
    paragraphs: [
      'Every table is protected by row-level security and keyed to your account, so a signed-in session can only read and write that account’s own rows.',
      'Sacred has no admin screen, no export and no way for one user to see another user’s data.',
    ],
  },
  {
    id: 'your-choices',
    heading: 'What you can do with your data',
    paragraphs: [
      'You can edit or delete your prayers, prayer collections and reflections from inside the app, and you can change or delete entries in your prayer schedule.',
      'You can sign out under Account in Settings. Signing out leaves your data in your account.',
      'You cannot delete your account from inside Sacred. There is no in-app account deletion in this build: an account and everything attached to it has to be removed on the server, and removing the account removes its rows with it.',
    ],
  },
  {
    id: 'changes',
    heading: 'Changes to this policy',
    paragraphs: [
      'This policy is edited whenever the app’s handling of data changes, and the date at the top of this screen says when it was last edited.',
    ],
  },
];

/**
 * The questions testers actually ask.
 *
 * Every answer is checked against the code: the Screen Time requirement, the
 * fifteen-minute floor on a pause window, the opaque tokens, where the
 * schedule is edited, and how grace days decide a streak. If a behaviour
 * changes, the answer here is wrong and has to change with it.
 */
export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'screen-time-permission',
    question: 'Why does Sacred need Screen Time permission?',
    answer: [
      'Pausing apps is done by Apple’s Screen Time (Family Controls), and only Apple can hide an app behind a shield. Sacred asks for Screen Time access the first time you tap Apps to Pause, and without it nothing can be paused.',
      'If you said no, you can turn it back on in the iPhone Settings app, under Screen Time.',
    ],
  },
  {
    id: 'simulator',
    question: 'Why does nothing get blocked on the Simulator?',
    answer: [
      'Screen Time only works on a physical iPhone. The iOS Simulator has no Family Controls, so app pausing can be built and opened there but never actually blocks anything.',
      'Everything else — the schedule, prayer sessions, streaks, reminders — behaves normally.',
    ],
  },
  {
    id: 'app-names',
    question: 'Why does Sacred show a count instead of the apps I picked?',
    answer: [
      'Apple’s app picker never tells Sacred which apps you chose. It hands back opaque tokens that the app cannot turn into names or icons — that is how Apple keeps your app list private, even from the app doing the blocking.',
      'So Sacred can only show how many apps, categories and websites are selected. To see or change the list, open the picker again from Apps to Pause.',
    ],
  },
  {
    id: 'prayer-times',
    question: 'How do prayer times and durations work?',
    answer: [
      'Each entry in your Prayer Schedule has a time and a length. At that time, the apps you selected are paused, and they stay paused until you pray or the window closes.',
      'A window is at least fifteen minutes long even when the prayer is shorter, because iOS will not monitor a shorter interval. Finishing the prayer lifts the pause straight away.',
      'Open Settings, then Prayer Schedule, to change a time, change a length, rename a prayer, or turn one off.',
    ],
  },
  {
    id: 'streaks',
    question: 'What are streaks and grace days?',
    answer: [
      'Your streak counts the days you prayed. Miss a day and the streak would normally go back to zero.',
      'Grace days forgive a missed day and keep the streak alive. Settings has two limits: how many grace days a month your streak may use, and how many may run back to back. Miss more days in a row than the consecutive limit allows and the streak resets.',
      'Home shows a grace-day badge while one is in use, and warns you when praying today is the only thing that will keep the streak.',
    ],
  },
  {
    id: 'not-blocking',
    question: 'Blocking is not happening. What should I check?',
    answer: [
      'Are you on a physical iPhone? The Simulator can never block.',
      'Is Screen Time access granted? Tap Apps to Pause — if it asks for access, it does not have it yet.',
      'Have you actually selected any apps? Apps to Pause shows a count; zero means nothing to pause.',
      'Is the prayer switched on in your Prayer Schedule, and is its time the one you expect?',
      'Reminders being off does not stop blocking — but if you expected a notification as well, check Prayer Reminders in Settings.',
    ],
  },
  {
    id: 'reminders-off',
    question: 'Can I turn the prayer notifications off?',
    answer: [
      'Yes. Settings, then Prayer, then Prayer Reminders. Turning them off cancels the scheduled notifications and leaves your prayer schedule — and app pausing — exactly as it was.',
    ],
  },
  {
    id: 'sign-out',
    question: 'What happens to my data if I sign out?',
    answer: [
      'Nothing is deleted. Your schedule, sessions and writing stay in your account and come back when you sign in again.',
      'Sacred has no in-app account deletion yet, so there is no way from inside the app to remove the account itself.',
    ],
  },
];

/** What the About screen says about the app, over and above its version. */
export const ABOUT_SECTIONS: LegalSection[] = [
  {
    id: 'what-it-is',
    heading: 'What Sacred does',
    paragraphs: [
      'Sacred pauses your most distracting apps at your scheduled prayer times, so the day has room to pray in.',
      'A pause lifts the moment you have prayed. The point is not to lock you out of your phone; it is to put one honest question between you and the app you reached for.',
    ],
  },
  {
    id: 'how-it-works',
    heading: 'How it works',
    paragraphs: [
      'Pausing runs on Apple’s Screen Time, so it works on a physical iPhone and only with your permission. Your app choices stay on the device.',
      'Your schedule, prayers and history live in your account, so they survive a new phone.',
    ],
  },
  {
    id: 'testing',
    heading: 'This is a test build',
    paragraphs: [
      'Sacred is still in testing, and some things are deliberately not finished: there is no paid tier, and an account cannot yet be deleted from inside the app.',
    ],
  },
];

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * "7 December 2026" from "2026-12-07", or null when the constant is unusable.
 *
 * Parsed by hand rather than through `new Date(iso)`: a bare date string is
 * interpreted as UTC, so in any timezone behind it the formatted day would come
 * out one earlier than the date that was written down.
 */
export function formatPolicyDate(iso: string | undefined | null): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  return `${day} ${MONTHS[month - 1]} ${year}`;
}

function flatten(sections: LegalSection[]): string {
  return sections
    .flatMap((section) => [section.heading, ...section.paragraphs])
    .join('\n');
}

/** Every word of the policy, for the tests that police what it may claim. */
export function policyPlainText(): string {
  return [PRIVACY_POLICY_REVIEW_NOTICE, flatten(PRIVACY_POLICY_SECTIONS)].join('\n');
}

/** Every word of the FAQ, for the same reason. */
export function faqPlainText(): string {
  return FAQ_ITEMS.flatMap((item) => [item.question, ...item.answer]).join('\n');
}

/**
 * Which FAQ answer should be open after tapping `id`.
 *
 * One at a time, and tapping the open question closes it: with every answer
 * expandable at once the list grows long enough that the question you were
 * reading scrolls off the screen.
 */
export function toggleFaqItem(openId: string | null, id: string): string | null {
  return openId === id ? null : id;
}
