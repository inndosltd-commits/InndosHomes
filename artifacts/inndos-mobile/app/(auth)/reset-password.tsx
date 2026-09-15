import { useLocalSearchParams, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { getApiBaseUrl } from "@/utils/api";

export default function ResetPasswordScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string | string[] }>();
  const token = useMemo(() => {
    const value = params.token;
    return Array.isArray(value) ? value[0] ?? "" : value ?? "";
  }, [params.token]);

  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async () => {
    setError("");
    if (!token) {
      setError("This reset link is missing its token. Please request a new link.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }

    setIsSaving(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const response = await fetch(`${getApiBaseUrl()}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "Could not update your password. Please request a new link.");
        return;
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        "Password updated",
        data.message ?? "You can now sign in with your new password.",
        [{ text: "Sign in", onPress: () => router.replace("/(auth)/login") }],
      );
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const styles = getStyles(colors);
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <KeyboardAwareScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.container, { paddingBottom: bottomPad + 24 }]}
      keyboardShouldPersistTaps="handled"
      bottomOffset={16}
    >
      <View style={styles.topSection}>
        <Text style={[styles.heading, { color: colors.foreground }]}>Set a new password</Text>
        <Text style={[styles.subheading, { color: colors.mutedForeground }]}>
          Choose a new password for your inndos account.
        </Text>
      </View>

      {error ? (
        <View style={[styles.errorBanner, { backgroundColor: colors.destructive + "15", borderColor: colors.destructive }]}>
          <Feather name="alert-circle" size={15} color={colors.destructive} />
          <Text style={[styles.errorText, { color: colors.destructive }]}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.form}>
        <PasswordField
          label="New password"
          value={password}
          onChangeText={setPassword}
          visible={showPassword}
          onToggle={() => setShowPassword((current) => !current)}
          colors={colors}
          placeholder="At least 6 characters"
          onSubmitEditing={handleSubmit}
        />
        <PasswordField
          label="Confirm password"
          value={confirmation}
          onChangeText={setConfirmation}
          visible={showConfirmation}
          onToggle={() => setShowConfirmation((current) => !current)}
          colors={colors}
          placeholder="Repeat your new password"
          onSubmitEditing={handleSubmit}
        />

        <Pressable
          style={[styles.primaryButton, { backgroundColor: colors.primary }, isSaving && styles.disabled]}
          onPress={handleSubmit}
          disabled={isSaving}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color={colors.primaryForeground} />
          ) : (
            <Text style={[styles.primaryButtonText, { color: colors.primaryForeground }]}>Save new password</Text>
          )}
        </Pressable>

        <Pressable onPress={() => router.replace("/(auth)/login")} style={styles.backLink}>
          <Text style={[styles.backLinkText, { color: colors.foreground }]}>Back to sign in</Text>
        </Pressable>
      </View>
    </KeyboardAwareScrollView>
  );
}

function PasswordField({
  label,
  value,
  onChangeText,
  visible,
  onToggle,
  colors,
  placeholder,
  onSubmitEditing,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  visible: boolean;
  onToggle: () => void;
  colors: ReturnType<typeof useColors>;
  placeholder: string;
  onSubmitEditing: () => void;
}) {
  return (
    <View>
      <Text style={[fieldStyles.label, { color: colors.mutedForeground }]}>{label}</Text>
      <View style={[fieldStyles.inputWrap, { backgroundColor: colors.muted, borderColor: colors.border }]}>
        <TextInput
          style={[fieldStyles.input, { color: colors.foreground }]}
          placeholder={placeholder}
          placeholderTextColor={colors.mutedForeground}
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={onSubmitEditing}
        />
        <Pressable onPress={onToggle} hitSlop={8} accessibilityLabel={visible ? "Hide password" : "Show password"}>
          <Feather name={visible ? "eye-off" : "eye"} size={18} color={colors.mutedForeground} />
        </Pressable>
      </View>
    </View>
  );
}

const fieldStyles = StyleSheet.create({
  label: {
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 8,
  },
  inputWrap: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 0,
  },
});

function getStyles(colors: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    container: {
      flexGrow: 1,
      paddingHorizontal: 24,
      paddingTop: 32,
      gap: 24,
    },
    topSection: {
      gap: 8,
    },
    heading: {
      fontSize: 28,
      fontWeight: "700",
      letterSpacing: -0.4,
    },
    subheading: {
      fontSize: 15,
      lineHeight: 22,
    },
    form: {
      gap: 18,
    },
    errorBanner: {
      borderWidth: 1,
      borderRadius: 10,
      padding: 12,
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 8,
    },
    errorText: {
      flex: 1,
      fontSize: 13,
      lineHeight: 19,
    },
    primaryButton: {
      minHeight: 52,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 4,
    },
    primaryButtonText: {
      fontSize: 16,
      fontWeight: "700",
    },
    disabled: {
      opacity: 0.6,
    },
    backLink: {
      alignItems: "center",
      paddingVertical: 8,
    },
    backLinkText: {
      fontSize: 14,
      fontWeight: "600",
    },
  });
}