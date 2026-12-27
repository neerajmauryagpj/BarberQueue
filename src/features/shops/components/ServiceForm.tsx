import React, { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AlertBanner, Button, Input } from '@/components';
import { shopServiceSchema } from '@/features/shops/validation';
import { colors, radius, spacing, typography } from '@/theme';

export interface ServiceFormValues {
  name: string;
  description: string;
  durationMinutes: number;
  price: number;
  isActive: boolean;
}

interface ServiceFormProps {
  initialValues?: {
    name?: string;
    description?: string;
    durationMinutes?: number;
    price?: number;
    isActive?: boolean;
  };
  showActiveToggle?: boolean;
  submitLabel: string;
  loading?: boolean;
  serverError?: string | null;
  onSubmit: (values: ServiceFormValues) => void;
}

export function ServiceForm({
  initialValues,
  showActiveToggle = false,
  submitLabel,
  loading = false,
  serverError = null,
  onSubmit,
}: ServiceFormProps) {
  const [name, setName] = useState(initialValues?.name ?? '');
  const [description, setDescription] = useState(initialValues?.description ?? '');
  const [durationMinutes, setDurationMinutes] = useState(
    initialValues?.durationMinutes ? String(initialValues.durationMinutes) : '30',
  );
  const [price, setPrice] = useState(
    initialValues?.price !== undefined ? String(initialValues.price) : '',
  );
  const [isActive, setIsActive] = useState(initialValues?.isActive ?? true);
  const [errors, setErrors] = useState<{
    name?: string;
    description?: string;
    durationMinutes?: string;
    price?: string;
  }>({});

  const handleSave = () => {
    setErrors({});
    const parsed = shopServiceSchema.safeParse({
      name,
      description,
      durationMinutes,
      price: price.trim() === '' ? '0' : price,
      isActive,
    });

    if (!parsed.success) {
      const nextErrors: typeof errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof typeof errors | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    onSubmit(parsed.data);
  };

  return (
    <View style={styles.container}>
      <Input
        label="Service name"
        placeholder="e.g. Classic Haircut"
        value={name}
        onChangeText={(text) => {
          setName(text);
          if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
        }}
        error={errors.name}
        editable={!loading}
        leftAccessory={<Ionicons name="cut-outline" size={18} color={colors.textSecondary} />}
      />

      <View style={styles.row}>
        <Input
          label="Duration (min)"
          placeholder="30"
          value={durationMinutes}
          onChangeText={(text) => {
            setDurationMinutes(text.replace(/\D/g, ''));
            if (errors.durationMinutes) {
              setErrors((prev) => ({ ...prev, durationMinutes: undefined }));
            }
          }}
          error={errors.durationMinutes}
          keyboardType="number-pad"
          editable={!loading}
          containerStyle={styles.half}
        />
        <Input
          label="Price (₹)"
          placeholder="200"
          value={price}
          onChangeText={(text) => {
            setPrice(text.replace(/[^0-9.]/g, ''));
            if (errors.price) setErrors((prev) => ({ ...prev, price: undefined }));
          }}
          error={errors.price}
          keyboardType="decimal-pad"
          editable={!loading}
          containerStyle={styles.half}
        />
      </View>

      <Input
        label="Description (optional)"
        placeholder="Includes wash, cut, and basic styling"
        value={description}
        onChangeText={(text) => {
          setDescription(text);
          if (errors.description) setErrors((prev) => ({ ...prev, description: undefined }));
        }}
        error={errors.description}
        multiline
        numberOfLines={2}
        style={styles.multiline}
        editable={!loading}
      />

      {showActiveToggle ? (
        <View style={styles.toggleCard}>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>Active service</Text>
            <Text style={styles.toggleSub}>
              Only active services are visible to customers and selectable in the queue.
            </Text>
          </View>
          <Switch
            value={isActive}
            disabled={loading}
            onValueChange={setIsActive}
            trackColor={{ false: colors.borderStrong, true: colors.primaryBorder }}
            thumbColor={isActive ? colors.primary : colors.surface}
          />
        </View>
      ) : null}

      {serverError ? <AlertBanner variant="error" message={serverError} /> : null}

      <Button title={submitLabel} onPress={handleSave} loading={loading} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  half: {
    flex: 1,
  },
  multiline: {
    minHeight: 68,
    textAlignVertical: 'top',
  },
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    padding: spacing.md,
  },
  toggleText: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    ...typography.label,
    color: colors.textPrimary,
  },
  toggleSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
    flex: 1,
  },
});
