import { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  Text,
  View,
  Pressable,
  ActivityIndicator,
  StyleSheet,
  Alert,
  TextInput,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { pcDbQuery } from '../api/pcClient';
import { Button } from '../ui/Button';
import { BottomSheet } from '../ui/BottomSheet';
import { Badge } from '../ui/Badge';
import { SwipeableCard } from '../ui/SwipeableCard';
import { useThemeMode } from '../theme/ThemeProvider';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { KPICard } from '../ui/KPICard';
import { QRScanner } from '../components/QRScanner';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

type SessionRow = {
  id: number;
  // name: string; // Not in schema
  status: string;
  total_items?: number;
  total_variance?: number;
  created_at: string;
};

export function StocktakeScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<SessionRow> | null>(null);
  const [saving, setSaving] = useState(false);
  const [showScanner, setShowScanner] = useState(false);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter((r) => r.id.toString().includes(s));
  }, [items, q]);

  const stats = useMemo(() => {
    const activeSessions = items.filter(i => i.status === 'IN_PROGRESS').length;
    const totalItems = items.reduce((acc, i) => acc + (i.total_items || 0), 0);
    const totalVariance = items.reduce((acc, i) => acc + Math.abs(i.total_variance || 0), 0);
    const completedSessions = items.filter(i => i.status === 'COMPLETED').length;
    return { activeSessions, totalItems, totalVariance, completedSessions };
  }, [items]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await pcDbQuery<SessionRow[]>(
        `SELECT ss.id, ss.status, ss.created_at,
                COUNT(sc.id) AS total_items,
                SUM(COALESCE(sc.variance, 0)) AS total_variance
         FROM stocktake_sessions ss
         LEFT JOIN stocktake_items sc ON sc.session_id = ss.id
         GROUP BY ss.id
         ORDER BY ss.created_at DESC
         LIMIT 100`,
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
    setEditing({ id: 0, status: 'IN_PROGRESS' });
  const startEdit = (s: SessionRow) => setEditing({ ...s });
  const resetEdit = () => setEditing(null);

  const SESSION_STATUSES = ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

  const handleSave = async () => {
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      if (!editing.id) {
        await pcDbQuery(
          `INSERT INTO stocktake_sessions (status, created_at, finalized_at) VALUES (?, ?, ?)`,
          [editing.status || 'IN_PROGRESS', new Date().toISOString(), editing.status === 'COMPLETED' ? new Date().toISOString() : null],
        );
      } else {
        // If completing, ask for confirmation and update stock
        if (editing.status === 'COMPLETED') {
          // We need to verify if it was ALREADY completed to avoid double adjustment, 
          // but for now, we assume the UI prevents re-completing strictly or we blindly update.
          // A better check would be:
          const current = await pcDbQuery<{ status: string }[]>('SELECT status FROM stocktake_sessions WHERE id=?', [editing.id]);
          if (current?.[0]?.status === 'COMPLETED') {
            // Already completed, just update status/date if needed, but don't adjust stock again
            Alert.alert('Info', 'This session is already completed.');
            resetEdit(); load(); return;
          }

          // 1. Get all items in this session
          const items = await pcDbQuery<{ product_id: number, counted_stock: number }[]>(
            'SELECT product_id, counted_stock FROM stocktake_items WHERE session_id=?',
            [editing.id]
          );

          if (!items || items.length === 0) {
            Alert.alert('Warning', 'No items counted in this session. Cannot finalize.');
            return;
          }

          // 2. Update Product Stock
          for (const item of items) {
            await pcDbQuery(
              'UPDATE products SET stock = ? WHERE id = ?',
              [item.counted_stock, item.product_id]
            );
          }
        }

        await pcDbQuery(
          `UPDATE stocktake_sessions SET status=?, finalized_at=? WHERE id=?`,
          [editing.status || 'IN_PROGRESS', editing.status === 'COMPLETED' ? new Date().toISOString() : null, editing.id],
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
      await pcDbQuery(`DELETE FROM stocktake_items WHERE session_id=?`, [editing.id]);
      await pcDbQuery(`DELETE FROM stocktake_sessions WHERE id=?`, [editing.id]);
      resetEdit();
      load();
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  const statusBadge = (status: string) => {
    if (status === 'COMPLETED') return <Badge variant="primary" label="COMPLETED" />;
    if (status === 'CANCELLED') return <Badge variant="danger" label="CANCELLED" />;
    return <Badge variant="warning" label="IN PROGRESS" />;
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
              <Text className="text-3xl font-black text-white tracking-tight">Stocktake</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">{loading ? 'Updating...' : `${items.length} sessions`}</Text>
            </View>
          </View>
          <Pressable
            className="bg-emerald-500 h-10 px-4 rounded-full flex-row items-center justify-center active:bg-emerald-600 shadow-lg shadow-emerald-500/20 gap-2"
            onPress={startNew}
          >
            <Ionicons name="add-circle" size={18} color="white" />
            <Text className="text-white font-bold text-[13px] uppercase tracking-wider">New</Text>
          </Pressable>
        </View>
      </View>

      {/* 2. KPI CARDS */}
      <View className="mb-5">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
          <View className="w-[140px]">
            <KPICard icon="list" value={stats.activeSessions} label="Active" variant="warning" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="cube" value={stats.totalItems} label="Items Counted" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="alert-circle" value={stats.totalVariance} label="Total Variance" variant="danger" className="h-[100px]" />
          </View>
          <View className="w-[140px]">
            <KPICard icon="checkmark-circle" value={stats.completedSessions} label="Completed" variant="success" className="h-[100px]" />
          </View>
        </ScrollView>
      </View>

      {/* 3. SEARCH BAR */}
      <View className="px-6 mb-5 flex-row gap-3 z-10">
        <View className="flex-1 flex-row items-center bg-white/10 border border-white/10 rounded-2xl px-4 h-14 backdrop-blur-md">
          <Ionicons name="search" size={20} color="rgba(255,255,255,0.5)" style={{ marginRight: 12 }} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search session..."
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

      <QRScanner
        visible={showScanner}
        onClose={() => setShowScanner(false)}
        onScan={(data) => { setQ(data); setShowScanner(false); }}
      />

      {/* 3. LIST */}
      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20">
        {loading && items.length === 0 ? (
          <View className="flex-1 items-center justify-center pt-20"><ActivityIndicator size="large" color="#10b981" /></View>
        ) : (
          <FlashList<SessionRow>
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
                  onPress={() => (navigation as any).navigate('StocktakeCount', { sessionId: item.id, sessionName: `Stocktake #${item.id}` })}
                >
                  <View className="flex-row justify-between items-start mb-4">
                    <View>
                      <Text className="text-[16px] font-black text-slate-900 dark:text-white mb-1">Stocktake #{item.id}</Text>
                      <Text className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                        {new Date(item.created_at).toLocaleDateString()}
                      </Text>
                    </View>
                    {statusBadge(item.status)}
                  </View>

                  <View className="h-px bg-slate-100 dark:bg-slate-800 my-2" />

                  <View className="flex-row gap-4">
                    <View className="flex-1 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                      <Text className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">Items Counted</Text>
                      <Text className="text-[16px] font-black text-slate-700 dark:text-slate-300">{item.total_items || 0}</Text>
                    </View>
                    <View className="flex-1 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                      <Text className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">Variance</Text>
                      <Text className={`text-[16px] font-black tabular-nums ${(item.total_variance || 0) !== 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                        {item.total_variance || 0}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              </SwipeableCard>
            )}
            ListEmptyComponent={
              <View className="items-center justify-center py-20 opacity-50">
                <Ionicons name="list-outline" size={48} color="#94a3b8" />
                <Text className="text-slate-400 font-bold mt-4">No stocktake sessions found</Text>
              </View>
            }
          />
        )}
      </View>

      <BottomSheet
        visible={!!editing}
        onClose={resetEdit}
        title={editing?.id ? 'Edit Session' : 'New Session'}
      >
        {editing && (
          <ScrollView className="p-5 pb-10" showsVerticalScrollIndicator={false}>
            <View className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 mb-6 shadow-sm">
              <Text className="text-[14px] font-bold text-slate-900 dark:text-white mb-4">
                Session #{editing.id || 'NEW'}
              </Text>

              <Text className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3 pl-1">Status</Text>
              <View className="flex-row flex-wrap gap-2">
                {SESSION_STATUSES.map((s) => (
                  <Button
                    key={s}
                    variant={editing.status === s ? 'primary' : 'secondary'}
                    onPress={() => setEditing((e) => e ? { ...e, status: s } : e)}
                    className="h-10 px-4 rounded-xl"
                  >
                    {s}
                  </Button>
                ))}
              </View>
            </View>

            <View className="flex-row gap-2.5 mt-2 mb-10">
              <Button variant="secondary" onPress={resetEdit} className="flex-1 h-14 rounded-2xl">Cancel</Button>
              {!!editing.id && <Button variant="danger" onPress={handleDelete} className="flex-1 h-14 rounded-2xl">Delete</Button>}
              <Button onPress={handleSave} disabled={saving} className="flex-1 h-14 rounded-2xl">{saving ? 'Saving...' : 'Save'}</Button>
            </View>
          </ScrollView>
        )}
      </BottomSheet>
    </Screen>
  );
}
