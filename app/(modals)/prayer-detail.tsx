import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    TextInput,
    Alert,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/colors';
import { useAuthStore } from '@/store/useAuthStore';
import { UserPrayer, PrayerCollection } from '@/types';
import { PrayerDraft, getCollectionColor, hasUnsavedPrayerChanges } from '@/lib/prayers';
import {
    getUserPrayerById,
    createUserPrayer,
    updateUserPrayer,
    deleteUserPrayer,
    getPrayerCollections,
} from '@/lib/database';

/**
 * Longest prayer the editor accepts. The column is unbounded text, but an
 * unbounded input accepts a paste nothing downstream can render sensibly.
 */
const FULL_TEXT_LIMIT = 5000;

export default function PrayerDetailScreen() {
    const router = useRouter();
    const { prayerId } = useLocalSearchParams<{ prayerId?: string }>();
    const { user } = useAuthStore();

    const isNew = !prayerId;

    const [isLoading, setIsLoading] = useState(!isNew);
    const [isSaving, setIsSaving] = useState(false);

    const [title, setTitle] = useState('');
    const [excerpt, setExcerpt] = useState('');
    const [fullText, setFullText] = useState('');
    const [collectionId, setCollectionId] = useState<string | undefined>(undefined);
    const [isFavorite, setIsFavorite] = useState(false);

    const [collections, setCollections] = useState<PrayerCollection[]>([]);
    const [showCollectionPicker, setShowCollectionPicker] = useState(false);

    /**
     * The form as it was last saved — the baseline the close button compares
     * against. An empty draft for a new prayer, so typing anything counts as
     * work worth protecting.
     */
    const [savedDraft, setSavedDraft] = useState<PrayerDraft>({
        title: '',
        excerpt: '',
        fullText: '',
        collectionId: undefined,
        isFavorite: false,
    });

    useEffect(() => {
        const fetchData = async () => {
            // Without a session there is nothing to load and nothing that could
            // be saved. Clearing the loading flag matters: the loading view has
            // no close button, so leaving it up traps the user in the modal.
            if (!user?.id) {
                setIsLoading(false);
                return;
            }

            try {
                // Fetch collections
                const collectionsData = await getPrayerCollections(user.id);
                setCollections(collectionsData);

                // Fetch prayer if editing
                if (prayerId) {
                    const prayer = await getUserPrayerById(prayerId);
                    setTitle(prayer.title);
                    setExcerpt(prayer.excerpt);
                    setFullText(prayer.fullText || '');
                    setCollectionId(prayer.collectionId);
                    setIsFavorite(prayer.isFavorite);
                    setSavedDraft({
                        title: prayer.title,
                        excerpt: prayer.excerpt,
                        fullText: prayer.fullText || '',
                        collectionId: prayer.collectionId,
                        isFavorite: prayer.isFavorite,
                    });
                }
            } catch (error) {
                console.error('Error fetching data:', error);
                Alert.alert('Error', 'Failed to load prayer details.');
                router.back();
            } finally {
                setIsLoading(false);
            }
        };

        fetchData();
    }, [user?.id, prayerId, router]);

    const handleSave = async () => {
        if (!title.trim()) {
            Alert.alert('Required', 'Please enter a title for your prayer.');
            return;
        }

        if (!excerpt.trim()) {
            Alert.alert('Required', 'Please enter an excerpt for your prayer.');
            return;
        }

        if (!user?.id) {
            Alert.alert('Error', 'You must be logged in to save prayers.');
            return;
        }

        setIsSaving(true);

        try {
            if (isNew) {
                await createUserPrayer(user.id, {
                    title: title.trim(),
                    excerpt: excerpt.trim(),
                    fullText: fullText.trim() || undefined,
                    collectionId,
                    isFavorite,
                });
            } else {
                await updateUserPrayer(prayerId!, {
                    title: title.trim(),
                    excerpt: excerpt.trim(),
                    fullText: fullText.trim() || undefined,
                    collectionId,
                    isFavorite,
                });
            }

            router.back();
        } catch (error) {
            console.error('Error saving prayer:', error);
            Alert.alert('Error', 'Failed to save prayer. Please try again.');
        } finally {
            setIsSaving(false);
        }
    };

    /**
     * Closing the editor discards whatever is on screen, which for a prayer
     * someone has just written is destructive and irreversible. Ask first —
     * but only when there is actually something to lose, so the common case of
     * opening a prayer and closing it again stays a single tap.
     */
    const handleClose = () => {
        const isDirty = hasUnsavedPrayerChanges(savedDraft, {
            title,
            excerpt,
            fullText,
            collectionId,
            isFavorite,
        });

        if (!isDirty) {
            router.back();
            return;
        }

        Alert.alert('Discard changes?', 'Your edits to this prayer have not been saved.', [
            { text: 'Keep editing', style: 'cancel' },
            { text: 'Discard', style: 'destructive', onPress: () => router.back() },
        ]);
    };

    const handleDelete = () => {
        if (!prayerId) return;

        Alert.alert(
            'Delete Prayer',
            'Are you sure you want to delete this prayer? This cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteUserPrayer(prayerId);
                            router.back();
                        } catch (error) {
                            console.error('Error deleting prayer:', error);
                            Alert.alert('Error', 'Failed to delete prayer.');
                        }
                    },
                },
            ]
        );
    };

    const getSelectedCollection = () => {
        if (!collectionId) return null;
        return collections.find((c) => c.id === collectionId);
    };

    const isSignedIn = Boolean(user?.id);

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.keyboardView}
            >
                {/* Header — rendered in every state, so the way out is always
                    on screen even while the prayer is still loading. */}
                <View style={styles.header}>
                    <TouchableOpacity
                        onPress={handleClose}
                        style={styles.backButton}
                        accessibilityRole="button"
                        accessibilityLabel="Close"
                    >
                        <Ionicons name="close" size={24} color={colors.text.primary} />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>{isNew ? 'New Prayer' : 'Edit Prayer'}</Text>
                    {isSignedIn ? (
                        <TouchableOpacity
                            onPress={handleSave}
                            style={styles.saveButton}
                            disabled={isSaving}
                            accessibilityRole="button"
                            accessibilityLabel="Save prayer"
                            accessibilityState={{ disabled: isSaving }}
                        >
                            {isSaving ? (
                                <ActivityIndicator size="small" color={colors.accent.primary} />
                            ) : (
                                <Text style={styles.saveButtonText}>Save</Text>
                            )}
                        </TouchableOpacity>
                    ) : (
                        // Keeps the title centred without offering a save that
                        // could not succeed.
                        <View style={styles.saveButton} />
                    )}
                </View>

                {isLoading ? (
                    <View style={styles.loadingContainer}>
                        <ActivityIndicator size="large" color={colors.accent.primary} />
                    </View>
                ) : !isSignedIn ? (
                    <View style={styles.signedOutContainer}>
                        <Text style={styles.signedOutTitle}>Sign in to edit your prayers</Text>
                        <Text style={styles.signedOutText}>
                            Prayers are saved to your account, so this editor needs a session.
                        </Text>
                        <TouchableOpacity
                            style={styles.signedOutButton}
                            onPress={() => router.push('/(onboarding)/sign-in')}
                            accessibilityRole="button"
                            accessibilityLabel="Sign in"
                        >
                            <Text style={styles.signedOutButtonText}>Sign in</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
                    {/* Title Input */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Title</Text>
                        <TextInput
                            style={styles.input}
                            value={title}
                            onChangeText={setTitle}
                            placeholder="e.g., Morning Offering"
                            placeholderTextColor={colors.text.tertiary}
                            maxLength={100}
                            accessibilityLabel="Prayer title"
                        />
                    </View>

                    {/* Excerpt Input */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Excerpt</Text>
                        <Text style={styles.labelHint}>
                            Short text shown on prayer cards (1-2 sentences)
                        </Text>
                        <TextInput
                            style={[styles.input, styles.textArea]}
                            value={excerpt}
                            onChangeText={setExcerpt}
                            placeholder="Lord, I offer you this day..."
                            placeholderTextColor={colors.text.tertiary}
                            multiline
                            numberOfLines={3}
                            maxLength={200}
                            accessibilityLabel="Prayer excerpt"
                        />
                        <Text style={styles.charCount}>{excerpt.length}/200</Text>
                    </View>

                    {/* Full Text Input */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Full Prayer (Optional)</Text>
                        <Text style={styles.labelHint}>
                            Complete text shown during prayer sessions
                        </Text>
                        <TextInput
                            style={[styles.input, styles.textAreaLarge]}
                            value={fullText}
                            onChangeText={setFullText}
                            placeholder="Write the complete prayer here..."
                            placeholderTextColor={colors.text.tertiary}
                            multiline
                            numberOfLines={6}
                            textAlignVertical="top"
                            maxLength={FULL_TEXT_LIMIT}
                            accessibilityLabel="Full prayer text"
                        />
                        <Text style={styles.charCount}>
                            {fullText.length}/{FULL_TEXT_LIMIT}
                        </Text>
                    </View>

                    {/* Collection Picker */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Collection</Text>
                        <TouchableOpacity
                            style={styles.pickerButton}
                            onPress={() => setShowCollectionPicker(!showCollectionPicker)}
                            accessibilityRole="button"
                            accessibilityLabel={`Collection: ${getSelectedCollection()?.name || 'None'}`}
                            accessibilityState={{ expanded: showCollectionPicker }}
                        >
                            <Text style={styles.pickerButtonText}>
                                {getSelectedCollection()?.name || 'None'}
                            </Text>
                            <Ionicons
                                name={showCollectionPicker ? 'chevron-up' : 'chevron-down'}
                                size={20}
                                color={colors.text.secondary}
                            />
                        </TouchableOpacity>

                        {showCollectionPicker && (
                            <View style={styles.pickerOptions}>
                                <TouchableOpacity
                                    style={[
                                        styles.pickerOption,
                                        !collectionId && styles.pickerOptionActive,
                                    ]}
                                    onPress={() => {
                                        setCollectionId(undefined);
                                        setShowCollectionPicker(false);
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel="No collection"
                                    accessibilityState={{ selected: !collectionId }}
                                >
                                    <Text
                                        style={[
                                            styles.pickerOptionText,
                                            !collectionId && styles.pickerOptionTextActive,
                                        ]}
                                    >
                                        None
                                    </Text>
                                </TouchableOpacity>
                                {collections.map((collection) => (
                                    <TouchableOpacity
                                        key={collection.id}
                                        style={[
                                            styles.pickerOption,
                                            collectionId === collection.id && styles.pickerOptionActive,
                                        ]}
                                        onPress={() => {
                                            setCollectionId(collection.id);
                                            setShowCollectionPicker(false);
                                        }}
                                        accessibilityRole="button"
                                        accessibilityLabel={collection.name}
                                        accessibilityState={{ selected: collectionId === collection.id }}
                                    >
                                        <View
                                            style={[
                                                styles.collectionDot,
                                                { backgroundColor: getCollectionColor(collection.color) },
                                            ]}
                                        />
                                        <Text
                                            style={[
                                                styles.pickerOptionText,
                                                collectionId === collection.id && styles.pickerOptionTextActive,
                                            ]}
                                        >
                                            {collection.name}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}
                    </View>

                    {/* Favorite Toggle */}
                    <TouchableOpacity
                        style={styles.favoriteRow}
                        onPress={() => setIsFavorite(!isFavorite)}
                        accessibilityRole="switch"
                        accessibilityLabel="Favorite"
                        accessibilityState={{ checked: isFavorite }}
                    >
                        <View style={styles.favoriteInfo}>
                            <Ionicons
                                name={isFavorite ? 'heart' : 'heart-outline'}
                                size={24}
                                color={isFavorite ? colors.accent.destructive : colors.text.secondary}
                            />
                            <Text style={styles.favoriteLabel}>Favorite</Text>
                        </View>
                        <View
                            style={[
                                styles.checkbox,
                                isFavorite && styles.checkboxActive,
                            ]}
                        >
                            {isFavorite && (
                                <Ionicons name="checkmark" size={16} color="#fff" />
                            )}
                        </View>
                    </TouchableOpacity>

                    {/* Delete Button */}
                    {!isNew && (
                        <TouchableOpacity
                            style={styles.deleteButton}
                            onPress={handleDelete}
                            accessibilityRole="button"
                            accessibilityLabel="Delete prayer"
                        >
                            <Ionicons name="trash-outline" size={20} color={colors.accent.destructive} />
                            <Text style={styles.deleteButtonText}>Delete Prayer</Text>
                        </TouchableOpacity>
                    )}

                    <View style={styles.bottomPadding} />
                </ScrollView>
                )}
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    keyboardView: {
        flex: 1,
    },
    loadingContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    signedOutContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 40,
    },
    signedOutTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: colors.text.primary,
        textAlign: 'center',
    },
    signedOutText: {
        fontSize: 14,
        color: colors.text.secondary,
        textAlign: 'center',
        marginTop: 8,
    },
    signedOutButton: {
        marginTop: 24,
        paddingHorizontal: 28,
        paddingVertical: 14,
        borderRadius: 12,
        backgroundColor: colors.accent.primary,
    },
    signedOutButtonText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#FFFFFF',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.cardBorder,
    },
    backButton: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text.primary,
    },
    saveButton: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        minWidth: 60,
        alignItems: 'center',
    },
    saveButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.accent.primary,
    },
    content: {
        flex: 1,
        padding: 24,
    },
    inputGroup: {
        marginBottom: 24,
    },
    label: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.text.primary,
        marginBottom: 4,
    },
    labelHint: {
        fontSize: 13,
        color: colors.text.tertiary,
        marginBottom: 10,
    },
    input: {
        backgroundColor: colors.card,
        borderRadius: 12,
        padding: 16,
        fontSize: 16,
        color: colors.text.primary,
        borderWidth: 1,
        borderColor: colors.cardBorder,
    },
    textArea: {
        minHeight: 80,
        textAlignVertical: 'top',
    },
    textAreaLarge: {
        minHeight: 150,
        textAlignVertical: 'top',
    },
    charCount: {
        fontSize: 12,
        color: colors.text.tertiary,
        textAlign: 'right',
        marginTop: 4,
    },
    pickerButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: colors.card,
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.cardBorder,
    },
    pickerButtonText: {
        fontSize: 16,
        color: colors.text.primary,
    },
    pickerOptions: {
        marginTop: 8,
        backgroundColor: colors.card,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        overflow: 'hidden',
    },
    pickerOption: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 14,
        gap: 10,
        borderBottomWidth: 1,
        borderBottomColor: colors.cardBorder,
    },
    pickerOptionActive: {
        backgroundColor: 'rgba(13, 148, 136, 0.1)',
    },
    pickerOptionText: {
        fontSize: 15,
        color: colors.text.primary,
    },
    pickerOptionTextActive: {
        color: colors.accent.primary,
        fontWeight: '500',
    },
    collectionDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
    },
    favoriteRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: colors.card,
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        marginBottom: 24,
    },
    favoriteInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    favoriteLabel: {
        fontSize: 16,
        color: colors.text.primary,
    },
    checkbox: {
        width: 24,
        height: 24,
        borderRadius: 6,
        borderWidth: 2,
        borderColor: colors.text.tertiary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkboxActive: {
        backgroundColor: colors.accent.primary,
        borderColor: colors.accent.primary,
    },
    deleteButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 14,
        backgroundColor: 'rgba(239, 68, 68, 0.1)',
        borderRadius: 12,
    },
    deleteButtonText: {
        fontSize: 15,
        fontWeight: '500',
        color: colors.accent.destructive,
    },
    bottomPadding: {
        height: 40,
    },
});
