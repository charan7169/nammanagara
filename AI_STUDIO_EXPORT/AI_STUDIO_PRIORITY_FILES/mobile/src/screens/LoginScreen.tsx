import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { strings } from '../i18n/strings';
import { getApiBaseUrl } from '../services/storage';
import { colors } from '../theme/colors';

export const LoginScreen: React.FC = () => {
  const { login } = useAuth();
  const t = strings.en;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrl, setServerUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void getApiBaseUrl().then(setServerUrl);
  }, []);

  const handleLogin = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(email, password, serverUrl);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to sign in. Check credentials.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandBox}>
            <View style={styles.logoCircle}>
              <Ionicons name="leaf" size={38} color={colors.textOnPrimary} />
            </View>
            <Text style={styles.brandTitle}>{t.appName}</Text>
            <Text style={styles.brandSubtitle}>{t.appSubtitle}</Text>
            <Text style={styles.tagline}>{t.tagline}</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t.loginTitle}</Text>
            <Text style={styles.cardSubtitle}>{t.loginSubtitle}</Text>

            {error && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={20} color={colors.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <Text style={styles.label}>{t.emailLabel}</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="driver@nammanagara.in"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              editable={!submitting}
            />

            <Text style={styles.label}>{t.passwordLabel}</Text>
            <View style={styles.passwordWrap}>
              <TextInput
                style={styles.passwordInput}
                value={password}
                onChangeText={setPassword}
                placeholder="Enter password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                editable={!submitting}
              />
              <Pressable
                onPress={() => setShowPassword((prev) => !prev)}
                style={styles.eyeButton}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={22}
                  color={colors.textSecondary}
                />
              </Pressable>
            </View>

            <Pressable
              onPress={() => setShowServerConfig((prev) => !prev)}
              style={styles.serverToggle}
            >
              <Ionicons name="server-outline" size={16} color={colors.primary} />
              <Text style={styles.serverToggleText}>
                {showServerConfig ? 'Hide Server URL' : 'Configure Server URL'}
              </Text>
            </Pressable>

            {showServerConfig && (
              <View style={styles.serverBox}>
                <Text style={styles.label}>{t.serverUrlLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={serverUrl}
                  onChangeText={setServerUrl}
                  placeholder="http://10.0.2.2:5000/api/v1"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!submitting}
                />
                <Text style={styles.helperText}>
                  Emulator: http://10.0.2.2:5000/api/v1 • Physical device: use your PC LAN IP
                </Text>
              </View>
            )}

            <Pressable
              onPress={() => void handleLogin()}
              disabled={submitting}
              style={({ pressed }) => [
                styles.submitBtn,
                submitting && styles.disabledBtn,
                pressed && styles.pressed,
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={colors.textOnPrimary} />
              ) : (
                <Text style={styles.submitBtnText}>{t.signInButton}</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  flex: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  brandBox: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: colors.textOnPrimary,
    letterSpacing: 1,
  },
  brandSubtitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.primaryBorder,
    marginTop: 2,
  },
  tagline: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 6,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 22,
    elevation: 4,
  },
  cardTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text,
  },
  cardSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 4,
    marginBottom: 18,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.dangerBg,
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    color: colors.danger,
    fontSize: 14,
    fontWeight: '700',
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 6,
  },
  input: {
    minHeight: 50,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.background,
    marginBottom: 14,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.background,
    marginBottom: 12,
  },
  passwordInput: {
    flex: 1,
    minHeight: 50,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.text,
  },
  eyeButton: {
    padding: 12,
  },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    marginBottom: 8,
  },
  serverToggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  serverBox: {
    marginBottom: 8,
  },
  helperText: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: -8,
    marginBottom: 10,
  },
  submitBtn: {
    minHeight: 54,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  disabledBtn: {
    opacity: 0.7,
  },
  pressed: {
    opacity: 0.9,
  },
  submitBtnText: {
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
});
