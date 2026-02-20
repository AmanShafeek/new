import { ScrollView, Text, View } from 'react-native';
import { Screen } from '../ui/Screen';
import { Button } from '../ui/Button';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import type { MoreStackParamList } from '../navigation/types';
import { useThemeMode } from '../theme/ThemeProvider';

type NavProp = NativeStackNavigationProp<MoreStackParamList, 'MoreMenu'>;

const SECTIONS: { title: string; items: { label: string; screen: keyof MoreStackParamList; desc: string }[] }[] = [
  {
    title: 'Sales & Billing',
    items: [
      { label: 'Sales History', screen: 'SalesHistory', desc: 'View, search & cancel past bills' },
      { label: 'Estimates / Quotes', screen: 'Estimates', desc: 'View estimates, convert to bills' },
    ],
  },
  {
    title: 'Inventory & Purchasing',
    items: [
      { label: 'Suppliers', screen: 'Suppliers', desc: 'Manage suppliers & contacts' },
      { label: 'Purchase Orders', screen: 'PurchaseOrders', desc: 'Create & track purchase orders' },
      { label: 'Stocktake', screen: 'Stocktake', desc: 'Stock counting sessions' },
      { label: 'Barcode Labels', screen: 'Barcodes', desc: 'Generate & print barcode labels' },
    ],
  },
  {
    title: 'Accounting & Finance',
    items: [
      { label: 'Vouchers', screen: 'Vouchers', desc: 'Vouchers & journal entries' },
      { label: 'GST Dashboard', screen: 'GstDashboard', desc: 'GSTR-1/2/3B compliance reports' },
      { label: 'Chart of Accounts', screen: 'ChartOfAccounts', desc: 'General ledger structure' },
      { label: 'Trial Balance', screen: 'TrialBalance', desc: 'Debit/credit balance report' },
      { label: 'Balance Sheet', screen: 'BalanceSheet', desc: 'Assets, liabilities & equity' },
    ],
  },
  {
    title: 'Operations',
    items: [
      { label: 'Staff', screen: 'Staff', desc: 'Users, roles, PINs & salary' },
      { label: 'Cash Management', screen: 'CashManagement', desc: 'Drawer sessions, drops & payouts' },
      { label: 'End of Day', screen: 'EndOfDay', desc: 'X/Z reports & register closing' },
      { label: 'Promotions', screen: 'Promotions', desc: 'Discounts, offers & campaigns' },
      { label: 'Marketing', screen: 'Marketing', desc: 'Insights, catalogue & campaigns' },
    ],
  },
  {
    title: 'System',
    items: [
      { label: 'Notifications', screen: 'Notifications', desc: 'Alerts & system notifications' },
      { label: 'Audit Logs', screen: 'AuditLogs', desc: 'Activity trail & security' },
    ],
  },
];

export function MoreScreen() {
  const nav = useNavigation<NavProp>();
  const { colors } = useThemeMode();

  return (
    <Screen className="bg-bg">
      <ScrollView
        className="flex-1"
        contentContainerClassName="p-5 pb-10 flex-grow"
        showsVerticalScrollIndicator={true}
      >
        <Text className="text-[22px] font-bold text-text-main tracking-tight">More</Text>
        <Text className="text-[13px] text-text-muted mt-1 font-bold">All modules</Text>

        {SECTIONS.map((section) => (
          <View key={section.title}>
            <Text className="text-text-muted font-bold text-[11px] tracking-widest mt-6 mb-3 uppercase">
              {section.title}
            </Text>
            {section.items.map((item) => (
              <View key={item.screen} className="flex-row items-center p-3.5 rounded-xl border border-border bg-surface/50 mb-2">
                <View className="flex-1">
                  <Text className="text-[14px] font-bold text-text-main">{item.label}</Text>
                  <Text className="text-[11px] font-bold text-text-muted mt-1">{item.desc}</Text>
                </View>
                <Button
                  variant="secondary"
                  onPress={() => nav.navigate(item.screen as any)}
                  className="h-8 px-3 py-0"
                >
                  <Text className="text-[11px] font-bold">Open</Text>
                </Button>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
