import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BillingScreen } from '../screens/BillingScreen';
import { SalesHistoryScreen } from '../screens/SalesHistoryScreen';
import { CustomersScreen } from '../screens/CustomersScreen';
import { ReportsScreen } from '../screens/ReportsScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { useThemeMode } from '../theme/ThemeProvider';
import { Ionicons } from '@expo/vector-icons';

type MainTabsParamList = {
  Products: undefined;
  Orders: undefined;
  Customers: undefined;
  Reports: undefined;
  Settings: undefined;
};

const Tabs = createBottomTabNavigator<MainTabsParamList>();

const TAB_ICONS: Record<keyof MainTabsParamList, any> = {
  Products: 'cube',
  Orders: 'receipt',
  Customers: 'people',
  Reports: 'bar-chart',
  Settings: 'settings',
};

export function AppTabs() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();

  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          height: 60 + insets.bottom,
          paddingBottom: insets.bottom + 4,
          paddingTop: 6,
          elevation: 0,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '700',
          letterSpacing: 0.5,
          marginBottom: 4,
        },
        tabBarIcon: ({ focused, color }) => {
          const icon = TAB_ICONS[route.name as keyof MainTabsParamList] || 'ellipse';
          return (
            <View style={[styles.iconWrap]}>
              <Ionicons name={icon} size={22} color={color} />
              {focused && (
                <View style={{
                  position: 'absolute',
                  top: -10,
                  width: 24,
                  height: 3,
                  borderRadius: 1.5,
                  backgroundColor: colors.primary,
                  elevation: 3
                }} />
              )}
            </View>
          );
        },
      })}
    >
      <Tabs.Screen
        name="Products"
        component={BillingScreen}
        options={{ title: 'Billing' }}
      />
      <Tabs.Screen
        name="Orders"
        component={SalesHistoryScreen}
        options={{ title: 'Orders' }}
      />
      <Tabs.Screen
        name="Customers"
        component={CustomersScreen}
        options={{ title: 'Customers' }}
      />
      <Tabs.Screen
        name="Reports"
        component={ReportsScreen}
        options={{ title: 'Reports' }}
      />
      <Tabs.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ title: 'Settings' }}
      />
    </Tabs.Navigator>
  );
}

const styles = StyleSheet.create({
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    width: 32,
    height: 28,
  },
});