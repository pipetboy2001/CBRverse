import { createContext, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useLoginMutation, useRegisterMutation } from './queries';

// expo-secure-store has no web implementation; fall back to localStorage there.
export const storage =
  Platform.OS === 'web'
    ? {
        getItemAsync: async (key) => globalThis.localStorage?.getItem(key) ?? null,
        setItemAsync: async (key, value) => globalThis.localStorage?.setItem(key, value),
        deleteItemAsync: async (key) => globalThis.localStorage?.removeItem(key),
      }
    : SecureStore;

const TOKEN_KEY = 'marmota_token';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const loginMutation = useLoginMutation();
  const registerMutation = useRegisterMutation();

  useEffect(() => {
    storage.getItemAsync(TOKEN_KEY).then((t) => {
      setToken(t);
      setLoading(false);
    });
  }, []);

  async function persistToken(data) {
    await storage.setItemAsync(TOKEN_KEY, data.token);
    setToken(data.token);
  }

  const login = async (email, password) => persistToken(await loginMutation.mutateAsync({ email, password }));
  const register = async (email, password) =>
    persistToken(await registerMutation.mutateAsync({ email, password }));
  const logout = async () => {
    await storage.deleteItemAsync(TOKEN_KEY);
    setToken(null);
  };

  return (
    <AuthContext.Provider
      value={{
        token,
        loading,
        login,
        register,
        logout,
        loginPending: loginMutation.isPending,
        registerPending: registerMutation.isPending,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
