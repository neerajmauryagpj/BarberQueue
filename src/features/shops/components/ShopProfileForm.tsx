import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AlertBanner, Button, Input } from '@/components';
import { shopProfileSchema } from '@/features/shops/validation';
import { colors, spacing } from '@/theme';

export interface ShopProfileFormValues {
  name: string;
  description: string;
  address: string;
  locality: string;
  phone: string;
  email: string;
}

interface ShopProfileFormProps {
  initialValues?: Partial<ShopProfileFormValues>;
  submitLabel: string;
  loading?: boolean;
  serverError?: string | null;
  successMessage?: string | null;
  onSubmit: (values: ShopProfileFormValues) => void;
}

export function ShopProfileForm({
  initialValues,
  submitLabel,
  loading = false,
  serverError = null,
  successMessage = null,
  onSubmit,
}: ShopProfileFormProps) {
  const [name, setName] = useState(initialValues?.name ?? '');
  const [description, setDescription] = useState(initialValues?.description ?? '');
  const [address, setAddress] = useState(initialValues?.address ?? '');
  const [locality, setLocality] = useState(initialValues?.locality ?? '');
  const [phone, setPhone] = useState(initialValues?.phone ?? '');
  const [email, setEmail] = useState(initialValues?.email ?? '');
  const [errors, setErrors] = useState<Partial<Record<keyof ShopProfileFormValues, string>>>({});

  const clearFieldError = (field: keyof ShopProfileFormValues) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSave = () => {
    setErrors({});
    const parsed = shopProfileSchema.safeParse({
      name,
      description,
      address,
      locality,
      phone,
      email,
    });

    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof ShopProfileFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof ShopProfileFormValues | undefined;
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
        label="Shop name"
        placeholder="e.g. Royal Cuts Barber Studio"
        value={name}
        onChangeText={(text) => {
          setName(text);
          clearFieldError('name');
        }}
        error={errors.name}
        editable={!loading}
        leftAccessory={<Ionicons name="storefront-outline" size={18} color={colors.textSecondary} />}
      />

      <Input
        label="Locality / Area"
        placeholder="e.g. Indiranagar, Bengaluru"
        value={locality}
        onChangeText={(text) => {
          setLocality(text);
          clearFieldError('locality');
        }}
        error={errors.locality}
        helperText="Customers use locality to discover your shop."
        editable={!loading}
        leftAccessory={<Ionicons name="location-outline" size={18} color={colors.textSecondary} />}
      />

      <Input
        label="Full address"
        placeholder="Shop number, street, landmark"
        value={address}
        onChangeText={(text) => {
          setAddress(text);
          clearFieldError('address');
        }}
        error={errors.address}
        multiline
        numberOfLines={2}
        style={styles.multiline}
        editable={!loading}
      />

      <Input
        label="Description (optional)"
        placeholder="Tell customers about your specialties or vibe"
        value={description}
        onChangeText={(text) => {
          setDescription(text);
          clearFieldError('description');
        }}
        error={errors.description}
        multiline
        numberOfLines={3}
        style={styles.multiline}
        editable={!loading}
      />

      <Input
        label="Shop contact phone (optional)"
        placeholder="+91 98765 43210"
        value={phone}
        onChangeText={(text) => {
          setPhone(text);
          clearFieldError('phone');
        }}
        error={errors.phone}
        helperText="Shown on your public shop profile so customers can reach the shop."
        keyboardType="phone-pad"
        editable={!loading}
        leftAccessory={<Ionicons name="call-outline" size={18} color={colors.textSecondary} />}
      />

      <Input
        label="Shop contact email (optional)"
        placeholder="shop@example.com"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          clearFieldError('email');
        }}
        error={errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!loading}
        leftAccessory={<Ionicons name="mail-outline" size={18} color={colors.textSecondary} />}
      />

      {serverError ? <AlertBanner variant="error" message={serverError} /> : null}
      {successMessage ? <AlertBanner variant="success" message={successMessage} /> : null}

      <Button title={submitLabel} onPress={handleSave} loading={loading} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  multiline: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
});
