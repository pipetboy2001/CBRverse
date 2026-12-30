import { useRef } from 'react';
import { View, Text, TextInput, Modal, Pressable, KeyboardAvoidingView, StyleSheet } from 'react-native';
import { useThemedStyles, useTheme } from './theme';

// Centered form dialog. fields: [{ key, label, error?, ...TextInput props }]; the first one gets focus.
export default function Dialog({
  visible, title, message, fields = [], error, confirmLabel, cancelLabel = 'Cancelar', danger, disabled, onConfirm, onClose,
}) {
  const inputs = useRef([]);
  const { colors: c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const submit = () => !disabled && onConfirm();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
      // Android only opens the keyboard once the Modal's window has focus, shortly after onShow.
      onShow={() => setTimeout(() => inputs.current[0]?.focus(), 100)}
    >
      <KeyboardAvoidingView behavior="padding" style={s.wrap}>
        <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Cerrar" />
        <View style={s.dialog}>
          <Text style={s.title}>{title}</Text>
          {message && <Text style={s.message}>{message}</Text>}
          {fields.map(({ key, label, error: fieldError, ...props }, i) => {
            const last = i === fields.length - 1;
            return (
              <View key={key} style={i > 0 && s.fieldGap}>
                <TextInput
                  ref={(el) => {
                    inputs.current[i] = el;
                  }}
                  style={s.input}
                  placeholder={label}
                  placeholderTextColor={c.textMuted}
                  accessibilityLabel={label}
                  returnKeyType={last ? 'done' : 'next'}
                  submitBehavior="submit"
                  onSubmitEditing={last ? submit : () => inputs.current[i + 1]?.focus()}
                  {...props}
                />
                {fieldError && <Text style={s.error}>{fieldError}</Text>}
              </View>
            );
          })}
          {error && <Text style={s.error}>{error}</Text>}
          <View style={s.actions}>
            <Pressable style={s.btn} onPress={onClose} accessibilityRole="button">
              <Text style={s.cancelText}>{cancelLabel}</Text>
            </Pressable>
            <Pressable
              style={[s.btn, danger ? s.danger : s.confirm, disabled && { opacity: 0.4 }]}
              onPress={submit}
              disabled={disabled}
              accessibilityRole="button"
            >
              <Text style={danger ? s.dangerText : s.confirmText}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
    wrap: { flex: 1, justifyContent: 'center', padding: 24 },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)' },
    dialog: {
      width: '100%',
      maxWidth: 400,
      alignSelf: 'center',
      backgroundColor: c.surface,
      borderRadius: 20,
      padding: 20,
    },
    title: { color: c.text, fontSize: 18, fontWeight: '700', marginBottom: 16 },
    message: { color: c.textSecondary, fontSize: 14, lineHeight: 20, marginTop: -4, marginBottom: 16 },
    fieldGap: { marginTop: 10 },
    input: {
      height: 48,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: c.surfaceHigh,
      color: c.text,
      fontSize: 16,
    },
    error: { color: c.danger, fontSize: 13, marginTop: 8 },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 20 },
    btn: { height: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 10 },
    cancelText: { color: c.textSecondary, fontWeight: '600', fontSize: 15 },
    confirm: { backgroundColor: c.primary },
    confirmText: { color: c.onPrimary, fontWeight: '700', fontSize: 15 },
    danger: { borderWidth: 1, borderColor: c.danger },
    dangerText: { color: c.danger, fontWeight: '700', fontSize: 15 },
  });
