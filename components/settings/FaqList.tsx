import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/colors';
import { FaqItem, toggleFaqItem } from '@/lib/legal';

/**
 * The questions on Help & Support, each one opening its own answer.
 *
 * Collapsed by default so the whole list is scannable: a tester with a problem
 * is looking for their question, not reading the page. Which item is open is
 * decided by toggleFaqItem in lib/legal.ts, so the one-at-a-time rule is
 * tested without rendering anything.
 */
export function FaqList({ items }: { items: FaqItem[] }) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <View style={styles.list}>
      {items.map((item) => {
        const isOpen = openId === item.id;

        return (
          <View key={item.id} style={styles.item}>
            <TouchableOpacity
              style={styles.question}
              onPress={() => setOpenId((current) => toggleFaqItem(current, item.id))}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={item.question}
              // Without expanded, VoiceOver announces a row that visibly grows
              // as a plain button, so the answer it just revealed is invisible
              // to the person who most needs to be told it appeared.
              accessibilityState={{ expanded: isOpen }}
            >
              <Text style={styles.questionText}>{item.question}</Text>
              <Ionicons
                name={isOpen ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={colors.text.tertiary}
              />
            </TouchableOpacity>

            {isOpen && (
              <View style={styles.answer}>
                {item.answer.map((paragraph, index) => (
                  <Text key={index} style={styles.answerText}>
                    {paragraph}
                  </Text>
                ))}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  item: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  question: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  questionText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: colors.text.primary,
  },
  answer: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
  },
  answerText: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.text.secondary,
  },
});
