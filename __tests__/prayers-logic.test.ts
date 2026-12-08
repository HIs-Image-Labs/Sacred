import {
  findCollectionByName,
  getCollectionColor,
  getPrayerListState,
  hasUnsavedPrayerChanges,
  matchesFilter,
  matchesSearch,
  normalizeForSearch,
  selectVisiblePrayers,
} from '@/lib/prayers';
import { colors } from '@/constants/colors';
import { PrayerCollection, UserPrayer } from '@/types';

function prayer(overrides: Partial<UserPrayer> = {}): UserPrayer {
  return {
    id: 'p1',
    title: 'Morning Offering',
    excerpt: 'Lord, I offer you this day',
    fullText: 'Lord, I offer you this day, all my prayers, works, joys and sufferings.',
    isFavorite: false,
    sortOrder: 1,
    createdAt: new Date(2026, 11, 7),
    ...overrides,
  };
}

describe('normalizeForSearch', () => {
  it('lowercases and trims', () => {
    expect(normalizeForSearch('  Morning Offering  ')).toBe('morning offering');
  });

  it('collapses runs of whitespace, including newlines', () => {
    expect(normalizeForSearch('Lord,\n\n  I   offer\tyou')).toBe('lord, i offer you');
  });

  it('strips diacritics so plain typing finds accented text', () => {
    expect(normalizeForSearch('Señor, ten piedad')).toBe('senor, ten piedad');
    expect(normalizeForSearch('Père Noël')).toBe('pere noel');
  });

  it('treats missing text as empty', () => {
    expect(normalizeForSearch(undefined)).toBe('');
    expect(normalizeForSearch(null)).toBe('');
    expect(normalizeForSearch('')).toBe('');
  });
});

describe('matchesSearch', () => {
  it('matches everything on an empty or blank query', () => {
    expect(matchesSearch(prayer(), '')).toBe(true);
    expect(matchesSearch(prayer(), '   ')).toBe(true);
  });

  it('matches on the title, case-insensitively', () => {
    expect(matchesSearch(prayer(), 'MORNING')).toBe(true);
    expect(matchesSearch(prayer(), 'offering')).toBe(true);
  });

  it('matches on the excerpt', () => {
    expect(matchesSearch(prayer(), 'offer you this day')).toBe(true);
  });

  it('matches on the full prayer text only present in the body', () => {
    expect(matchesSearch(prayer(), 'sufferings')).toBe(true);
  });

  it('does not match text that is in neither title nor body', () => {
    expect(matchesSearch(prayer(), 'rosary')).toBe(false);
  });

  it('survives a prayer with no body text at all', () => {
    const bare = prayer({ excerpt: '', fullText: undefined });
    expect(matchesSearch(bare, 'morning')).toBe(true);
    // "lord" only ever appears in the body this prayer does not have.
    expect(matchesSearch(bare, 'lord')).toBe(false);
  });

  it('ignores diacritics in both the query and the prayer', () => {
    const spanish = prayer({ title: 'Señor, ten piedad', excerpt: '', fullText: undefined });
    expect(matchesSearch(spanish, 'senor')).toBe(true);
    expect(matchesSearch(prayer({ title: 'Senor' }), 'señor')).toBe(true);
  });

  it('requires every word of the query to appear somewhere', () => {
    expect(matchesSearch(prayer(), 'morning sufferings')).toBe(true);
    expect(matchesSearch(prayer(), 'morning rosary')).toBe(false);
  });

  it('is tolerant of sloppy spacing around the query', () => {
    expect(matchesSearch(prayer(), '  morning   offering ')).toBe(true);
  });
});

