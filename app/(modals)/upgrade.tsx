/**
 * PREMIUM PAYWALL — HIDDEN. This route is inert on purpose.
 *
 * Sacred has no way to take money. There is no in-app purchase library in
 * package.json, nothing ever sets User.isPremium, and this screen's
 * "Start 7-Day Free Trial" and "Restore" controls only called router.back().
 * A trial button that silently does nothing is worse than no button, and a
 * purchase flow that cannot charge is grounds for App Store rejection — so
 * the route redirects away and the design below is not rendered.
 *
 * ALL of the following must exist before this screen may ship:
 *
 *   1. A real in-app purchase stack — an IAP library (StoreKit directly, or a
 *      service layer over it) wired up with products configured in App Store
 *      Connect and the matching Android products. Not installed here; adding
 *      the dependency is part of that work, not a prerequisite for reading
 *      this file.
 *   2. Offerings and prices fetched from the store at runtime. Apple requires
 *      store-sourced localized prices: never hardcode a figure, because it is
 *      wrong in every other currency, wrong after any price change, and wrong
 *      for anyone on a regional storefront. The removed mockup hardcoded
 *      annual and monthly prices; that is what must not come back.
 *   3. Purchase and restore handlers that actually run a transaction, surface
 *      store errors (cancelled, deferred, already-owned, network) to the user,
 *      and handle the pending/interrupted purchase states. "Restore purchases"
 *      is itself an App Store requirement for a subscription app.
 *   4. Receipt-backed entitlement: the server verifies the receipt or uses a
 *      verified entitlement callback, persists it against the account, and
 *      THAT is what sets isPremium — not a local flag the client can flip.
 *      Subscription renewals, lapses and refunds have to flow through it too.
 *
 * Until all four exist, leave the redirect in place. Re-enabling this screen
 * also means re-adding its entry point in Settings and its <Stack.Screen> in
 * app/(modals)/_layout.tsx, both removed for the same reason.
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/colors';

const BENEFITS: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [
  { icon: 'infinite-outline', text: 'Unlimited sacred pauses' },
  { icon: 'timer-outline', text: 'Custom prayer durations' },
  { icon: 'bar-chart-outline', text: 'Detailed prayer insights' },
  { icon: 'color-palette-outline', text: 'Premium themes' },
  { icon: 'heart-outline', text: 'Support our mission' },
];

/**
 * Anyone who reaches this route — a deep link, a stale push, a leftover
 * navigation call — lands on Home instead of a paywall.
 *
 * A redirect rather than router.back(): there may be no history to go back to,
 * and "nothing happens" is exactly the failure being fixed here.
 */
export default function UpgradeScreen() {
  return <Redirect href="/(tabs)" />;
}

/**
 * The paywall's visual design, kept so the work is not lost and not rendered
 * by anything.
 *
 * It deliberately stops short of the pricing block: that part has to be built
 * from the store's own offerings (see item 2 above), so there is nothing
 * honest to lay out here yet. The plan-card styles below are kept for it.
 */
export function PremiumUpsellDraft() {
  return (
    <View style={styles.container}>
      <LinearGradient colors={colors.gradient.premium} style={styles.gradient}>
        {/* Ambient glow */}
        <View style={styles.glowContainer}>
          <View style={styles.glow} />
        </View>

        <SafeAreaView style={styles.safeArea}>
          <ScrollView
            style={styles.scrollView}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Premium icon */}
            <View style={styles.iconContainer}>
              <LinearGradient
                colors={colors.gradients.amber}
                style={styles.iconGradient}
              >
                <Ionicons name="diamond-outline" size={36} color={colors.text.primary} />
              </LinearGradient>
            </View>

            <Text style={styles.title}>Go Premium</Text>
            <Text style={styles.subtitle}>Unlock the full Sacred experience</Text>

            {/* Benefits */}
            <View style={styles.benefits}>
              {BENEFITS.map((b, i) => (
                <View key={i} style={styles.benefitRow}>
                  <View style={styles.benefitIcon}>
                    <Ionicons name={b.icon} size={20} color={colors.accent.primary} />
                  </View>
                  <Text style={styles.benefitText}>{b.text}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradient: {
    flex: 1,
  },
  glowContainer: {
    position: 'absolute',
    top: 60,
    left: '50%',
    transform: [{ translateX: -130 }],
  },
  glow: {
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(124,58,237,0.15)',
  },
  safeArea: {
    flex: 1,
  },
  closeButton: {
    position: 'absolute',
    top: 60,
    right: 24,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 80,
    paddingBottom: 20,
  },
  iconContainer: {
    alignItems: 'center',
    marginBottom: 24,
  },
  iconGradient: {
    width: 72,
    height: 72,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.accent.amber,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  title: {
    fontSize: 34,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.55)',
    textAlign: 'center',
    marginBottom: 32,
  },
  benefits: {
    gap: 14,
    marginBottom: 32,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  benefitIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.accent.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitText: {
    fontSize: 16,
    color: '#FFFFFF',
  },

  // Kept for the pricing block that has to be rebuilt from the store's own
  // offerings. Unused until then — see the note at the top of this file.
  pricing: {
    gap: 12,
  },
  planCard: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  planCardOutline: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  planCardSelected: {
    borderWidth: 2,
    borderColor: 'rgba(124,58,237,0.6)',
  },
  planGradient: {
    padding: 20,
  },
  planContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
  },
  planTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  planPrice: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.7)',
  },
  planPriceInactive: {
    color: 'rgba(255,255,255,0.4)',
  },
  saveBadge: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  saveText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2D1760',
  },
  actions: {
    paddingHorizontal: 24,
    paddingBottom: 20,
  },
  bottomLinks: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 32,
    marginTop: 16,
  },
  linkText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.35)',
  },
});
