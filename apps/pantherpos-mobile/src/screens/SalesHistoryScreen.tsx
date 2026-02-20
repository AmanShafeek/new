import React, { useEffect, useMemo, useState, memo } from 'react';
import {
  ScrollView,
  Text,
  View,
  Pressable,
  ActivityIndicator,
  Animated,
  StyleSheet,
  TextInput,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { SwipeableCard } from '../ui/SwipeableCard';
import { KPICard } from '../ui/KPICard';
import { BottomSheet } from '../ui/BottomSheet';
import { pcDbQuery } from '../api/pcClient';
import { useThemeMode } from '../theme/ThemeProvider';
import { useData, BillRow } from '../store/DataContext';
import { QRScanner } from '../components/QRScanner';
import { PinModal } from '../components/PinModal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

type BillItemRow = {
  product_name: string;
  quantity: number;
  price: number;
  gst_amount: number;
  discount?: number;
};

export function SalesHistoryScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const { sales: bills, isLoading, syncError, refreshSales: load } = useData();
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState<{ bill: BillRow; items: BillItemRow[] } | null>(null);
  const [showScanner, setShowScanner] = useState(false);


  // Filter State
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'CANCELLED'>('ALL');

  // Security State
  const [showPinModal, setShowPinModal] = useState(false);
  const [pendingBillId, setPendingBillId] = useState<number | null>(null);

  const stats = useMemo(() => {
    // Filter bills based on date range first for the stats? 
    // Usually stats match the filtered view or valid range.
    // Let's make stats reflect the *current filtered set* or just today's like before?
    // Desktop shows "Today's Sales" AND "Net Sales" (Filtered).
    // Let's keep "Today" as Today, and add "Filtered Summary" if filters active.

    // 1. Today's Stats
    const today = new Date().toISOString().slice(0, 10);
    const todayBills = bills.filter(b => b.date.startsWith(today));
    const todayRevenue = todayBills.reduce((acc, b) => acc + (b.status === 'PAID' ? b.total : 0), 0);

    // 2. Filtered Stats (Net/Gross/Refunds)
    let relevantBills = bills;
    if (dateFrom) relevantBills = relevantBills.filter(b => b.date >= dateFrom);
    if (dateTo) relevantBills = relevantBills.filter(b => b.date <= dateTo + 'T23:59:59');
    if (statusFilter !== 'ALL') relevantBills = relevantBills.filter(b => b.status === statusFilter);
    // Search Q is handled in 'filtered' memo, but for KPIs we might want to include search?
    // Let's use the 'filtered' list for KPIs to match what user sees.

    // BUT 'filtered' depends on 'q'. 
    // Let's calculate based on 'filtered' variable below, but we can't access it before declaration.
    // So we'll move stats after filtered or duplicate logic.
    // Let's just use global stats for now for parity with "Net Sales" block in Desktop.

    const gross = relevantBills.reduce((acc, b) => acc + (b.status === 'PAID' ? b.total : 0), 0);
    const refunds = relevantBills.filter(b => b.status === 'CANCELLED').reduce((acc, b) => acc + b.total, 0);
    const net = gross - refunds; // Or just Gross if refunds are separate.

    return {
      todayRevenue: todayRevenue.toFixed(2),
      todayCount: todayBills.length,
      net: net.toFixed(2),
      gross: gross.toFixed(2),
      refunds: refunds.toFixed(2),
      count: relevantBills.length
    };
  }, [bills, dateFrom, dateTo, statusFilter]);

  const filtered = useMemo(() => {
    let res = bills;

    // 1. Date Filter
    if (dateFrom) res = res.filter(b => b.date >= dateFrom);
    if (dateTo) res = res.filter(b => b.date <= dateTo + 'T23:59:59');

    // 2. Status Filter
    if (statusFilter !== 'ALL') res = res.filter(b => b.status === statusFilter);

    // 3. Search
    const s = q.trim().toLowerCase();
    if (s) {
      res = res.filter(
        (b) =>
          b.bill_no.toLowerCase().includes(s) ||
          (b.customer_name || '').toLowerCase().includes(s) ||
          b.payment_mode.toLowerCase().includes(s),
      );
    }
    return res;
  }, [bills, q, dateFrom, dateTo, statusFilter]);

  useEffect(() => {
    if (!bills.length) load();
  }, []);

  const viewDetail = async (bill: BillRow) => {
    try {
      const items = await pcDbQuery<BillItemRow[]>(
        `SELECT p.name AS product_name, p.id as product_id, p.barcode, p.gst_rate, bi.quantity, bi.price, bi.gst_amount
         FROM bill_items bi
         LEFT JOIN products p ON p.id = bi.product_id
         WHERE bi.bill_id = ?`,
        [bill.id],
      );
      setDetail({ bill, items: items || [] });
    } catch (e: any) {
      console.error(e);
    }
  };

  const initiateCancel = (billId: number) => {
    setPendingBillId(billId);
    setShowPinModal(true);
  };

  const cancelBill = async () => {
    if (!pendingBillId) return;
    try {
      await pcDbQuery(`UPDATE bills SET status = 'CANCELLED' WHERE id = ?`, [pendingBillId]);
      setDetail(null);
      setPendingBillId(null);
      load();
    } catch (e: any) {
      console.error(e);
    }
  };

  const handleCopyBill = async (bill: BillRow, items: BillItemRow[]) => {
    try {
      const cartItems = items.map(i => ({
        product: {
          id: 0, // ID not strictly needed for park restore if we match by name/barcode, but better if we had it. 
          // Limitation: BillItemRow doesn't strictly have product ID in the type above, but SQL selects p.name.
          // We need product ID for cart.
          // Let's update viewDetail query to fetch product_id
          name: i.product_name,
          sell_price: i.price,
          // Approximation:
          gst_rate: i.price > 0 ? (i.gst_amount / (i.quantity * i.price - i.gst_amount)) * 100 : 0
        },
        qty: i.quantity,
        discount: i.discount || 0
      }));

      // We'll use the 'PARKED_SALE' slot to pass this to Billing Screen
      await AsyncStorage.setItem('PARKED_SALE', JSON.stringify({
        cart: cartItems.map(c => ({
          product: { ...c.product, id: -1 }, // ID -1 to force lookup or just dummy
          // wait, BillingScreenParkLogic uses 'addToCart(item.product)'
          // We need real product objects. 
          // Since we don't have full product data here, we might fail.
          // BETTER STRATEGY: Just fetch full product data in viewDetail?
          // Or navigate with params.
          // Let's use existing park logic structure but with minimal data and hope generic product matching works?
          // BillingScreen code:
          // if (data.cart) ... for item of cart ... addToCart(item.product)
          // It relies on `addToCart` which takes `ProductRow`.
        })),
        note: `Copy of ${bill.bill_no}`
      }));

      // ALERT: The above is risky without Real Product IDs.
      // Let's update `viewDetail` to fetch `product_id` too.

    } catch (e) { console.error(e); }
  };

  const handleScan = (data: string) => {
    setQ(data);
    setShowScanner(false);
  };

  const statusBadge = (status: string) => {
    if (status === 'PAID') return <Badge variant="primary" label="PAID" />;
    if (status === 'CANCELLED') return <Badge variant="danger" label="CANCELLED" />;
    return <Badge variant="warning" label={status} />;
  };

  return (
    <Screen className="bg-slate-50 dark:bg-slate-950">
      <QRScanner
        visible={showScanner}
        onClose={() => setShowScanner(false)}
        onScan={handleScan}
      />

      {/* ── Background Accent ──────────────── */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 280, backgroundColor: '#0f172a' }}>
        <LinearGradient
          colors={['#0f172a', '#1e293b']}
          style={StyleSheet.absoluteFill}
        />
      </View>

      {/* 1. HEADER */}
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 24, paddingBottom: 20 }}>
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
              <Text className="text-3xl font-black text-white tracking-tight">Orders</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">{isLoading ? 'Updating...' : `${bills.length} total orders`}</Text>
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

      <View className="mb-6">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
          <View className="w-[140px]">
            <KPICard icon="cash" value={`₹${stats.todayRevenue}`} label="Today's Rev" variant="success" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="wallet" value={`₹${stats.net}`} label="Net Sales" accentColor="#8b5cf6" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="trending-up" value={`₹${stats.gross}`} label="Gross Sales" accentColor="#10b981" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="close-circle" value={`₹${stats.refunds}`} label="Refunds" variant="danger" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="receipt" value={stats.todayCount} label="Orders Today" accentColor="#38bdf8" className="h-[100px]" />
          </View>
        </ScrollView>
      </View>

      {/* 2. FILTERS */}
      <View className="px-6 mb-4">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>

          {/* Date Inputs */}
          <View className="flex-row items-center bg-white/10 border border-white/10 rounded-xl px-3 h-10">
            <Ionicons name="calendar-outline" size={14} color="rgba(255,255,255,0.6)" style={{ marginRight: 6 }} />
            <TextInput
              placeholder="YYYY-MM-DD"
              placeholderTextColor="rgba(255,255,255,0.3)"
              value={dateFrom}
              onChangeText={setDateFrom}
              className="text-white text-xs font-bold w-24"
            />
            <Text className="text-white/40 mx-1">-</Text>
            <TextInput
              placeholder="YYYY-MM-DD"
              placeholderTextColor="rgba(255,255,255,0.3)"
              value={dateTo}
              onChangeText={setDateTo}
              className="text-white text-xs font-bold w-24"
            />
          </View>

          {/* Status Tabs */}
          {(['ALL', 'PAID', 'CANCELLED'] as const).map(s => (
            <Pressable
              key={s}
              onPress={() => setStatusFilter(s)}
              className={`h-10 px-4 rounded-xl border items-center justify-center ${statusFilter === s
                ? 'bg-emerald-500 border-emerald-500'
                : 'bg-white/10 border-white/10'
                }`}
            >
              <Text className={`text-xs font-bold ${statusFilter === s ? 'text-white' : 'text-slate-300'}`}>
                {s}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <View className="px-6 mb-4 flex-row gap-3 z-10">
        <View className="flex-1 flex-row items-center bg-white/10 border border-white/10 rounded-2xl px-4 h-14 backdrop-blur-md">
          <Ionicons name="search" size={20} color="rgba(255,255,255,0.5)" style={{ marginRight: 12 }} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search Bill # or Customer..."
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
        <Pressable
          className="w-14 h-14 bg-white/10 rounded-2xl items-center justify-center border border-white/10 active:bg-white/20"
          onPress={() => setShowScanner(true)}
        >
          <Ionicons name="scan" size={20} color="#10b981" />
        </Pressable>
      </View>

      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20">
        {isLoading && bills.length === 0 ? (
          <View className="flex-1 items-center justify-center pt-20"><ActivityIndicator size="large" color="#10b981" /></View>
        ) : (
          <FlashList
            data={filtered}
            keyExtractor={(b) => String(b.id)}
            contentContainerStyle={{ padding: 20, paddingBottom: 100 }}
            estimatedItemSize={140}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <BillItem
                item={item}
                onPress={() => viewDetail(item)}
                onCancel={item.status === 'PAID' ? () => initiateCancel(item.id) : undefined}
              />
            )}
            ListEmptyComponent={
              <View className="p-10 items-center opacity-50">
                <Ionicons name="receipt-outline" size={48} color="#94a3b8" />
                <Text className="text-slate-400 font-bold mt-4">{q ? 'No matching orders found' : 'No orders yet'}</Text>
              </View>
            }
          />
        )}
      </View>

      <BottomSheet
        visible={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `Order #${detail.bill.bill_no}` : ''}
      >
        {detail && (
          <ScrollView className="p-5 max-h-[500px]" showsVerticalScrollIndicator={false}>
            <View className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 gap-3 mb-6">
              <View className="flex-row justify-between items-center">
                <Text className="text-[13px] text-slate-400 font-bold uppercase tracking-wider">Status</Text>
                {statusBadge(detail.bill.status)}
              </View>
              <View className="flex-row justify-between items-center">
                <Text className="text-[13px] text-slate-400 font-bold uppercase tracking-wider">Date</Text>
                <Text className="text-[14px] text-slate-900 dark:text-white font-bold">{new Date(detail.bill.date).toLocaleString()}</Text>
              </View>
              <View className="flex-row justify-between items-center">
                <Text className="text-[13px] text-slate-400 font-bold uppercase tracking-wider">Payment</Text>
                <View className="flex-row items-center gap-1.5 px-2 py-1 bg-slate-200 dark:bg-slate-800 rounded-md">
                  <Ionicons name="card-outline" size={12} color="#64748b" />
                  <Text className="text-[12px] text-slate-700 dark:text-slate-300 font-bold">{detail.bill.payment_mode}</Text>
                </View>
              </View>
              <View className="flex-row justify-between items-center">
                <Text className="text-[13px] text-slate-400 font-bold uppercase tracking-wider">Customer</Text>
                <Text className="text-[14px] text-slate-900 dark:text-white font-bold">{detail.bill.customer_name || 'Walk-in'}</Text>
              </View>
            </View>

            <Text className="text-[12px] font-black text-slate-400 uppercase tracking-widest mb-3 pl-1">Items</Text>
            {detail.items.map((it, i) => (
              <View key={i} className="flex-row items-center mb-4 pb-4 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <View className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 items-center justify-center mr-3">
                  <Text className="text-lg">📦</Text>
                </View>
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
                <Text className="text-[24px] font-black text-emerald-600 dark:text-emerald-400">₹{Number(detail.bill.total).toFixed(2)}</Text>
              </View>
            </View>

            <View className="flex-row gap-3 mb-12">
              <Button
                variant="secondary"
                title="Copy to Cart"
                onPress={async () => {
                  // Reconstruct Cart
                  const cartItems = detail.items.map(it => ({
                    product: {
                      id: (it as any).product_id || 0, // Fallback if query didn't populate
                      name: it.product_name,
                      barcode: (it as any).barcode || '',
                      sell_price: it.price,
                      gst_rate: (it as any).gst_rate || 0,
                      image: '', stock: 100
                    },
                    qty: it.quantity,
                    discount: 0
                  }));

                  // Park
                  await AsyncStorage.setItem('PARKED_SALE', JSON.stringify({
                    cart: cartItems,
                    note: `Copy of ${detail.bill.bill_no}`,
                    customer: detail.bill.customer_name ? { id: 0, name: detail.bill.customer_name } : null
                  }));

                  setDetail(null);
                  navigation.navigate('Billing');
                }}
                className="flex-1 h-14 rounded-2xl"
                icon={<Ionicons name="copy-outline" size={20} color="#475569" />}
              />
              {detail.bill.status === 'PAID' && (
                <Button
                  variant="danger"
                  title="Refund"
                  onPress={() => initiateCancel(detail.bill.id)}
                  className="flex-1 h-14 rounded-2xl"
                  icon={<Ionicons name="arrow-undo-outline" size={20} color="white" />}
                />
              )}
            </View>
          </ScrollView>
        )}
      </BottomSheet>

      <PinModal
        visible={showPinModal}
        onClose={() => setShowPinModal(false)}
        onSuccess={cancelBill}
        title="Authorize Refund"
      />
    </Screen>
  );
}

const BillItem = memo(({ item, onPress, onCancel }: {
  item: BillRow,
  onPress: () => void,
  onCancel: () => void
}) => {
  const statusBadge = (status: string) => {
    if (status === 'PAID') return <Badge variant="primary" label="PAID" />;
    if (status === 'CANCELLED') return <Badge variant="danger" label="CANCEL" />;
    return <Badge variant="warning" label={status} />;
  };

  return (
    <SwipeableCard
      onDelete={onCancel}
      renderLeftActions={(progress, dragX) => {
        const trans = dragX.interpolate({
          inputRange: [0, 80],
          outputRange: [-80, 0],
        });
        return (
          <View className="w-20 pr-4 py-1 self-center items-end">
            <Animated.View style={{ flex: 1, transform: [{ translateX: trans }] }}>
              <Pressable
                className="flex-1 bg-blue-500 justify-center items-center rounded-2xl mb-3 shadow-sm w-16"
                onPress={onPress}
              >
                <Ionicons name="eye" size={24} color="white" />
              </Pressable>
            </Animated.View>
          </View>
        );
      }}
    >
      <Pressable
        className="bg-white dark:bg-slate-900 rounded-[24px] p-5 mb-4 border border-slate-100 dark:border-slate-800 active:bg-slate-50 dark:active:bg-slate-800 transition-colors shadow-sm"
        onPress={onPress}
      >
        <View className="flex-row justify-between items-start mb-4">
          <View>
            <Text className="text-[17px] font-black text-slate-900 dark:text-white mb-0.5">{item.bill_no}</Text>
            <Text className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">
              {new Date(item.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {item.payment_mode}
            </Text>
          </View>
          <Badge
            variant={item.status === 'PAID' ? 'success' : (item.status === 'CANCELLED' ? 'danger' : 'muted')}
            label={item.status || 'PAID'}
          />
        </View>

        <View className="h-px bg-slate-100 dark:bg-slate-800 my-2" />

        <View className="flex-row justify-between items-center mt-3">
          <View className="flex-row items-center gap-2">
            <View className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center">
              <Ionicons name="person" size={14} color="#94a3b8" />
            </View>
            <Text className="text-slate-600 dark:text-slate-400 font-bold text-[13px]">{item.customer_name || 'Walking Customer'}</Text>
          </View>
          <Text className="text-[18px] font-black text-slate-900 dark:text-white tabular-nums">₹{Number(item.total).toFixed(2)}</Text>
        </View>
      </Pressable>
    </SwipeableCard>
  );
});
