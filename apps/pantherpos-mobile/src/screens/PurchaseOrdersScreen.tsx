import { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  Text,
  View,
  Pressable,
  ActivityIndicator,
  StyleSheet,
  TextInput,
  Alert,
  Modal,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { pcDbQuery } from '../api/pcClient';
import { getServerIp } from '../storage/serverConfig';
import { Button } from '../ui/Button';
import { BottomSheet } from '../ui/BottomSheet';
import { Badge } from '../ui/Badge';
import { SwipeableCard } from '../ui/SwipeableCard';
import { KPICard } from '../ui/KPICard';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';
import { useData, ProductRow } from '../store/DataContext';

type PORow = {
  id: number;
  order_no: string;
  supplier_name: string;
  supplier_id: number;
  status: string;
  total_amount: number;
  date: string;
};

type POItem = {
  id?: number;
  purchase_order_id?: number;
  product_id: number;
  product_name: string; // Joined field
  cost_price: number;
  quantity: number;
  total_amount: number;
};

type SupplierOption = { id: number; name: string };

export function PurchaseOrdersScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const { products } = useData();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<PORow[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Editing State
  const [editing, setEditing] = useState<Partial<PORow> | null>(null);
  const [poItems, setPoItems] = useState<POItem[]>([]);
  const [saving, setSaving] = useState(false);

  // Product Picker State
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [pickerQ, setPickerQ] = useState('');

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter(
      (r) =>
        r.order_no.toLowerCase().includes(s) ||
        r.supplier_name.toLowerCase().includes(s),
    );
  }, [items, q]);

  const stats = useMemo(() => {
    const totalPOs = items.length;
    const pendingValue = items
      .filter(i => i.status === 'ORDERED' || i.status === 'PARTIAL')
      .reduce((acc, i) => acc + (i.total_amount || 0), 0);
    const thisMonth = items.filter(i => {
      const date = new Date(i.date);
      const now = new Date();
      return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
    }).length;
    const overdue = items.filter(i => i.status === 'ORDERED').length;
    return { totalPOs, pendingValue, thisMonth, overdue };
  }, [items]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const ip = await getServerIp();
      if (!ip) return;

      const [pos, sups] = await Promise.all([
        pcDbQuery<PORow[]>(
          `SELECT po.id, po.order_no, s.name AS supplier_name, po.supplier_id,
                  po.status, po.total_amount, po.date
           FROM purchase_orders po
           LEFT JOIN suppliers s ON s.id = po.supplier_id
           ORDER BY po.date DESC
           LIMIT 200`,
        ),
        pcDbQuery<SupplierOption[]>(`SELECT id, name FROM suppliers ORDER BY name ASC`),
      ]);
      setItems(pos || []);
      setSuppliers(sups || []);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const loadPOItems = async (poId: number) => {
    try {
      // NOTE: We used 'purchase_order_items' in ReportsScreen, so keeping consistency.
      const data = await pcDbQuery<POItem[]>(
        `SELECT poi.*, p.name as product_name 
         FROM purchase_order_items poi
         LEFT JOIN products p ON p.id = poi.product_id
         WHERE poi.purchase_order_id = ?`,
        [poId]
      );
      setPoItems(data || []);
    } catch (e) {
      console.error('Failed to load items', e);
      setPoItems([]);
    }
  };

  const startNew = () => {
    setEditing({
      id: 0,
      order_no: `PO-${Date.now()}`,
      supplier_id: suppliers[0]?.id || 0,
      supplier_name: suppliers[0]?.name || '',
      status: 'DRAFT',
      total_amount: 0,
    });
    setPoItems([]);
  };

  const startEdit = async (po: PORow) => {
    setEditing({ ...po });
    await loadPOItems(po.id);
  };

  const resetEdit = () => {
    setEditing(null);
    setPoItems([]);
  };

  const statusBadge = (status: string) => {
    if (status === 'COMPLETED' || status === 'RECEIVED') return <Badge variant="primary" label={status} />;
    if (status === 'CANCELLED') return <Badge variant="danger" label={status} />;
    if (status === 'ORDERED' || status === 'PARTIAL') return <Badge variant="warning" label={status} />;
    return <Badge label={status} />;
  };

  // ── Actions ────────────────────────────────────────────────────────

  const addItem = (p: ProductRow) => {
    const existing = poItems.find(i => i.product_id === p.id);
    if (existing) {
      // Increment
      updateItemQty(p.id, existing.quantity + 1);
    } else {
      setPoItems(prev => [
        ...prev,
        {
          product_id: p.id,
          product_name: p.name,
          cost_price: p.cost_price,
          quantity: 1,
          total_amount: p.cost_price
        }
      ]);
    }
    setShowProductPicker(false);
  };

  const updateItemQty = (prodId: number, qty: number) => {
    setPoItems(prev => prev.map(i => {
      if (i.product_id === prodId) {
        return { ...i, quantity: qty, total_amount: qty * i.cost_price };
      }
      return i;
    }));
  };

  const removeItem = (prodId: number) => {
    setPoItems(prev => prev.filter(i => i.product_id !== prodId));
  };

  const calculateTotal = () => poItems.reduce((acc, i) => acc + i.total_amount, 0);

  const generatePDF = async () => {
    if (!editing) return;

    try {
      setSaving(true);
      const html = `
        <html>
          <head>
            <style>
              body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 40px; color: #333; }
              .header { display: flex; justify-content: space-between; margin-bottom: 40px; }
              .title { font-size: 24px; font-weight: bold; color: #333; text-transform: uppercase; }
              .subtitle { font-size: 12px; color: #666; margin-top: 5px; }
              .info-box { margin-bottom: 30px; }
              .info-title { font-size: 10px; text-transform: uppercase; color: #999; font-weight: bold; margin-bottom: 5px; }
              .info-val { font-size: 14px; font-weight: bold; }
              table { width: 100%; border-collapse: collapse; margin-top: 20px; }
              th { background-color: #f8fafc; padding: 12px 8px; text-align: left; font-size: 11px; border-bottom: 2px solid #e2e8f0; text-transform: uppercase; color: #64748b; }
              td { padding: 12px 8px; border-bottom: 1px solid #f1f5f9; font-size: 13px; }
              .text-right { text-align: right; }
              .footer { margin-top: 60px; text-align: center; font-size: 10px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 20px; }
            </style>
          </head>
          <body>
            <div class="header">
              <div>
                <div class="title">Purchase Order</div>
                <div class="subtitle">#${editing.order_no}</div>
              </div>
              <div style="text-align: right;">
                <div class="info-val">${new Date(editing.date || new Date().toISOString()).toLocaleDateString()}</div>
                <div class="subtitle">${editing.status}</div>
              </div>
            </div>

            <div class="info-box">
              <div class="info-title">Supplier</div>
              <div class="info-val" style="font-size: 18px;">${editing.supplier_name}</div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th class="text-right">Cost</th>
                  <th class="text-right">Qty</th>
                  <th class="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                ${poItems.map(item => `
                  <tr>
                    <td>${item.product_name}</td>
                    <td class="text-right">₹${item.cost_price.toFixed(2)}</td>
                    <td class="text-right">${item.quantity}</td>
                    <td class="text-right">₹${item.total_amount.toFixed(2)}</td>
                  </tr>
                `).join('')}
              </tbody>
              <tfoot>
                <tr>
                  <td colspan="3" class="text-right" style="font-weight: bold; padding-top: 20px; border-bottom: none;">Total Amount</td>
                  <td class="text-right" style="font-weight: bold; font-size: 16px; padding-top: 20px; border-bottom: none;">₹${poItems.reduce((acc, i) => acc + i.total_amount, 0).toFixed(2)}</td>
                </tr>
              </tfoot>
            </table>

            <div class="footer">
              Authorized Signature
            </div>
          </body>
        </html>
      `;

      const { uri } = await import('expo-print').then(m => m.printToFileAsync({ html }));
      await import('expo-sharing').then(m => m.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' }));
    } catch (e: any) {
      Alert.alert('Error', 'Failed to generate PDF');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!editing || !editing.order_no) return;
    setSaving(true);
    setError(null);
    try {
      const total = calculateTotal();
      let poId = editing.id || 0;

      if (!poId) {
        const res = await pcDbQuery<{ lastID: number }>(
          `INSERT INTO purchase_orders (order_no, supplier_id, status, total_amount, date)
           VALUES (?, ?, ?, ?, ?)`,
          [
            editing.order_no,
            editing.supplier_id || null,
            editing.status || 'DRAFT',
            total,
            new Date().toISOString(),
          ],
        );
        poId = res?.lastID || 0;
      } else {
        await pcDbQuery(
          `UPDATE purchase_orders SET order_no=?, supplier_id=?, status=?, total_amount=?, date=? WHERE id=?`,
          [
            editing.order_no,
            editing.supplier_id || null,
            editing.status || 'DRAFT',
            total,
            new Date().toISOString(),
            poId,
          ],
        );
      }

      // Save Items
      // 1. Delete existing
      await pcDbQuery('DELETE FROM purchase_order_items WHERE purchase_order_id = ?', [poId]);

      // 2. Insert new
      if (poItems.length > 0) {
        for (const item of poItems) {
          await pcDbQuery(
            `INSERT INTO purchase_order_items (purchase_order_id, product_id, quantity, cost_price, total_amount) VALUES (?, ?, ?, ?, ?)`,
            [poId, item.product_id, item.quantity, item.cost_price, item.total_amount]
          );
        }
      }

      // Update editing state to include ID so we can generate PDF if needed
      setEditing(prev => prev ? { ...prev, id: poId, total_amount: total } : null);

      Alert.alert(
        "Saved",
        "Purchase Order saved successfully",
        [{
          text: "OK", onPress: () => {
            resetEdit();
            load();
          }
        }]
      );
    } catch (e: any) {
      setError(e?.message || String(e));
      Alert.alert('Error', 'Failed to save PO');
      setSaving(false);
    }
  };

  const handleReceive = async () => {
    if (!editing?.id) return;

    Alert.alert(
      'Receive Stock',
      'This will add the PO items to your inventory stock. This action cannot be undone. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Receive',
          onPress: async () => {
            setSaving(true);
            try {
              // 1. Update Stock
              for (const item of poItems) {
                await pcDbQuery(
                  `UPDATE products SET stock = stock + ? WHERE id = ?`,
                  [item.quantity, item.product_id]
                );
              }

              // 2. Update PO Status
              await pcDbQuery(
                `UPDATE purchase_orders SET status = 'RECEIVED', date = ? WHERE id = ?`,
                [new Date().toISOString(), editing.id]
              );

              // 3. Log (Optional but good)
              // ...

              Alert.alert('Success', 'Stock received successfully');
              resetEdit();
              load();
            } catch (e) {
              Alert.alert('Error', 'Failed to update stock');
            } finally {
              setSaving(false);
            }
          }
        }
      ]
    );
  };

  const handleDelete = async () => {
    if (!editing?.id) return;
    setSaving(true);
    setError(null);
    try {
      await pcDbQuery(`DELETE FROM purchase_order_items WHERE purchase_order_id=?`, [editing.id]);
      await pcDbQuery(`DELETE FROM purchase_orders WHERE id=?`, [editing.id]);
      resetEdit();
      load();
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  const filteredProducts = useMemo(() => {
    const s = pickerQ.trim().toLowerCase();
    if (!s) return products.slice(0, 50);
    return products.filter(p => p.name.toLowerCase().includes(s) || p.barcode?.includes(s)).slice(0, 50);
  }, [products, pickerQ]);

  const PO_STATUSES = ['DRAFT', 'ORDERED', 'PARTIAL', 'RECEIVED', 'COMPLETED', 'CANCELLED'];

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
              <Text className="text-3xl font-black text-white tracking-tight">Purchase Orders</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">{loading ? 'Updating...' : `${items.length} orders`}</Text>
            </View>
          </View>
          <Pressable
            className="bg-emerald-500 h-10 px-4 rounded-full flex-row items-center justify-center active:bg-emerald-600 shadow-lg shadow-emerald-500/20 gap-2"
            onPress={startNew}
          >
            <Ionicons name="add" size={20} color="white" />
            <Text className="text-white font-bold text-[13px] uppercase tracking-wider">New</Text>
          </Pressable>
        </View>
      </View>

      {/* 2. KPI CARDS */}
      <View className="mb-5">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
          <View className="w-[140px]">
            <KPICard icon="document-text" value={stats.totalPOs} label="Total POs" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="cash" value={`₹${stats.pendingValue.toFixed(0)}`} label="Pending Value" variant="warning" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="calendar" value={stats.thisMonth} label="This Month" variant="success" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="time" value={stats.overdue} label="Ordered" variant="danger" className="h-[100px]" />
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
            placeholder="Search PO# or supplier..."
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
          <FlashList
            data={filtered}
            keyExtractor={(r) => String(r.id)}
            contentContainerStyle={{ padding: 20, paddingBottom: 100 }}
            // @ts-ignore
            estimatedItemSize={140}
            renderItem={({ item }) => (
              <SwipeableCard
                onEdit={() => startEdit(item)}
                onDelete={handleDelete}
              >
                <Pressable
                  className="bg-white dark:bg-slate-900 rounded-[24px] p-5 mb-3 border border-slate-100 dark:border-slate-800 shadow-sm active:bg-slate-50 dark:active:bg-slate-800 transition-colors"
                  onPress={() => startEdit(item)}
                >
                  <View className="flex-row justify-between items-start mb-4">
                    <View>
                      <Text className="text-[16px] font-black text-slate-900 dark:text-white mb-1">{item.order_no}</Text>
                      <Text className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                        {item.supplier_name || 'No Supplier'}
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
                <Ionicons name="document-text-outline" size={48} color="#94a3b8" />
                <Text className="text-slate-400 font-bold mt-4">No purchase orders found</Text>
              </View>
            }
          />
        )}
      </View>

      <BottomSheet
        visible={!!editing}
        onClose={resetEdit}
        title={editing?.id ? 'Edit PO' : 'New Purchase Order'}
      >
        <ScrollView className="p-5 pb-10" showsVerticalScrollIndicator={false}>
          <View className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 mb-6 shadow-sm">
            <TextField
              label="PO Number"
              value={editing?.order_no ?? ''}
              onChangeText={(t) => setEditing((e) => (e ? { ...e, order_no: t } : e))}
              className="h-12 mb-4"
            />

            <Text className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3 pl-1">Supplier</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">
              <View className="flex-row gap-2">
                {suppliers.map((s) => (
                  <Button
                    key={s.id}
                    variant={editing?.supplier_id === s.id ? 'primary' : 'secondary'}
                    onPress={() =>
                      setEditing((e) =>
                        e ? { ...e, supplier_id: s.id, supplier_name: s.name } : e,
                      )
                    }
                    className="h-10 px-4 rounded-xl"
                  >
                    {s.name}
                  </Button>
                ))}
              </View>
            </ScrollView>

            <Text className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3 pl-1">Status</Text>
            <View className="flex-row flex-wrap gap-2 mb-4">
              {PO_STATUSES.map((s) => (
                <Button
                  key={s}
                  variant={editing?.status === s ? 'primary' : 'secondary'}
                  onPress={() => setEditing((e) => (e ? { ...e, status: s } : e))}
                  className="h-10 px-4 rounded-xl"
                >
                  {s}
                </Button>
              ))}
            </View>
          </View>

          {/* Items Section */}
          <View className="mb-6">
            <View className="flex-row justify-between items-center mb-3 px-1">
              <Text className="text-[12px] font-black text-slate-400 uppercase tracking-widest">Order Items</Text>
              <Pressable
                onPress={() => setShowProductPicker(true)}
                className="bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20"
              >
                <Text className="text-emerald-600 font-bold text-[11px] uppercase">+ Add Item</Text>
              </Pressable>
            </View>

            {poItems.length === 0 ? (
              <View className="bg-slate-50 dark:bg-slate-800/50 p-6 rounded-2xl items-center border border-dashed border-slate-300 dark:border-slate-700">
                <Text className="text-slate-400 font-bold text-[13px]">No items added</Text>
              </View>
            ) : (
              poItems.map((item, idx) => (
                <View key={idx} className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 mb-2 flex-row justify-between items-center">
                  <View className="flex-1">
                    <Text className="font-bold text-slate-900 dark:text-white" numberOfLines={1}>{item.product_name}</Text>
                    <Text className="text-[11px] text-slate-400 font-bold">Cost: ₹{item.cost_price}</Text>
                  </View>
                  <View className="flex-row items-center gap-4">
                    <View className="bg-slate-50 dark:bg-slate-800 rounded-lg flex-row items-center border border-slate-200 dark:border-slate-700">
                      <Pressable
                        onPress={() => updateItemQty(item.product_id, Math.max(1, item.quantity - 1))}
                        className="px-3 py-2"
                      >
                        <Ionicons name="remove" size={12} color="#64748b" />
                      </Pressable>
                      <Text className="font-black text-slate-700 dark:text-slate-300 min-w-[20px] text-center">{item.quantity}</Text>
                      <Pressable
                        onPress={() => updateItemQty(item.product_id, item.quantity + 1)}
                        className="px-3 py-2"
                      >
                        <Ionicons name="add" size={12} color="#64748b" />
                      </Pressable>
                    </View>
                    <Pressable onPress={() => removeItem(item.product_id)}>
                      <Ionicons name="trash-outline" size={18} color="#f43f5e" />
                    </Pressable>
                  </View>
                </View>
              ))
            )}

            {poItems.length > 0 && (
              <View className="mt-2 flex-row justify-between items-center px-2">
                <Text className="text-slate-500 font-bold">Total Amount</Text>
                <Text className="text-xl font-black text-emerald-600 dark:text-emerald-400">₹{calculateTotal().toFixed(2)}</Text>
              </View>
            )}
          </View>

          <View className="flex-row gap-2.5 mt-2 mb-10">
            <Button variant="secondary" onPress={resetEdit} className="flex-1 h-14 rounded-2xl">Cancel</Button>

            {(editing?.status === 'ORDERED' || editing?.status === 'PARTIAL') && !!editing?.id && (
              <Button
                variant="primary"
                onPress={handleReceive}
                className="flex-1 h-14 rounded-2xl bg-blue-500 shadow-blue-500/20"
                icon={<Ionicons name="download-outline" size={18} color="white" />}
              >
                Receive
              </Button>
            )}

            {!!editing?.id && (
              <Button
                variant="secondary"
                onPress={generatePDF}
                className="flex-1 h-14 rounded-2xl bg-emerald-500 shadow-emerald-500/20"
                icon={<Ionicons name="share-outline" size={18} color="white" />}
              >
                Share
              </Button>
            )}

            <Button onPress={handleSave} disabled={saving || !editing?.order_no} className="flex-1 h-14 rounded-2xl">{saving ? 'Saving...' : 'Save'}</Button>
          </View>
        </ScrollView>
      </BottomSheet>

      {/* Product Picker Modal */}
      <Modal visible={showProductPicker} animationType="slide" presentationStyle="pageSheet">
        <View className="flex-1 bg-slate-50 dark:bg-slate-950">
          <View className="p-4 border-b border-slate-200 dark:border-slate-800 flex-row justify-between items-center bg-white dark:bg-slate-900">
            <Text className="text-lg font-black text-slate-900 dark:text-white">Select Product</Text>
            <Pressable onPress={() => setShowProductPicker(false)} className="bg-slate-100 dark:bg-slate-800 rounded-full p-2">
              <Ionicons name="close" size={24} color="#64748b" />
            </Pressable>
          </View>
          <View className="p-4">
            <TextField
              placeholder="Search products..."
              value={pickerQ}
              onChangeText={setPickerQ}
              className="mb-4"
            />
            <FlashList
              data={filteredProducts}
              keyExtractor={item => String(item.id)}
              contentContainerStyle={{ gap: 8, paddingBottom: 100 }}
              // @ts-ignore
              estimatedItemSize={70}
              renderItem={({ item }) => (
                <Pressable
                  className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-100 dark:border-slate-800 flex-row justify-between items-center"
                  onPress={() => addItem(item)}
                >
                  <View>
                    <Text className="font-bold text-slate-900 dark:text-white">{item.name}</Text>
                    <Text className="text-[12px] text-slate-400">Stock: {item.stock} • Cost: ₹{item.cost_price}</Text>
                  </View>
                  <Ionicons name="add-circle" size={24} color="#10b981" />
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
