import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/colors';
import { PrayerListState } from '@/lib/prayers';

interface PrayerListEmptyStateProps {
  /** One of the non-list states from getPrayerListState. */
  state: Exclude<PrayerListState, { kind: 'list' } | { kind: 'loading' }>;
  /** Name of the collection the user is filtered to, when they are. */
  collectionName?: string;
  onSignIn: () => void;
}

/**
 * What the library shows when it has nothing to list.
 *
 * Each case says something true and points at the one thing that would change
 * it. The signed-out case in particular used to be filled with two invented
 * prayers the user never wrote; it now asks for the sign-in that is actually
 * missing, because without a session there is nothing to read and nothing the
 * add button could save.
 */
export function PrayerListEmptyState({
  state,
  collectionName,
  onSignIn,
}: PrayerListEmptyStateProps) {
  if (state.kind === 'signed-out') {
    return (
      <View style={styles.container}>
        <Ionicons name="person-circle-outline" size={56} color={colors.text.tertiary} />
        <Text style={styles.title}>Sign in to see your prayers</Text>
        <Text style={styles.subtitle}>
          Your prayer library lives with your account, so it follows you to every device you
          sign in on.
        </Text>
        <TouchableOpacity
          style={styles.button}
          onPress={onSignIn}
          accessibilityRole="button"
          accessibilityLabel="Sign in"
        >
          <Text style={styles.buttonText}>Sign in</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (state.kind === 'no-results') {
    return (
      <View style={styles.container}>
        <Ionicons name="search-outline" size={56} color={colors.text.tertiary} />
        <Text style={styles.title}>{`No prayers match "${state.query}"`}</Text>
        <Text style={styles.subtitle}>
          Search looks at every prayer&rsquo;s title and text. Try a shorter word, or clear the
          search to see them all.
        </Text>
      </View>
    );
  }

  if (state.kind === 'empty-filter') {
    const isFavorites = state.filter === 'favorites';

    return (
      <View style={styles.container}>
        <Ionicons
          name={isFavorites ? 'heart-outline' : 'folder-open-outline'}
          size={56}
          color={colors.text.tertiary}
        />
        <Text style={styles.title}>
          {isFavorites ? 'No favorites yet' : `Nothing in ${collectionName ?? 'this collection'}`}
        </Text>
        <Text style={styles.subtitle}>
          {isFavorites
            ? 'Tap the heart on any prayer to keep it here.'
            : 'Open a prayer and choose this collection to file it here.'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Ionicons name="book-outline" size={56} color={colors.text.tertiary} />
      <Text style={styles.title}>No Prayers Yet</Text>
      <Text style={styles.subtitle}>Tap the + button to add your first prayer</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 40,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.text.primary,
    marginTop: 16,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: colors.text.secondary,
    textAlign: 'center',
    marginTop: 8,
  },
  button: {
    marginTop: 24,
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: colors.accent.primary,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
