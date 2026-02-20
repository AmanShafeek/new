import React from 'react';
import {
  ScrollView,
  Text,
  View,
  Pressable,
  StyleSheet,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { DrawerContentComponentProps } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeMode } from '../theme/ThemeProvider';

/* ── Types ─────────────────────────────────────────────────── */

type MenuItem = {
  key: keyof AppScreenParamList;
  label: string;
  icon: any;
  badge?: string;
};

type MenuSection = { title: string; items: MenuItem[] };

const MENU_SECTIONS: MenuSection[] = [
  {
    title: 'Core Management',
    items: [
      { key: 'Home', label: 'Dashboard', icon: 'grid' },
      { key: 'Billing', label: 'Point of Sale', icon: 'calculator' },
      { key: 'Products', label: 'Products', icon: 'cube' },
      { key: 'Customers', label: 'Customers', icon: 'people' },
      { key: 'Staff', label: 'Staff & Payroll', icon: 'person-add' },
      { key: 'Suppliers', label: 'Suppliers', icon: 'business' },
    ],
  },
  {
    title: 'Operations',
    items: [
      { key: 'SalesHistory', label: 'Orders & History', icon: 'receipt', badge: 'New' },
      { key: 'PurchaseOrders', label: 'Purchase Orders', icon: 'cart' },
      { key: 'Stocktake', label: 'Stocktake', icon: 'list' },
      { key: 'CashManagement', label: 'Cash Flow', icon: 'wallet' },
      { key: 'Estimates', label: 'Quotes & Estimates', icon: 'document-text' },
      { key: 'Barcodes', label: 'Barcode Manager', icon: 'barcode' },
    ],
  },
  {
    title: 'Analytics & Reports',
    items: [
      { key: 'Reports', label: 'Sales Reports', icon: 'stats-chart' },
      { key: 'GstDashboard', label: 'Tax & GST', icon: 'pie-chart' },
      { key: 'AuditLogs', label: 'Activity Logs', icon: 'shield-checkmark' },
    ],
  },
  {
    title: 'Marketing & CRM',
    items: [
      { key: 'AIAssist', label: 'AI Marketing', icon: 'sparkles' },
      { key: 'Marketing', label: 'Campaigns', icon: 'megaphone' },
      { key: 'Vouchers', label: 'Gift Vouchers', icon: 'gift' },
      { key: 'Promotions', label: 'Offers', icon: 'pricetag' },
    ],
  },
  {
    title: 'Financials',
    items: [
      { key: 'Accounting', label: 'Accounting Hub', icon: 'journal' },
      { key: 'ChartOfAccounts', label: 'Chart of Accounts', icon: 'layers' },
      { key: 'BalanceSheet', label: 'Balance Sheet', icon: 'library' },
      { key: 'TrialBalance', label: 'Trial Balance', icon: 'shapes' },
      { key: 'EndOfDay', label: 'Daily Closure', icon: 'lock-closed' },
      { key: 'TallySync', label: 'Tally Prime Sync', icon: 'sync' },
    ],
  },
  {
    title: 'System',
    items: [
      { key: 'Tasks', label: 'Todo Tasks', icon: 'checkbox' },
      { key: 'Notifications', label: 'Alerts', icon: 'notifications', badge: '5' },
      { key: 'Settings', label: 'App Settings', icon: 'settings' },
    ],
  },
];

/* ── Components ───────────────────────────────────────────── */

const NavItem = ({ item, isActive, onPress, colors }: {
  item: MenuItem;
  isActive: boolean;
  onPress: () => void;
  colors: any;
}) => {
  if (!colors) return null;
  return (
    <View style={styles.navItemWrapper}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.navItem,
          isActive && { backgroundColor: colors.primaryMuted },
          !isActive && pressed && { backgroundColor: colors.surfaceHover },
        ]}
      >
        <View style={styles.iconBox}>
          <Ionicons
            name={(isActive ? item.icon : `${item.icon}-outline`) as any}
            size={22}
            color={isActive ? colors.primary : colors.textMuted}
          />
        </View>

        <Text
          numberOfLines={1}
          style={[
            styles.navLabel,
            { color: isActive ? colors.text : colors.textMuted },
            isActive && { fontFamily: 'Inter_600SemiBold' }
          ]}
        >
          {item.label}
        </Text>

        {item.badge && (
          <View style={[styles.badge, { backgroundColor: colors.primary }]}>
            <Text style={[styles.badgeText, { color: colors.white }]}>{item.badge}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
};

const SidebarHeader = ({ colors, mode }: { colors: any, mode: string }) => {
  if (!colors) return null;
  return (
    <View style={styles.header}>
      <View style={styles.brandContainer}>
        <Image
          source={require('../../assets/images/logo.png')}
          style={[styles.brandIcon, mode === 'light' && { tintColor: colors.primary }]}
          resizeMode="contain"
        />
        <Text style={[styles.brandName, { color: colors.text }]}>PantherPOS</Text>
      </View>
      <Pressable style={[styles.toggleBtn, { backgroundColor: colors.surfaceHover }]}>
        <Ionicons name="chevron-back-outline" size={16} color={colors.textMuted} />
      </Pressable>
    </View>
  );
};

/* ── Sidebar Main Component ───────────────────────────────── */

export function Sidebar(props: DrawerContentComponentProps) {
  const insets = useSafeAreaInsets();
  const theme = useThemeMode();
  const colors = theme?.colors;
  const mode = theme?.mode;
  const activeRoute = props.state?.routes?.[props.state.index]?.name as keyof AppScreenParamList;

  const navigateTo = (screen: keyof AppScreenParamList) => {
    props.navigation.navigate(screen as any);
  };

  if (!colors) return null;

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.bg }]}>
      <SidebarHeader colors={colors} mode={mode} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
      >
        {MENU_SECTIONS.map((section, idx) => (
          <View key={idx}>
            {idx > 0 && <View style={[styles.divider, { backgroundColor: colors.borderLight }]} />}
            <View style={styles.section}>
              <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>{section.title}</Text>
              {section.items.map(item => (
                <NavItem
                  key={item.key}
                  item={item}
                  isActive={activeRoute === item.key}
                  onPress={() => navigateTo(item.key)}
                  colors={colors}
                />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  /* Header Styles */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 18,
    marginBottom: 8,
  },
  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  brandIcon: {
    width: 32,
    height: 32,
  },
  brandName: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    letterSpacing: -0.5,
  },
  toggleBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /* Section Styles */
  section: {
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  sectionHeader: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    paddingHorizontal: 16,
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  divider: {
    height: 1,
    marginVertical: 12,
    marginHorizontal: 16,
  },
  /* Nav Item Styles */
  navItemWrapper: {
    marginBottom: 4,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    height: 48,
  },
  iconBox: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  navLabel: {
    fontSize: 15,
    fontFamily: 'Inter_500Medium',
    flex: 1,
    includeFontPadding: false,
    textAlignVertical: 'center',
    lineHeight: 20,
  },
  /* Badge Styles */
  badge: {
    borderRadius: 6,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    lineHeight: 14,
  },
});
