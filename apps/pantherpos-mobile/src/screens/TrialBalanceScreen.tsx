import { useEffect, useState, useMemo, memo } from 'react';
import { Text, View, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Screen } from '../ui/Screen';
import { pcDbQuery } from '../api/pcClient';
import { useThemeMode } from '../theme/ThemeProvider';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

type AccountRow = {
  code: string;
  name: string;
  type: string;
  balance: number;
};

export function TrialBalanceScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const [items, setItems] = useState<AccountRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    pcDbQuery<AccountRow[]>(
      `SELECT code, name, type, balance FROM accounts WHERE balance != 0 ORDER BY code ASC`,
    )
      .then((d) => setItems(d || []))
      .catch((e: any) => setError(e?.message || String(e)))
      .finally(() => setLoading(false));
  }, []);

  const { totalDebit, totalCredit } = useMemo(() => {
    let td = 0;
    let tc = 0;
    for (const a of items) {
      const bal = Number(a.balance || 0);
      if (['ASSET', 'EXPENSE'].includes(a.type)) {
        if (bal >= 0) td += bal;
        else tc += Math.abs(bal);
      } else {
        if (bal >= 0) tc += bal;
        else td += Math.abs(bal);
      }
    }
    return { totalDebit: td, totalCredit: tc };
  }, [items]);

  const getDebitCredit = (a: AccountRow) => {
    const bal = Number(a.balance || 0);
    if (['ASSET', 'EXPENSE'].includes(a.type)) {
      return bal >= 0 ? { debit: bal, credit: 0 } : { debit: 0, credit: Math.abs(bal) };
    }
    return bal >= 0 ? { debit: 0, credit: bal } : { debit: Math.abs(bal), credit: 0 };
  };

  const formatCurrency = (n: number) =>
    `₹${Number(n || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;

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
            <Text className="text-3xl font-black text-white tracking-tight">Trial Balance</Text>
            <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">
              {loading ? 'Loading…' : `${items.length} ACTIVE ACCOUNTS`}
            </Text>
          </View>
        </View>
      </View>

      {/* 2. CONTENT AREA */}
      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20">
        <View className="flex-row px-8 py-4 border-b border-slate-100 dark:border-slate-800/50 bg-slate-50/50 dark:bg-slate-900/50">
          <Text className="flex-[2] text-slate-400 font-black text-[10px] tracking-widest uppercase">Account Details</Text>
          <Text className="flex-1 text-right text-slate-400 font-black text-[10px] tracking-widest uppercase">Debit</Text>
          <Text className="flex-1 text-right text-slate-400 font-black text-[10px] tracking-widest uppercase">Credit</Text>
        </View>

        {loading && (
          <View className="py-20 items-center justify-center">
            <ActivityIndicator size="large" color="#10b981" />
            <Text className="text-slate-400 font-bold text-xs mt-4 uppercase tracking-widest">Loading Accounts...</Text>
          </View>
        )}

        {!!error && (
          <View className="m-6 bg-rose-50 dark:bg-rose-900/10 p-4 rounded-2xl border border-rose-100 dark:border-rose-900/20 flex-row items-center gap-3">
            <Ionicons name="alert-circle" size={20} color="#e11d48" />
            <Text className="text-rose-600 dark:text-rose-400 font-bold flex-1">{error}</Text>
          </View>
        )}

        <FlashList
          data={items}
          keyExtractor={(a) => a.code}
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 140 }}
          estimatedItemSize={70}
          getItemType={(item) => item.type}
          renderItem={({ item }) => (
            <AccountItem item={item} />
          )}
          ListFooterComponent={
            <View className="flex-row py-6 mt-2 border-t-2 border-slate-200 dark:border-slate-800">
              <Text className="flex-[2] text-slate-900 dark:text-white font-black text-[15px] uppercase tracking-wider">Total balance</Text>
              <Text className="flex-1 text-right text-emerald-600 dark:text-emerald-400 font-black text-[15px]">{formatCurrency(totalDebit)}</Text>
              <Text className="flex-1 text-right text-rose-600 dark:text-rose-400 font-black text-[15px]">{formatCurrency(totalCredit)}</Text>
            </View>
          }
        />
      </View>
    </Screen>
  );
}

const AccountItem = memo(({ item }: { item: AccountRow }) => {
  const bal = Number(item.balance || 0);
  let debit = 0;
  let credit = 0;

  if (['ASSET', 'EXPENSE'].includes(item.type)) {
    if (bal >= 0) debit = bal;
    else credit = Math.abs(bal);
  } else {
    if (bal >= 0) credit = bal;
    else debit = Math.abs(bal);
  }

  const formatCurrency = (n: number) =>
    `₹${Number(n || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;

  return (
    <View className="flex-row items-center py-4 border-b border-slate-100 dark:border-slate-800/30">
      <View className="flex-[2]">
        <Text className="text-slate-900 dark:text-white font-black text-[13px]">{item.name}</Text>
        <Text className="text-slate-400 text-[10px] font-bold uppercase tracking-tight mt-0.5">{item.code} · {item.type}</Text>
      </View>
      <Text className="flex-1 text-right text-emerald-600 dark:text-emerald-400 font-black text-[13px]">
        {debit > 0 ? formatCurrency(debit) : '—'}
      </Text>
      <Text className="flex-1 text-right text-rose-600 dark:text-rose-400 font-black text-[13px]">
        {credit > 0 ? formatCurrency(credit) : '—'}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({});
