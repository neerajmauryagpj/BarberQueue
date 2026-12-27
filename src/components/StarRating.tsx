import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, typography } from '@/theme';

interface StarRatingInputProps {
  value: number;
  onChange: (rating: number) => void;
  size?: number;
}

export function StarRatingInput({ value, onChange, size = 34 }: StarRatingInputProps) {
  return (
    <View style={styles.inputRow}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= value;
        return (
          <Pressable
            key={star}
            accessibilityRole="radio"
            accessibilityLabel={`${star} star${star === 1 ? '' : 's'}`}
            accessibilityState={{ selected: filled }}
            hitSlop={6}
            onPress={() => onChange(star)}
            style={styles.starBtn}
          >
            <Ionicons
              name={filled ? 'star' : 'star-outline'}
              size={size}
              color={filled ? colors.star : colors.borderStrong}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

interface RatingBadgeProps {
  rating: number | null | undefined;
  count?: number;
}

export function RatingBadge({ rating, count }: RatingBadgeProps) {
  if (rating === null || rating === undefined || !Number.isFinite(Number(rating)) || count === 0) {
    return (
      <View style={styles.newBadge}>
        <Ionicons name="star-outline" size={12} color={colors.textMuted} />
        <Text style={styles.newText}>New</Text>
      </View>
    );
  }

  return (
    <View style={styles.badge}>
      <Ionicons name="star" size={12} color={colors.star} />
      <Text style={styles.badgeText}>{Number(rating).toFixed(1)}</Text>
      {count !== undefined ? <Text style={styles.countText}>({count})</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  starBtn: {
    padding: spacing.xs,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 3,
    backgroundColor: colors.starSoft,
    borderWidth: 1,
    borderColor: colors.starBorder,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  badgeText: {
    ...typography.small,
    color: '#92400E',
  },
  countText: {
    ...typography.small,
    color: '#B45309',
    fontWeight: '500',
  },
  newBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 3,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  newText: {
    ...typography.small,
    color: colors.textMuted,
  },
});
