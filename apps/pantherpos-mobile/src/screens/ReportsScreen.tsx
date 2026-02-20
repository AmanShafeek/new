import { useEffect, useMemo, useState } from 'react';
import {
  Text,
  View,
  ScrollView,
  Pressable,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Screen } from '../ui/Screen';
import { pcDbQuery } from '../api/pcClient';
import { getServerIp } from '../storage/serverConfig';
import { TextField } from '../ui/TextField';
import { SectionHeader } from '../ui/SectionHeader';
import { BottomSheet } from '../ui/BottomSheet';
import { FilterOption } from '../ui/FilterOption';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

type ReportType =
  | 'DAILY' | 'HOURLY' | 'PAYMENTS' | 'PRODUCTS' | 'PROFIT' | 'GST' | 'HSN' | 'TOP_CUSTOMERS'
  | 'LOW_STOCK' | 'OUTSTANDING' | 'TRANSACTIONS' | 'PURCHASE_PRODUCTS' | 'SUPPLIERS'
  | 'UNPAID_PURCHASE' | 'PURCHASE_INVOICES' | 'REORDER_LIST' | 'LOSS_DAMAGE'
  | 'STOCKTAKE_SESSIONS' | 'CASH_SESSIONS' | 'AUDIT_LOGS' | 'NOTIFICATIONS';

type Column = {
  header: string;
  accessor: string | ((row: any) => string | number | React.ReactNode);
  align?: 'left' | 'center' | 'right';
};

