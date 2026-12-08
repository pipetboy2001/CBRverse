import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'El email es obligatorio').email('Email inválido'),
  password: z.string().min(1, 'La contraseña es obligatoria'),
});

export const registerSchema = z
  .object({
    email: z.string().trim().min(1, 'El email es obligatorio').email('Email inválido'),
    password: z.string().min(8, 'Mínimo 8 caracteres'),
    confirmPassword: z.string().min(1, 'Confirma tu contraseña'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword'],
  });

export const forgotSchema = loginSchema.pick({ email: true });

export const resetSchema = z.object({
  code: z.string().trim().length(6, 'El código tiene 6 dígitos'),
  newPassword: z.string().min(8, 'Mínimo 8 caracteres'),
});

export const changePasswordSchema = z
  .object({
    password: z.string().min(1, 'Escribe tu contraseña actual'),
    newPassword: z.string().min(8, 'Mínimo 8 caracteres'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword'],
  });
