import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AlertBanner, Badge, Button, Input, ModalSheet } from '@/components';
import { formatDuration, formatPrice } from '@/features/shops/constants';
import {
  formatClockTime,
  formatEstimatedWait,
  formatTokenNumber,
  getTokenStatusMeta,
} from '@/features/queue/utils';
import {
  assignBarber,
  callToken,
  cancelOwnerToken,
  completeService,
  markNoShow,
  recallToken,
  skipToken,
  startService,
} from '@/features/owner/ownerQueueService';
import { formatQueueError } from '@/features/queue/queueService';
import { colors, radius, spacing, typography } from '@/theme';
import type { Barber, QueueToken } from '@/types/app';

interface TokenActionSheetProps {
  token: QueueToken | null;
  barbers: Barber[];
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export function TokenActionSheet({
  token,
  barbers,
  onClose,
  onUpdated,
}: TokenActionSheetProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'actions' | 'barbers' | 'cancel'>('actions');
  const [cancelReason, setCancelReason] = useState('');

  if (!token) return null;

  const activeBarbers = barbers.filter((b) => b.is_active);
  const assignedBarber = barbers.find((b) => b.id === token.barber_id) ?? null;
  const meta = getTokenStatusMeta(token.status);
  const isTerminal =
    token.status === 'completed' || token.status === 'cancelled' || token.status === 'no_show';

  const resetAndClose = () => {
    setView('actions');
    setCancelReason('');
    setError(null);
    onClose();
  };

  const runAction = async (action: () => Promise<QueueToken>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await onUpdated();
      resetAndClose();
    } catch (err) {
      setError(formatQueueError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalSheet
      visible
      onClose={resetAndClose}
      title={`Token ${formatTokenNumber(token.token_number)}`}
    >
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollBody}>
        <View style={styles.metaRow}>
          <Badge label={meta.label} tone={meta.tone} />
          <Badge
            label={token.source === 'walk_in' ? 'Walk-in' : 'Online'}
            tone={token.source === 'walk_in' ? 'neutral' : 'primary'}
          />
        </View>

        <View style={styles.infoBox}>
          <Text style={styles.customerName}>{token.customer_name}</Text>
          <Text style={styles.detailText}>
            {token.service_name_snapshot} · {formatDuration(token.service_duration_snapshot)} ·{' '}
            {formatPrice(token.service_price_snapshot)}
          </Text>
          <Text style={styles.detailText}>
            Joined {formatClockTime(token.joined_at)}
            {token.estimated_wait_minutes !== null
              ? ` · Est. wait ${formatEstimatedWait(token.estimated_wait_minutes)}`
              : ''}
          </Text>
          {token.customer_phone ? (
            <Text style={styles.detailText}>Phone: {token.customer_phone}</Text>
          ) : null}
          {token.customer_email ? (
            <Text style={styles.detailText}>Email: {token.customer_email}</Text>
          ) : null}
          <Text style={styles.detailText}>
            Barber: {assignedBarber ? assignedBarber.display_name : 'Unassigned'}
          </Text>
        </View>

        {error ? <AlertBanner variant="error" message={error} /> : null}

        {view === 'actions' ? (
          <View style={styles.actionStack}>
            {token.status === 'waiting' ? (
              <Button
                title="Call Customer"
                variant="secondary"
                loading={busy}
                onPress={() => void runAction(() => callToken(token.id))}
              />
            ) : null}

            {token.status === 'waiting' || token.status === 'called' ? (
              <Button
                title="Start Service"
                loading={busy}
                onPress={() => void runAction(() => startService(token.id))}
              />
            ) : null}

            {token.status === 'serving' ? (
              <Button
                title="Complete Service"
                loading={busy}
                onPress={() => void runAction(() => completeService(token.id))}
              />
            ) : null}

            {token.status === 'waiting' || token.status === 'called' ? (
              <Button
                title="Skip Customer"
                variant="outline"
                loading={busy}
                onPress={() => void runAction(() => skipToken(token.id))}
              />
            ) : null}

            {token.status === 'skipped' ? (
              <Button
                title="Recall to Waiting"
                loading={busy}
                onPress={() => void runAction(() => recallToken(token.id))}
              />
            ) : null}

            {!isTerminal ? (
              <Button
                title={assignedBarber ? 'Change Assigned Barber' : 'Assign Barber'}
                variant="outline"
                disabled={busy}
                onPress={() => setView('barbers')}
              />
            ) : null}

            {token.status === 'called' || token.status === 'skipped' ? (
              <Button
                title="Mark No-Show"
                variant="outline"
                loading={busy}
                onPress={() => void runAction(() => markNoShow(token.id))}
              />
            ) : null}

            {!isTerminal ? (
              <Button
                title="Cancel Token"
                variant="danger"
                disabled={busy}
                onPress={() => setView('cancel')}
              />
            ) : null}
          </View>
        ) : null}

        {view === 'barbers' ? (
          <View style={styles.actionStack}>
            <Text style={styles.subHeading}>Assign a Barber</Text>
            <Pressable
              style={[
                styles.barberRow,
                !token.barber_id && styles.barberSelected,
              ]}
              disabled={busy}
              onPress={() => void runAction(() => assignBarber(token.id, null))}
            >
              <Text style={styles.barberName}>Unassigned</Text>
              {!token.barber_id ? (
                <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
              ) : null}
            </Pressable>

            {activeBarbers.length === 0 ? (
              <Text style={styles.detailText}>
                No active barber profiles yet. Add barbers from Settings → Manage Barbers.
              </Text>
            ) : (
              activeBarbers.map((barber) => {
                const selected = token.barber_id === barber.id;
                return (
                  <Pressable
                    key={barber.id}
                    disabled={busy}
                    style={[styles.barberRow, selected && styles.barberSelected]}
                    onPress={() => void runAction(() => assignBarber(token.id, barber.id))}
                  >
                    <View>
                      <Text style={styles.barberName}>{barber.display_name}</Text>
                      <Text style={styles.detailText}>
                        {barber.is_available ? 'Available' : 'Unavailable / Break'}
                      </Text>
                    </View>
                    {selected ? (
                      <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                    ) : null}
                  </Pressable>
                );
              })
            )}

            <Button
              title="Back"
              variant="outline"
              disabled={busy}
              onPress={() => setView('actions')}
            />
          </View>
        ) : null}

        {view === 'cancel' ? (
          <View style={styles.actionStack}>
            <Text style={styles.subHeading}>Cancel Token {formatTokenNumber(token.token_number)}?</Text>
            <Input
              label="Reason (optional)"
              placeholder="e.g. Customer left"
              value={cancelReason}
              onChangeText={setCancelReason}
              editable={!busy}
            />
            <Button
              title="Confirm Cancel Token"
              variant="danger"
              loading={busy}
              onPress={() => void runAction(() => cancelOwnerToken(token.id, cancelReason))}
            />
            <Button
              title="Back"
              variant="outline"
              disabled={busy}
              onPress={() => setView('actions')}
            />
          </View>
        ) : null}
      </ScrollView>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  scrollBody: {
    gap: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  infoBox: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  customerName: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  detailText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
    flex: 1,
  },
  actionStack: {
    gap: spacing.sm,
  },
  subHeading: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
  barberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    backgroundColor: colors.background,
  },
  barberSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  barberName: {
    ...typography.subtitle,
    color: colors.textPrimary,
  },
});
