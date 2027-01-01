import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme, useThemedStyles } from './theme';

// Dropdown, with an optional active option, at the `top` given by measureMenuTop; null: closed.
export default function OptionMenu({ onClose, options, value, onSelect, top }) {
  const insets = useSafeAreaInsets();
  // En Android measureInWindow descuenta la barra de estado, y este Modal empieza detrás de ella.
  const offset = Platform.OS === 'android' ? insets.top : 0;
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <Modal
      visible={top !== null}
      animationType="fade"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable style={styles.menuBackdrop} onPress={onClose} />
      <View style={[styles.menuSheet, { top: top + offset }]}>
        {options.map((opt) => {
          const active = value === opt.key;
          return (
            <Pressable
              key={opt.key}
              style={styles.menuRow}
              onPress={() => {
                onSelect(opt.key);
                onClose();
              }}
            >
              <View style={styles.menuRowMain}>
                {opt.icon && <Ionicons name={opt.icon} size={18} color={active ? c.primary : c.textMuted} />}
                <Text style={[styles.menuLabel, active && { color: c.primary, fontWeight: '700' }]}>{opt.label}</Text>
              </View>
              {active && <Ionicons name="checkmark" size={18} color={c.primary} />}
            </Pressable>
          );
        })}
      </View>
    </Modal>
  );
}

// Un menú se abre justo debajo del botón que lo muestra.
export const measureMenuTop = (ref, onTop) => ref.current.measureInWindow((x, y, w, h) => onTop(y + h + 6));

const makeStyles = (c) =>
  StyleSheet.create({
    menuBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
    menuSheet: {
      position: 'absolute',
      right: 12,
      minWidth: 160,
      backgroundColor: c.surface,
      borderRadius: 12,
      paddingVertical: 6,
      shadowColor: '#000',
      shadowOpacity: 0.2,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 4 },
      elevation: 6,
    },
    menuRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    menuRowMain: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    menuLabel: { color: c.text, fontSize: 14, fontWeight: '600' },
  });
