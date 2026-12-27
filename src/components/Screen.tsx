import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme';
import { Header } from './Header';

interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: readonly Edge[];
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  backgroundColor?: string;
}

function isHeaderElement(node: React.ReactNode): boolean {
  if (!React.isValidElement(node)) return false;
  if (node.type === Header) return true;
  const type = node.type as { displayName?: string; name?: string };
  return type?.displayName === 'BarberQueueHeader' || type?.name === 'Header';
}

export function Screen({
  children,
  scroll = false,
  padded = true,
  edges = ['top', 'left', 'right'],
  style,
  contentContainerStyle,
  backgroundColor = colors.background,
}: ScreenProps) {
  const childArray = React.Children.toArray(children);
  const pinnedHeader = childArray.find(isHeaderElement) ?? null;
  const bodyChildren = pinnedHeader
    ? childArray.filter((child) => child !== pinnedHeader)
    : children;

  const bodyEdges = pinnedHeader ? edges.filter((edge) => edge !== 'top') : edges;

  const inner = scroll ? (
    <ScrollView
      contentContainerStyle={[
        styles.scrollContent,
        padded && styles.padded,
        contentContainerStyle,
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {bodyChildren}
    </ScrollView>
  ) : (
    <View style={[styles.flex, padded && styles.padded, contentContainerStyle]}>
      {bodyChildren}
    </View>
  );

  // When a Header is present, render it outside SafeAreaView(top) so its own
  // background color stretches seamlessly to the very top edge of the device (y = 0).
  if (pinnedHeader) {
    return (
      <View style={[styles.flex, { backgroundColor }, style]}>
        <View style={styles.headerShell}>{pinnedHeader}</View>
        <SafeAreaView edges={bodyEdges} style={styles.flex}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.flex}
          >
            {inner}
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <SafeAreaView edges={edges} style={[styles.safe, { backgroundColor }, style]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        {inner}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  headerShell: {
    width: '100%',
    backgroundColor: colors.surface,
  },
  scrollContent: {
    flexGrow: 1,
  },
  padded: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
});
