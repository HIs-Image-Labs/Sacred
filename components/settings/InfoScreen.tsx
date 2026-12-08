import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/colors';
import { LegalSection } from '@/lib/legal';

/**
 * The chrome shared by the Privacy, Help & Support and About screens: a title,
 * a close button, and a body that scrolls.
 *
 * One component rather than three copies, because the thing most easily got
 * wrong three times is the way out: a modal with no visible dismiss is a trap
 * on a device with no hardware back button.
 */
interface InfoScreenProps {
  /** Also the close button's label, so a screen reader says what it closes. */
  title: string;
  /** A line under the title — the policy's date, the FAQ's framing. */
  subtitle?: string;
  children: React.ReactNode;
}

export function InfoScreen({ title, subtitle, children }: InfoScreenProps) {
  const router = useRouter();

  /**
   * Leaves, whether or not there is anything behind this screen.
   *
   * router.back() silently does nothing at the bottom of a stack, and a deep
   * link or a notification can land on one of these screens first — which
   * would turn the close button into a button that refuses to close. Settings
   * is where all three are opened from, so it is the honest place to land.
   */
  const dismiss = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/settings');
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        <TouchableOpacity
          style={styles.closeButton}
          onPress={dismiss}
          activeOpacity={0.7}
          // The icon is 22pt inside a 44pt target: Apple's minimum, and the
          // difference between dismissing this on the first tap and the third.
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`Close ${title}`}
        >
          <Ionicons name="close" size={22} color={colors.text.secondary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {children}
        {/* Clears the home indicator, which otherwise sits on the last line. */}
        <View style={styles.tailSpace} />
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * Headed blocks of prose.
 *
 * Each heading is announced as a heading so a screen reader can jump between
 * them; a long policy read as one undifferentiated block is unusable with
 * VoiceOver, which is the only way some testers will read it at all.
 */
export function ProseSections({ sections }: { sections: LegalSection[] }) {
  return (
    <>
      {sections.map((section) => (
        <View key={section.id} style={styles.section}>
          <Text style={styles.heading} accessibilityRole="header">
            {section.heading}
          </Text>
          {section.paragraphs.map((paragraph, index) => (
            <Text key={index} style={styles.paragraph}>
              {paragraph}
            </Text>
          ))}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 16,
    gap: 12,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.text.primary,
  },
  subtitle: {
    fontSize: 13,
    color: colors.text.tertiary,
    marginTop: 4,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 24,
  },
  tailSpace: {
    height: 48,
  },
  section: {
    marginBottom: 24,
  },
  heading: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text.primary,
    marginBottom: 8,
  },
  paragraph: {
    fontSize: 15,
    lineHeight: 23,
    color: colors.text.secondary,
    marginBottom: 8,
  },
});