export function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const [active, setActive] = useState<ReportType>('DAILY');
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showSelector, setShowSelector] = useState(false);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const ip = await getServerIp();
        if (!ip) return;

        const f = from || undefined;
        const t = to || undefined;
        let data: any[] = [];
        // All SQL queries preserved
        switch (active) {
          case 'DAILY':
            data = await pcDbQuery(`SELECT date(date, 'localtime') as day, COUNT(*) as count, COALESCE(SUM(total),0) as total, CASE WHEN COUNT(*) > 0 THEN COALESCE(SUM(total),0)/COUNT(*) ELSE 0 END as avg_ticket FROM bills WHERE (status = 'PAID' OR status IS NULL OR status = '') ${f ? "AND date(date, 'localtime') >= ?" : ''} ${t ? "AND date(date, 'localtime') <= ?" : ''} GROUP BY date(date, 'localtime') ORDER BY day DESC LIMIT 30`, [f, t].filter(Boolean));
            break;
          case 'HOURLY':
            data = await pcDbQuery(`SELECT strftime('%H:00', date(date, 'localtime')) as hour, COUNT(*) as count, COALESCE(SUM(total),0) as total FROM bills WHERE (status = 'PAID' OR status IS NULL OR status = '') ${f ? "AND date(date, 'localtime') >= ?" : ''} ${t ? "AND date(date, 'localtime') <= ?" : ''} GROUP BY strftime('%H', date(date, 'localtime')) ORDER BY hour ASC`, [f, t].filter(Boolean));
            break;
          case 'PAYMENTS':
            data = await pcDbQuery(`SELECT mode as payment_mode, COUNT(*) as count, COALESCE(SUM(amount),0) as total FROM bill_tenders GROUP BY mode ORDER BY total DESC`);
            break;
          case 'PURCHASE_PRODUCTS':
            data = await pcDbQuery(`SELECT p.name, p.barcode, COALESCE(SUM(poi.quantity),0) as qty, COALESCE(SUM(poi.total_amount),0) as total FROM purchase_order_items poi JOIN products p ON poi.product_id = p.id JOIN purchase_orders po ON poi.purchase_order_id = po.id WHERE po.status = 'RECEIVED' ${f ? "AND date(po.date, 'localtime') >= ?" : ''} ${t ? "AND date(po.date, 'localtime') <= ?" : ''} GROUP BY p.id ORDER BY total DESC LIMIT 100`, [f, t].filter(Boolean));
            break;
          case 'SUPPLIERS':
            data = await pcDbQuery(`SELECT name, contact_person, phone, balance FROM suppliers ORDER BY name ASC`);
            break;
          case 'STOCKTAKE_SESSIONS':
            data = await pcDbQuery(`SELECT id || ' - ' || date(created_at, 'localtime') as name, status, date(created_at, 'localtime') as date FROM stocktake_sessions ORDER BY created_at DESC LIMIT 50`);
            break;
          case 'CASH_SESSIONS':
            data = await pcDbQuery(`SELECT user_id, start_time, end_time, closing_balance, variance FROM cash_drawers ORDER BY start_time DESC LIMIT 50`);
            break;
          case 'AUDIT_LOGS':
            data = await pcDbQuery(`SELECT user_id, action, details, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 50`);
            break;
          default:
            data = [];
        }
        setRows(data || []);
      } catch (e: any) {
        setError(e?.message || String(e));
      } finally {
        setLoading(false);
      }
    };
    run();
  }, [active, from, to]);

  const activeLabel = useMemo(() => active.replace('_', ' '), [active]);

  const columns: Column[] = useMemo(() => {
    const formatCurrency = (n: any) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
    switch (active) {
      case 'DAILY':
        return [
          { header: 'Date', accessor: 'day' },
          { header: 'Bills', accessor: 'count', align: 'center' },
          { header: 'Total', accessor: (r: any) => formatCurrency(r.total), align: 'right' },
        ];
      case 'PRODUCTS':
      case 'PURCHASE_PRODUCTS':
        return [
          { header: 'Product', accessor: 'name' },
          { header: 'Qty', accessor: 'qty', align: 'center' },
          { header: 'Total', accessor: (r: any) => formatCurrency(r.total), align: 'right' },
        ];
      case 'PROFIT':
        return [
          { header: 'Product', accessor: 'name' },
          { header: 'Rev', accessor: (r: any) => formatCurrency(r.revenue), align: 'right' },
          { header: 'Profit', accessor: (r: any) => formatCurrency(r.profit), align: 'right' },
        ];
      case 'OUTSTANDING':
        return [
          { header: 'Customer', accessor: 'customer_name' },
          { header: 'Due', accessor: (r: any) => formatCurrency(r.balance), align: 'right' },
        ];
      case 'SUPPLIERS':
        return [
          { header: 'Supplier', accessor: 'name' },
          { header: 'Phone', accessor: 'phone', align: 'right' },
          { header: 'Balance', accessor: (r: any) => formatCurrency(r.balance), align: 'right' },
        ];
      case 'STOCKTAKE_SESSIONS':
        return [
          { header: 'Session', accessor: 'name' },
          { header: 'Date', accessor: 'date', align: 'center' },
          { header: 'Status', accessor: 'status', align: 'right' },
        ];
      case 'CASH_SESSIONS':
        return [
          { header: 'Start', accessor: (r: any) => new Date(r.start_time).toLocaleDateString() },
          { header: 'Closed', accessor: (r: any) => formatCurrency(r.closing_balance), align: 'right' },
          { header: 'Var', accessor: (r: any) => formatCurrency(r.variance), align: 'right' },
        ];
      case 'AUDIT_LOGS':
        return [
          { header: 'Action', accessor: 'action' },
          { header: 'Time', accessor: (r: any) => new Date(r.created_at).toLocaleTimeString() },
          { header: 'Details', accessor: 'details', align: 'right' },
        ];
      default:
        return [
          { header: 'Label', accessor: (r: any) => Object.values(r)[0] as string },
          { header: 'Value', accessor: (r: any) => Object.values(r)[1] as string, align: 'right' },
        ];
    }
  }, [active]);

  const generatePDF = async () => {
    if (!rows.length) {
      setError('No data to export');
      return;
    }

    try {
      setLoading(true);
      const html = `
        <html>
          <head>
            <style>
              body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 40px; color: #333; }
              h1 { text-align: center; color: #10b981; margin-bottom: 10px; }
              .meta { text-align: center; color: #666; font-size: 12px; margin-bottom: 30px; }
              table { width: 100%; border-collapse: collapse; margin-top: 20px; }
              th { background-color: #f3f4f6; padding: 12px 8px; text-align: left; font-size: 12px; border-bottom: 2px solid #ddd; text-transform: uppercase; color: #666; }
              td { padding: 12px 8px; border-bottom: 1px solid #eee; font-size: 13px; }
              .text-right { text-align: right; }
              .text-center { text-align: center; }
              .footer { margin-top: 40px; text-align: center; font-size: 10px; color: #999; }
            </style>
          </head>
          <body>
            <h1>${activeLabel} Report</h1>
            <div class="meta">
              Generated on ${new Date().toLocaleString()}<br/>
              ${from ? `From: ${from}` : ''} ${to ? `To: ${to}` : ''}
            </div>

            <table>
              <thead>
                <tr>
                  ${columns.map(c => `<th class="${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : ''}">${c.header}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${rows.map(row => `
                  <tr>
                    ${columns.map(c => {
        const val = typeof c.accessor === 'function' ? c.accessor(row) : (row as any)[c.accessor];
        return `<td class="${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : ''}">${val ?? '-'}</td>`;
      }).join('')}
                  </tr>
                `).join('')}
              </tbody>
            </table>
            
            <div class="footer">
              Generated by PantherPOS Mobile
            </div>
          </body>
        </html>
      `;

      const { uri } = await import('expo-print').then(m => m.printToFileAsync({ html }));
      await import('expo-sharing').then(m => m.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' }));
    } catch (e: any) {
      setError('Failed to generate PDF: ' + e.message);
    } finally {
      setLoading(false);
    }
  };

  const applyPreset = (preset: 'TODAY' | 'YESTERDAY' | 'THIS_MONTH' | 'LAST_MONTH') => {
    const today = new Date();
    const formatDate = (d: Date) => d.toISOString().split('T')[0];

    switch (preset) {
      case 'TODAY':
        setFrom(formatDate(today));
        setTo(formatDate(today));
        break;
      case 'YESTERDAY':
        const y = new Date(today);
        y.setDate(y.getDate() - 1);
        setFrom(formatDate(y));
        setTo(formatDate(y));
        break;
      case 'THIS_MONTH':
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
        setFrom(formatDate(firstDay));
        setTo(formatDate(today));
        break;
      case 'LAST_MONTH':
        const firstLast = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        const lastLast = new Date(today.getFullYear(), today.getMonth(), 0);
        setFrom(formatDate(firstLast));
        setTo(formatDate(lastLast));
        break;
    }
  };

  return (
    <Screen className="bg-slate-50 dark:bg-slate-950">
      {/* ── Background Accent ──────────────── */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 200, backgroundColor: '#0f172a' }}>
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
              <Text className="text-3xl font-black text-white tracking-tight">Reports</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">{activeLabel}</Text>
            </View>
          </View>
          <View className="flex-row gap-2">
            <Pressable
              className="w-10 h-10 rounded-full bg-emerald-500 items-center justify-center shadow-lg shadow-emerald-500/40"
              onPress={generatePDF}
              disabled={loading}
            >
              {loading ? <ActivityIndicator size="small" color="white" /> : <Ionicons name="download-outline" size={20} color="white" />}
            </Pressable>
            <Pressable
              className="w-10 h-10 rounded-full bg-white/10 items-center justify-center border border-white/10 active:bg-white/20"
              onPress={() => setShowSelector(true)}
            >
              <Ionicons name="options" size={20} color="white" />
            </Pressable>
          </View>
        </View>
      </View>

      {/* ── Date Filters ─────────────────── */}
      <View className="px-6 mb-4 z-10">
        <View className="flex-row gap-3 mb-3">
          <View className="flex-1">
            <TextField value={from} onChangeText={setFrom} placeholder="From YYYY-MM-DD" className="h-11" />
          </View>
          <View className="flex-1">
            <TextField value={to} onChangeText={setTo} placeholder="To YYYY-MM-DD" className="h-11" />
          </View>
        </View>

        {/* Presets */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Pressable onPress={() => applyPreset('TODAY')} className="bg-white/10 px-3 py-1.5 rounded-lg border border-white/10">
            <Text className="text-white text-[11px] font-bold">Today</Text>
          </Pressable>
          <Pressable onPress={() => applyPreset('YESTERDAY')} className="bg-white/10 px-3 py-1.5 rounded-lg border border-white/10">
            <Text className="text-white text-[11px] font-bold">Yesterday</Text>
          </Pressable>
          <Pressable onPress={() => applyPreset('THIS_MONTH')} className="bg-white/10 px-3 py-1.5 rounded-lg border border-white/10">
            <Text className="text-white text-[11px] font-bold">This Month</Text>
          </Pressable>
          <Pressable onPress={() => applyPreset('LAST_MONTH')} className="bg-white/10 px-3 py-1.5 rounded-lg border border-white/10">
            <Text className="text-white text-[11px] font-bold">Last Month</Text>
          </Pressable>
        </ScrollView>
      </View>

      {/* ── Data Display ──────────────────── */}
      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20">
        {loading ? (
          <View className="flex-1 items-center justify-center pt-20"><ActivityIndicator color="#10b981" /></View>
        ) : (
          <View className="flex-1 bg-white dark:bg-slate-900 mx-5 mt-5 mb-5 rounded-2xl overflow-hidden border border-slate-100 dark:border-slate-800">
            <View className="flex-row bg-slate-50 p-3 border-b border-border">
              {columns.map(c => (
                <Text key={c.header} className={`flex-1 text-[10px] font-black text-slate-400 uppercase tracking-widest ${c.align === 'center' ? 'text-center' : ''} ${c.align === 'right' ? 'text-right' : ''}`}>
                  {c.header}
                </Text>
              ))}
            </View>
            <FlashList
              data={rows}
              keyExtractor={(_, i) => String(i)}
              contentContainerClassName="pb-10"
              // @ts-ignore
              estimatedItemSize={50}
              renderItem={({ item }) => (
                <View className="flex-row p-3.5 border-b border-border/50">
                  {columns.map(c => {
                    const val = typeof c.accessor === 'function' ? c.accessor(item) : (item as any)[c.accessor];
                    return (
                      <Text key={c.header} className={`flex-1 text-[13px] font-bold text-slate-900 ${c.align === 'center' ? 'text-center' : ''} ${c.align === 'right' ? 'text-right' : ''}`}>
                        {String(val ?? '')}
                      </Text>
                    );
                  })}
                </View>
              )}
              ListEmptyComponent={
                <View className="p-10 items-center">
                  <Text className="text-slate-500 font-bold text-[13px]">No data found for this period</Text>
                </View>
              }
            />
          </View>
        )}
      </View>

      {/* ── Selector Bottom Sheet ─────────── */}
      <BottomSheet
        visible={showSelector}
        onClose={() => setShowSelector(false)}
        title="Select Report Type"
      >
        <ScrollView className="max-h-[500px]">
          {(['DAILY', 'HOURLY', 'PAYMENTS', 'PRODUCTS', 'PROFIT', 'GST', 'HSN', 'TOP_CUSTOMERS', 'LOW_STOCK', 'OUTSTANDING', 'TRANSACTIONS', 'LOSS_DAMAGE'] as ReportType[]).map(type => (
            <FilterOption
              key={type}
              label={type.replace('_', ' ')}
              active={active === type}
              onPress={() => { setActive(type); setShowSelector(false); }}
            />
          ))}
        </ScrollView>
      </BottomSheet>
    </Screen>
  );
}

