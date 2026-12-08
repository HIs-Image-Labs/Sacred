export interface User {
  id: string;
  name: string;
  email?: string;
  isPremium: boolean;
  createdAt: Date;
}

export interface BlockedApp {
  id: string;
  name: string;
  icon: string;
  iconUri?: string; // Real app icon URL
  gradient: readonly string[];
  isBlocked: boolean;
}

/**
 * Summary of the apps, categories and websites the user chose to have paused.
 *
 * iOS never reveals which apps these are: FamilyControls hands back opaque
 * tokens that only the app's own extensions can resolve. Counts are therefore
 * the most the UI can show, and the tokens themselves stay inside the native
 * layer's App Group storage.
 */
export interface BlockedAppSelection {
  applicationCount: number;
  categoryCount: number;
  webDomainCount: number;
  hasSelection: boolean;
}

/** A selection summary plus whether the user dismissed the picker. */
export interface BlockedAppSelectionResult extends BlockedAppSelection {
  cancelled: boolean;
}

/** How the user chose to pray this session. */
export type PrayerMode = 'silent' | 'scripture' | 'written';

export interface PrayerSession {
  id: string;
  startedAt: Date;
  completedAt: Date | null;
  /**
   * SECONDS of prayer.
   *
   * Seconds everywhere in the app: the shortest prayer that counts is 30
   * seconds, so whole minutes cannot represent a real session. lib/database.ts
   * is the only place that converts, to and from the whole minutes the
   * prayer_sessions.duration column holds.
   */
  duration: number;
  triggeredBy: string | null;
  completed: boolean;
  mode?: PrayerMode;
  journalEntry?: string;
  intent?: string;
  tags?: string[];
}

export interface PrayerScheduleItem {
  id: string;
  name: string;
  time: string; // Format: "HH:mm" (24-hour)
  duration: number; // Duration in minutes
  enabled: boolean;
  selectedPrayerId?: string; // Reference to user's prayer to display during session
}

export interface PrayerCollection {
  id: string;
  name: string;
  description?: string;
  color: 'teal' | 'purple' | 'amber' | 'blue' | 'pink';
  sortOrder: number;
}

export interface UserPrayer {
  id: string;
  collectionId?: string;
  title: string;
  excerpt: string;
  fullText?: string;
  isFavorite: boolean;
  sortOrder: number;
  createdAt: Date;
}

export interface UserSettings {
  pauseDuration: number;
  dailyGoal: number;
  frequency: 'once' | 'few' | 'every';
  prayerStyle: 'scripture' | 'guided' | 'silent';
  notificationsEnabled: boolean;
  graceDaysEnabled: boolean;
  maxGraceDays: number;
  maxConsecutiveGraceDays: number;
  prayerSchedule: PrayerScheduleItem[];
}

export interface UserStats {
  currentStreak: number;
  longestStreak: number;
  bestStreak: number;
  totalPrayers: number;
  totalMinutes: number;
  weeklyPrayers: number[];
  graceDaysUsed: Date[];
  consecutiveGraceDays: number;
}

export interface Prayer {
  id: string;
  title: string;
  description: string;
  duration: number;
  category: string;
  gradient: 'teal' | 'purple' | 'amber' | 'blue' | 'pink';
}

export interface Scripture {
  id: string;
  text: string;
  reference: string;
  whyToday?: string;
  theme?: string;
}

export interface ScriptureReflection {
  id: string;
  scriptureId: string;
  text: string;
  reference: string;
  reflection: string;
  createdAt: Date;
  isFavorite: boolean;
}

export interface ScriptureSet {
  id: string;
  title: string;
  scriptures: Scripture[];
  duration: number;
  gradient: 'teal' | 'purple' | 'amber' | 'blue' | 'pink';
}
