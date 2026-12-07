import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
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
const queryClient = new QueryClient();

function RootNavigator() {
  const { token, loading } = useAuth();
  if (loading) return null;

  return (
    <Stack.Navigator>
      {!token ? (
        <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
      ) : (
        <>
          <Stack.Screen
            name="Catalog"
            component={CatalogScreen}
            options={{ headerTitle: () => <Logo size={28} /> }}
          />
          <Stack.Screen name="Series" component={SeriesScreen} />
          <Stack.Screen name="Reader" component={ReaderScreen} />
          <Stack.Screen name="Library" component={LibraryScreen} options={{ title: 'Mi biblioteca' }} />
          <Stack.Screen name="Tags" component={TagsScreen} options={{ title: 'Mis listas' }} />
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
