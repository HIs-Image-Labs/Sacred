import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { colors } from '@/constants/colors';
import { InfoScreen, ProseSections } from '@/components/settings/InfoScreen';
import { ABOUT_SECTIONS } from '@/lib/legal';
import { formatVersionLabel } from '@/lib/settings';

/**
 * The bundle id, shown so a bug report can name the right build.
 *
 * Hardcoded rather than read from Constants.expoConfig.ios.bundleIdentifier,
 * which is undefined in a release build served from the embedded manifest —
 * exactly the build a tester would be reporting on.
 */
const BUNDLE_IDENTIFIER = 'com.eidos.sacred-mobile-app';

export default function AboutScreen() {
  const router = useRouter();
  const versionLabel = formatVersionLabel(Constants.expoConfig?.version);

  return (
    <InfoScreen title="About Sacred">
      <ProseSections sections={ABOUT_SECTIONS} />

      {/* The two facts a tester has to be able to quote back. */}
      <View style={styles.buildFacts}>
        {versionLabel ? <Text style={styles.buildFact}>{versionLabel}</Text> : null}
        <Text style={styles.buildFact}>{BUNDLE_IDENTIFIER}</Text>
      </View>

      {/*
        The same two screens Settings links to. Somebody who opens About to
        find out what the app does with their prayers is one tap from the
        answer, instead of back out and down the Account section.
      */}
      <View style={styles.links}>
        <AboutLink
          iconName="lock-closed-outline"
          label="Privacy Policy"
          onPress={() => router.push('/(modals)/privacy')}
        />
        <View style={styles.separator} />
        <AboutLink
          iconName="help-circle-outline"
          label="Help & Support"
          onPress={() => router.push('/(modals)/help')}
        />
      </View>
    </InfoScreen>
  );
}

function AboutLink({
  iconName,
  label,
  onPress,
}: {
  iconName: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={styles.link}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={iconName as any} size={20} color={colors.text.secondary} />
      <Text style={styles.linkLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.text.tertiary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  buildFacts: {
    marginBottom: 24,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    gap: 4,
  },
  buildFact: {
    fontSize: 13,
    color: colors.text.tertiary,
  },
  links: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  linkLabel: {
    flex: 1,
    fontSize: 16,
    color: colors.text.primary,
  },
  separator: {
    height: 1,
    backgroundColor: colors.borderSubtle,
    marginLeft: 48,
  },
});
