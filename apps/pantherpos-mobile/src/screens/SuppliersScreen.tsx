import { useEffect, useMemo, useState, memo } from 'react';
import { ScrollView, Text, View, Alert, TouchableOpacity, Linking, ActivityIndicator, Animated, TextInput, StyleSheet, Pressable } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { Button } from '../ui/Button';
import { BottomSheet } from '../ui/BottomSheet';
import { pcDbQuery } from '../api/pcClient';
import { Badge } from '../ui/Badge';
import { SwipeableCard } from '../ui/SwipeableCard';
import { useData, SupplierRow } from '../store/DataContext';
import { useThemeMode } from '../theme/ThemeProvider';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { KPICard } from '../ui/KPICard';

import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

export function SuppliersScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const [q, setQ] = useState('');
  const { suppliers: items, isLoading, syncError, refreshSuppliers: load, addSupplier, updateSupplier, deleteSupplier } = useData();
  const [editing, setEditing] = useState<Partial<SupplierRow> | null>(null);
  const [saving, setSaving] = useState(false);
  const [ledger, setLedger] = useState<{ supplier: SupplierRow; entries: any[] } | null>(null);
  const [payAmt, setPayAmt] = useState('');
  const [loading, setLoading] = useState(false);

  const stats = useMemo(() => {
    const totalPayable = items.reduce((acc, s) => acc + (s.balance || 0), 0);
    const creditors = items.filter(s => (s.balance || 0) > 0).length;
    // Find top creditor
    const top = [...items].sort((a, b) => (b.balance || 0) - (a.balance || 0))[0];

    return {
      total: items.length,
      payableTotal: totalPayable.toFixed(2),
      creditors,
      topCreditor: top ? top.name : 'None'
    };
  }, [items]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter(
      (r) =>
        r.name.toLowerCase().includes(s) ||
        (r.phone || '').includes(s) ||
        (r.gstin || '').toLowerCase().includes(s),
    );
  }, [items, q]);

  useEffect(() => {
    if (items.length === 0) load();
  }, []);

  const startNew = () => setEditing({ id: 0, name: '', phone: '', email: '', address: '', gstin: '', contact_person: '' });
  const startEdit = (s: SupplierRow) => setEditing({ ...s });
  const resetEdit = () => setEditing(null);

  const handleSave = async () => {
    if (!editing || !editing.name) return;
    setSaving(true);
    try {
      if (!editing.id) {
        await addSupplier(editing);
      } else {
        await updateSupplier(editing.id, editing);
      }
      resetEdit();
    } catch (e: any) {
      Alert.alert('Error', e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (itemOverride?: SupplierRow) => {
    const targetId = itemOverride?.id || editing?.id;
    if (!targetId) return;

    Alert.alert('Delete Supplier', 'Are you sure?', [
      { text: 'Cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          setSaving(true);
          try {
            await deleteSupplier(targetId);
            if (editing?.id === targetId) resetEdit();
          } catch (e: any) {
            Alert.alert('Error', e?.message || String(e));
          } finally {
            setSaving(false);
          }
        }
      }
    ]);
  };

  const openLedger = async (s: SupplierRow) => {
    setLoading(true);
    try {
      const entries = await pcDbQuery(
        `SELECT * FROM supplier_ledger WHERE supplier_id = ? ORDER BY date DESC`,
        [s.id]
      );
      setLedger({ supplier: s, entries: entries || [] });
    } catch (e) {
      Alert.alert('Error', 'Failed to load ledger');
    } finally {
      setLoading(false);
    }
  };

  const recordPayment = async () => {
    if (!ledger || !payAmt) return;
    const amt = parseFloat(payAmt);
    if (isNaN(amt) || amt <= 0) {
      Alert.alert('Error', 'Invalid amount');
      return;
    }

    setSaving(true);
    try {
      const newBal = Number(ledger.supplier.balance || 0) - amt;
      await pcDbQuery(
        `INSERT INTO supplier_ledger (supplier_id, type, amount, balance_after, description, date)
         VALUES (?, 'DEBIT', ?, ?, 'Payment Made', ?)`,
        [ledger.supplier.id, amt, newBal, new Date().toISOString()],
      );
      await pcDbQuery(`UPDATE suppliers SET balance = ? WHERE id = ?`, [newBal, ledger.supplier.id]);

      // Refresh
      const updatedEntries = await pcDbQuery(
        `SELECT * FROM supplier_ledger WHERE supplier_id = ? ORDER BY date DESC`,
        [ledger.supplier.id]
      );
      setLedger({ ...ledger, supplier: { ...ledger.supplier, balance: newBal }, entries: updatedEntries || [] });
      setPayAmt('');
      load(); // Refresh main list
      Alert.alert('Success', 'Payment recorded');
    } catch (e: any) {
      Alert.alert('Error', 'Failed to record payment');
    } finally {
      setSaving(false);
    }
  };

  const generateStatement = async () => {
    if (!ledger) return;
    try {
      const html = `
        <html>
          <body style="font-family: Helvetica, sans-serif; padding: 40px;">
            <h1 style="text-align:center; text-transform:uppercase; color: #333;">Statement of Account</h1>
            <div style="text-align:center; margin-bottom: 30px; color: #666;">
              ${ledger.supplier.name}<br/>
              ${new Date().toLocaleDateString()}
            </div>
            
            <div style="background: #f8fafc; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
              <strong>Current Payable Balance: </strong> 
              <span style="font-size: 18px; color: #e11d48; font-weight: bold;">₹${Number(ledger.supplier.balance || 0).toFixed(2)}</span>
            </div>

            <table style="width: 100%; border-collapse: collapse;">
              <thead>
                <tr style="background: #f1f5f9; text-align: left;">
                  <th style="padding: 10px; border-bottom: 2px solid #ddd;">Date</th>
                  <th style="padding: 10px; border-bottom: 2px solid #ddd;">Description</th>
                  <th style="padding: 10px; border-bottom: 2px solid #ddd; text-align: right;">Debit (Paid)</th>
                  <th style="padding: 10px; border-bottom: 2px solid #ddd; text-align: right;">Credit (Purchased)</th>
                </tr>
              </thead>
              <tbody>
                ${ledger.entries.map((e: any) => `
                  <tr style="border-bottom: 1px solid #eee;">
                    <td style="padding: 10px;">${new Date(e.date).toLocaleDateString()}</td>
                    <td style="padding: 10px;">${e.description || e.type}</td>
                    <td style="padding: 10px; text-align: right; color: #10b981;">${e.type === 'DEBIT' ? '₹' + e.amount.toFixed(2) : '-'}</td>
                    <td style="padding: 10px; text-align: right; color: #e11d48;">${e.type === 'CREDIT' ? '₹' + e.amount.toFixed(2) : '-'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </body>
        </html>
      `;
      const { uri } = await import('expo-print').then(m => m.printToFileAsync({ html }));
      await import('expo-sharing').then(m => m.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' }));
    } catch (err) {
      Alert.alert('Error', 'Could not generate PDF');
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
              <Text className="text-3xl font-black text-white tracking-tight">Suppliers</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">{isLoading ? 'Updating...' : `${items.length} partners`}</Text>
            </View>
          </View>
          <Pressable
            className="bg-emerald-500 h-10 px-4 rounded-full flex-row items-center justify-center active:bg-emerald-600 shadow-lg shadow-emerald-500/20 gap-2"
            onPress={startNew}
          >
            <Ionicons name="add" size={20} color="white" />
            <Text className="text-white font-bold text-[13px] uppercase tracking-wider">Add</Text>
          </Pressable>
        </View>
      </View>

      <View className="mb-6">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
          <View className="w-[140px]">
            <KPICard icon="people" value={stats.total} label="Total Suppliers" className="h-[100px]" />
          </View>
          <View className="w-[150px]">
            <KPICard icon="wallet" value={`₹${stats.payableTotal}`} label="Total Payable" variant="danger" className="h-[100px]" />
          </View>
          <View className="w-[160px]">
            <KPICard icon="business" value={stats.topCreditor} label="Top Creditor" variant="warning" className="h-[100px]" />
          </View>
        </ScrollView>
      </View>

      <View className="px-6 mb-4 z-10">
        <View className="flex-row items-center bg-white/10 border border-white/10 rounded-2xl px-4 h-14 backdrop-blur-md">
          <Ionicons name="search" size={20} color="rgba(255,255,255,0.5)" style={{ marginRight: 12 }} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search suppliers..."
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
        {!!syncError && <Text className="text-rose-500 font-bold mt-2 text-xs text-center">{syncError}</Text>}
      </View>

      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20">
        {isLoading && items.length === 0 ? (
          <View className="flex-1 items-center justify-center py-20">
            <ActivityIndicator size="large" color="#10b981" />
          </View>
        ) : (
          <FlashList
            data={filtered}
            keyExtractor={(r) => String(r.id)}
            contentContainerStyle={{ padding: 20, paddingBottom: 100 }}
            // @ts-ignore
            estimatedItemSize={140}
            renderItem={({ item }) => (
              <SupplierItem
                item={item}
                onEdit={() => startEdit(item)}
                onDelete={() => handleDelete(item)}
                onOpenLedger={() => setLedger({ supplier: item, entries: [] })}
              />
            )}
            ListEmptyComponent={
              <View className="items-center justify-center py-20 opacity-50">
                <Ionicons name="business-outline" size={48} color="#94a3b8" />
                <Text className="text-slate-400 font-bold mt-4">No suppliers found</Text>
              </View>
            }
          />
        )}
      </View>

      <BottomSheet
        visible={!!editing}
        onClose={resetEdit}
        title={editing?.id ? 'Edit Supplier' : 'New Supplier'}
      >
        {editing && (
          <ScrollView className="p-5 pb-10" showsVerticalScrollIndicator={false}>
            <View className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 mb-6 shadow-sm">
              <TextField label="Supplier Name" value={editing.name ?? ''} onChangeText={(t) => setEditing((e) => e ? { ...e, name: t } : e)} className="mb-4" />
              <TextField label="Contact Person" value={editing.contact_person ?? ''} onChangeText={(t) => setEditing((e) => e ? { ...e, contact_person: t } : e)} className="mb-4" />

              <View className="flex-row gap-4 mb-4">
                <View className="flex-1">
                  <TextField label="Phone" value={editing.phone ?? ''} onChangeText={(t) => setEditing((e) => e ? { ...e, phone: t } : e)} keyboardType="phone-pad" />
                </View>
                <View className="flex-1">
                  <TextField label="GSTIN" value={editing.gstin ?? ''} onChangeText={(t) => setEditing((e) => e ? { ...e, gstin: t } : e)} autoCapitalize="characters" />
                </View>
              </View>

              <TextField label="Email" value={editing.email ?? ''} onChangeText={(t) => setEditing((e) => e ? { ...e, email: t } : e)} keyboardType="email-address" autoCapitalize="none" className="mb-4" />
              <TextField label="Address" value={editing.address ?? ''} onChangeText={(t) => setEditing((e) => e ? { ...e, address: t } : e)} multiline className="mb-4 h-20" />
            </View>

            <View className="flex-row gap-3 mt-2 mb-10">
              {!!editing.id && (
                <Button variant="danger" title="Delete" onPress={handleDelete} className="flex-1 h-14 rounded-2xl" disabled={saving} />
              )}
              <Button title={saving ? "Saving..." : "Save Details"} onPress={handleSave} disabled={saving || !editing.name} className="flex-1 h-14 rounded-2xl shadow-lg shadow-emerald-500/30" variant="primary" />
            </View>
          </ScrollView>
        )}
      </BottomSheet>

      <BottomSheet
        visible={!!ledger}
        onClose={() => setLedger(null)}
        title={ledger ? `Ledger: ${ledger.supplier.name}` : ''}
      >
        <ScrollView className="p-5 h-[600px]" showsVerticalScrollIndicator={false}>
          {/* Balance Card */}
          <View className="bg-rose-50 dark:bg-rose-900/10 p-6 rounded-3xl items-center mb-8 border border-rose-100 dark:border-rose-900/30">
            <Text className="text-[13px] font-bold text-rose-800 dark:text-rose-200 mb-1 uppercase tracking-widest">Payable Balance</Text>
            <Text className="text-[32px] font-black text-rose-600 dark:text-rose-400">₹{Number(ledger?.supplier.balance || 0).toFixed(2)}</Text>
          </View>

          {/* Action Buttons */}
          <View className="flex-row gap-3 mb-6">
            <Button
              variant="secondary"
              title="Share Statement"
              icon={<Ionicons name="share-outline" size={18} color="black" />}
              onPress={generateStatement}
              className="flex-1"
            />
          </View>

          {/* Payment Entry */}
          <Text className="text-[12px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4 pl-1">Record Payment Out</Text>
          <View className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 mb-6 shadow-sm">
            <View className="flex-row gap-3">
              <TextField
                placeholder="Amount"
                value={payAmt}
                onChangeText={setPayAmt}
                keyboardType="numeric"
                className="flex-1 h-12"
                inputClassName="font-bold text-lg"
              />
              <Button
                title="Record"
                onPress={recordPayment}
                disabled={!payAmt || saving}
                className="w-24 h-12 rounded-xl"
                variant="primary"
              />
            </View>
          </View>

          {/* History List */}
          <Text className="text-[12px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4 pl-1">Transaction History</Text>
          <View className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 overflow-hidden mb-20">
            {ledger?.entries.length === 0 ? (
              <View className="p-8 items-center"><Text className="text-slate-400">No transactions found</Text></View>
            ) : (
              ledger?.entries.map((e: any, i: number) => (
                <View key={i} className="flex-row p-4 border-b border-slate-100 dark:border-slate-800 items-center justify-between">
                  <View>
                    <Text className="font-bold text-slate-900 dark:text-white">{e.description || e.type}</Text>
                    <Text className="text-[11px] text-slate-400">{new Date(e.date).toLocaleDateString()}</Text>
                  </View>
                  <View className="items-end">
                    <Text className={`font-black ${e.type === 'DEBIT' ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {e.type === 'DEBIT' ? '-' : '+'}{Number(e.amount).toFixed(2)}
                    </Text>
                    <Text className="text-[10px] text-slate-400">Bal: {Number(e.balance_after).toFixed(2)}</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      </BottomSheet >
    </Screen >
  );
}

const SupplierItem = memo(({ item, onEdit, onDelete, onOpenLedger }: {
  item: SupplierRow,
  onEdit: () => void,
  onDelete: () => void,
  onOpenLedger: () => void
}) => (
  <SwipeableCard
    onEdit={onEdit}
    onDelete={onDelete}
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
          <View className="w-11 h-11 rounded-full bg-indigo-50 dark:bg-indigo-900/20 items-center justify-center mr-4 border border-indigo-100 dark:border-indigo-800">
            <Text className="text-indigo-600 dark:text-indigo-400 font-black text-lg">{item.name[0]?.toUpperCase()}</Text>
          </View>
          <View className="flex-1">
            <Text className="text-slate-900 dark:text-white font-bold text-[15px]">{item.name}</Text>
            <Text className="text-slate-500 font-bold mt-0.5 text-[12px]">{item.phone || 'No phone'} • {item.gstin || 'No GSTIN'}</Text>
          </View>
          {(item.balance || 0) > 0 && <Badge label="PAYABLE" variant="danger" />}
        </View>

        <View className="h-px bg-slate-100 dark:bg-slate-800 my-4" />

        <View className="flex-row justify-between items-center px-1">
          <View>
            <Text className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">Balance Due</Text>
            <Text className="text-[18px] font-black text-slate-900 dark:text-white tabular-nums">₹{Number(item.balance || 0).toFixed(2)}</Text>
          </View>
          <View className="items-end">
            <Button
              variant="secondary"
              title="Ledger"
              onPress={onOpenLedger}
              className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700"
              textClassName="text-[11px] font-bold"
            />
          </View>
        </View>
      </Pressable>
    </View>
  </SwipeableCard>
));
