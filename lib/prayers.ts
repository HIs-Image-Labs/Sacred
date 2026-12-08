import { PrayerCollection, UserPrayer } from '@/types';
import { colors } from '@/constants/colors';

/**
 * Pure helpers behind the Prayers library screen.
 *
 * Everything here is a function of (prayers, filter, query) with no store, no
 * navigation and no I/O, so the screen's filtering and its empty states can be
 * tested directly — the same shape as lib/home.ts.
 */

/**
 * The library's chips: everything, favourites only, or one collection by id.
 * Collection ids are opaque strings, so 'all' and 'favorites' are reserved.
 */
export type PrayerFilter = 'all' | 'favorites' | string;

/** Combining marks left behind by NFD decomposition (é -> e + U+0301). */
const COMBINING_MARKS = /[̀-ͯ]/g;

/**
 * The form both the query and the prayer text are compared in.
 *
 * Lower-cased so search is case-insensitive, decomposed and stripped of
 * combining marks so someone typing "senor" on a plain keyboard still finds a
 * prayer they saved as "Señor", and whitespace-collapsed so a phrase typed with
 * stray spaces still matches text that wraps across lines.
 */
export function normalizeForSearch(value: string | undefined | null): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Title plus every piece of body text a prayer carries. */
function searchHaystack(prayer: UserPrayer): string {
  return normalizeForSearch(`${prayer.title} ${prayer.excerpt ?? ''} ${prayer.fullText ?? ''}`);
}

/**
 * Whether a prayer matches a free-text query.
 *
 * Every word of the query must appear somewhere in the title or body, so
 * narrowing a search by adding a word behaves the way people expect. A blank
 * query matches everything, which is what makes an empty search box a no-op
 * rather than a filter that hides the whole library.
 */
export function matchesSearch(prayer: UserPrayer, query: string): boolean {
  const normalizedQuery = normalizeForSearch(query);
  if (!normalizedQuery) return true;

  const haystack = searchHaystack(prayer);

  return normalizedQuery.split(' ').every((term) => haystack.includes(term));
}

export function matchesFilter(prayer: UserPrayer, filter: PrayerFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'favorites') return prayer.isFavorite;

  return prayer.collectionId === filter;
}

/**
 * The prayers the screen should show, given the active chip and search box.
 *
 * The chip is applied here as well as in the query that fetched the list. That
 * is deliberate rather than redundant: an optimistic favourite toggle changes
 * the local list without refetching, and re-applying the filter keeps the chip
 * honest the moment the user un-favourites a prayer while Favorites is active.
 */
export function selectVisiblePrayers(
  prayers: UserPrayer[],
  filter: PrayerFilter,
  query: string
): UserPrayer[] {
  return prayers.filter((prayer) => matchesFilter(prayer, filter) && matchesSearch(prayer, query));
}

export type PrayerListState =
  | { kind: 'signed-out' }
  | { kind: 'loading' }
  | { kind: 'empty-library' }
  | { kind: 'empty-filter'; filter: PrayerFilter }
  | { kind: 'no-results'; query: string }
  | { kind: 'list'; prayers: UserPrayer[] };

export interface PrayerListInput {
  isSignedIn: boolean;
  isLoading: boolean;
  /** What the active filter's query returned, before the search box is applied. */
  prayers: UserPrayer[];
  filter: PrayerFilter;
  query: string;
}

/**
 * Which of the screen's five states to render.
 *
 * Sign-in is asked for before anything else: a signed-out visitor has no
 * prayers to load and cannot save one either, so an empty library inviting them
 * to "add your first prayer" would be a dead end. The empty states below it are
 * then distinguished from each other, because "you have no prayers", "nothing
 * in this collection" and "nothing matched your search" each call for a
 * different next step.
 */
export function getPrayerListState(input: PrayerListInput): PrayerListState {
  if (!input.isSignedIn) return { kind: 'signed-out' };
  if (input.isLoading) return { kind: 'loading' };

  const prayers = selectVisiblePrayers(input.prayers, input.filter, input.query);
  if (prayers.length > 0) return { kind: 'list', prayers };

  const query = normalizeForSearch(input.query);
  if (query) return { kind: 'no-results', query: input.query.trim() };

  if (input.filter !== 'all') return { kind: 'empty-filter', filter: input.filter };

  return { kind: 'empty-library' };
}

/**
 * The palette a collection's stored colour key maps to.
 *
 * Both the prayer editor and the collections editor used to carry their own
 * copy of this map, with two of the five colours written as raw hex that
 * happened to match a token. One map, built from the design tokens, so a token
 * change cannot leave half the app behind.
 */
const COLLECTION_COLORS: Record<PrayerCollection['color'], string> = {
  teal: colors.accent.primary,
  purple: colors.accent.purple,
  amber: colors.accent.amber,
  blue: colors.accent.blue,
  pink: colors.accent.pink,
};

export function getCollectionColor(colorKey: string): string {
  return COLLECTION_COLORS[colorKey as PrayerCollection['color']] ?? colors.accent.primary;
}

/** The editable fields of a prayer, as the editor holds them. */
export interface PrayerDraft {
  title: string;
  excerpt: string;
  fullText: string;
  collectionId?: string;
  isFavorite: boolean;
}

/**
 * Whether closing the editor now would throw away work.
 *
 * Text is compared trimmed, because that is the form it would have been saved
 * in: a stray trailing space is not worth stopping someone to ask about.
 */
export function hasUnsavedPrayerChanges(saved: PrayerDraft, current: PrayerDraft): boolean {
  return (
    saved.title.trim() !== current.title.trim() ||
    saved.excerpt.trim() !== current.excerpt.trim() ||
    saved.fullText.trim() !== current.fullText.trim() ||
    (saved.collectionId ?? null) !== (current.collectionId ?? null) ||
    saved.isFavorite !== current.isFavorite
  );
}

/**
 * Whether another collection already answers to this name.
 *
 * Two collections with the same name produce two identical filter chips on the
 * library screen, with no way to tell which is which. Compared in the search
 * normal form so "Morning" and "morning " collide. A blank name is not a
 * duplicate — the required-field check owns that case.
 */
export function findCollectionByName(
  collections: PrayerCollection[],
  name: string,
  editingId: string | null
): PrayerCollection | null {
  const candidate = normalizeForSearch(name);
  if (!candidate) return null;

  return (
    collections.find(
      (collection) =>
        collection.id !== editingId && normalizeForSearch(collection.name) === candidate
    ) ?? null
  );
}

