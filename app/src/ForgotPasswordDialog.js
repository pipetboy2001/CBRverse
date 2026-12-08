import { useState } from 'react';
import { Alert } from 'react-native';
import Dialog from './Dialog';
import { useForgotPasswordMutation, useResetPasswordMutation } from './queries';
import { forgotSchema, resetSchema } from './schemas';

const errorText = (error) =>
  error &&
  (error.message === 'invalid code'
    ? 'El código no es válido o ya venció.'
    : error.message === 'too many attempts'
      ? 'Demasiados intentos. Espera 15 minutos.'
      : 'No se pudo completar. Intenta de nuevo.');

// Paso 1: pedir el código por correo. Paso 2: usarlo para poner una contraseña nueva.
export default function ForgotPasswordDialog({ visible, initialEmail, onClose }) {
  const forgot = useForgotPasswordMutation();
  const reset = useResetPasswordMutation();
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [sentTo, setSentTo] = useState(null);
  const busy = forgot.isPending || reset.isPending;
  const email = values.email ?? initialEmail;

  const close = () => {
    setValues({});
    setErrors({});
    setSentTo(null);
    forgot.reset();
    reset.reset();
    onClose();
  };
  const submit = () => {
    const result = sentTo ? resetSchema.safeParse(values) : forgotSchema.safeParse({ email });
    setErrors(result.success ? {} : result.error.flatten().fieldErrors);
    if (!result.success) return;
    if (!sentTo) {
      forgot.mutate(result.data.email, { onSuccess: () => setSentTo(result.data.email) });
      return;
    }
    reset.mutate(
      { email: sentTo, ...result.data },
      {
        onSuccess: () => {
          close();
          Alert.alert('Contraseña actualizada', 'Ya puedes entrar con la nueva.');
        },
      }
    );
  };
  const field = (key, label, props) => ({
    key,
    label,
    autoCapitalize: 'none',
    autoCorrect: false,
    value: values[key] ?? '',
    onChangeText: (v) => setValues((prev) => ({ ...prev, [key]: v })),
    error: errors[key]?.[0],
    ...props,
  });

  return (
    <Dialog
      // El Modal enfoca el primer campo al abrirse: se remonta al cambiar de paso.
      key={sentTo ? 'reset' : 'forgot'}
      visible={visible}
      title="Recuperar contraseña"
      message={
        sentTo
          ? `Si ${sentTo} tiene una cuenta, le llegó un código. Revisa también el spam.`
          : 'Te enviaremos un código a tu correo.'
      }
      fields={
        sentTo
          ? [
              field('code', 'Código de 6 dígitos', { keyboardType: 'number-pad', maxLength: 6 }),
              field('newPassword', 'Nueva contraseña', { secureTextEntry: true, autoComplete: 'new-password' }),
            ]
          : [field('email', 'Email', { keyboardType: 'email-address', value: email })]
      }
      error={errorText(forgot.error || reset.error)}
      confirmLabel={busy ? 'Un momento...' : sentTo ? 'Cambiar' : 'Enviar código'}
      disabled={busy}
      onConfirm={submit}
      onClose={close}
    />
  );
}
