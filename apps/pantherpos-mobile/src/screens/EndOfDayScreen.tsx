import { useEffect, useState, useMemo } from 'react';
import { ScrollView, Text, View, StyleSheet, ActivityIndicator, Pressable, Alert } from 'react-native';
import { Screen } from '../ui/Screen';
import { Button } from '../ui/Button';
import { TextField } from '../ui/TextField';
import { pcDbQuery } from '../api/pcClient';
import { useThemeMode } from '../theme/ThemeProvider';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { KPICard } from '../ui/KPICard';
import { Badge } from '../ui/Badge';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';
import { printAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';

type SessionSummary = {
  sessionId: number;
  openedAt: string;
  openingBal: number;
  cashSales: number;
  cardSales: number;
  upiSales: number;
  totalSales: number;
  billCount: number;
  drops: number;
  payouts: number;
  expectedCash: number;
  closedAt?: string;
  closingBal?: number;
  variance?: number;
  user?: string;
};

export function EndOfDayScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();

  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [countedCash, setCountedCash] = useState('');
  const [closing, setClosing] = useState(false);
  const [success, setSuccess] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      // Find active session
      const sessions = await pcDbQuery<any[]>(
        `SELECT id, opened_at, opening_balance, drops, payouts
         FROM cash_sessions WHERE status = 'OPEN' LIMIT 1`,
      );
      if (!sessions?.length) {
        setSummary(null);
        setLoading(false);
        return;
      }

      const s = sessions[0];
      const today = new Date().toISOString().slice(0, 10);

      const [salesRow] = await pcDbQuery<any[]>(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(total),0) AS total
         FROM bills WHERE date(date) >= date(?) AND (status='PAID' OR status IS NULL)`,
        [s.opened_at], // sales since session open
      );

      const tenders = await pcDbQuery<{ mode: string; total: number }[]>(
        `SELECT bt.mode, COALESCE(SUM(bt.amount),0) AS total
         FROM bill_tenders bt
         JOIN bills b ON b.id = bt.bill_id
         WHERE date(b.date) >= date(?) AND (b.status='PAID' OR b.status IS NULL)
         GROUP BY bt.mode`,
        [s.opened_at],
      );

      const tenderMap: Record<string, number> = {};
      for (const t of tenders || []) tenderMap[t.mode] = Number(t.total || 0);

      const cashSales = tenderMap.CASH || 0;
      const expectedCash = Number(s.opening_balance || 0) + cashSales - Number(s.drops || 0) - Number(s.payouts || 0);

      setSummary({
        sessionId: s.id,
        openedAt: s.opened_at,
        openingBal: Number(s.opening_balance || 0),
        cashSales,
        cardSales: tenderMap.CARD || 0,
        upiSales: tenderMap.UPI || 0,
        totalSales: Number(salesRow?.total || 0),
        billCount: Number(salesRow?.cnt || 0),
        drops: Number(s.drops || 0),
        payouts: Number(s.payouts || 0),
        expectedCash,
        user: 'Admin' // TODO: Get actual user
      });
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const checkForPendingBills = async (): Promise<boolean> => {
    try {
      const res = await pcDbQuery<{ cnt: number }[]>(`SELECT COUNT(*) as cnt FROM bills WHERE status IN ('PARKED', 'HOLD')`);
      if (res && res[0].cnt > 0) {
        return new Promise((resolve) => {
          Alert.alert(
            'Pending Bills Warning',
            `There are ${res[0].cnt} Parked/Held bills. Closing the register will not delete them, but they should ideally be cleared first.\n\nContinue Closing?`,
            [
              { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
              { text: 'Continue Anyway', style: 'destructive', onPress: () => resolve(true) }
            ]
          );
        });
      }
      return true;
    } catch (e) {
      console.error(e);
      return true; // proceed on error
    }
  };

  const closeRegister = async () => {
    if (!summary) return;

    // 1. Check Pending Bills
    const canProceed = await checkForPendingBills();
    if (!canProceed) return;

    setClosing(true);
    setMsg(null);
    setError(null);
    try {
      const counted = parseFloat(countedCash) || 0;
      const variance = counted - summary.expectedCash;
      const closedAt = new Date().toISOString();

      await pcDbQuery(
        `UPDATE cash_sessions SET closed_at=?, closing_balance=?, expected_cash=?, variance=?, status='CLOSED' WHERE id=?`,
        [closedAt, counted, summary.expectedCash, variance, summary.sessionId],
      );

      // Update local state for success view
      setSummary(prev => prev ? ({ ...prev, closedAt, closingBal: counted, variance }) : null);
      setSuccess(true);

    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setClosing(false);
    }
  };

  const generatePDF = async () => {
    if (!summary || !summary.closedAt) return;

    const html = `
        <html>
        <head>
            <style>
                body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 20px; max-width: 400px; margin: 0 auto; }
                h1, h2, h3 { text-align: center; margin: 5px 0; }
                .header { margin-bottom: 20px; border-bottom: 1px dashed #000; padding-bottom: 10px; }
                .row { display: flex; justify-content: space-between; margin-bottom: 5px; font-size: 14px; }
                .bold { font-weight: bold; }
                .total-row { border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 5px 0; margin: 10px 0; font-weight: bold; font-size: 16px; }
                .section-title { font-weight: bold; text-decoration: underline; margin-top: 15px; margin-bottom: 5px; font-size: 12px; text-transform: uppercase; }
                .footer { text-align: center; margin-top: 30px; font-size: 12px; color: #555; }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>Z-REPORT</h1>
                <h2>End of Day Summary</h2>
                <div style="text-align:center; font-size: 12px; margin-top:5px;">${new Date(summary.closedAt).toLocaleString()}</div>
                <div style="text-align:center; font-size: 12px;">Session #${summary.sessionId}</div>
            </div>

            <div class="row"><span class="bold">Opened:</span> <span>${new Date(summary.openedAt).toLocaleString()}</span></div>
            <div class="row"><span class="bold">Closed:</span> <span>${new Date(summary.closedAt).toLocaleString()}</span></div>
            
            <div class="section-title">Sales Summary</div>
            <div class="row"><span>Bill Count:</span> <span>${summary.billCount}</span></div>
            <div class="row"><span>Cash Sales:</span> <span>₹${summary.cashSales.toFixed(2)}</span></div>
            <div class="row"><span>Card Sales:</span> <span>₹${summary.cardSales.toFixed(2)}</span></div>
            <div class="row"><span>UPI Sales:</span> <span>₹${summary.upiSales.toFixed(2)}</span></div>
            <div class="total-row">
                <span>TOTAL SALES</span>
                <span>₹${summary.totalSales.toFixed(2)}</span>
            </div>

            <div class="section-title">Cash Reconciliation</div>
            <div class="row"><span>Opening Balance:</span> <span>₹${summary.openingBal.toFixed(2)}</span></div>
            <div class="row"><span>+ Cash Sales:</span> <span>₹${summary.cashSales.toFixed(2)}</span></div>
            <div class="row"><span>- Drops/Payouts:</span> <span>₹${(summary.drops + summary.payouts).toFixed(2)}</span></div>
            <div class="row" style="border-top:1px dashed #ccc; margin-top:5px; padding-top:5px;"><span class="bold">Expected Cash:</span> <span class="bold">₹${summary.expectedCash.toFixed(2)}</span></div>
            <div class="row"><span class="bold">Actual Count:</span> <span class="bold">₹${(summary.closingBal || 0).toFixed(2)}</span></div>
            <div class="row" style="margin-top:5px;">
                <span class="bold">VARIANCE:</span> 
                <span class="bold" style="color: ${(summary.variance || 0) < 0 ? 'red' : 'green'}">
                    ₹${(summary.variance || 0).toFixed(2)}
                </span>
            </div>

            <div class="footer">
                <p>Generated by PantherPOS Mobile</p>
            </div>
        </body>
        </html>
      `;

    try {
      const { uri } = await printAsync({ html });
      // printAsync handles sharing/printing natively on Android/iOS usually, but we can also explictly share if needed
      // For this flow, printAsync brings up the system print dialog which includes "Save as PDF"
    } catch (e) {
      Alert.alert('Error', 'Failed to generate PDF');
    }
  };

  const fmt = (n: number) => `₹${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const variance = summary ? (parseFloat(countedCash) || 0) - summary.expectedCash : 0;

  if (success && summary) {
    return (
      <Screen className="bg-slate-50 dark:bg-slate-950">
        <View className="flex-1 items-center justify-center p-6">
          <View className="w-24 h-24 bg-emerald-100 rounded-full items-center justify-center mb-6">
            <Ionicons name="checkmark" size={48} color="#10b981" />
          </View>
          <Text className="text-3xl font-black text-slate-900 dark:text-white mb-2 text-center">Session Closed</Text>
          <Text className="text-slate-500 text-center mb-10 font-medium">
            The register has been successfully closed.{'\n'}
            Variance: <Text className={`${(summary.variance || 0) < 0 ? 'text-rose-500' : 'text-emerald-500'} font-bold`}>{fmt(summary.variance || 0)}</Text>
          </Text>

          <Button onPress={generatePDF} className="w-full h-14 rounded-2xl mb-4" variant="primary">
            <View className="flex-row items-center gap-2">
              <Ionicons name="print-outline" size={20} color="white" />
              <Text className="text-white font-bold text-lg">Print Z-Report</Text>
            </View>
          </Button>

          <Button onPress={() => navigation.navigate('Dashboard')} className="w-full h-14 rounded-2xl" variant="secondary">
            Go to Dashboard
          </Button>
        </View>
      </Screen>
    );
  }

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
              <Text className="text-3xl font-black text-white tracking-tight">End of Day</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">Register Closing</Text>
            </View>
          </View>
          <Pressable
            className="bg-emerald-500 h-10 px-4 rounded-full flex-row items-center justify-center active:bg-emerald-600 shadow-lg shadow-emerald-500/20 gap-2"
            onPress={load}
          >
            <Ionicons name="refresh" size={18} color="white" />
            <Text className="text-white font-bold text-[13px] uppercase tracking-wider">Refresh</Text>
          </Pressable>
        </View>
      </View>

      {/* 2. KPI CARDS */}
      {summary && (
        <View className="mb-6">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
            <View className="w-[150px]">
              <KPICard icon="cash" value={fmt(summary.totalSales)} label="Total Sales" className="h-[100px]" />
            </View>
            <View className="w-[150px]">
              <KPICard icon="wallet" value={fmt(summary.cashSales)} label="Cash Sales" variant="warning" className="h-[100px]" />
            </View>
            <View className="w-[150px]">
              <KPICard icon="calculator" value={fmt(summary.expectedCash)} label="Expected Cash" variant="success" className="h-[100px]" />
            </View>
            <View className="w-[150px]">
              <KPICard icon="receipt" value={summary.billCount} label="Bills Today" className="h-[100px]" />
            </View>
          </ScrollView>
        </View>
      )}

      {/* 3. CONTENT AREA */}
      <ScrollView className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20" contentContainerStyle={{ padding: 24, paddingBottom: 100 }}>
        {!!error && (
          <View className="bg-rose-50 dark:bg-rose-900/10 p-4 rounded-2xl border border-rose-100 dark:border-rose-900/20 mb-6 flex-row items-center gap-3">
            <Ionicons name="alert-circle" size={20} color="#e11d48" />
            <Text className="text-rose-600 dark:text-rose-400 font-bold flex-1">{error}</Text>
          </View>
        )}

        {!summary && !loading && (
          <View className="items-center justify-center py-20 bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 border-dashed">
            <Ionicons name="lock-closed-outline" size={48} color="#94a3b8" />
            <Text className="text-slate-900 dark:text-white font-black text-lg mt-4 text-center">No Open Session</Text>
            <Text className="text-slate-400 font-bold mt-1.5 text-center px-10">Open a cash drawer session from Cash Management first.</Text>
            <Button
              className="mt-6 px-8"
              onPress={() => navigation.navigate('More' as any, { screen: 'CashManagement' })}
            >
              Go to Cash Management
            </Button>
          </View>
        )}

        {summary && (
          <>
            {/* X Report Card */}
            <View className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-sm mb-6">
              <View className="flex-row items-center gap-3 mb-6">
                <View className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-900/20 items-center justify-center">
                  <Ionicons name="document-text" size={20} color="#6366f1" />
                </View>
                <View>
                  <Text className="text-slate-900 dark:text-white font-black text-lg">X Report</Text>
                  <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest">Current Session Details</Text>
                </View>
              </View>

              <View className="gap-2">
                <View className="flex-row justify-between py-1.5"><Text className="text-slate-400 font-bold">Opened</Text><Text className="text-slate-700 dark:text-slate-300 font-black">{new Date(summary.openedAt).toLocaleString()}</Text></View>
                <View className="flex-row justify-between py-1.5"><Text className="text-slate-400 font-bold">Opening Bal</Text><Text className="text-slate-700 dark:text-slate-300 font-black">{fmt(summary.openingBal)}</Text></View>
                <View className="flex-row justify-between py-1.5"><Text className="text-slate-400 font-bold">Total Sales</Text><Text className="text-slate-700 dark:text-slate-300 font-black">{fmt(summary.totalSales)}</Text></View>

                <View className="h-px bg-slate-100 dark:bg-slate-800 my-2" />

                <Text className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Payment Modes</Text>
                <View className="flex-row justify-between py-1"><Text className="text-slate-400 font-bold">Cash</Text><Text className="text-slate-700 dark:text-slate-300 font-black">{fmt(summary.cashSales)}</Text></View>
                <View className="flex-row justify-between py-1"><Text className="text-slate-400 font-bold">Card</Text><Text className="text-slate-700 dark:text-slate-300 font-black">{fmt(summary.cardSales)}</Text></View>
                <View className="flex-row justify-between py-1"><Text className="text-slate-400 font-bold">UPI</Text><Text className="text-slate-700 dark:text-slate-300 font-black">{fmt(summary.upiSales)}</Text></View>

                <View className="h-px bg-slate-100 dark:bg-slate-800 my-2" />

                <View className="flex-row justify-between py-1"><Text className="text-slate-400 font-bold">Drops/Payouts</Text><Text className="text-rose-500 font-black">-{fmt(summary.drops + summary.payouts)}</Text></View>
                <View className="flex-row justify-between py-3 mt-1 bg-slate-50 dark:bg-slate-800/50 px-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                  <Text className="text-slate-900 dark:text-white font-black">Expected Drawer</Text>
                  <Text className="text-emerald-500 font-black text-lg">{fmt(summary.expectedCash)}</Text>
                </View>
              </View>
            </View>

            {/* Z Report Card / Close Action */}
            <View className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-xl mb-10">
              <View className="flex-row items-center gap-3 mb-6">
                <View className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-900/20 items-center justify-center">
                  <Ionicons name="power" size={20} color="#f43f5e" />
                </View>
                <View>
                  <Text className="text-slate-900 dark:text-white font-black text-lg">Z Report</Text>
                  <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest">Close Register</Text>
                </View>
              </View>

              <TextField
                label="Counted Cash in Drawer (₹)"
                value={countedCash}
                onChangeText={setCountedCash}
                keyboardType="numeric"
                placeholder="0.00"
                className="h-16 mb-4"
                inputClassName="text-2xl font-black text-center"
              />

              {countedCash !== '' && (
                <View className={`p-4 rounded-2xl border mb-6 flex-row justify-between items-center ${variance >= 0 ? 'bg-emerald-50 dark:bg-emerald-900/10 border-emerald-100 dark:border-emerald-900/20' : 'bg-rose-50 dark:bg-rose-900/10 border-rose-100 dark:border-rose-900/20'}`}>
                  <View>
                    <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider">Variance</Text>
                    <Text className={`text-xl font-black ${variance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {fmt(variance)}
                    </Text>
                  </View>
                  <Badge
                    variant={variance === 0 ? 'success' : variance > 0 ? 'primary' : 'danger'}
                    label={variance === 0 ? 'EXACT' : variance > 0 ? 'OVER' : 'SHORT'}
                  />
                </View>
              )}

              <Button
                variant="danger"
                onPress={closeRegister}
                disabled={closing || !countedCash}
                className="h-16 rounded-2xl"
                loading={closing}
                title="Close Register & Finalize"
              />
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
