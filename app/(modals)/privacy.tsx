import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors } from '@/constants/colors';
import { InfoScreen, ProseSections } from '@/components/settings/InfoScreen';
import {
  PRIVACY_POLICY_LAST_UPDATED,
  PRIVACY_POLICY_REVIEW_NOTICE,
  PRIVACY_POLICY_SECTIONS,
  formatPolicyDate,
} from '@/lib/legal';

/**
 * Sacred's privacy policy, in the app.
 *
 * The words live in lib/legal.ts, where they are tested against what the code
 * actually does; this screen only lays them out.
 *
 * NOTE FOR RELEASE: App Store Connect requires a privacy policy at a public
 * URL for external TestFlight testing and for release. This screen does not
 * satisfy that field — the same text has to be published on a web page the
 * reviewer can open without installing the app.
 */
export default function PrivacyScreen() {
  const lastUpdated = formatPolicyDate(PRIVACY_POLICY_LAST_UPDATED);

  return (
    <InfoScreen
      title="Privacy Policy"
      // Omitted rather than faked when the constant is unusable: a policy
      // claiming a date it does not have is worse than one showing none.
      subtitle={lastUpdated ? `Last updated ${lastUpdated}` : undefined}
    >
      {/* At the top, not the bottom: anyone reading this should know what it
          is before they read it as a promise. */}
      <View style={styles.notice}>
        <Text style={styles.noticeText}>{PRIVACY_POLICY_REVIEW_NOTICE}</Text>
      </View>

      <ProseSections sections={PRIVACY_POLICY_SECTIONS} />
    </InfoScreen>
  );
}

const styles = StyleSheet.create({
  notice: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 24,
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.text.tertiary,
  },
});
