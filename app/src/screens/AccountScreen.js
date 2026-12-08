import { useState } from 'react';
import { View, Alert } from 'react-native';
import Dialog from '../Dialog';
import { useAuth } from '../AuthContext';
import { useAccountQuery, useChangePasswordMutation, useDeleteAccountMutation } from '../queries';
import { changePasswordSchema } from '../schemas';
import { SettingsPage, RowGroup } from '../settingsUi';

const errorText = (error, fallback) =>
  error &&
  (error.message === 'wrong password'
    ? 'La contraseña actual no es correcta.'
    : error.message === 'too many attempts'
      ? 'Demasiados intentos. Espera 15 minutos.'
      : fallback);

const passwordField = { secureTextEntry: true, autoCapitalize: 'none', autoCorrect: false };
const EMPTY = { password: '', newPassword: '', confirmPassword: '' };

function ChangePasswordDialog({ visible, onClose }) {
  const { token } = useAuth();
  const change = useChangePasswordMutation(token);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});

  const close = () => {
    setValues(EMPTY);
    setErrors({});
    change.reset();
    onClose();
  };
  const submit = () => {
    const result = changePasswordSchema.safeParse(values);
    setErrors(result.success ? {} : result.error.flatten().fieldErrors);
    if (!result.success) return;
    change.mutate(values, {
      onSuccess: () => {
        close();
        Alert.alert('Contraseña actualizada', 'Usa la nueva la próxima vez que inicies sesión.');
      },
    });
  };
  const field = (key, label, autoComplete) => ({
    ...passwordField,
    key,
    label,
    autoComplete,
    value: values[key],
    onChangeText: (v) => {
      setValues((prev) => ({ ...prev, [key]: v }));
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    },
    error: errors[key]?.[0],
  });

  return (
    <Dialog
      visible={visible}
      title="Cambiar contraseña"
      fields={[
        field('password', 'Contraseña actual', 'current-password'),
        field('newPassword', 'Nueva contraseña', 'new-password'),
        field('confirmPassword', 'Repite la nueva contraseña', 'new-password'),
      ]}
      error={errorText(change.error, 'No se pudo cambiar la contraseña. Intenta de nuevo.')}
      confirmLabel={change.isPending ? 'Guardando...' : 'Guardar'}
      disabled={change.isPending}
      onConfirm={submit}
      onClose={close}
    />
  );
}

function DeleteAccountDialog({ visible, onClose }) {
  const { token, logout } = useAuth();
  const remove = useDeleteAccountMutation(token);
  const [password, setPassword] = useState('');

  const close = () => {
    setPassword('');
    remove.reset();
    onClose();
  };

  return (
    <Dialog
      visible={visible}
      title="Borrar cuenta"
      message="Se borrarán para siempre tu cuenta, tu historial y tus listas. Escribe tu contraseña para confirmar."
      fields={[
        {
          ...passwordField,
          key: 'password',
          label: 'Contraseña',
          autoComplete: 'current-password',
          value: password,
          onChangeText: setPassword,
        },
      ]}
      error={errorText(remove.error, 'No se pudo borrar la cuenta. Intenta de nuevo.')}
      confirmLabel={remove.isPending ? 'Borrando...' : 'Borrar cuenta'}
      danger
      disabled={!password || remove.isPending}
      onConfirm={() => remove.mutate(password, { onSuccess: logout })}
      onClose={close}
    />
  );
}

export default function AccountScreen() {
  const { token, logout } = useAuth();
  const { data, isFetching, refetch } = useAccountQuery(token);
  const [dialog, setDialog] = useState(null);
  const email = data?.email ?? (isFetching ? 'Cargando...' : 'No se pudo cargar. Toca para reintentar.');

  return (
    <SettingsPage>
      <RowGroup
        rows={[
          { label: 'Correo', detail: email, icon: 'mail-outline', onPress: data || isFetching ? undefined : refetch },
          { label: 'Cambiar contraseña', icon: 'key-outline', onPress: () => setDialog('password') },
          { label: 'Cerrar sesión', icon: 'log-out-outline', onPress: logout },
        ]}
      />
      <View style={{ height: 24 }} />
      <RowGroup
        rows={[{ label: 'Borrar cuenta', icon: 'trash-outline', onPress: () => setDialog('delete'), danger: true }]}
      />
      <ChangePasswordDialog visible={dialog === 'password'} onClose={() => setDialog(null)} />
      <DeleteAccountDialog visible={dialog === 'delete'} onClose={() => setDialog(null)} />
    </SettingsPage>
  );
}
