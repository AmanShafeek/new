import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Screen } from '../ui/Screen';
import { useThemeMode } from '../theme/ThemeProvider';
import { TextField } from '../ui/TextField';
import { pcDbQuery } from '../api/pcClient';
import { Button } from '../ui/Button';

type VoucherRow = {
  id: number;
  voucher_number: string;
  type: string;
  date: string;
  debit_ledger: string;
  credit_ledger: string;
  amount: number;
  narration?: string;
};

const VOUCHER_TYPES = ['PAYMENT', 'RECEIPT', 'JOURNAL', 'CONTRA', 'SALES', 'PURCHASE'];

export function VouchersScreen() {
  const { colors } = useThemeMode();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<VoucherRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<VoucherRow> | null>(null);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter(
      (r) =>
        r.voucher_number.toLowerCase().includes(s) ||
        r.type.toLowerCase().includes(s) ||
        (r.narration || '').toLowerCase().includes(s),
    );
  }, [items, q]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await pcDbQuery<VoucherRow[]>(
        `SELECT id, voucher_number, type, date, debit_ledger, credit_ledger, amount, narration
         FROM vouchers
         ORDER BY date DESC, id DESC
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
      voucher_number: `V-${Date.now()}`,
      type: 'PAYMENT',
      date: new Date().toISOString().slice(0, 10),
      debit_ledger: '',
      credit_ledger: '',
      amount: 0,
      narration: '',
    });
  const startEdit = (v: VoucherRow) => setEditing({ ...v });
  const resetEdit = () => setEditing(null);

  const typeColor = (t: string) => {
    if (t === 'RECEIPT' || t === 'SALES') return colors.primary;
    if (t === 'PAYMENT' || t === 'PURCHASE') return colors.danger;
    return colors.warning;
  };

  const handleSave = async () => {
    if (!editing || !editing.voucher_number) return;
    setSaving(true);
    setError(null);
    try {
      if (!editing.id) {
        await pcDbQuery(
          `INSERT INTO vouchers (voucher_number, type, date, debit_ledger, credit_ledger, amount, narration, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            editing.voucher_number,
            editing.type || 'PAYMENT',
            editing.date || new Date().toISOString().slice(0, 10),
            editing.debit_ledger || '',
            editing.credit_ledger || '',
            editing.amount || 0,
            editing.narration || null,
            new Date().toISOString(),
          ],
        );
      } else {
        await pcDbQuery(
          `UPDATE vouchers SET voucher_number=?, type=?, date=?, debit_ledger=?, credit_ledger=?, amount=?, narration=? WHERE id=?`,
          [
            editing.voucher_number,
            editing.type || 'PAYMENT',
            editing.date || new Date().toISOString().slice(0, 10),
            editing.debit_ledger || '',
            editing.credit_ledger || '',
            editing.amount || 0,
            editing.narration || null,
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
      await pcDbQuery(`DELETE FROM vouchers WHERE id=?`, [editing.id]);
      resetEdit();
      load();
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen className="bg-bg">
      <View className="p-5 pb-3">
        <Text className="text-[22px] font-bold text-text-main tracking-tight">Vouchers</Text>
        <Text className="text-[13px] text-text-muted mt-1.5 font-bold">
          {loading ? 'Loading…' : `${items.length} entries`}
        </Text>
        <View className="h-3" />
        <TextField value={q} onChangeText={setQ} placeholder="Search voucher#, type…" autoCapitalize="none" autoCorrect={false} />
        {!!error && <Text className="text-danger font-bold mt-2.5">{error}</Text>}
        <View className="h-2" />
        <Button variant="secondary" onPress={startNew}>+ New Voucher</Button>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(r) => String(r.id)}
        contentContainerClassName="p-3 pt-0 pb-32"
        renderItem={({ item }) => (
          <View className="flex-row items-center p-3 rounded-lg border border-border bg-surface/5 mb-2.5">
            <View className="flex-1">
              <Text className="text-text-main font-bold">{item.voucher_number}</Text>
              <Text className="text-[11px] font-bold mt-1" style={{ color: typeColor(item.type) }}>{item.type}</Text>
              <Text className="text-text-muted font-bold text-[11px] mt-0.5">
                Dr: {item.debit_ledger || '—'} → Cr: {item.credit_ledger || '—'}
              </Text>
              {!!item.narration && <Text className="text-text-muted font-bold text-[11px] mt-0.5" numberOfLines={1}>{item.narration}</Text>}
            </View>
            <View className="items-end">
              <Text className="text-text-main font-bold text-base">₹{Number(item.amount || 0).toFixed(2)}</Text>
              <Text className="text-text-muted font-bold text-[11px] mt-0.5">{item.date}</Text>
              <Button variant="secondary" onPress={() => startEdit(item)} className="mt-1.5 py-1.5 px-2 h-auto">
                <Text className="text-xs font-bold">Edit</Text>
              </Button>
            </View>
          </View>
        )}
      />

      {editing && (
        <View className="absolute inset-0 bg-black/60 justify-center p-4">
          <View className="bg-bg rounded-2xl border border-border p-4 max-h-[70%]">
            <ScrollView>
              <Text className="text-text-main font-bold text-sm mb-2">{editing.id ? 'Edit Voucher' : 'New Voucher'}</Text>
              <Text className="text-text-muted text-[11px] font-bold tracking-widest uppercase mt-2 mb-1">Voucher #</Text>
              <TextField value={editing.voucher_number ?? ''} onChangeText={(t) => setEditing((e) => e ? { ...e, voucher_number: t } : e)} />
              <Text className="text-text-muted text-[11px] font-bold tracking-widest uppercase mt-2 mb-1">Type</Text>
              <View className="flex-row flex-wrap gap-1.5 margin-bottom-1.5">
                {VOUCHER_TYPES.map((v) => (
                  <Button key={v} variant={editing.type === v ? 'primary' : 'secondary'} onPress={() => setEditing((e) => e ? { ...e, type: v } : e)} className="h-8 px-2.5 mr-1.5 mb-1.5">
                    <Text className="text-[11px] font-bold">{v}</Text>
                  </Button>
                ))}
              </View>
              <Text className="text-text-muted text-[11px] font-bold tracking-widest uppercase mt-2 mb-1">Date (YYYY-MM-DD)</Text>
              <TextField value={editing.date ?? ''} onChangeText={(t) => setEditing((e) => e ? { ...e, date: t } : e)} />
              <Text className="text-text-muted text-[11px] font-bold tracking-widest uppercase mt-2 mb-1">Debit Ledger</Text>
              <TextField value={editing.debit_ledger ?? ''} onChangeText={(t) => setEditing((e) => e ? { ...e, debit_ledger: t } : e)} />
              <Text className="text-text-muted text-[11px] font-bold tracking-widest uppercase mt-2 mb-1">Credit Ledger</Text>
              <TextField value={editing.credit_ledger ?? ''} onChangeText={(t) => setEditing((e) => e ? { ...e, credit_ledger: t } : e)} />
              <Text className="text-text-muted text-[11px] font-bold tracking-widest uppercase mt-2 mb-1">Amount (₹)</Text>
              <TextField value={String(editing.amount ?? 0)} onChangeText={(t) => setEditing((e) => e ? { ...e, amount: parseFloat(t) || 0 } : e)} keyboardType="numeric" />
              <Text className="text-text-muted text-[11px] font-bold tracking-widest uppercase mt-2 mb-1">Narration</Text>
              <TextField value={editing.narration ?? ''} onChangeText={(t) => setEditing((e) => e ? { ...e, narration: t } : e)} multiline className="min-h-[50px]" />
              <View className="flex-row gap-2 mt-3 mb-5">
                <Button variant="secondary" onPress={resetEdit} className="flex-1">Cancel</Button>
                {!!editing.id && <Button variant="danger" onPress={handleDelete} className="flex-1">Delete</Button>}
                <Button onPress={handleSave} disabled={saving || !editing.voucher_number} className="flex-1">{saving ? 'Saving…' : 'Save'}</Button>
              </View>
            </ScrollView>
          </View>
        </View>
      )}
    </Screen>
  );
}
