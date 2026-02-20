import { useEffect, useMemo, useState, memo } from 'react';
import { FlashList } from '@shopify/flash-list';
import {
  ScrollView,
  Text,
  View,
  Pressable,
  ActivityIndicator,
  Linking,
  Animated,
  Alert,
  StyleSheet,
  Modal,
  TextInput,
} from 'react-native';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { Button } from '../ui/Button';
import { KPICard } from '../ui/KPICard';
import { BottomSheet } from '../ui/BottomSheet';
import { pcDbQuery } from '../api/pcClient';
import { Badge } from '../ui/Badge';
import { SwipeableCard } from '../ui/SwipeableCard';
import { useData, CustomerRow } from '../store/DataContext';
import { useThemeMode } from '../theme/ThemeProvider';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

export function CustomersScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const [q, setQ] = useState('');
  const { customers: items, isLoading, syncError, refreshCustomers: load, addCustomer, updateCustomer } = useData();
  const [editing, setEditing] = useState<Partial<CustomerRow> | null>(null);
  const [saving, setSaving] = useState(false);
  const [ledger, setLedger] = useState<{ customer: CustomerRow; entries: any[] } | null>(null);
  const [payAmt, setPayAmt] = useState('');

  const stats = useMemo(() => {
    const totalBalance = items.reduce((acc, c) => acc + (c.balance || 0), 0);
    const withCredit = items.filter(c => (c.balance || 0) > 0).length;
    return {
      total: items.length,
      revenueTotal: totalBalance.toFixed(2),
      debtors: withCredit,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter(
      (c) =>
        c.name.toLowerCase().includes(s) || (c.phone && c.phone.includes(s))
    );
  }, [items, q]);

  useEffect(() => {
    // refresh if empty
    if (!items.length) load();
  }, []);

  const openLedger = async (customer: CustomerRow) => {
    try {
      const entries = await pcDbQuery(
        `SELECT * FROM customer_ledger WHERE customer_id = ? ORDER BY date DESC`,
        [customer.id]
      );
      setLedger({ customer, entries: entries || [] });
    } catch (e) {
      Alert.alert('Error', 'Failed to load ledger');
    }
  };

  const handleSave = async () => {
    if (!editing?.name) return;
    setSaving(true);
    try {
      if (editing.id) {
        await updateCustomer(editing.id, editing);
      } else {
        await addCustomer(editing);
      }
      setEditing(null);
    } catch (e: any) {
      console.error(e); // Use console or maybe show toast
    } finally {
      setSaving(false);
    }
  };

  const recordPayment = async () => {
    if (!ledger || !payAmt) return;
    const amt = parseFloat(payAmt) || 0;
    if (amt <= 0) return;
    try {
      const newBal = Number(ledger.customer.balance || 0) - amt;

      // Update DB
      await pcDbQuery(
        `INSERT INTO customer_ledger (customer_id, type, amount, balance_after, description, date)
         VALUES (?, 'CREDIT', ?, ?, 'Payment received', ?)`,
        [ledger.customer.id, amt, newBal, new Date().toISOString()],
      );
      await pcDbQuery(`UPDATE customers SET balance = ? WHERE id = ?`, [newBal, ledger.customer.id]);

      // Refresh Local State
      await load(); // Refresh list to update balance
      const updatedEntries = await pcDbQuery(
        `SELECT * FROM customer_ledger WHERE customer_id = ? ORDER BY date DESC`,
        [ledger.customer.id]
      );

      setLedger({
        customer: { ...ledger.customer, balance: newBal },
        entries: updatedEntries || []
      });
      setPayAmt('');
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', 'Payment failed');
    }
  };

  return (
    <Screen className="bg-slate-50 dark:bg-slate-950">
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
              <Text className="text-3xl font-black text-white tracking-tight">People</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">{isLoading ? 'Updating...' : `${items.length} customers`}</Text>
            </View>
          </View>
          <Pressable
            className="bg-emerald-500 h-10 px-4 rounded-full flex-row items-center justify-center active:bg-emerald-600 shadow-lg shadow-emerald-500/20 gap-2"
            onPress={() => setEditing({ name: '', phone: '' })}
          >
            <Ionicons name="person-add" size={18} color="white" />
            <Text className="text-white font-bold text-[13px] uppercase tracking-wider">Add</Text>
          </Pressable>
        </View>
      </View>

      <View className="mb-6">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
          <View className="w-[140px]">
            <KPICard icon="people" value={stats.total} label="Total Customers" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="wallet" value={`₹${stats.revenueTotal}`} label="Total Credit" variant="danger" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="alert-circle" value={stats.debtors} label="Pending Debtors" variant="warning" className="h-[100px]" />
          </View>
        </ScrollView>
      </View>

      <View className="px-6 mb-4 z-10">
        <View className="flex-row items-center bg-white/10 border border-white/10 rounded-2xl px-4 h-14 backdrop-blur-md">
          <Ionicons name="search" size={20} color="rgba(255,255,255,0.5)" style={{ marginRight: 12 }} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search by name or phone..."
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

      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20">
        {isLoading && items.length === 0 ? (
          <View className="flex-1 items-center justify-center pt-20"><ActivityIndicator size="large" color="#10b981" /></View>
        ) : (
          <FlashList
            data={filtered}
            keyExtractor={(c) => String(c.id)}
            contentContainerStyle={{ padding: 20, paddingBottom: 100 }}
            // @ts-ignore
            estimatedItemSize={140}
            renderItem={({ item }) => (
              <CustomerItem
                item={item}
                onEdit={() => setEditing(item)}
                onOpenLedger={() => openLedger(item)}
              />
            )}
            ListEmptyComponent={
              <View className="items-center justify-center py-20 opacity-50">
                <Ionicons name="people-outline" size={48} color="#94a3b8" />
                <Text className="text-slate-400 font-bold mt-4">No customers found</Text>
              </View>
            }
          />
        )}
      </View>

      <BottomSheet
        visible={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit Customer' : 'New Customer'}
      >
        <ScrollView className="p-5" showsVerticalScrollIndicator={false}>
          <View className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 mb-6 shadow-sm">
            <TextField
              label="Full Name"
              value={editing?.name ?? ''}
              onChangeText={(t) => setEditing(p => ({ ...p, name: t }))}
              placeholder="e.g. John Doe"
              className="mb-4"
            />
            <TextField
              label="Phone Number"
              value={editing?.phone ?? ''}
              onChangeText={(t) => setEditing(p => ({ ...p, phone: t }))}
              placeholder="10-digit mobile"
              keyboardType="phone-pad"
              className="mb-4"
            />
            <TextField
              label="Email Address"
              value={editing?.email ?? ''}
              onChangeText={(t) => setEditing(p => ({ ...p, email: t }))}
              placeholder="john@example.com"
              keyboardType="email-address"
              className="mb-4"
            />
            <TextField
              label="Address"
              value={editing?.address ?? ''}
              onChangeText={(t) => setEditing(p => ({ ...p, address: t }))}
              placeholder="Full address details"
              multiline
              className="mb-2 h-24"
            />
          </View>

          <View className="flex-row mt-2 gap-3 mb-12">
            <Button
              title={saving ? "Saving..." : "Save Customer"}
              onPress={handleSave}
              loading={saving}
              className="flex-1 h-14 rounded-2xl shadow-lg shadow-emerald-500/30"
              variant="primary"
            />
            {editing?.id && (
              <Button
                variant="secondary"
                title="Call"
                onPress={() => editing.phone && Linking.openURL(`tel:${editing.phone}`)}
                className="w-24 h-14 rounded-2xl"
                icon={<Ionicons name="call-outline" size={20} color="#475569" />}
              />
            )}
          </View>
        </ScrollView>
      </BottomSheet>

      <Modal
        visible={!!ledger}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setLedger(null)}
      >
        <View className="flex-1 bg-slate-50 dark:bg-slate-950">
          {/* Header */}
          <View className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex-row items-center justify-between bg-white dark:bg-slate-900">
            <View>
              <Text className="text-[20px] font-black text-slate-900 dark:text-white">{ledger?.customer.name}</Text>
              <Text className="text-[12px] font-bold text-slate-400 uppercase tracking-wider">Statement of Accounts</Text>
            </View>
            <View className="flex-row gap-2">
              <Pressable
                onPress={async () => {
                  if (!ledger?.entries) return;
                  const html = `
                    <html>
                      <body style="font-family: Helvetica, sans-serif; padding: 40px;">
                        <h1 style="text-align:center; text-transform:uppercase;">Statement of Account</h1>
                        <h2 style="text-align:center; color: #555;">${ledger.customer.name}</h2>
                        <div style="text-align:center; font-size: 12px; margin-bottom: 20px;">${new Date().toLocaleDateString()}</div>
                        <h1 style="text-align:center; font-size: 40px; margin-bottom: 40px;">₹${Number(ledger.customer.balance).toFixed(2)}</h1>
                        
                        <table style="width: 100%; border-collapse: collapse;">
                          <thead>
                            <tr style="background: #f3f4f6; text-align: left;">
                              <th style="padding: 10px; border-bottom: 2px solid #ddd;">Date</th>
                              <th style="padding: 10px; border-bottom: 2px solid #ddd;">Description</th>
                              <th style="padding: 10px; border-bottom: 2px solid #ddd; text-align: right;">Debit</th>
                              <th style="padding: 10px; border-bottom: 2px solid #ddd; text-align: right;">Credit</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${ledger.entries.map((e: any) => `
                              <tr style="border-bottom: 1px solid #eee;">
                                <td style="padding: 10px;">${new Date(e.date).toLocaleDateString()}</td>
                                <td style="padding: 10px;">${e.description || e.type}</td>
                                <td style="padding: 10px; text-align: right; color: #ef4444;">${e.type === 'DEBIT' ? '₹' + e.amount.toFixed(2) : '-'}</td>
                                <td style="padding: 10px; text-align: right; color: #10b981;">${e.type === 'CREDIT' ? '₹' + e.amount.toFixed(2) : '-'}</td>
                              </tr>
                            `).join('')}
                          </tbody>
                        </table>
                      </body>
                    </html>
                  `;
                  try {
                    const { uri } = await import('expo-print').then(m => m.printToFileAsync({ html }));
                    await import('expo-sharing').then(m => m.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' }));
                  } catch (err) {
                    Alert.alert('Error', 'Could not generate PDF');
                  }
                }}
                className="bg-indigo-50 dark:bg-indigo-900/20 w-10 h-10 rounded-full items-center justify-center"
              >
                <Ionicons name="share-social" size={20} color="#6366f1" />
              </Pressable>
              <Pressable onPress={() => setLedger(null)} className="bg-slate-100 dark:bg-slate-800 w-10 h-10 rounded-full items-center justify-center">
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
          </View>

          {/* Balance Summary */}
          <View className="m-5 p-6 bg-slate-900 dark:bg-slate-800 rounded-[32px] items-center shadow-xl shadow-slate-900/20">
            <Text className="text-[12px] font-black text-slate-400 uppercase tracking-widest mb-1">Current Balance</Text>
            <Text className={`text-[40px] font-black ${Number(ledger?.customer.balance) > 0 ? 'text-rose-500' : 'text-emerald-400'}`}>
              ₹{Number(ledger?.customer.balance).toFixed(2)}
            </Text>
            <Text className="text-slate-500 font-bold text-xs mt-1">
              {Number(ledger?.customer.balance) > 0 ? 'Amount You Will Receive' : 'No Dues'}
            </Text>

            <View className="flex-row gap-3 w-full mt-6">
              <Button
                variant="primary"
                title="Accept Payment"
                onPress={() => {
                  // Scroll to bottom or open payment sheet
                  // For now, simpler to just show the input below
                }}
                className="flex-1 rounded-xl"
              />
            </View>
          </View>

          {/* New Payment Input (Inline) */}
          <View className="px-5 mb-6">
            <View className="flex-row gap-3">
              <View className="flex-1">
                <TextField
                  value={payAmt}
                  onChangeText={setPayAmt}
                  placeholder="Amount"
                  keyboardType="numeric"
                  className="h-12 text-center font-bold"
                />
              </View>
              <Pressable
                onPress={recordPayment}
                disabled={!payAmt}
                className={`h-12 px-6 rounded-2xl items-center justify-center ${!payAmt ? 'bg-slate-200 dark:bg-slate-800' : 'bg-emerald-500'}`}
              >
                <Text className={`font-bold ${!payAmt ? 'text-slate-400' : 'text-white'}`}>Record</Text>
              </Pressable>
            </View>
          </View>

          {/* History List */}
          <View className="flex-1 bg-white dark:bg-slate-900 rounded-t-[32px] overflow-hidden border-t border-slate-100 dark:border-slate-800">
            <View className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900">
              <Text className="text-[12px] font-black text-slate-400 uppercase tracking-widest">Transaction History</Text>
            </View>
            {ledger?.entries && (
              <FlashList
                data={ledger.entries}
                estimatedItemSize={60}
                contentContainerStyle={{ padding: 20 }}
                renderItem={({ item }: any) => (
                  <View className="flex-row items-center justify-between py-3 border-b border-slate-50 dark:border-slate-800">
                    <View className="flex-1">
                      <Text className="text-sm font-bold text-slate-900 dark:text-white">{item.description || (item.type === 'CREDIT' ? 'Payment Received' : 'Sale')}</Text>
                      <Text className="text-xs text-slate-400 font-medium">{new Date(item.date).toLocaleDateString()} • {new Date(item.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                    </View>
                    <View className="items-end">
                      <Text className={`text-sm font-black ${item.type === 'DEBIT' ? 'text-rose-500' : 'text-emerald-500'}`}>
                        {item.type === 'DEBIT' ? '+' : '-'} ₹{Number(item.amount).toFixed(2)}
                      </Text>
                      <Text className="text-[10px] text-slate-400">Bal: ₹{Number(item.balance_after).toFixed(2)}</Text>
                    </View>
                  </View>
                )}
                ListEmptyComponent={
                  <View className="items-center justify-center py-10 opacity-50">
                    <Text className="text-slate-400 font-bold">No transactions found</Text>
                  </View>
                }
              />
            )}
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
const CustomerItem = memo(({ item, onEdit, onOpenLedger }: {
  item: CustomerRow,
  onEdit: () => void,
  onOpenLedger: () => void
}) => (
  <SwipeableCard
    onEdit={onEdit}
    renderLeftActions={(progress, dragX) => {
      const trans = dragX.interpolate({
        inputRange: [0, 80],
        outputRange: [-80, 0],
      });
      return (
        <View className="w-20 flex-row pl-4 py-1">
          <Animated.View style={{ flex: 1, transform: [{ translateX: trans }] }}>
            <Pressable
              className="flex-1 bg-blue-500 justify-center items-center rounded-2xl mb-3 shadow-sm"
              onPress={() => item.phone && Linking.openURL(`tel:${item.phone}`)}
            >
              <Ionicons name="call" size={24} color="white" />
            </Pressable>
          </Animated.View>
        </View>
      );
    }}
  >
    <View className="mb-3 rounded-[24px] bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden">
      <Pressable
        className="p-5 active:bg-slate-50 dark:active:bg-slate-800 transition-colors"
        onPress={onEdit}
      >
        <View className="flex-row items-center">
          <View className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 items-center justify-center border border-slate-200 dark:border-slate-700">
            <Text className="text-[20px] font-black text-slate-700 dark:text-slate-300">{item.name[0]?.toUpperCase()}</Text>
          </View>
          <View className="flex-1 ml-4 justify-center">
            <Text className="text-[16px] font-bold text-slate-900 dark:text-white leading-tight">{item.name}</Text>
            <Text className="text-[13px] text-slate-400 font-bold mt-0.5">{item.phone || 'No phone'}</Text>
          </View>
          {(item.balance || 0) > 0 && <Badge label="CREDIT" variant="danger" />}
        </View>

        <View className="h-px bg-slate-100 dark:bg-slate-800 my-4" />

        <div className="flex-row justify-between items-center px-1">
          <div className="flex-1">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">Balance</p>
            <p className={`text-[18px] font-black tabular-nums ${(item.balance || 0) > 0 ? 'text-rose-500' : 'text-slate-900 dark:text-white'}`}>₹{Number(item.balance).toFixed(2)}</p>
          </div>
          <div className="items-center mr-4">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">Points</p>
            <div className="bg-emerald-50 dark:bg-emerald-900/20 px-2 py-0.5 rounded-md">
              <p className="text-[14px] font-black text-emerald-600 dark:text-emerald-400">{item.points || 0}</p>
            </div>
          </div>
          <div className="items-end">
            <Button variant="secondary" title="Ledger" onPress={onOpenLedger} className="h-10 px-5 rounded-xl border border-slate-200 dark:border-slate-700" textClassName="text-[12px] font-bold" />
          </div>
        </div>
      </Pressable>
    </View>
  </SwipeableCard>
));
