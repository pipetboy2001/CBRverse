import { QueryClient } from '@tanstack/react-query';

// Aparte de App.js para que también lo use lo que corre fuera de las pantallas (la cola de descargas).
export const queryClient = new QueryClient();
