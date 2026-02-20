import { useEffect, useMemo, useState } from 'react';
import { FlatList, Text, View, ScrollView, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { Screen } from '../ui/Screen';
import { Card } from '../ui/Card';
import { pcDbQuery } from '../api/pcClient';
import { getServerIp } from '../storage/serverConfig';
import { useThemeMode } from '../theme/ThemeProvider';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { KPICard } from '../ui/KPICard';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

type VoucherRow = {
  id: number;
  voucher_no: string;
  date: string;
  type: string;
  total_amount: number;
  notes?: string;
};

type Summary = {
  cash: number;
  bank: number;
  receivables: number;
  inventory: number;
  payables: number;
  gstPayable: number;
  netProfit: number;
  income: number;
  expenses: number;
  assets: number;
  liabilities: number;
};

export function AccountingScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [vouchers, setVouchers] = useState<VoucherRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const ip = await getServerIp();
        if (!ip) throw new Error('Not connected to Desktop Hub');

        // Trial balance style snapshot
        const tb = await pcDbQuery<
          { code: string; name: string; type: string; balance: number }[]
        >(
          `SELECT code, name, type, balance
           FROM accounts
           WHERE balance != 0
           ORDER BY type, code`,
        );

        const getBal = (code: string) =>
          tb?.find((a) => a.code === code)?.balance || 0;

        // Profit and loss for current month
        const today = new Date();
        const endDate = today.toISOString().slice(0, 10);
        const start = new Date(today.getFullYear(), today.getMonth(), 1)
          .toISOString()
          .slice(0, 10);

        const incomeRows = await pcDbQuery<
          { name: string; balance: number }[]
        >(
          `SELECT a.name,
                  SUM(CASE WHEN vi.type = 'CREDIT' THEN vi.amount ELSE -vi.amount END) as balance
           FROM voucher_items vi
           JOIN vouchers v ON vi.voucher_id = v.id
           JOIN accounts a ON vi.account_id = a.id
           WHERE a.type = 'INCOME' AND date(v.date) BETWEEN ? AND ?
           GROUP BY a.id`,
          [start, endDate],
        );
        const expenseRows = await pcDbQuery<
          { name: string; balance: number }[]
        >(
          `SELECT a.name,
                  SUM(CASE WHEN vi.type = 'DEBIT' THEN vi.amount ELSE -vi.amount END) as balance
           FROM voucher_items vi
           JOIN vouchers v ON vi.voucher_id = v.id
           JOIN accounts a ON vi.account_id = a.id
           WHERE a.type = 'EXPENSE' AND date(v.date) BETWEEN ? AND ?
           GROUP BY a.id`,
          [start, endDate],
        );

        const totalIncome = (incomeRows || []).reduce(
          (sum, a) => sum + (a.balance || 0),
          0,
        );
        const totalExpenses = (expenseRows || []).reduce(
          (sum, a) => sum + (a.balance || 0),
          0,
        );

        const assets = (tb || []).filter((a) => a.type === 'ASSET');
        const liabilities = (tb || []).filter((a) => a.type === 'LIABILITY');

        const totalAssets = assets.reduce((s, a) => s + a.balance, 0);
        const totalLiab = liabilities.reduce((s, a) => s + a.balance, 0);

        setSummary({
          cash: getBal('1001'),
          bank: getBal('1002'),
          receivables: getBal('1003'),
          inventory: getBal('1004'),
          payables: getBal('2001'),
          gstPayable: getBal('2002'),
          netProfit: totalIncome - totalExpenses,
          income: totalIncome,
          expenses: totalExpenses,
          assets: totalAssets,
          liabilities: totalLiab,
        });

        const vs = await pcDbQuery<VoucherRow[]>(
          `SELECT id, voucher_no, date, type, total_amount, notes
           FROM vouchers
           ORDER BY date DESC, id DESC
           LIMIT 50`,
        );
        setVouchers(vs || []);
      } catch (e: any) {
        setError(e?.message || String(e));
      } finally {
        setLoading(false);
      }
    };
    run();
  }, []);

  const formatCurrency = (n: number) =>
    `₹${Number(n || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;

  const netLabel = useMemo(
    () => (summary && summary.netProfit >= 0 ? 'Net Profit' : 'Net Loss'),
    [summary],
  );

  return (
    <Screen className="bg-slate-50 dark:bg-slate-950">
      {/* ── Background Accent ──────────────── */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 320, backgroundColor: '#0f172a' }}>
        <LinearGradient
          colors={['#0f172a', '#1e293b']}
          style={StyleSheet.absoluteFill}
        />
      </View>

      {/* 1. HEADER */}
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 24, paddingBottom: 24 }}>
        <View className="flex-row items-center gap-3 mb-2">
          <Pressable
            onPress={() => navigation.openDrawer()}
            className="w-10 h-10 rounded-full bg-white/10 items-center justify-center active:bg-white/20"
            hitSlop={10}
          >
            <Ionicons name="menu" size={24} color="white" />
          </Pressable>
          <View>
            <Text className="text-3xl font-black text-white tracking-tight">Accounting</Text>
            <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">Financial Snapshot</Text>
          </View>
        </View>
      </View>

      {/* 2. CONTENT AREA */}
      <ScrollView className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20" contentContainerStyle={{ paddingBottom: 100 }}>
        {loading && (
          <View className="py-20 items-center justify-center">
            <ActivityIndicator size="large" color="#10b981" />
            <Text className="text-slate-400 font-bold text-xs mt-4 uppercase tracking-widest">Loading Ledger...</Text>
          </View>
        )}

        {!!error && (
          <View className="m-6 bg-rose-50 dark:bg-rose-900/10 p-4 rounded-2xl border border-rose-100 dark:border-rose-900/20 flex-row items-center gap-3">
            <Ionicons name="alert-circle" size={20} color="#e11d48" />
            <Text className="text-rose-600 dark:text-rose-400 font-bold flex-1">{error}</Text>
          </View>
        )}

        {summary && !loading && (
          <View className="p-6">
            <Text className="text-slate-900 dark:text-white font-black text-lg mb-4 ml-1">Summary</Text>
            <View className="flex-row gap-4 mb-4">
              <KPICard icon="wallet" value={formatCurrency(summary.cash)} label="Cash Balance" variant="success" className="flex-1" />
              <KPICard icon="business" value={formatCurrency(summary.bank)} label="Bank Balance" className="flex-1" />
            </View>
            <View className="flex-row gap-4 mb-4">
              <KPICard icon="arrow-down" value={formatCurrency(summary.receivables)} label="Receivables" variant="warning" className="flex-1" />
              <KPICard icon="arrow-up" value={formatCurrency(summary.payables)} label="Payables" variant="danger" className="flex-1" />
            </View>
            <View className="flex-row gap-4 mb-8">
              <KPICard icon="cube" value={formatCurrency(summary.inventory)} label="Inventory" variant="default" className="flex-1" />
              <KPICard
                icon={summary.netProfit >= 0 ? "trending-up" : "trending-down"}
                value={formatCurrency(Math.abs(summary.netProfit))}
                label={netLabel}
                variant={summary.netProfit >= 0 ? "success" : "danger"}
                className="flex-1"
              />
            </View>

            <Text className="text-slate-900 dark:text-white font-black text-lg mb-4 ml-1">Recent Vouchers</Text>
            <Card className="p-2 border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
              {vouchers.length === 0 ? (
                <Text className="text-slate-400 font-bold text-center py-10 italic">No vouchers found</Text>
              ) : (
                vouchers.map((item) => (
                  <View key={item.id} className="flex-row items-center p-3 rounded-2xl border border-slate-50 dark:border-slate-800/50 my-1 bg-slate-50/50 dark:bg-slate-800/20">
                    <View className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center mr-3">
                      <Ionicons
                        name={item.type.includes('RECEIPT') ? "add-circle" : "remove-circle"}
                        size={20}
                        color={item.type.includes('RECEIPT') ? "#10b981" : "#f43f5e"}
                      />
                    </View>
                    <View className="flex-1">
                      <Text className="text-slate-900 dark:text-white font-black text-[14px]">{item.voucher_no}</Text>
                      <Text className="text-slate-400 text-[11px] mt-0.5 font-bold uppercase tracking-tight">
                        {item.type} · {new Date(item.date).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric'
                        })}
                      </Text>
                      {!!item.notes && (
                        <Text className="text-slate-500 text-[11px] mt-1 italic" numberOfLines={1}>{item.notes}</Text>
                      )}
                    </View>
                    <View className="items-end">
                      <Text className="text-slate-900 dark:text-white font-black text-[15px]">
                        {formatCurrency(item.total_amount)}
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </Card>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({});