describe('matchesFilter', () => {
  it('passes everything under the All filter', () => {
    expect(matchesFilter(prayer(), 'all')).toBe(true);
    expect(matchesFilter(prayer({ isFavorite: true }), 'all')).toBe(true);
  });

  it('keeps only favourites under the Favorites filter', () => {
    expect(matchesFilter(prayer({ isFavorite: true }), 'favorites')).toBe(true);
    expect(matchesFilter(prayer({ isFavorite: false }), 'favorites')).toBe(false);
  });

  it('keeps only members of the chosen collection', () => {
    expect(matchesFilter(prayer({ collectionId: 'c1' }), 'c1')).toBe(true);
    expect(matchesFilter(prayer({ collectionId: 'c2' }), 'c1')).toBe(false);
    expect(matchesFilter(prayer({ collectionId: undefined }), 'c1')).toBe(false);
  });
});

describe('selectVisiblePrayers', () => {
  const morning = prayer({ id: 'a', title: 'Morning Offering', isFavorite: true });
  const evening = prayer({
    id: 'b',
    title: 'Evening Reflection',
    excerpt: 'Thank you Lord for this day',
    fullText: undefined,
    collectionId: 'c1',
  });
  const rosary = prayer({
    id: 'c',
    title: 'Rosary',
    excerpt: 'Hail Mary, full of grace',
    fullText: undefined,
    collectionId: 'c1',
    isFavorite: true,
  });
  const all = [morning, evening, rosary];

  it('returns every prayer for the All filter and an empty query', () => {
    expect(selectVisiblePrayers(all, 'all', '')).toEqual(all);
  });

  it('preserves the order it was given', () => {
    expect(selectVisiblePrayers(all, 'all', 'o').map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });

  it('composes search with the Favorites filter', () => {
    expect(selectVisiblePrayers(all, 'favorites', '').map((p) => p.id)).toEqual(['a', 'c']);
    expect(selectVisiblePrayers(all, 'favorites', 'rosary').map((p) => p.id)).toEqual(['c']);
    // "Evening" matches the search but is not a favourite, so neither wins alone.
    expect(selectVisiblePrayers(all, 'favorites', 'evening')).toEqual([]);
  });

  it('composes search with a collection filter', () => {
    expect(selectVisiblePrayers(all, 'c1', '').map((p) => p.id)).toEqual(['b', 'c']);
    expect(selectVisiblePrayers(all, 'c1', 'mary').map((p) => p.id)).toEqual(['c']);
    expect(selectVisiblePrayers(all, 'c1', 'morning')).toEqual([]);
  });

  it('does not mutate the list it is given', () => {
    const input = [...all];
    selectVisiblePrayers(input, 'favorites', 'rosary');
    expect(input).toEqual(all);
  });
});

describe('getPrayerListState', () => {
  const base = { isSignedIn: true, isLoading: false, prayers: [] as UserPrayer[], filter: 'all', query: '' };

  it('asks a signed-out user to sign in, instead of showing an empty library', () => {
    expect(getPrayerListState({ ...base, isSignedIn: false })).toEqual({ kind: 'signed-out' });
  });

  it('asks for sign-in even before loading settles, because nothing can load', () => {
    expect(getPrayerListState({ ...base, isSignedIn: false, isLoading: true })).toEqual({
      kind: 'signed-out',
    });
  });

  it('reports loading for a signed-in user whose prayers have not arrived', () => {
    expect(getPrayerListState({ ...base, isLoading: true })).toEqual({ kind: 'loading' });
  });

  it('reports an empty library when the account genuinely has no prayers', () => {
    expect(getPrayerListState(base)).toEqual({ kind: 'empty-library' });
  });

  it('distinguishes an empty filter from an empty library', () => {
    expect(getPrayerListState({ ...base, filter: 'favorites' })).toEqual({
      kind: 'empty-filter',
      filter: 'favorites',
    });
  });

  it('reports no search results, and echoes the query back', () => {
    const state = getPrayerListState({
      ...base,
      prayers: [prayer()],
      query: 'rosary',
    });
    expect(state).toEqual({ kind: 'no-results', query: 'rosary' });
  });

  it('prefers the no-results state over the empty-filter state when searching', () => {
    const state = getPrayerListState({
      ...base,
      prayers: [prayer({ isFavorite: true })],
      filter: 'favorites',
      query: 'rosary',
    });
    expect(state).toEqual({ kind: 'no-results', query: 'rosary' });
  });

  it('returns the visible prayers when there are any', () => {
    const favorite = prayer({ id: 'a', isFavorite: true });
    const other = prayer({ id: 'b', title: 'Rosary', isFavorite: false });
    expect(
      getPrayerListState({ ...base, prayers: [favorite, other], filter: 'favorites' })
    ).toEqual({ kind: 'list', prayers: [favorite] });
  });
});

describe('getCollectionColor', () => {
  it('maps every colour a collection can be stored as to a design token', () => {
    expect(getCollectionColor('teal')).toBe(colors.accent.primary);
    expect(getCollectionColor('purple')).toBe(colors.accent.purple);
    expect(getCollectionColor('amber')).toBe(colors.accent.amber);
    expect(getCollectionColor('blue')).toBe(colors.accent.blue);
    expect(getCollectionColor('pink')).toBe(colors.accent.pink);
  });

  it('falls back to the brand colour for anything unrecognised', () => {
    expect(getCollectionColor('chartreuse')).toBe(colors.accent.primary);
    expect(getCollectionColor('')).toBe(colors.accent.primary);
  });
});

describe('hasUnsavedPrayerChanges', () => {
  const saved = {
    title: 'Morning Offering',
    excerpt: 'Lord, I offer you this day',
    fullText: 'All my prayers, works, joys and sufferings.',
    collectionId: 'c1',
    isFavorite: false,
  };

  it('sees no change in an untouched form', () => {
    expect(hasUnsavedPrayerChanges(saved, { ...saved })).toBe(false);
  });

  it('notices edited text', () => {
    expect(hasUnsavedPrayerChanges(saved, { ...saved, title: 'Morning Offering ii' })).toBe(true);
    expect(hasUnsavedPrayerChanges(saved, { ...saved, excerpt: 'Lord,' })).toBe(true);
    expect(hasUnsavedPrayerChanges(saved, { ...saved, fullText: '' })).toBe(true);
  });

  it('notices a changed collection or favourite flag', () => {
    expect(hasUnsavedPrayerChanges(saved, { ...saved, collectionId: 'c2' })).toBe(true);
    expect(hasUnsavedPrayerChanges(saved, { ...saved, collectionId: undefined })).toBe(true);
    expect(hasUnsavedPrayerChanges(saved, { ...saved, isFavorite: true })).toBe(true);
  });

  it('ignores whitespace the save would have trimmed anyway', () => {
    expect(hasUnsavedPrayerChanges(saved, { ...saved, title: '  Morning Offering  ' })).toBe(false);
    expect(hasUnsavedPrayerChanges(saved, { ...saved, fullText: `${saved.fullText}\n` })).toBe(false);
  });

  it('treats a brand-new prayer as unchanged until something is typed', () => {
    const blank = { title: '', excerpt: '', fullText: '', collectionId: undefined, isFavorite: false };
    expect(hasUnsavedPrayerChanges(blank, { ...blank })).toBe(false);
    expect(hasUnsavedPrayerChanges(blank, { ...blank, title: 'New' })).toBe(true);
  });
});

describe('findCollectionByName', () => {
  function collection(id: string, name: string): PrayerCollection {
    return { id, name, color: 'teal', sortOrder: 1 };
  }

  const existing = [collection('c1', 'Morning'), collection('c2', 'Evening')];

  it('returns the clashing collection, so the warning can name it as stored', () => {
    expect(findCollectionByName(existing, '  morning ', null)).toBe(existing[0]);
  });

  it('returns null when the name is free, blank, or the one being edited', () => {
    expect(findCollectionByName(existing, 'Night', null)).toBeNull();
    expect(findCollectionByName(existing, '  ', null)).toBeNull();
    expect(findCollectionByName(existing, 'Morning', 'c1')).toBeNull();
  });
});
