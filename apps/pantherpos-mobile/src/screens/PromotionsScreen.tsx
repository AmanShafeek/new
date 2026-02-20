import { useEffect, useMemo, useState } from 'react';
import { FlatList, ScrollView, Text, View, StyleSheet, ActivityIndicator, Pressable, TextInput } from 'react-native';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { pcDbQuery } from '../api/pcClient';
import { Button } from '../ui/Button';
import { useThemeMode } from '../theme/ThemeProvider';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { KPICard } from '../ui/KPICard';
import { SwipeableCard } from '../ui/SwipeableCard';
import { BottomSheet } from '../ui/BottomSheet';
import { Badge } from '../ui/Badge';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

type PromoRow = {
  id: number;
  name: string;
  type: string;
  code?: string;
  discount_type: 'PERCENT' | 'FIXED';
  discount_value: number;
  min_cart_value?: number;
  max_discount?: number;
  start_date?: string;
  end_date?: string;
  active: number;
  description?: string;
};

const PROMO_TYPES = ['COUPON', 'AUTOMATED', 'LOYALTY'];

export function PromotionsScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<PromoRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<PromoRow> | null>(null);
  const [saving, setSaving] = useState(false);

  const stats = useMemo(() => {
    const total = items.length;
    const active = items.filter(i => i.active).length;
    const automated = items.filter(i => i.type === 'AUTOMATED').length;
    const discount = items.reduce((acc, i) => acc + (i.discount_value || 0), 0) / (total || 1);
    return { total, active, automated, discount };
  }, [items]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter((r) => r.name.toLowerCase().includes(s) || (r.code && r.code.toLowerCase().includes(s)));
  }, [items, q]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await pcDbQuery<PromoRow[]>(
        `SELECT id, name, type, code, discount_type, discount_value, min_cart_value, max_discount, start_date, end_date, active, description
         FROM promotions
         ORDER BY active DESC, id DESC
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

  const startNew = () =>
    setEditing({
      id: 0,
      name: '',
      type: 'AUTOMATED',
      code: '',
      discount_type: 'PERCENT',
      discount_value: 0,
      active: 1,
      start_date: new Date().toISOString().slice(0, 10),
      end_date: '',
      min_cart_value: 0,
      max_discount: 0,
    });
  const startEdit = (p: PromoRow) => setEditing({ ...p });
  const resetEdit = () => setEditing(null);

  const handleSave = async () => {
    if (!editing || !editing.name) return;
    setSaving(true);
    setError(null);
    try {
      if (!editing.id) {
        await pcDbQuery(
          `INSERT INTO promotions (name, type, code, discount_type, discount_value, min_cart_value, max_discount, start_date, end_date, active, description)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            editing.name,
            editing.type || 'AUTOMATED',
            editing.code || null,
            editing.discount_type || 'PERCENT',
            editing.discount_value || 0,
            editing.min_cart_value || 0,
            editing.max_discount || 0,
            editing.start_date || null,
            editing.end_date || null,
            editing.active ?? 1,
            editing.description || null,
          ],
        );
      } else {
        await pcDbQuery(
          `UPDATE promotions SET name=?, type=?, code=?, discount_type=?, discount_value=?, min_cart_value=?, max_discount=?, start_date=?, end_date=?, active=?, description=? WHERE id=?`,
          [
            editing.name,
            editing.type || 'AUTOMATED',
            editing.code || null,
            editing.discount_type || 'PERCENT',
            editing.discount_value || 0,
            editing.min_cart_value || 0,
            editing.max_discount || 0,
            editing.start_date || null,
            editing.end_date || null,
            editing.active ?? 1,
            editing.description || null,
            editing.id,
          ],
        );
      }
      resetEdit();
      load();
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing?.id) return;
    setSaving(true);
    setError(null);
    try {
      await pcDbQuery(`DELETE FROM promotions WHERE id=?`, [editing.id]);
      resetEdit();
      load();
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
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
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 24, paddingBottom: 24 }}>
        <View className="flex-row items-center justify-between mb-6">
          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={() => navigation.openDrawer()}
              className="w-10 h-10 rounded-full bg-white/10 items-center justify-center active:bg-white/20"
              hitSlop={10}
            >
              <Ionicons name="menu" size={24} color="white" />
            </Pressable>
            <View>
              <Text className="text-3xl font-black text-white tracking-tight">Promotions</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">Offers & Deals</Text>
            </View>
          </View>
          <Pressable
            className="w-10 h-10 rounded-full bg-emerald-500 items-center justify-center active:bg-emerald-600 shadow-lg shadow-emerald-500/40"
            onPress={startNew}
          >
            <Ionicons name="add" size={28} color="white" />
          </Pressable>
        </View>

        {/* 2. KPI CARDS */}
        <View style={{ marginBottom: 0 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            <View className="w-[140px]">
              <KPICard icon="gift" value={stats.total} label="Promotions" className="h-[90px]" />
            </View>
            <View className="w-[140px]">
              <KPICard icon="checkmark-circle" value={stats.active} label="Active Now" variant="success" className="h-[90px]" />
            </View>
            <View className="w-[140px]">
              <KPICard icon="flash" value={stats.automated} label="Automated" variant="warning" className="h-[90px]" />
            </View>
            <View className="w-[140px]">
              <KPICard icon="trending-down" value={stats.discount.toFixed(0) + '%'} label="Avg Discount" variant="danger" className="h-[90px]" />
            </View>
          </ScrollView>
        </View>
      </View>

      {/* 3. SEARCH BAR */}
      <View className="px-6 mb-5 z-10">
        <View className="flex-row items-center bg-white/10 dark:bg-slate-800/50 backdrop-blur-xl border border-white/10 dark:border-slate-700/50 rounded-2xl px-4 h-14 shadow-2xl shadow-black/20">
          <Ionicons name="search" size={20} color="#94a3b8" />
          <TextInput
            className="flex-1 ml-3 text-[16px] font-bold text-white"
            placeholder="Search campaigns..."
            placeholderTextColor="#64748b"
            value={q}
            onChangeText={setQ}
          />
          {loading && <ActivityIndicator color="#10b981" size="small" />}
        </View>
      </View>

      {/* 4. LIST */}
      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20">
        <FlatList
          data={filtered}
          keyExtractor={(r) => String(r.id)}
          contentContainerStyle={{ padding: 24, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <SwipeableCard
              onEdit={() => startEdit(item)}
              onDelete={async () => {
                await pcDbQuery(`DELETE FROM promotions WHERE id=?`, [item.id]);
                load();
              }}
            >
              <Pressable
                onPress={() => startEdit(item)}
                className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-100 dark:border-slate-800 shadow-sm"
              >
                <View className="flex-row justify-between items-start mb-4">
                  <View className="flex-row items-center gap-3">
                    <View className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-900/20 items-center justify-center">
                      <Ionicons name="gift" size={20} color="#6366f1" />
                    </View>
                    <View>
                      <Text className="text-[16px] font-black text-slate-900 dark:text-white mb-0.5">{item.name}</Text>
                      <Text className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                        {item.type} {item.code ? `• ${item.code}` : ''}
                      </Text>
                    </View>
                  </View>
                  <Badge
                    variant={item.active ? 'success' : 'danger'}
                    label={item.active ? 'ACTIVE' : 'INACTIVE'}
                  />
                </View>

                <View className="h-px bg-slate-100 dark:bg-slate-800 my-2" />

                <View className="flex-row gap-4 mt-2">
                  <View className="flex-1 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                    <Text className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">Discount</Text>
                    <Text className="text-[16px] font-black text-indigo-600 dark:text-indigo-400">
                      {item.discount_type === 'PERCENT' ? `${item.discount_value}%` : `₹${item.discount_value}`}
                    </Text>
                  </View>
                  <View className="flex-1 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                    <Text className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">Validity</Text>
                    <Text className="text-[12px] font-bold text-slate-700 dark:text-slate-300">
                      {item.start_date || '—'}
                    </Text>
                  </View>
                </View>
              </Pressable>
            </SwipeableCard>
          )}
          ListEmptyComponent={
            <View className="items-center justify-center py-20 opacity-50">
              <Ionicons name="gift-outline" size={48} color="#94a3b8" />
              <Text className="text-slate-400 font-bold mt-4">No promotions found</Text>
            </View>
          }
        />
      </View>

      <BottomSheet
        visible={!!editing}
        onClose={resetEdit}
        title={editing?.id ? 'Edit Promotion' : 'New Promotion'}
      >
        {editing && (
          <ScrollView className="p-5 pb-10" showsVerticalScrollIndicator={false}>
            <View className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 mb-6 shadow-sm">
              <TextField
                label="Promotion Name"
                value={editing.name ?? ''}
                onChangeText={(t) => setEditing((e) => e ? { ...e, name: t } : e)}
                className="h-12 mb-4"
              />

              <Text className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3 pl-1">Type</Text>
              <View className="flex-row flex-wrap gap-2 mb-4">
                {PROMO_TYPES.map((v) => (
                  <Button
                    key={v}
                    variant={editing.type === v ? 'primary' : 'secondary'}
                    onPress={() => setEditing((e) => e ? { ...e, type: v } : e)}
                    className="h-10 px-4 rounded-xl"
                  >
                    {v}
                  </Button>
                ))}
              </View>

              {editing.type === 'COUPON' && (
                <TextField
                  label="Coupon Code"
                  value={editing.code ?? ''}
                  onChangeText={(t) => setEditing((e) => e ? { ...e, code: t } : e)}
                  autoCapitalize="characters"
                  className="h-12 mb-4"
                />
              )}

              <Text className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3 pl-1">Discount Type</Text>
              <View className="flex-row gap-2 mb-4">
                <Button variant={editing.discount_type === 'PERCENT' ? 'primary' : 'secondary'} onPress={() => setEditing((e) => e ? { ...e, discount_type: 'PERCENT' } : e)} className="flex-1 h-10 rounded-xl">PERCENT (%)</Button>
                <Button variant={editing.discount_type === 'FIXED' ? 'primary' : 'secondary'} onPress={() => setEditing((e) => e ? { ...e, discount_type: 'FIXED' } : e)} className="flex-1 h-10 rounded-xl">FIXED (₹)</Button>
              </View>

              <TextField
                label={`Value (${editing.discount_type === 'PERCENT' ? '%' : '₹'})`}
                value={String(editing.discount_value ?? 0)}
                onChangeText={(t) => setEditing((e) => e ? { ...e, discount_value: parseFloat(t) || 0 } : e)}
                keyboardType="numeric"
                className="h-12 mb-4"
              />

              <TextField
                label="Min Cart Value (₹)"
                value={String(editing.min_cart_value ?? 0)}
                onChangeText={(t) => setEditing((e) => e ? { ...e, min_cart_value: parseFloat(t) || 0 } : e)}
                keyboardType="numeric"
                className="h-12 mb-4"
              />

              <View className="flex-row gap-3 mb-4">
                <View className="flex-1">
                  <TextField label="Start (YYYY-MM-DD)" value={editing.start_date ?? ''} onChangeText={(t) => setEditing((e) => e ? { ...e, start_date: t } : e)} className="h-12" />
                </View>
                <View className="flex-1">
                  <TextField label="End (YYYY-MM-DD)" value={editing.end_date ?? ''} onChangeText={(t) => setEditing((e) => e ? { ...e, end_date: t } : e)} className="h-12" />
                </View>
              </View>

              <Text className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3 pl-1">Active Status</Text>
              <View className="flex-row gap-2">
                <Button variant={editing.active ? 'primary' : 'secondary'} onPress={() => setEditing((e) => e ? { ...e, active: 1 } : e)} className="w-24 h-10 rounded-xl">Active</Button>
                <Button variant={!editing.active ? 'danger' : 'secondary'} onPress={() => setEditing((e) => e ? { ...e, active: 0 } : e)} className="w-24 h-10 rounded-xl">Inactive</Button>
              </View>
            </View>

            <View className="flex-row gap-2.5 mt-2 mb-10">
              <Button variant="secondary" onPress={resetEdit} className="flex-1 h-14 rounded-2xl">Cancel</Button>
              {!!editing.id && <Button variant="danger" onPress={handleDelete} className="flex-1 h-14 rounded-2xl">Delete</Button>}
              <Button onPress={handleSave} disabled={saving || !editing.name} className="flex-1 h-14 rounded-2xl">{saving ? 'Saving...' : 'Save'}</Button>
            </View>
          </ScrollView>
        )}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // extra styles if needed
});
