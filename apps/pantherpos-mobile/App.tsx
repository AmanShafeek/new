import "./src/theme/global.css";
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { RootNavigator } from './src/navigation/RootNavigator';
import { ThemeProvider, useThemeMode } from './src/theme/ThemeProvider';
import { DataProvider } from './src/store/DataContext';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { SidebarProvider } from './src/navigation/SidebarContext';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_900Black,
} from '@expo-google-fonts/inter';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

SplashScreen.preventAutoHideAsync();

function AppInner() {
  const { mode, colors } = useThemeMode();
  const baseTheme = mode === 'light' ? DefaultTheme : DarkTheme;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <NavigationContainer
        theme={{
          ...baseTheme,
          colors: {
            ...baseTheme.colors,
            background: colors.bg,
            card: colors.bg,
            text: colors.text,
            border: colors.border,
            primary: colors.primary,
            notification: colors.primary,
          },
        }}
      >
        <RootNavigator />
      </NavigationContainer>
      <StatusBar style={mode === 'light' ? 'dark' : 'light'} />
    </GestureHandlerRootView>
  );
}


export default function App() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_900Black,
  });

  const onLayoutRootView = async () => {
    if (fontsLoaded) {
      await SplashScreen.hideAsync();
    }
  };

  if (!fontsLoaded) {
    return null;
  }

  return (
    <SafeAreaProvider onLayout={onLayoutRootView}>
      <DataProvider>
        <ThemeProvider>
          <SidebarProvider>
            <AppInner />
          </SidebarProvider>
        </ThemeProvider>
      </DataProvider>
    </SafeAreaProvider>
  );
}
