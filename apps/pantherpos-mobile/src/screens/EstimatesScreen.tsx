import { useEffect, useMemo, useState } from 'react';
import { FlatList, ScrollView, Text, View, Pressable, ActivityIndicator, StyleSheet, TextInput } from 'react-native';
import { Screen } from '../ui/Screen';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { SwipeableCard } from '../ui/SwipeableCard';
import { BottomSheet } from '../ui/BottomSheet';
import { KPICard } from '../ui/KPICard';
import { pcDbQuery } from '../api/pcClient';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

type EstimateRow = {
  id: number;
  estimate_no: string;
  customer_name?: string;
  customer_id?: number;
  total_amount: number;
  status: string;
  date: string;
  valid_until?: string;
  notes?: string;
};

type EstimateItemRow = {
  product_name: string;
  quantity: number;
  price: number;
  total_amount: number;
};

export function EstimatesScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<EstimateRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ est: EstimateRow; items: EstimateItemRow[] } | null>(null);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter(
      (e) =>
        e.estimate_no.toLowerCase().includes(s) ||
        (e.customer_name || '').toLowerCase().includes(s),
    );
  }, [items, q]);

  const stats = useMemo(() => {
    const totalEstimates = items.length;
    const pending = items.filter(i => i.status === 'ACTIVE').length;
    const accepted = items.filter(i => i.status === 'CONVERTED').length;
    const acceptedRate = totalEstimates > 0 ? Math.round((accepted / totalEstimates) * 100) : 0;
    const thisMonthValue = items
      .filter(i => {
        const date = new Date(i.date);
        const now = new Date();
        return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
      })
      .reduce((acc, i) => acc + (i.total_amount || 0), 0);
    return { totalEstimates, pending, acceptedRate, thisMonthValue };
  }, [items]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await pcDbQuery<EstimateRow[]>(
        `SELECT e.id, e.estimate_no, c.name AS customer_name, e.customer_id,
                e.total_amount, e.status, e.date, e.valid_until, e.notes
         FROM estimates e
         LEFT JOIN customers c ON c.id = e.customer_id
         ORDER BY e.date DESC
         LIMIT 200`,
      );
      setItems(data || []);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const viewDetail = async (est: EstimateRow) => {
    try {
      const eitems = await pcDbQuery<EstimateItemRow[]>(
        `SELECT ei.product_name, ei.quantity, ei.price, ei.total_amount
         FROM estimate_items ei WHERE ei.estimate_id = ?`,
        [est.id],
      );
      setDetail({ est, items: eitems || [] });
    } catch (e: any) {
      setError(e?.message || String(e));
    }
  };

  const convertToBill = async () => {
    if (!detail) return;
    setMsg(null);
    setError(null);
    try {
      const est = detail.est;
      const billNo = `MOB-EST-${Date.now().toString().slice(-8)}`;
      const date = new Date().toISOString();

      await pcDbQuery(
        `INSERT INTO bills (bill_no, date, subtotal, total, payment_mode, status, customer_id)
         VALUES (?, ?, ?, ?, 'CASH', 'PAID', ?)`,
        [billNo, date, est.total_amount, est.total_amount, est.customer_id || null],
      );

      const billRows = await pcDbQuery<{ id: number }[]>(
        'SELECT id FROM bills WHERE bill_no = ? LIMIT 1',
        [billNo],
      );
      const billId = billRows?.[0]?.id;

      if (billId) {
        for (const item of detail.items) {
          await pcDbQuery(
            `INSERT INTO bill_items (bill_id, product_id, quantity, price, taxable_value, gst_rate, gst_amount)
             VALUES (?, 0, ?, ?, ?, 0, 0)`,
            [billId, item.quantity, item.price, item.total_amount],
          );
        }
        await pcDbQuery(
          'INSERT INTO bill_tenders (bill_id, mode, amount) VALUES (?, ?, ?)',
          [billId, 'CASH', est.total_amount],
        );
      }

      await pcDbQuery(`UPDATE estimates SET status = 'CONVERTED' WHERE id = ?`, [est.id]);
      setMsg(`Converted to Bill ${billNo}!`);
      setDetail(null);
      load();
    } catch (e: any) {
      setError(e?.message || String(e));
    }
  };

  const statusBadge = (status: string) => {
    if (status === 'CONVERTED') return <Badge variant="success" label="CONVERTED" />;
    if (status === 'EXPIRED') return <Badge variant="danger" label="EXPIRED" />;
    if (status === 'REJECTED') return <Badge variant="danger" label="REJECTED" />;
    return <Badge variant="warning" label="ACTIVE" />;
  };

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
      <View style={{ paddingTop: 16, paddingHorizontal: 24, paddingBottom: 24 }}>
        <View className="flex-row items-center justify-between mb-2">
          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={() => navigation.openDrawer()}
              className="w-10 h-10 rounded-full bg-white/10 items-center justify-center active:bg-white/20"
              hitSlop={10}
            >
              <Ionicons name="menu" size={24} color="white" />
            </Pressable>
            <View>
              <Text className="text-3xl font-black text-white tracking-tight">Estimates</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">{loading ? 'Updating...' : `${items.length} quotes`}</Text>
            </View>
          </View>
          <Pressable
            className="w-10 h-10 rounded-full bg-white/10 items-center justify-center border border-white/10 active:bg-white/20"
            onPress={load}
          >
            <Ionicons name="refresh" size={20} color="white" />
          </Pressable>
        </View>
      </View>

      {/* 2. KPI CARDS */}
      <View className="mb-5">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
          <View className="w-[140px]">
            <KPICard icon="document-text" value={stats.totalEstimates} label="Total Estimates" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="time" value={stats.pending} label="Pending" variant="warning" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="checkmark-circle" value={`${stats.acceptedRate}%`} label="Accepted Rate" variant="success" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="cash" value={`₹${stats.thisMonthValue.toFixed(0)}`} label="This Month" className="h-[100px]" />
          </View>
        </ScrollView>
      </View>

      {/* 3. SEARCH BAR */}
      <View className="px-6 mb-5 z-10">
        <View className="flex-row items-center bg-white/10 border border-white/10 rounded-2xl px-4 h-14 backdrop-blur-md">
          <Ionicons name="search" size={20} color="rgba(255,255,255,0.5)" style={{ marginRight: 12 }} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search estimate# or customer..."
            placeholderTextColor="rgba(255,255,255,0.4)"
            autoCapitalize="none"
            className="flex-1 text-white text-[16px] font-bold h-full"
            style={{ textAlignVertical: 'center', includeFontPadding: false }}
          />
          {q.length > 0 && (
            <Pressable onPress={() => setQ('')} hitSlop={10}>
              <Ionicons name="close-circle" size={20} color="rgba(255,255,255,0.5)" />
            </Pressable>
          )}
        </View>
      </View>

      {/* 4. LIST */}
      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20">
        {loading && items.length === 0 ? (
          <View className="flex-1 items-center justify-center pt-20"><ActivityIndicator size="large" color="#10b981" /></View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(e) => String(e.id)}
            contentContainerStyle={{ padding: 20, paddingBottom: 100 }}
            renderItem={({ item }) => (
              <SwipeableCard onEdit={() => viewDetail(item)} onDelete={() => { }}>
                <Pressable
                  className="bg-white dark:bg-slate-900 rounded-[24px] p-5 mb-3 border border-slate-100 dark:border-slate-800 shadow-sm active:bg-slate-50 dark:active:bg-slate-800 transition-colors"
                  onPress={() => viewDetail(item)}
                >
                  <View className="flex-row justify-between items-start mb-4">
                    <View>
                      <Text className="text-[16px] font-black text-slate-900 dark:text-white mb-1">{item.estimate_no}</Text>
                      <Text className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                        {item.customer_name || 'Walk-in'}
                      </Text>
                    </View>
                    {statusBadge(item.status)}
                  </View>

                  <View className="h-px bg-slate-100 dark:bg-slate-800 my-2" />

                  <View className="flex-row justify-between items-center">
                    <View>
                      <Text className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">Total</Text>
                      <Text className="text-[18px] font-black text-emerald-600 dark:text-emerald-400 tabular-nums">₹{Number(item.total_amount || 0).toFixed(2)}</Text>
                    </View>
                    <View className="items-end">
                      <Text className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">Date</Text>
                      <Text className="text-[12px] font-bold text-slate-600 dark:text-slate-400">
                        {new Date(item.date).toLocaleDateString()}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              </SwipeableCard>
            )}
            ListEmptyComponent={
              <View className="items-center justify-center py-20 opacity-50">
                <Ionicons name="document-outline" size={48} color="#94a3b8" />
                <Text className="text-slate-400 font-bold mt-4">No estimates found</Text>
              </View>
            }
          />
        )}
      </View>

      <BottomSheet
        visible={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? detail.est.estimate_no : ''}
      >
        {detail && (
          <ScrollView className="p-5 max-h-[500px]" showsVerticalScrollIndicator={false}>
            <View className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 gap-3 mb-6">
              <View className="flex-row justify-between items-center">
                <Text className="text-[13px] text-slate-400 font-bold uppercase tracking-wider">Status</Text>
                {statusBadge(detail.est.status)}
              </View>
              <View className="flex-row justify-between items-center">
                <Text className="text-[13px] text-slate-400 font-bold uppercase tracking-wider">Date</Text>
                <Text className="text-[14px] text-slate-900 dark:text-white font-bold">{new Date(detail.est.date).toLocaleString()}</Text>
              </View>
              {detail.est.customer_name && (
                <View className="flex-row justify-between items-center">
                  <Text className="text-[13px] text-slate-400 font-bold uppercase tracking-wider">Customer</Text>
                  <Text className="text-[14px] text-slate-900 dark:text-white font-bold">{detail.est.customer_name}</Text>
                </View>
              )}
            </View>

            <Text className="text-[12px] font-black text-slate-400 uppercase tracking-widest mb-3 pl-1">Items</Text>
            {detail.items.map((it, i) => (
              <View key={i} className="flex-row items-center mb-4 pb-4 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <View className="flex-1">
                  <Text className="text-[14px] font-bold text-slate-900 dark:text-white" numberOfLines={1}>{it.product_name}</Text>
                  <Text className="text-[11px] text-slate-400 font-bold mt-0.5">{it.quantity} × ₹{it.price}</Text>
                </View>
                <Text className="text-[15px] font-black text-slate-900 dark:text-white">₹{(it.quantity * it.price).toFixed(2)}</Text>
              </View>
            ))}

            <View className="mt-2 bg-emerald-50/50 dark:bg-emerald-900/10 p-5 rounded-3xl border border-emerald-100 dark:border-emerald-900/30 mb-8">
              <View className="flex-row justify-between items-center">
                <Text className="text-[15px] font-bold text-emerald-900 dark:text-emerald-100">Grand Total</Text>
                <Text className="text-[24px] font-black text-emerald-600 dark:text-emerald-400">₹{Number(detail.est.total_amount).toFixed(2)}</Text>
              </View>
            </View>

            <View className="flex-row gap-3 mb-12">
              <Button variant="secondary" onPress={() => setDetail(null)} className="flex-1 h-14 rounded-2xl">Close</Button>
              {detail.est.status === 'ACTIVE' && (
                <Button onPress={convertToBill} className="flex-1 h-14 rounded-2xl">Convert to Bill</Button>
              )}
            </View>
          </ScrollView>
        )}
      </BottomSheet>
    </Screen>
  );
}
