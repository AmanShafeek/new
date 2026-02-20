import { createDrawerNavigator } from '@react-navigation/drawer';
import { useWindowDimensions, View } from 'react-native';
import type { AppScreenParamList } from './types';
import { Sidebar } from '../ui/Sidebar';
import { useThemeMode } from '../theme/ThemeProvider';

/* ── Screen imports ──────────────────────────────────────── */
import { HomeScreen } from '../screens/HomeScreen';
import { BillingScreen } from '../screens/BillingScreen';
import { ProductsScreen } from '../screens/ProductsScreen';
import { CustomersScreen } from '../screens/CustomersScreen';
import { ReportsScreen } from '../screens/ReportsScreen';
import { AccountingScreen } from '../screens/AccountingScreen';
import { TasksScreen } from '../screens/TasksScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { AIAssistScreen } from '../screens/AIAssistScreen';
import { SalesHistoryScreen } from '../screens/SalesHistoryScreen';
import { SuppliersScreen } from '../screens/SuppliersScreen';
import { StocktakeScreen } from '../screens/StocktakeScreen';
import { StaffScreen } from '../screens/StaffScreen';
import { CashManagementScreen } from '../screens/CashManagementScreen';
import { EndOfDayScreen } from '../screens/EndOfDayScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { BarcodesScreen } from '../screens/BarcodesScreen';
import { VouchersScreen } from '../screens/VouchersScreen';
import { PromotionsScreen } from '../screens/PromotionsScreen';
import { EstimatesScreen } from '../screens/EstimatesScreen';
import { AuditLogsScreen } from '../screens/AuditLogsScreen';
import { GstDashboardScreen } from '../screens/GstDashboardScreen';
import { ChartOfAccountsScreen } from '../screens/ChartOfAccountsScreen';
import { TrialBalanceScreen } from '../screens/TrialBalanceScreen';
import { BalanceSheetScreen } from '../screens/BalanceSheetScreen';
import { MarketingScreen } from '../screens/MarketingScreen';
import { TallySyncScreen } from '../screens/TallySyncScreen';
import { PurchaseOrdersScreen } from '../screens/PurchaseOrdersScreen';

const Drawer = createDrawerNavigator<AppScreenParamList>();

const TABLET_BREAKPOINT = 768;

export function AppDrawer() {
  const { width } = useWindowDimensions();
  const { colors } = useThemeMode();
  const isTablet = width >= TABLET_BREAKPOINT;

  return (
    <View className="flex-1 bg-bg">
      <Drawer.Navigator
        drawerContent={Sidebar}
        screenOptions={{
          headerShown: true,
          headerStyle: {
            backgroundColor: colors.bg,
            elevation: 0,
            shadowOpacity: 0,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          },
          headerTitleStyle: {
            color: colors.text,
            fontWeight: '900',
            fontSize: 16,
            letterSpacing: -0.5,
            textTransform: 'uppercase',
          },
          headerTintColor: colors.primary,
          drawerType: isTablet ? 'permanent' : 'front',
          drawerStyle: {
            width: 280,
            backgroundColor: colors.bg,
            borderRightWidth: 1,
            borderRightColor: colors.border,
          },
          overlayColor: 'rgba(0,0,0,0.6)',
        }}
      >
        <Drawer.Screen name="Home" component={HomeScreen} options={{ title: 'Dashboard' }} />
        <Drawer.Screen name="Billing" component={BillingScreen} options={{ headerShown: false }} />
        <Drawer.Screen name="Products" component={ProductsScreen} options={{ headerShown: false }} />
        <Drawer.Screen name="Customers" component={CustomersScreen} options={{ headerShown: false }} />
        <Drawer.Screen name="Reports" component={ReportsScreen} />
        <Drawer.Screen name="Accounting" component={AccountingScreen} />
        <Drawer.Screen name="Tasks" component={TasksScreen} />
        <Drawer.Screen name="Settings" component={SettingsScreen} />
        <Drawer.Screen name="AIAssist" component={AIAssistScreen} options={{ title: 'AI Assist' }} />
        <Drawer.Screen name="SalesHistory" component={SalesHistoryScreen} options={{ title: 'Sales History' }} />
        <Drawer.Screen name="Suppliers" component={SuppliersScreen} options={{ headerShown: false }} />
        <Drawer.Screen name="Stocktake" component={StocktakeScreen} />
        <Drawer.Screen name="Staff" component={StaffScreen} />
        <Drawer.Screen name="CashManagement" component={CashManagementScreen} options={{ title: 'Cash Management' }} />
        <Drawer.Screen name="EndOfDay" component={EndOfDayScreen} options={{ title: 'End of Day' }} />
        <Drawer.Screen name="Notifications" component={NotificationsScreen} />
        <Drawer.Screen name="Barcodes" component={BarcodesScreen} options={{ title: 'Barcode Labels' }} />
        <Drawer.Screen name="Vouchers" component={VouchersScreen} />
        <Drawer.Screen name="Promotions" component={PromotionsScreen} />
        <Drawer.Screen name="Estimates" component={EstimatesScreen} options={{ title: 'Estimates / Quotes' }} />
        <Drawer.Screen name="AuditLogs" component={AuditLogsScreen} options={{ title: 'Audit Logs' }} />
        <Drawer.Screen name="GstDashboard" component={GstDashboardScreen} options={{ title: 'GST Dashboard' }} />
        <Drawer.Screen name="ChartOfAccounts" component={ChartOfAccountsScreen} options={{ title: 'Chart of Accounts' }} />
        <Drawer.Screen name="TrialBalance" component={TrialBalanceScreen} options={{ title: 'Trial Balance' }} />
        <Drawer.Screen name="BalanceSheet" component={BalanceSheetScreen} options={{ title: 'Balance Sheet' }} />
        <Drawer.Screen name="Marketing" component={MarketingScreen} />
        <Drawer.Screen name="TallySync" component={TallySyncScreen} options={{ title: 'Tally Sync' }} />
        <Drawer.Screen name="PurchaseOrders" component={PurchaseOrdersScreen} options={{ title: 'Purchase Orders' }} />
      </Drawer.Navigator>
    </View>
  );
}
