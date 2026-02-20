import { useEffect, useState, useMemo } from 'react';
import { FlatList, ScrollView, Text, View, Pressable, ActivityIndicator, StyleSheet, TextInput, Alert } from 'react-native';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { KPICard } from '../ui/KPICard';
import { BottomSheet } from '../ui/BottomSheet';
import { pcDbQuery } from '../api/pcClient';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

type SessionRow = {
  id: number;
  opened_at: string;
  closed_at?: string;
  opening_balance: number;
  closing_balance?: number;
  cash_sales?: number;
  drops?: number;
  payouts?: number;
  variance?: number;
  status: string;
  expected_cash?: number;
};

type TxRow = {
  id: number;
  session_id: number;
  type: string;
  amount: number;
  note?: string;
  created_at: string;
};

export function CashManagementScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<SessionRow | null>(null);
  const [txs, setTxs] = useState<TxRow[]>([]);

  // Tab State
  const [activeTab, setActiveTab] = useState<'SESSION' | 'CALCULATOR' | 'HISTORY'>('SESSION');

  // Session Form State
  const [openingBal, setOpeningBal] = useState('0');
  const [closingBal, setClosingBal] = useState('0');
  const [dropAmt, setDropAmt] = useState('');
  const [payoutAmt, setPayoutAmt] = useState('');
  const [payoutNote, setPayoutNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [showSessionForm, setShowSessionForm] = useState(false);

  // Calculator State
  const DENOMINATIONS = [500, 200, 100, 50, 20, 10, 5, 2, 1];
  const [counts, setCounts] = useState<Record<number, string>>({});

  const stats = useMemo(() => {
    const currentSession = activeSession ? 'OPEN' : 'CLOSED';
    const cashInHand = activeSession ? (activeSession.opening_balance || 0) + (activeSession.cash_sales || 0) - (activeSession.drops || 0) - (activeSession.payouts || 0) : 0;
    const todayVariance = sessions.filter(s => {
      const date = new Date(s.opened_at);
      const today = new Date();
      return date.toDateString() === today.toDateString();
    }).reduce((acc, s) => acc + (s.variance || 0), 0);
    const sessionCount = sessions.length;
    return { currentSession, cashInHand, todayVariance, sessionCount };
  }, [sessions, activeSession]);

  const calcTotal = useMemo(() => {
    return DENOMINATIONS.reduce((acc, d) => acc + (d * (parseInt(counts[d] || '0') || 0)), 0);
  }, [counts]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await pcDbQuery<SessionRow[]>(
        `SELECT id, opened_at, closed_at, opening_balance, closing_balance,
                cash_sales, drops, payouts, variance, status
         FROM cash_sessions
         ORDER BY opened_at DESC
         LIMIT 50`,
      );
      setSessions(data || []);
      const open = (data || []).find((s) => s.status === 'OPEN');
      if (open) {
        setActiveSession(open);
        loadTxs(open.id);
      } else {
        setActiveSession(null);
      }
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const loadTxs = async (sessionId: number) => {
    try {
      const data = await pcDbQuery<TxRow[]>(
        `SELECT id, session_id, type, amount, note, created_at
         FROM cash_transactions
         WHERE session_id = ?
         ORDER BY created_at DESC`,
        [sessionId],
      );
      setTxs(data || []);
    } catch { }
  };

  useEffect(() => { load(); }, []);

  const openSession = async () => {
    setSaving(true);
    setError(null);
    try {
      await pcDbQuery(
        `INSERT INTO cash_sessions (opened_at, opening_balance, status) VALUES (?, ?, 'OPEN')`,
        [new Date().toISOString(), parseFloat(openingBal) || 0],
      );
      setShowSessionForm(false);
      load();
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  const closeSession = async () => {
    if (!activeSession) return;
    setSaving(true);
    setError(null);
    try {
      const cb = parseFloat(closingBal) || 0;
      const expected = (activeSession.opening_balance || 0) + (activeSession.cash_sales || 0) - (activeSession.drops || 0) - (activeSession.payouts || 0);
      const variance = cb - expected;
      await pcDbQuery(
        `UPDATE cash_sessions SET closed_at=?, closing_balance=?, variance=?, status='CLOSED' WHERE id=?`,
        [new Date().toISOString(), cb, variance, activeSession.id],
      );
      load();
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  const addDrop = async () => {
    if (!activeSession || !dropAmt) return;
    setSaving(true);
    try {
      const amt = parseFloat(dropAmt) || 0;
      await pcDbQuery(
        `INSERT INTO cash_transactions (session_id, type, amount, created_at) VALUES (?, 'DROP', ?, ?)`,
        [activeSession.id, amt, new Date().toISOString()],
      );
      await pcDbQuery(`UPDATE cash_sessions SET drops = COALESCE(drops,0) + ? WHERE id = ?`, [amt, activeSession.id]);
      setDropAmt('');
      load();
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  const addPayout = async () => {
    if (!activeSession || !payoutAmt) return;
    setSaving(true);
    try {
      const amt = parseFloat(payoutAmt) || 0;
      await pcDbQuery(
        `INSERT INTO cash_transactions (session_id, type, amount, note, created_at) VALUES (?, 'PAYOUT', ?, ?, ?)`,
        [activeSession.id, amt, payoutNote || null, new Date().toISOString()],
      );
      await pcDbQuery(`UPDATE cash_sessions SET payouts = COALESCE(payouts,0) + ? WHERE id = ?`, [amt, activeSession.id]);
      setPayoutAmt('');
      setPayoutNote('');
      load();
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  const applyCalculator = () => {
    setClosingBal(calcTotal.toString());
    setActiveTab('SESSION');
  };

  const generatePDF = async (s: SessionRow) => {
    try {
      const html = `
        <html>
          <body style="font-family: Helvetica, sans-serif; padding: 40px;">
            <h1 style="text-align:center; text-transform:uppercase; color: #333; margin-bottom: 5px;">Cash Session Report</h1>
            <div style="text-align:center; color: #666; font-size: 12px; margin-bottom: 30px;">
              Session #${s.id} • ${new Date(s.opened_at).toLocaleString()}
            </div>

            <div style="background: #f8fafc; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0;">
              <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
                <span>Opening Balance</span>
                <strong>₹${Number(s.opening_balance).toFixed(2)}</strong>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 10px; color: #10b981;">
                <span>+ Cash Sales</span>
                <strong>₹${Number(s.cash_sales || 0).toFixed(2)}</strong>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 10px; color: #f43f5e;">
                <span>- Drops</span>
                <strong>₹${Number(s.drops || 0).toFixed(2)}</strong>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 10px; color: #f43f5e;">
                <span>- Payouts</span>
                <strong>₹${Number(s.payouts || 0).toFixed(2)}</strong>
              </div>
              <hr style="border: 0; border-top: 1px dashed #cbd5e1; margin: 15px 0;">
              <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
                <span>Expected Cash</span>
                <strong>₹${(Number(s.opening_balance) + Number(s.cash_sales || 0) - Number(s.drops || 0) - Number(s.payouts || 0)).toFixed(2)}</strong>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
                <span>Actual Closing</span>
                <strong>₹${Number(s.closing_balance || 0).toFixed(2)}</strong>
              </div>
              <div style="display: flex; justify-content: space-between; margin-top: 15px; font-size: 18px; font-weight: bold; color: ${Number(s.variance || 0) >= 0 ? '#10b981' : '#f43f5e'}">
                <span>Variance</span>
                <span>${Number(s.variance || 0) > 0 ? '+' : ''}${Number(s.variance || 0).toFixed(2)}</span>
              </div>
            </div>

            <div style="margin-top: 50px; text-align: center; color: #94a3b8; font-size: 10px;">
              Generated by PantherPOS Mobile<br/>
              Authorized Signature _______________________
            </div>
          </body>
        </html>
      `;
      const { uri } = await import('expo-print').then(m => m.printToFileAsync({ html }));
      await import('expo-sharing').then(m => m.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' }));
    } catch (e) {
      Alert.alert('Error', 'Failed to generate PDF');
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
              <Text className="text-3xl font-black text-white tracking-tight">Cash Mgmt</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">
                {activeSession ? 'Tracking Active' : 'No Open Session'}
              </Text>
            </View>
          </View>
          <Pressable
            className="bg-emerald-500 h-10 px-4 rounded-full flex-row items-center justify-center active:bg-emerald-600 shadow-lg shadow-emerald-500/20 gap-2"
            onPress={() => setShowSessionForm(true)}
            disabled={!!activeSession}
            style={{ opacity: !!activeSession ? 0.5 : 1 }}
          >
            <Ionicons name="add" size={20} color="white" />
            <Text className="text-white font-bold text-[13px] uppercase tracking-wider">Open</Text>
          </Pressable>
        </View>

        {/* TABS */}
        <View className="flex-row bg-white/10 p-1 rounded-xl mt-4">
          {(['SESSION', 'CALCULATOR', 'HISTORY'] as const).map(tab => (
            <Pressable
              key={tab}
              onPress={() => setActiveTab(tab)}
              className={`flex-1 items-center justify-center py-2.5 rounded-lg ${activeTab === tab ? 'bg-white shadow-sm' : ''}`}
            >
              <Text className={`text-[11px] font-black uppercase tracking-wider ${activeTab === tab ? 'text-slate-900' : 'text-slate-400'}`}>
                {tab}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20">
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 100 }}>

          {/* === TAB: SESSION === */}
          {activeTab === 'SESSION' && (
            <>
              {/* KPI ROW */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-6 -mx-2 px-2" contentContainerStyle={{ gap: 10 }}>
                <KPICard icon="cash" value={`₹${stats.cashInHand.toFixed(0)}`} label="In Hand" className="w-[110px] h-[80px]" />
                <KPICard icon="alert-circle" value={`₹${stats.todayVariance.toFixed(0)}`} label="Variance" variant={stats.todayVariance >= 0 ? 'success' : 'danger'} className="w-[110px] h-[80px]" />
                <KPICard icon="list" value={stats.sessionCount} label="Sessions" className="w-[110px] h-[80px]" />
              </ScrollView>

              {activeSession ? (
                <View className="gap-4">
                  <View className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-100 dark:border-slate-800 shadow-sm">
                    <Text className="text-[16px] font-black text-slate-900 dark:text-white mb-4">Manage Session</Text>
                    <View className="flex-row justify-between mb-2">
                      <Text className="text-slate-500 text-xs">Opening Balance</Text>
                      <Text className="font-bold dark:text-white">₹{Number(activeSession.opening_balance).toFixed(2)}</Text>
                    </View>
                    <View className="flex-row justify-between mb-2">
                      <Text className="text-slate-500 text-xs">Sales</Text>
                      <Text className="font-bold text-emerald-600">₹{Number(activeSession.cash_sales || 0).toFixed(2)}</Text>
                    </View>
                    <View className="flex-row justify-between mb-4">
                      <Text className="text-slate-500 text-xs">Expected Cash</Text>
                      <Text className="font-black text-lg dark:text-white">₹{stats.cashInHand.toFixed(2)}</Text>
                    </View>

                    <View className="flex-row gap-2 mb-4">
                      <View className="flex-1">
                        <TextField value={dropAmt} onChangeText={setDropAmt} placeholder="Drop amount" keyboardType="numeric" className="h-10 mb-2" />
                        <Button variant="secondary" onPress={addDrop} disabled={saving || !dropAmt} className="h-10 rounded-xl">Drop</Button>
                      </View>
                      <View className="flex-1">
                        <TextField value={payoutAmt} onChangeText={setPayoutAmt} placeholder="Payout amount" keyboardType="numeric" className="h-10 mb-2" />
                        <Button variant="secondary" onPress={addPayout} disabled={saving || !payoutAmt} className="h-10 rounded-xl">Payout</Button>
                      </View>
                    </View>

                    <View className="pt-4 border-t border-slate-100 dark:border-slate-800">
                      <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Close Drawer</Text>
                      <TextField value={closingBal} onChangeText={setClosingBal} placeholder="Enter closing cash..." keyboardType="numeric" className="h-12 mb-3" inputClassName="font-bold" />
                      <Button variant="danger" onPress={closeSession} disabled={saving} className="h-12 rounded-2xl">Finalize & Close</Button>
                      <Text className="text-center text-[10px] text-slate-400 mt-2">
                        Variance: ₹{(parseFloat(closingBal || '0') - stats.cashInHand).toFixed(2)}
                      </Text>
                    </View>
                  </View>

                  <Text className="text-[12px] font-black text-slate-400 uppercase tracking-widest pl-1">Recent Transactions</Text>
                  {txs.map((tx) => (
                    <View key={tx.id} className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex-row justify-between items-center">
                      <View className="flex-row items-center gap-3">
                        <Badge variant={tx.type === 'DROP' ? 'warning' : 'danger'} label={tx.type} />
                        <View>
                          <Text className="font-bold text-slate-900 dark:text-white">₹{Number(tx.amount).toFixed(2)}</Text>
                          <Text className="text-[10px] text-slate-400">{new Date(tx.created_at).toLocaleTimeString()}</Text>
                        </View>
                      </View>
                      {tx.note && <Text className="text-xs text-slate-500">{tx.note}</Text>}
                    </View>
                  ))}
                </View>
              ) : (
                <View className="items-center justify-center py-20 opacity-50">
                  <Ionicons name="moon-outline" size={48} color="#94a3b8" />
                  <Text className="text-slate-400 font-bold mt-4">No active session</Text>
                </View>
              )}
            </>
          )}

          {/* === TAB: CALCULATOR === */}
          {activeTab === 'CALCULATOR' && (
            <View className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-100 dark:border-slate-800 shadow-sm">
              <View className="flex-row justify-between items-end mb-6">
                <View>
                  <Text className="text-[12px] font-bold text-slate-400 uppercase tracking-widest">Total Counts</Text>
                  <Text className="text-3xl font-black text-emerald-600 dark:text-emerald-400">₹{calcTotal.toLocaleString('en-IN')}</Text>
                </View>
                <Button onPress={() => setCounts({})} variant="secondary" className="h-8 px-3 rounded-lg"><Text className="text-xs font-bold">Clear</Text></Button>
              </View>

              {DENOMINATIONS.map(denom => (
                <View key={denom} className="flex-row items-center mb-3 gap-3">
                  <View className="w-16 bg-slate-50 dark:bg-slate-800 py-2 rounded-lg items-center">
                    <Text className="font-bold text-slate-700 dark:text-slate-300">₹{denom}</Text>
                  </View>
                  <Text className="text-slate-300">x</Text>
                  <TextInput
                    className="flex-1 bg-slate-50 dark:bg-slate-800 h-10 rounded-lg px-3 font-bold text-slate-900 dark:text-white text-center"
                    keyboardType="numeric"
                    placeholder="0"
                    value={counts[denom]}
                    onChangeText={t => setCounts(p => ({ ...p, [denom]: t }))}
                  />
                  <Text className="text-slate-300">=</Text>
                  <Text className="w-20 text-right font-black text-slate-900 dark:text-white">
                    ₹{((parseInt(counts[denom] || '0') || 0) * denom).toLocaleString()}
                  </Text>
                </View>
              ))}

              <Button
                variant="primary"
                className="mt-6 h-14 rounded-2xl"
                disabled={!activeSession}
                onPress={applyCalculator}
              >
                Apply to Closing Balance
              </Button>
              {!activeSession && <Text className="text-center text-xs text-rose-500 mt-2">Open a session to apply</Text>}
            </View>
          )}

          {/* === TAB: HISTORY === */}
          {activeTab === 'HISTORY' && (
            <View className="gap-3">
              {sessions.filter(s => s.status === 'CLOSED').map(s => (
                <View key={s.id} className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 flex-row justify-between items-center">
                  <View>
                    <Text className="font-bold text-slate-900 dark:text-white text-[13px]">{new Date(s.opened_at).toLocaleDateString()} {new Date(s.opened_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                    <View className="flex-row gap-2 mt-1">
                      <Badge variant="muted" label={`Open: ₹${s.opening_balance}`} />
                      <Badge variant="muted" label={`Close: ₹${s.closing_balance}`} />
                    </View>
                  </View>
                  <View className="items-end gap-2">
                    <Text className={`font-black ${Number(s.variance) >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {Number(s.variance) > 0 ? '+' : ''}{Number(s.variance).toFixed(2)} Var
                    </Text>
                    <Pressable onPress={() => generatePDF(s)} className="bg-slate-100 dark:bg-slate-800 p-2 rounded-lg">
                      <Ionicons name="download-outline" size={16} color="#64748b" />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          )}

        </ScrollView>
      </View>

      <BottomSheet
        visible={showSessionForm}
        onClose={() => setShowSessionForm(false)}
        title="Open Cash Session"
      >
        <View className="p-5">
          <TextField
            label="Opening Balance (₹)"
            value={openingBal}
            onChangeText={setOpeningBal}
            keyboardType="numeric"
            className="h-12 mb-4"
          />
          <Button onPress={openSession} disabled={saving} className="h-14 rounded-2xl">
            {saving ? 'Opening...' : 'Open Drawer Session'}
          </Button>
        </View>
      </BottomSheet>
    </Screen>
  );
}
