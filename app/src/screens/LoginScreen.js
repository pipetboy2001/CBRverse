import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  useWindowDimensions,
  Linking,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PRIVACY_URL, TERMS_URL } from '../api';
import { LogoMark } from '../Logo';
import ForgotPasswordDialog from '../ForgotPasswordDialog';
import { useAuth } from '../AuthContext';
import { loginSchema, registerSchema } from '../schemas';
import { useThemedStyles, useTheme } from '../theme';

function IllustrationPanel() {
  const styles = useThemedStyles(makeStyles);
  return (
    <LinearGradient colors={['#3673f5', '#1a2a6c', '#0a0a14']} style={styles.illustration}>
      <View style={[styles.panel, { top: 60, left: 40, transform: [{ rotate: '-6deg' }] }]} />
      <View style={[styles.panel, { top: 160, left: 160, transform: [{ rotate: '4deg' }], backgroundColor: '#ffb703' }]} />
      <View style={[styles.panel, { top: 300, left: 60, transform: [{ rotate: '8deg' }], backgroundColor: '#ef476f' }]} />
      <View style={styles.bubble}>
        <View style={styles.bubbleTail} />
      </View>
      <Text style={styles.illustrationTitle}>CBRverse</Text>
      <Text style={styles.illustrationTagline}>Tu lector personal de cómics</Text>
    </LinearGradient>
  );
}

export default function LoginScreen() {
  const { login, register, loginPending, registerPending } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const busy = loginPending || registerPending;
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);

  const submit = async () => {
    setServerError(null);
    const schema = isRegister ? registerSchema : loginSchema;
    const values = isRegister ? { email, password, confirmPassword } : { email, password };
    const result = schema.safeParse(values);
    if (!result.success) {
      setFieldErrors(result.error.flatten().fieldErrors);
      return;
    }
    setFieldErrors({});
    try {
      if (isRegister) await register(result.data.email, result.data.password);
      else await login(result.data.email, result.data.password);
    } catch (e) {
      setServerError(e.message);
    }
  };

  const switchMode = () => {
    setIsRegister((v) => !v);
    setFieldErrors({});
    setServerError(null);
  };

  return (
    <View style={[styles.root, isWide && styles.rootRow]}>
      {isWide && <IllustrationPanel />}
      <KeyboardAvoidingView
        style={styles.formSide}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.formScroll} keyboardShouldPersistTaps="handled">
          {!isWide && (
            <>
              <View style={styles.mobileLogo}>
                <LogoMark size={64} />
              </View>
              <Text style={styles.mobileTitle}>CBRverse</Text>
              <Text style={styles.mobileTagline}>Tu lector personal de cómics</Text>
            </>
          )}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{isRegister ? 'Crear cuenta' : 'Bienvenido'}</Text>

            <View style={styles.field}>
              <TextInput
                style={styles.input}
                placeholder="Email"
                placeholderTextColor={c.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                returnKeyType="next"
                value={email}
                onChangeText={setEmail}
              />
              {fieldErrors.email && <Text style={styles.fieldError}>{fieldErrors.email[0]}</Text>}
            </View>

            <View style={styles.field}>
              <TextInput
                style={styles.input}
                placeholder="Contraseña"
                placeholderTextColor={c.textMuted}
                secureTextEntry
                returnKeyType={isRegister ? 'next' : 'done'}
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={!isRegister ? submit : undefined}
              />
              {fieldErrors.password && <Text style={styles.fieldError}>{fieldErrors.password[0]}</Text>}
            </View>

            {isRegister && (
              <View style={styles.field}>
                <TextInput
                  style={styles.input}
                  placeholder="Confirmar contraseña"
                  placeholderTextColor={c.textMuted}
                  secureTextEntry
                  returnKeyType="done"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  onSubmitEditing={submit}
                />
                {fieldErrors.confirmPassword && (
                  <Text style={styles.fieldError}>{fieldErrors.confirmPassword[0]}</Text>
                )}
              </View>
            )}

            {isRegister && (
              <Text style={styles.legal}>
                Al crear la cuenta aceptas los{' '}
                <Text style={styles.legalLink} accessibilityRole="link" onPress={() => Linking.openURL(TERMS_URL)}>
                  términos de uso
                </Text>{' '}
                y la{' '}
                <Text style={styles.legalLink} accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)}>
                  política de privacidad
                </Text>
                .
              </Text>
            )}

            {serverError && <Text style={styles.serverError}>{serverError}</Text>}

            <Pressable
              style={[styles.button, busy && styles.buttonDisabled]}
              onPress={submit}
              disabled={busy}
            >
              <Text style={styles.buttonText}>
                {busy ? 'Un momento...' : isRegister ? 'Crear cuenta' : 'Entrar'}
              </Text>
            </Pressable>

            {!isRegister && (
              <Pressable onPress={() => setForgotOpen(true)} accessibilityRole="button">
                <Text style={[styles.switchText, { marginBottom: 12 }]}>Olvidé mi contraseña</Text>
              </Pressable>
            )}

            <Pressable onPress={switchMode}>
              <Text style={styles.switchText}>
                {isRegister ? 'Ya tengo cuenta, entrar' : 'No tengo cuenta, registrarme'}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <ForgotPasswordDialog visible={forgotOpen} initialEmail={email} onClose={() => setForgotOpen(false)} />
    </View>
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: c.background },
  rootRow: { flexDirection: 'row' },
  illustration: { flex: 1, overflow: 'hidden', justifyContent: 'flex-end', padding: 48 },
  panel: {
    position: 'absolute',
    width: 140,
    height: 180,
    borderRadius: 16,
    backgroundColor: '#3673f5',
    opacity: 0.85,
  },
  bubble: {
    position: 'absolute',
    top: 220,
    right: 70,
    width: 110,
    height: 70,
    borderRadius: 24,
    backgroundColor: '#fff',
    opacity: 0.95,
  },
  bubbleTail: {
    position: 'absolute',
    bottom: -14,
    left: 24,
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 18,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#fff',
    opacity: 0.95,
  },
  illustrationTitle: { color: '#fff', fontSize: 40, fontWeight: '800' },
  illustrationTagline: { color: '#cfd8ff', fontSize: 16, marginTop: 8 },
  formSide: { flex: 1 },
  formScroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  mobileLogo: { alignItems: 'center', marginBottom: 16 },
  mobileTitle: { color: c.text, fontSize: 32, fontWeight: '800', textAlign: 'center' },
  mobileTagline: { color: c.textSecondary, fontSize: 14, textAlign: 'center', marginBottom: 24 },
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: c.surface,
    borderRadius: 16,
    padding: 24,
    gap: 4,
    borderWidth: 1,
    borderColor: c.border,
  },
  cardTitle: { color: c.text, fontSize: 22, fontWeight: '700', marginBottom: 16, textAlign: 'center' },
  field: { marginBottom: 10 },
  input: {
    backgroundColor: c.surfaceHigh,
    color: c.text,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  fieldError: { color: c.danger, fontSize: 12, marginTop: 4 },
  serverError: { color: c.danger, textAlign: 'center', marginBottom: 8 },
  button: {
    backgroundColor: c.primary,
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 12,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: c.onPrimary, fontWeight: '600' },
  legal: { color: c.textMuted, fontSize: 12, textAlign: 'center' },
  legalLink: { color: c.primary },
  switchText: { color: c.primary, textAlign: 'center' },
});
