import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { enableScreens } from 'react-native-screens';
import type { RootStackParamList } from './types';
import { ConnectScreen } from '../screens/ConnectScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { MobileConnectScreen } from '../screens/MobileConnectScreen';
import { AppDrawer } from './AppDrawer';
import { StocktakeCountScreen } from '../screens/StocktakeCountScreen';
import { useThemeMode } from '../theme/ThemeProvider';
import { useEffect, useState } from 'react';
import { getServerIp } from '../storage/serverConfig';
import { CartProvider } from '../store/CartContext';

enableScreens(true);

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const { colors, mode } = useThemeMode();
  const [initialRoute, setInitialRoute] = useState<keyof RootStackParamList | null>(null);

  useEffect(() => {
    getServerIp()
      .then((ip) => setInitialRoute(ip ? 'Login' : 'Connect'))
      .catch(() => setInitialRoute('Connect'));
  }, []);

  if (!initialRoute) return null;

  return (
    <CartProvider>
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{
          headerShown: false,
          animation: 'fade',
        }}
      >
        <Stack.Screen name="Connect" component={ConnectScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="AppDrawer" component={AppDrawer} />
        <Stack.Screen name="MobileConnect" component={MobileConnectScreen} />
        <Stack.Screen name="StocktakeCount" component={StocktakeCountScreen} />
      </Stack.Navigator>
    </CartProvider>
  );
}
