import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { MoreStackParamList } from './types';
import { MoreScreen } from '../screens/MoreScreen';
import { SuppliersScreen } from '../screens/SuppliersScreen';
import { PurchaseOrdersScreen } from '../screens/PurchaseOrdersScreen';
import { StocktakeScreen } from '../screens/StocktakeScreen';
import { VouchersScreen } from '../screens/VouchersScreen';
import { PromotionsScreen } from '../screens/PromotionsScreen';
import { SalesHistoryScreen } from '../screens/SalesHistoryScreen';
import { StaffScreen } from '../screens/StaffScreen';
import { CashManagementScreen } from '../screens/CashManagementScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { BarcodesScreen } from '../screens/BarcodesScreen';
import { EstimatesScreen } from '../screens/EstimatesScreen';
import { AuditLogsScreen } from '../screens/AuditLogsScreen';
import { GstDashboardScreen } from '../screens/GstDashboardScreen';
import { ChartOfAccountsScreen } from '../screens/ChartOfAccountsScreen';
import { TrialBalanceScreen } from '../screens/TrialBalanceScreen';
import { BalanceSheetScreen } from '../screens/BalanceSheetScreen';
import { EndOfDayScreen } from '../screens/EndOfDayScreen';
import { MarketingScreen } from '../screens/MarketingScreen';
import { useThemeMode } from '../theme/ThemeProvider';

const Stack = createNativeStackNavigator<MoreStackParamList>();

export function MoreStackNavigator() {
  const { colors } = useThemeMode();
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.bg,
        },
        headerTitleStyle: {
          color: colors.text,
          fontWeight: '700',
          fontSize: 17,
          letterSpacing: -0.3,
        },
        headerTintColor: colors.primary,
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="MoreMenu" component={MoreScreen} options={{ headerShown: false }} />
      <Stack.Screen name="SalesHistory" component={SalesHistoryScreen} options={{ title: 'Sales History' }} />
      <Stack.Screen name="Suppliers" component={SuppliersScreen} />
      <Stack.Screen name="PurchaseOrders" component={PurchaseOrdersScreen} options={{ title: 'Purchase Orders' }} />
      <Stack.Screen name="Stocktake" component={StocktakeScreen} />
      <Stack.Screen name="Vouchers" component={VouchersScreen} />
      <Stack.Screen name="Promotions" component={PromotionsScreen} />
      <Stack.Screen name="Staff" component={StaffScreen} />
      <Stack.Screen name="CashManagement" component={CashManagementScreen} options={{ title: 'Cash Management' }} />
      <Stack.Screen name="EndOfDay" component={EndOfDayScreen} options={{ title: 'End of Day' }} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="Barcodes" component={BarcodesScreen} options={{ title: 'Barcode Labels' }} />
      <Stack.Screen name="Estimates" component={EstimatesScreen} options={{ title: 'Estimates / Quotes' }} />
      <Stack.Screen name="AuditLogs" component={AuditLogsScreen} options={{ title: 'Audit Logs' }} />
      <Stack.Screen name="GstDashboard" component={GstDashboardScreen} options={{ title: 'GST Dashboard' }} />
      <Stack.Screen name="ChartOfAccounts" component={ChartOfAccountsScreen} options={{ title: 'Chart of Accounts' }} />
      <Stack.Screen name="TrialBalance" component={TrialBalanceScreen} options={{ title: 'Trial Balance' }} />
      <Stack.Screen name="BalanceSheet" component={BalanceSheetScreen} options={{ title: 'Balance Sheet' }} />
      <Stack.Screen name="Marketing" component={MarketingScreen} />
    </Stack.Navigator>
  );
}
