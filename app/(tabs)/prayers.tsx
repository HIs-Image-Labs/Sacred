import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { colors } from '@/constants/colors';
import { useAuthStore } from '@/store/useAuthStore';
import { UserPrayer, PrayerCollection } from '@/types';
import { PrayerFilter, getPrayerListState } from '@/lib/prayers';
import { PrayerCard } from '@/components/prayers/PrayerCard';
import { FilterChip } from '@/components/prayers/FilterChip';
import { PrayerSearchField } from '@/components/prayers/PrayerSearchField';
import { PrayerListEmptyState } from '@/components/prayers/PrayerListEmptyState';
import {
  getUserPrayers,
  getPrayerCollections,
  getFavoritePrayers,
  getUserPrayersByCollection,
  updateUserPrayer,
  deleteUserPrayer,
} from '@/lib/database';

export default function PrayersScreen() {
  const router = useRouter();
  const { user } = useAuthStore();

  const [prayers, setPrayers] = useState<UserPrayer[]>([]);
  const [collections, setCollections] = useState<PrayerCollection[]>([]);
  const [activeFilter, setActiveFilter] = useState<PrayerFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchFilteredPrayers = useCallback(async () => {
    if (!user?.id) return;
    try {
      let prayersData: UserPrayer[];
      if (activeFilter === 'all') {
        prayersData = await getUserPrayers(user.id);
      } else if (activeFilter === 'favorites') {
        prayersData = await getFavoritePrayers(user.id);
      } else {
        prayersData = await getUserPrayersByCollection(user.id, activeFilter);
      }
      setPrayers(prayersData);
    } catch (error) {
      console.error('Error fetching filtered prayers:', error);
    }
  }, [user?.id, activeFilter]);

  const fetchData = useCallback(async () => {
    // No session means there is nothing to read: every prayer lives under a
    // user id. The screen says so rather than inventing content — see
    // PrayerListEmptyState's signed-out case.
    if (!user?.id) {
      setPrayers([]);
      setCollections([]);
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }
    try {
      const collectionsData = await getPrayerCollections(user.id);
      setCollections(collectionsData);
      await fetchFilteredPrayers();
    } catch (error) {
      console.error('Error fetching prayers:', error);
      Alert.alert('Error', 'Failed to load prayers. Please try again.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [user?.id, fetchFilteredPrayers]);

  useFocusEffect(useCallback(() => { fetchData(); }, [fetchData]));

  useEffect(() => {
    if (!isLoading && user?.id) fetchFilteredPrayers();
  }, [activeFilter, isLoading, user?.id]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    setActiveFilter('all');
    fetchData();
  };

  const handleToggleFavorite = async (prayer: UserPrayer) => {
    const newFavorite = !prayer.isFavorite;
    setPrayers(prev => prev.map(p => p.id === prayer.id ? { ...p, isFavorite: newFavorite } : p));
    if (user?.id) {
      try {
        await updateUserPrayer(prayer.id, { isFavorite: newFavorite });
      } catch {
        setPrayers(prev => prev.map(p => p.id === prayer.id ? { ...p, isFavorite: !newFavorite } : p));
        Alert.alert('Error', 'Failed to update prayer.');
      }
    }
  };

  const handleDeletePrayer = (prayer: UserPrayer) => {
    Alert.alert('Delete Prayer', `Are you sure you want to delete "${prayer.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const prev = [...prayers];
          setPrayers(p => p.filter(x => x.id !== prayer.id));
          if (user?.id) {
            try {
              await deleteUserPrayer(prayer.id);
            } catch {
              setPrayers(prev);
              Alert.alert('Error', 'Failed to delete prayer.');
            }
          }
        },
      },
    ]);
  };

  /**
   * The long press is kept as an accelerator for people who already know it,
   * but both of its actions now have their own button on the card.
   */
  const handlePrayerLongPress = (prayer: UserPrayer) => {
    Alert.alert(prayer.title, 'What would you like to do?', [
      { text: prayer.isFavorite ? 'Remove from Favorites' : 'Add to Favorites', onPress: () => handleToggleFavorite(prayer) },
      { text: 'Delete', style: 'destructive', onPress: () => handleDeletePrayer(prayer) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const isSignedIn = Boolean(user?.id);

  // One decision for the whole body of the screen: sign-in prompt, spinner,
  // list, or the empty state that fits why the list is empty.
  const listState = getPrayerListState({
    isSignedIn,
    isLoading,
    prayers,
    filter: activeFilter,
    query: searchQuery,
  });

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Prayers</Text>
        {isSignedIn && (
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => router.push('/(modals)/prayer-detail')}
            accessibilityRole="button"
            accessibilityLabel="Add prayer"
          >
            <Ionicons name="add" size={24} color={colors.accent.primary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Search and filters are only meaningful once there is a library to
          search, so a signed-out visitor sees neither. */}
      {isSignedIn && (
        <>
          <PrayerSearchField value={searchQuery} onChangeText={setSearchQuery} />

          <View style={styles.filtersContainer}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersScroll}>
              <FilterChip
                label="All"
                accessibilityLabel="Show all prayers"
                isActive={activeFilter === 'all'}
                onPress={() => setActiveFilter('all')}
              />
              <FilterChip
                label="Favorites"
                accessibilityLabel="Show favorites"
                isActive={activeFilter === 'favorites'}
                onPress={() => setActiveFilter('favorites')}
              />
              {collections.map(col => (
                <FilterChip
                  key={col.id}
                  label={col.name}
                  accessibilityLabel={`Show collection ${col.name}`}
                  isActive={activeFilter === col.id}
                  onPress={() => setActiveFilter(col.id)}
                />
              ))}
            </ScrollView>
          </View>
        </>
      )}

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={colors.accent.primary} />
        }
      >
        {listState.kind === 'loading' ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.accent.primary} />
            <Text style={styles.loadingText}>Loading prayers...</Text>
          </View>
        ) : listState.kind === 'list' ? (
          <View style={styles.prayersList}>
            {listState.prayers.map(prayer => (
              <PrayerCard
                key={prayer.id}
                prayer={prayer}
                onPress={() => router.push({ pathname: '/(modals)/prayer-detail', params: { prayerId: prayer.id } })}
                onLongPress={() => handlePrayerLongPress(prayer)}
                onToggleFavorite={() => handleToggleFavorite(prayer)}
                onDelete={() => handleDeletePrayer(prayer)}
              />
            ))}
          </View>
        ) : (
          <PrayerListEmptyState
            state={listState}
            collectionName={collections.find(col => col.id === activeFilter)?.name}
            onSignIn={() => router.push('/(onboarding)/sign-in')}
          />
        )}

        {!isLoading && isSignedIn && (
          <TouchableOpacity
            style={styles.manageCollectionsButton}
            onPress={() => router.push('/(modals)/collection-detail')}
            accessibilityRole="button"
            accessibilityLabel="Manage collections"
          >
            <Ionicons name="folder-open-outline" size={18} color={colors.accent.primary} />
            <Text style={styles.manageCollectionsText}>Manage Collections</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 16,
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: colors.text.primary,
  },
  addButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filtersContainer: {
    paddingBottom: 16,
  },
  filtersScroll: {
    paddingHorizontal: 24,
    gap: 8,
  },
  scrollView: {
    flex: 1,
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: colors.text.secondary,
  },
  prayersList: {
    paddingHorizontal: 24,
    gap: 12,
  },
  manageCollectionsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
    marginHorizontal: 24,
    paddingVertical: 14,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  manageCollectionsText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.accent.primary,
  },
});
