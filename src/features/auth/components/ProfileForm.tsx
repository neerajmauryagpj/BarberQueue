import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AlertBanner, Button, Input } from '@/components';
import { profileCompletionSchema, profileUpdateSchema } from '@/features/auth/validation';
import {
  ConsentCheckbox,
  LegalModal,
  type LegalDocType,
} from '@/features/auth/components/LegalConsent';
import { colors, spacing } from '@/theme';

interface ProfileFormProps {
  email: string;
  initialFullName?: string;
  initialPhone?: string | null;
  requireTerms?: boolean;
  submitLabel: string;
  loading?: boolean;
  serverError?: string | null;
  successMessage?: string | null;
  onSubmit: (values: { fullName: string; phone: string; acceptedTerms: boolean }) => void;
}

export function ProfileForm({
  email,
  initialFullName = '',
  initialPhone = '',
  requireTerms = false,
  submitLabel,
  loading = false,
  serverError = null,
  successMessage = null,
  onSubmit,
}: ProfileFormProps) {
  const [fullName, setFullName] = useState(initialFullName);
  const [phone, setPhone] = useState(initialPhone ?? '');
  const [acceptedTerms, setAcceptedTerms] = useState(!requireTerms);
  const [errors, setErrors] = useState<{
    fullName?: string;
    phone?: string;
    acceptedTerms?: string;
  }>({});
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);

  const handleSave = () => {
    setErrors({});

    if (requireTerms) {
      const parsed = profileCompletionSchema.safeParse({
        fullName,
        phone,
        acceptedTerms,
      });

      if (!parsed.success) {
        const nextErrors: typeof errors = {};
        for (const issue of parsed.error.issues) {
          if (issue.path[0] === 'fullName') nextErrors.fullName = issue.message;
          if (issue.path[0] === 'phone') nextErrors.phone = issue.message;
          if (issue.path[0] === 'acceptedTerms') nextErrors.acceptedTerms = issue.message;
        }
        setErrors(nextErrors);
        return;
      }

      onSubmit(parsed.data);
      return;
    }

    const parsed = profileUpdateSchema.safeParse({ fullName, phone });
    if (!parsed.success) {
      const nextErrors: typeof errors = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === 'fullName') nextErrors.fullName = issue.message;
        if (issue.path[0] === 'phone') nextErrors.phone = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    onSubmit({ ...parsed.data, acceptedTerms: true });
  };

  return (
    <View style={styles.container}>
      <Input
        label="Email address"
        value={email}
        editable={false}
        helperText="Verified via Email OTP. Used for sign-in."
        leftAccessory={<Ionicons name="mail-outline" size={18} color={colors.textMuted} />}
      />

      <Input
        label="Full name"
        required
        placeholder="Enter your full name"
        value={fullName}
        onChangeText={(text) => {
          setFullName(text);
          if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
        }}
        error={errors.fullName}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        editable={!loading}
        leftAccessory={<Ionicons name="person-outline" size={18} color={colors.textMuted} />}
      />

      <Input
        label="Phone number (optional)"
        placeholder="+91 98765 43210"
        value={phone}
        onChangeText={(text) => {
          setPhone(text);
          if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
        }}
        error={errors.phone}
        helperText="Optional contact info only. Never used for OTP login or shown publicly."
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        editable={!loading}
        leftAccessory={<Ionicons name="call-outline" size={18} color={colors.textMuted} />}
      />

      {requireTerms ? (
        <ConsentCheckbox
          checked={acceptedTerms}
          onToggle={() => {
            setAcceptedTerms((prev) => !prev);
            if (errors.acceptedTerms) {
              setErrors((prev) => ({ ...prev, acceptedTerms: undefined }));
            }
          }}
          onOpenLegal={(doc) => setLegalDoc(doc)}
          error={errors.acceptedTerms}
        />
      ) : null}

      {serverError ? <AlertBanner variant="error" message={serverError} /> : null}
      {successMessage ? <AlertBanner variant="success" message={successMessage} /> : null}

      <Button title={submitLabel} onPress={handleSave} loading={loading} />

      <LegalModal visibleDoc={legalDoc} onClose={() => setLegalDoc(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
});
