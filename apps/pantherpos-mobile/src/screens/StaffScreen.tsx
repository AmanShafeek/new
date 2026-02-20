import { useEffect, useMemo, useState, memo } from 'react';
import { Pressable, ScrollView, Text, View, StyleSheet, ActivityIndicator, TextInput } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { Button } from '../ui/Button';
import { pcDbQuery } from '../api/pcClient';
import { getServerIp } from '../storage/serverConfig';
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

type UserRow = {
  id: number;
  name: string;
  role: string;
  pin?: string;
  salary?: number;
  pending_salary?: number;
  given_salary?: number;
};

const ROLES = ['CASHIER', 'MANAGER', 'ADMIN'];

export function StaffScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<UserRow> | null>(null);
  const [saving, setSaving] = useState(false);

  // New features state
  const [isAttendanceOpen, setIsAttendanceOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().substring(0, 7));
  const [payAmt, setPayAmt] = useState('');
  const [payMode, setPayMode] = useState('CASH');

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter(
      (u) => u.name.toLowerCase().includes(s),
    );
  }, [items, q]);

  const stats = useMemo(() => {
    const totalStaff = items.length;
    const totalSalary = items.reduce((acc, i) => acc + (i.salary || 0), 0);
    const totalPending = items.reduce((acc, i) => acc + (i.pending_salary || 0), 0);
    const totalGiven = items.reduce((acc, i) => acc + (i.given_salary || 0), 0);
    return { totalStaff, totalSalary, totalPending, totalGiven };
  }, [items]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const ip = await getServerIp();
      if (!ip) return;

      const data = await pcDbQuery<UserRow[]>(
        'SELECT id, name, role, pin, salary, pending_salary, given_salary FROM users ORDER BY name ASC',
      );
      setItems(data || []);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const startNew = () => setEditing({ id: 0, name: '', role: 'CASHIER', pin: '', salary: 0 });
  const startEdit = (u: UserRow) => setEditing({ ...u });
  const resetEdit = () => setEditing(null);

  const handleSave = async () => {
    if (!editing || !editing.name) return;
    setSaving(true);
    setError(null);
    try {
      if (!editing.id) {
        await pcDbQuery(
          `INSERT INTO users (name, role, pin, salary, pending_salary, given_salary, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [editing.name, editing.role || 'CASHIER', editing.pin || '0000', editing.salary || 0, editing.salary || 0, 0, new Date().toISOString()],
        );
      } else {
        await pcDbQuery(
          `UPDATE users SET name=?, role=?, pin=?, salary=? WHERE id=?`,
          [editing.name, editing.role || 'CASHIER', editing.pin || '0000', editing.salary || 0, editing.id],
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

  const loadAttendance = async (userId: number, month: string) => {
    try {
      const data = await pcDbQuery(`SELECT * FROM staff_attendance WHERE user_id = ? AND date LIKE ? ORDER BY date DESC`, [userId, `${month}%`]);
      setAttendance(data || []);
    } catch (e) {
      console.error('Failed to load attendance:', e);
    }
  };

  const handleMarkAttendance = async (userId: number, status: string) => {
    const today = new Date().toISOString().split('T')[0];
    try {
      const existing = await pcDbQuery(`SELECT id FROM staff_attendance WHERE user_id = ? AND date = ?`, [userId, today]);
      if (existing && existing.length > 0) {
        await pcDbQuery(`UPDATE staff_attendance SET status = ? WHERE id = ?`, [status, existing[0].id]);
      } else {
        await pcDbQuery(`INSERT INTO staff_attendance (user_id, date, status, check_in) VALUES (?, ?, ?, ?)`, [userId, today, status, new Date().toISOString()]);
      }
      loadAttendance(userId, selectedMonth);
    } catch (e) {
      setError('Failed to mark attendance');
    }
  };

  const handlePaySalary = async () => {
    if (!editing || !payAmt) return;
    const amt = parseFloat(payAmt);
    if (isNaN(amt) || amt <= 0) return;

    setSaving(true);
    try {
      await pcDbQuery(
        `INSERT INTO staff_payments (user_id, date, amount, payment_mode) VALUES (?, ?, ?, ?)`,
        [editing.id, new Date().toISOString(), amt, payMode]
      );
      await pcDbQuery(
        `UPDATE users SET pending_salary = pending_salary - ?, given_salary = given_salary + ? WHERE id = ?`,
        [amt, amt, editing.id]
      );
      setIsPaymentOpen(false);
      setPayAmt('');
      load();
    } catch (e: any) {
      setError('Payment failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const targetId = editing?.id;
    if (!targetId) return;
    setSaving(true);
    setError(null);
    try {
      await pcDbQuery(`DELETE FROM users WHERE id=?`, [targetId]);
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
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 300, backgroundColor: '#0f172a' }}>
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
              <Text className="text-3xl font-black text-white tracking-tight">Staff</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">{loading ? 'Updating...' : `${items.length} users`}</Text>
            </View>
          </View>
          <Pressable
            className="bg-emerald-500 h-10 px-4 rounded-full flex-row items-center justify-center active:bg-emerald-600 shadow-lg shadow-emerald-500/20 gap-2"
            onPress={startNew}
          >
            <Ionicons name="person-add" size={18} color="white" />
            <Text className="text-white font-bold text-[13px] uppercase tracking-wider">New</Text>
          </Pressable>
        </View>
      </View>

      {/* 2. KPI CARDS */}
      <View className="mb-6">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
          <View className="w-[140px]">
            <KPICard icon="people" value={stats.totalStaff} label="Staff Count" className="h-[100px]" />
          </View>
          <View className="w-[150px]">
            <KPICard icon="cash" value={`₹${stats.totalSalary.toFixed(0)}`} label="Monthly Salary" variant="warning" className="h-[100px]" />
          </View>
          <View className="w-[150px]">
            <KPICard icon="alert-circle" value={`₹${stats.totalPending.toFixed(0)}`} label="Pending" variant="danger" className="h-[100px]" />
          </View>
          <View className="w-[150px]">
            <KPICard icon="checkmark-circle" value={`₹${stats.totalGiven.toFixed(0)}`} label="Paid" variant="success" className="h-[100px]" />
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
            placeholder="Search staff..."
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
        {!!error && <Text className="text-rose-500 font-bold mt-2 text-xs text-center">{error}</Text>}
      </View>

      {/* 4. LIST */}
      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20">
        {loading && items.length === 0 ? (
          <View className="flex-1 items-center justify-center pt-20"><ActivityIndicator size="large" color="#10b981" /></View>
        ) : (
          <FlashList
            data={filtered}
            keyExtractor={(u) => String(u.id)}
            contentContainerStyle={{ padding: 20, paddingBottom: 100 }}
            estimatedItemSize={180}
            renderItem={({ item }) => (
              <StaffItem
                item={item}
                colors={colors}
                onEdit={() => startEdit(item)}
                onDelete={handleDelete}
                onAttendance={() => {
                  setEditing(item);
                  setIsAttendanceOpen(true);
                  loadAttendance(item.id, selectedMonth);
                }}
                onPay={() => {
                  setEditing(item);
                  setIsPaymentOpen(true);
                  setPayAmt(String(item.pending_salary || ''));
                }}
              />
            )}
            ListEmptyComponent={
              <View className="items-center justify-center py-20 opacity-50">
                <Ionicons name="people-outline" size={48} color="#94a3b8" />
                <Text className="text-slate-400 font-bold mt-4">No staff records found</Text>
              </View>
            }
          />
        )}
      </View>

      <BottomSheet
        visible={!!editing && !isAttendanceOpen && !isPaymentOpen}
        onClose={resetEdit}
        title={editing?.id ? 'Edit Staff' : 'New Staff'}
      >
        {editing && (
          <ScrollView className="p-5 pb-10" showsVerticalScrollIndicator={false}>
            <View className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 mb-6 shadow-sm">
              <TextField
                label="Full Name"
                value={editing.name ?? ''}
                onChangeText={(t) => setEditing((e) => e ? { ...e, name: t } : e)}
                className="h-12 mb-4"
              />

              <TextField
                label="PIN"
                value={editing.pin ?? ''}
                onChangeText={(t) => setEditing((e) => e ? { ...e, pin: t } : e)}
                keyboardType="numeric"
                secureTextEntry
                className="h-12 mb-4"
              />

              <Text className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3 pl-1">Role</Text>
              <View className="flex-row flex-wrap gap-2 mb-4">
                {ROLES.map((r) => (
                  <Button
                    key={r}
                    variant={editing.role === r ? 'primary' : 'secondary'}
                    onPress={() => setEditing((e) => e ? { ...e, role: r } : e)}
                    className="h-10 px-4 rounded-xl"
                  >
                    {r}
                  </Button>
                ))}
              </View>

              <TextField
                label="Salary (₹/month)"
                value={String(editing.salary ?? 0)}
                onChangeText={(t) => setEditing((e) => e ? { ...e, salary: parseFloat(t) || 0 } : e)}
                keyboardType="numeric"
                className="h-12"
              />
            </View>

            <View className="flex-row gap-2.5 mt-2 mb-10">
              <Button variant="secondary" onPress={resetEdit} className="flex-1 h-14 rounded-2xl">Cancel</Button>
              {!!editing.id && <Button variant="danger" onPress={handleDelete} className="flex-1 h-14 rounded-2xl">Delete</Button>}
              <Button onPress={handleSave} disabled={saving || !editing.name} className="flex-1 h-14 rounded-2xl">{saving ? 'Saving...' : 'Save'}</Button>
            </View>
          </ScrollView>
        )}
      </BottomSheet>

      {/* Attendance BottomSheet */}
      <BottomSheet
        visible={isAttendanceOpen}
        onClose={() => { setIsAttendanceOpen(false); setEditing(null); }}
        title={`Attendance: ${editing?.name}`}
      >
        <View className="p-5 pb-10">
          <View className="flex-row justify-between items-center mb-6">
            <View className="flex-row gap-2">
              <Button onPress={() => handleMarkAttendance(editing?.id!, 'PRESENT')} className="h-10 px-4 rounded-xl bg-emerald-500">Present</Button>
              <Button onPress={() => handleMarkAttendance(editing?.id!, 'ABSENT')} variant="danger" className="h-10 px-4 rounded-xl">Absent</Button>
            </View>
            <TextInput
              value={selectedMonth}
              onChangeText={(t) => {
                setSelectedMonth(t);
                if (editing?.id) loadAttendance(editing.id, t);
              }}
              placeholder="YYYY-MM"
              className="bg-slate-100 dark:bg-slate-800 px-3 py-2 rounded-lg text-slate-900 dark:text-white font-bold"
            />
          </View>

          <View className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 overflow-hidden min-h-[200px]">
            {attendance.length === 0 ? (
              <View className="p-10 items-center justify-center opacity-30">
                <Ionicons name="calendar-outline" size={48} color="#94a3b8" />
                <Text className="mt-2 font-bold text-slate-500">No records found</Text>
              </View>
            ) : (
              attendance.map((a: any) => (
                <View key={a.id} className="flex-row justify-between items-center p-4 border-b border-slate-50 dark:border-slate-800">
                  <View>
                    <Text className="font-black text-slate-900 dark:text-white">{new Date(a.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Text>
                    <Text className="text-[10px] text-slate-400 font-bold">{a.check_in ? new Date(a.check_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}</Text>
                  </View>
                  <Badge
                    label={a.status}
                    variant={a.status === 'PRESENT' ? 'success' : 'danger'}
                  />
                </View>
              ))
            )}
          </View>
        </View>
      </BottomSheet>

      {/* Payment BottomSheet */}
      <BottomSheet
        visible={isPaymentOpen}
        onClose={() => { setIsPaymentOpen(false); setEditing(null); }}
        title={`Pay Salary: ${editing?.name}`}
      >
        <View className="p-5 pb-10">
          <View className="bg-slate-50 dark:bg-slate-800/50 p-6 rounded-3xl items-center mb-6 border border-slate-100 dark:border-slate-800">
            <Text className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-1">Pending Amount</Text>
            <Text className="text-3xl font-black text-rose-500">₹{Number(editing?.pending_salary || 0).toFixed(0)}</Text>
          </View>

          <TextField
            label="Amount to Pay"
            value={payAmt}
            onChangeText={setPayAmt}
            keyboardType="numeric"
            className="mb-6"
          />

          <Text className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-3 ml-1">Payment Mode</Text>
          <View className="flex-row gap-2 mb-10">
            {['CASH', 'UPI', 'CARD'].map(m => (
              <Button
                key={m}
                variant={payMode === m ? 'primary' : 'secondary'}
                onPress={() => setPayMode(m)}
                className="flex-1 h-12 rounded-xl"
              >
                {m}
              </Button>
            ))}
          </View>

          <Button
            onPress={handlePaySalary}
            disabled={saving || !payAmt}
            className="h-14 rounded-2xl bg-emerald-500 shadow-lg shadow-emerald-500/20"
          >
            {saving ? 'Processing...' : 'Confirm Payment'}
          </Button>
        </View>
      </BottomSheet>
    </Screen>
  );
}
const StaffItem = memo(({ item, colors, onEdit, onDelete, onAttendance, onPay }: {
  item: UserRow,
  colors: any,
  onEdit: () => void,
  onDelete: () => void,
  onAttendance: () => void,
  onPay: () => void
}) => (
  <SwipeableCard
    onEdit={onEdit}
    onDelete={onDelete}
  >
    <Pressable
      className="bg-white dark:bg-slate-900 rounded-[24px] p-5 mb-3 border border-slate-100 dark:border-slate-800 shadow-sm active:bg-slate-50 dark:active:bg-slate-800 transition-colors"
      onPress={onEdit}
    >
      <View className="flex-row justify-between items-start mb-4">
        <View className="flex-row items-center gap-3">
          <View className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center">
            <Ionicons name="person" size={20} color={colors.text} />
          </View>
          <View>
            <Text className="text-[16px] font-black text-slate-900 dark:text-white mb-0.5">{item.name}</Text>
            <Text className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">
              {item.role}
            </Text>
          </View>
        </View>
        {item.role === 'ADMIN' ? (
          <Badge variant="primary" label="ADMIN" />
        ) : item.role === 'MANAGER' ? (
          <Badge variant="warning" label="MANAGER" />
        ) : (
          <Badge variant="muted" label="CASHIER" />
        )}
      </View>

      <View className="h-px bg-slate-100 dark:bg-slate-800 my-2" />

      <View className="flex-row gap-4 mt-2">
        <View className="flex-1 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
          <Text className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">Salary</Text>
          <Text className="text-[16px] font-black text-slate-700 dark:text-slate-300">₹{Number(item.salary || 0).toFixed(0)}</Text>
        </View>
        <View className="flex-1 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
          <Text className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">Pending</Text>
          <Text className={`text-[16px] font-black tabular-nums ${(item.pending_salary || 0) > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
            ₹{Number(item.pending_salary || 0).toFixed(0)}
          </Text>
        </View>
      </View>

      <View className="flex-row gap-2 mt-4">
        <Pressable
          onPress={onAttendance}
          className="flex-1 bg-blue-500/10 dark:bg-blue-500/20 py-2 rounded-xl flex-row items-center justify-center gap-1.5 border border-blue-500/10"
        >
          <Ionicons name="calendar-outline" size={14} color="#3b82f6" />
          <Text className="text-blue-600 dark:text-blue-400 font-bold text-[11px] uppercase">Attendance</Text>
        </Pressable>
        <Pressable
          onPress={onPay}
          className="flex-1 bg-emerald-500/10 dark:bg-emerald-500/20 py-2 rounded-xl flex-row items-center justify-center gap-1.5 border border-emerald-500/10"
        >
          <Ionicons name="cash-outline" size={14} color="#10b981" />
          <Text className="text-emerald-600 dark:text-emerald-400 font-bold text-[11px] uppercase">Pay Salary</Text>
        </Pressable>
      </View>
    </Pressable>
  </SwipeableCard>
));
