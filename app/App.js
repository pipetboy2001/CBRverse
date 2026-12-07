import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './src/AuthContext';
import Logo from './src/Logo';
import LoginScreen from './src/screens/LoginScreen';
import CatalogScreen from './src/screens/CatalogScreen';
import SeriesScreen from './src/screens/SeriesScreen';
import ReaderScreen from './src/screens/ReaderScreen';
import LibraryScreen from './src/screens/LibraryScreen';
import TagsScreen from './src/screens/TagsScreen';
import TagDetailScreen from './src/screens/TagDetailScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const queryClient = new QueryClient();

const TAB_ICONS = {
  Explorar: 'compass',
  Biblioteca: 'book',
  Listas: 'bookmark',
};

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: route.name === 'Explorar' ? false : true,
        tabBarActiveTintColor: '#3673f5',
        tabBarInactiveTintColor: '#777',
        tabBarStyle: { backgroundColor: '#111', borderTopColor: '#222' },
        headerStyle: { backgroundColor: '#111' },
        headerTitleStyle: { color: '#fff' },
        tabBarIcon: ({ color, size }) => (
          <Ionicons name={TAB_ICONS[route.name]} size={size} color={color} />
        ),
      })}
    >
      <Tab.Screen name="Explorar" component={CatalogScreen} options={{ tabBarLabel: 'Explorar' }} />
      <Tab.Screen name="Biblioteca" component={LibraryScreen} options={{ title: 'Mi biblioteca' }} />
      <Tab.Screen name="Listas" component={TagsScreen} options={{ title: 'Mis listas' }} />
    </Tab.Navigator>
  );
}

function RootNavigator() {
  const { token, loading } = useAuth();
  if (loading) return null;

  return (
    <Stack.Navigator>
      {!token ? (
        <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
      ) : (
        <>
          <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
          <Stack.Screen name="Series" component={SeriesScreen} />
          <Stack.Screen name="Reader" component={ReaderScreen} options={{ headerShown: false }} />
          <Stack.Screen name="TagDetail" component={TagDetailScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <NavigationContainer theme={DarkTheme}>
          <StatusBar style="light" />
          <RootNavigator />
        </NavigationContainer>
      </AuthProvider>
    </QueryClientProvider>
  );
}
