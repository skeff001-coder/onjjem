import React, { useEffect } from 'react';
import { Alert, AppState, View } from 'react-native';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import BuildingScreen from './screens/BuildingScreen';
import CodeScreen from './screens/CodeScreen';
import DesignScreen from './screens/DesignScreen';
import GameScreen from './screens/GameScreen';
import HallOfFameScreen from './screens/HallOfFameScreen';
import HomeScreen from './screens/HomeScreen';
import ShareScreen from './screens/ShareScreen';
import StoreScreen from './screens/StoreScreen';
import { checkForPurchases, onPacksArrived } from './lib/purchases';
import type { Screens } from './types';
import { C } from './ui/theme';

const Stack = createNativeStackNavigator<Screens>();
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: C.bg } };

export default function App() {
  const [ready, failed] = useFonts({
    QGDisplay: require('./assets/fonts/QGDisplay.ttf'),
    QGText: require('./assets/fonts/QGText.ttf'),
  });
  useEffect(() => {
    const stopListening = onPacksArrived((packs) => {
      Alert.alert('Your purchase has arrived!', `${packs.map((p) => p.label).join(' and ')} added.`);
    });
    checkForPurchases();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkForPurchases();
    });
    return () => {
      stopListening();
      appState.remove();
    };
  }, []);

  // If a font ever fails to load, carry on with the phone's own font rather than a blank screen.
  if (!ready && !failed) return <View style={{ flex: 1, backgroundColor: C.bg }} />;

  return (
    <SafeAreaProvider>
      <NavigationContainer theme={theme}>
        <StatusBar style="light" />
        <Stack.Navigator
          initialRouteName="Home"
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: 'slide_from_right' }}
        >
          <Stack.Screen name="Home" component={HomeScreen} />
          <Stack.Screen name="Design" component={DesignScreen} />
          {/* No swipe-back in the game: dragging near the left edge used to be able to close it. */}
          <Stack.Screen name="Building" component={BuildingScreen} options={{ gestureEnabled: false, animation: 'fade' }} />
          <Stack.Screen name="Game" component={GameScreen} options={{ gestureEnabled: false, animation: 'fade' }} />
          <Stack.Screen name="HallOfFame" component={HallOfFameScreen} />
          <Stack.Screen name="Store" component={StoreScreen} />
          <Stack.Screen name="Share" component={ShareScreen} />
          <Stack.Screen name="Code" component={CodeScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
