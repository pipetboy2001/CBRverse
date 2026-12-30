import { Platform, Pressable } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Ionicons from '@expo/vector-icons/Ionicons';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './src/AuthContext';
import { ThemeProvider, useTheme } from './src/theme';
import { CoverCacheProvider } from './src/coverCache';
import BrandTitle from './src/Logo';
import UpdateNotice from './src/UpdateNotice';
import LoginScreen from './src/screens/LoginScreen';
import CatalogScreen from './src/screens/CatalogScreen';
import SeriesScreen from './src/screens/SeriesScreen';
import ReaderScreen from './src/screens/ReaderScreen';
import LibraryScreen from './src/screens/LibraryScreen';
import TagsScreen from './src/screens/TagsScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import AccountScreen from './src/screens/AccountScreen';
import ReadingSettingsScreen from './src/screens/ReadingSettingsScreen';
import AppearanceScreen from './src/screens/AppearanceScreen';
import SourcesScreen from './src/screens/SourcesScreen';
import DownloadsScreen from './src/screens/DownloadsScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const queryClient = new QueryClient();

const TAB_ICONS = {
  Biblioteca: 'library',
  Historial: 'time',
  Explorar: 'compass',
  Configuracion: 'settings',
};

// React Navigation no deja elegir el color de la onda de Android y el suyo es muy oscuro para llenar todo el
// botón. Translúcido, para que sirva en todos los temas. En iOS y web no hay onda: se usa el botón original.
const tabButton = (dark) =>
  Platform.OS === 'android'
    ? ({ hoverEffect, pressOpacity, android_ripple, ...props }) => (
        <Pressable
          {...props}
          android_ripple={{ ...android_ripple, color: dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.1)' }}
        />
      )
    : undefined;

function MainTabs() {
  const { colors: c, dark } = useTheme();
  return (
    <>
      <Tab.Navigator
        initialRouteName="Biblioteca"
        screenOptions={({ route }) => ({
          tabBarActiveTintColor: c.primary,
          tabBarInactiveTintColor: c.textMuted,
          tabBarStyle: { backgroundColor: c.background, borderTopColor: c.border },
          // Con el tamaño default de RN quedan apretadas; achicar labels e íconos les da aire.
          tabBarLabelStyle: { fontSize: 10, fontWeight: '600' },
          // La onda de Android al tocar es un círculo que se sale del botón: se recorta a un rectángulo redondeado.
          tabBarItemStyle: { paddingHorizontal: 0, borderRadius: 16, overflow: 'hidden' },
          tabBarButton: tabButton(dark),
          headerStyle: { backgroundColor: c.background },
          headerTitleAlign: 'left',
          headerTitle: ({ children }) => <BrandTitle section={children} />,
          sceneStyle: { backgroundColor: c.background },
          tabBarIcon: ({ color, size }) => (
            <Ionicons name={TAB_ICONS[route.name]} size={Math.min(size, 22)} color={color} />
          ),
        })}
      >
        <Tab.Screen name="Biblioteca" component={TagsScreen} options={{ title: 'Biblioteca' }} />
        <Tab.Screen name="Historial" component={LibraryScreen} options={{ title: 'Historial' }} />
        <Tab.Screen name="Explorar" component={CatalogScreen} options={{ tabBarLabel: 'Explorar' }} />
        <Tab.Screen
          name="Configuracion"
          component={SettingsScreen}
          options={{ title: 'Configuración', tabBarLabel: 'Ajustes' }}
        />
      </Tab.Navigator>
      <UpdateNotice />
    </>
  );
}

function RootNavigator() {
  const { token, loading } = useAuth();
  const { colors: c } = useTheme();
  if (loading) return null;

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: c.background },
        headerTintColor: c.text,
        contentStyle: { backgroundColor: c.background },
      }}
    >
      {!token ? (
        <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
      ) : (
        <>
          <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
          <Stack.Screen name="Series" component={SeriesScreen} />
          <Stack.Screen name="Reader" component={ReaderScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Account" component={AccountScreen} options={{ title: 'Cuenta' }} />
          <Stack.Screen name="ReadingSettings" component={ReadingSettingsScreen} options={{ title: 'Lectura' }} />
          <Stack.Screen name="Appearance" component={AppearanceScreen} options={{ title: 'Apariencia' }} />
          <Stack.Screen name="Sources" component={SourcesScreen} options={{ title: 'Fuentes' }} />
          <Stack.Screen name="Downloads" component={DownloadsScreen} options={{ title: 'Descargas' }} />
        </>
      )}
    </Stack.Navigator>
  );
}

function ThemedNavigation() {
  const { navTheme, dark } = useTheme();
  return (
    <NavigationContainer theme={navTheme}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <RootNavigator />
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeProvider>
          <CoverCacheProvider>
            <ThemedNavigation />
          </CoverCacheProvider>
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
