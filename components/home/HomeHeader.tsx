import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors } from '@/constants/colors';
import { getFirstName, getGreeting } from '@/lib/home';

interface HomeHeaderProps {
  fullName?: string | null;
  today?: Date;
}

export function HomeHeader({ fullName, today = new Date() }: HomeHeaderProps) {
  const firstName = getFirstName(fullName);
  const greeting = getGreeting(today);

  const dateLabel = today.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <View style={styles.header}>
      <Text style={styles.greeting} accessibilityRole="header">
        {firstName ? `${greeting}, ${firstName}` : greeting}
      </Text>
      <Text style={styles.date}>{dateLabel}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: 12,
    marginBottom: 20,
  },
  greeting: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.text.primary,
    marginBottom: 4,
  },
  date: {
    fontSize: 14,
    color: colors.text.secondary,
  },
});
