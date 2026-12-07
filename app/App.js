import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import CatalogScreen from './src/screens/CatalogScreen';
import SeriesScreen from './src/screens/SeriesScreen';
import ReaderScreen from './src/screens/ReaderScreen';
import LibraryScreen from './src/screens/LibraryScreen';

const Stack = createNativeStackNavigator();

export default function App() {
  return (
    <NavigationContainer theme={DarkTheme}>
      <StatusBar style="light" />
      <Stack.Navigator>
        <Stack.Screen name="Catalog" component={CatalogScreen} options={{ title: 'Comics' }} />
        <Stack.Screen name="Series" component={SeriesScreen} />
        <Stack.Screen name="Reader" component={ReaderScreen} />
        <Stack.Screen name="Library" component={LibraryScreen} options={{ title: 'Mi biblioteca' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
