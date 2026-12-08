export {
  FAQ_ITEMS,
  PRIVACY_POLICY_LAST_UPDATED,
  PRIVACY_POLICY_REVIEW_NOTICE,
  PRIVACY_POLICY_SECTIONS,
  formatPolicyDate,
} from '../lib/legal';

/** Set to a monitored inbox to show it on the Privacy and Support pages. */
export const CONTACT_EMAIL: string = '';

/** Developer-only questions that make no sense to a website visitor. */
export const HIDDEN_FAQ_IDS = ['simulator'];
