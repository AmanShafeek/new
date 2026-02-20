import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Screen } from '../ui/Screen';
import { pcDbQuery } from '../api/pcClient';
import { Button } from '../ui/Button';
import { TextField } from '../ui/TextField';
import { useThemeMode } from '../theme/ThemeProvider';

type GstSummary = {
  totalSales: number;
  totalPurchases: number;
  outputCGST: number;
  outputSGST: number;
  inputCGST: number;
  inputSGST: number;
  netPayable: number;
};

export function GstDashboardScreen() {
  const { colors } = useThemeMode();
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<GstSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [salesRow] = await pcDbQuery<{ total: number; cgst: number; sgst: number }[]>(
        `SELECT COALESCE(SUM(total),0) AS total,
                COALESCE(SUM(cgst),0) AS cgst,
                COALESCE(SUM(sgst),0) AS sgst
         FROM bills
         WHERE date(date) >= ? AND date(date) <= ?
           AND (status = 'PAID' OR status IS NULL)`,
        [fromDate, toDate],
      );

      const [purchaseRow] = await pcDbQuery<{ total: number }[]>(
        `SELECT COALESCE(SUM(total_amount),0) AS total
         FROM purchase_orders
         WHERE date(date) >= ? AND date(date) <= ?
           AND status = 'RECEIVED'`,
        [fromDate, toDate],
      );

      // Estimate input GST from purchase totals (rough: assume 18% avg GST on purchases)
      const purchaseTotal = Number(purchaseRow?.total || 0);
      const estInputGst = purchaseTotal * 0.18 / 1.18;

      const outputCGST = Number(salesRow?.cgst || 0);
      const outputSGST = Number(salesRow?.sgst || 0);
      const inputCGST = estInputGst / 2;
      const inputSGST = estInputGst / 2;

      setData({
        totalSales: Number(salesRow?.total || 0),
        totalPurchases: purchaseTotal,
        outputCGST,
        outputSGST,
        inputCGST,
        inputSGST,
        netPayable: (outputCGST + outputSGST) - (inputCGST + inputSGST),
      });
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const fmt = (n: number) => `₹${n.toFixed(2)}`;

  return (
    <Screen className="bg-bg">
      <ScrollView contentContainerClassName="p-5 pb-10">
        <Text className="text-[22px] font-bold text-text-main tracking-tight">GST Dashboard</Text>
        <Text className="text-[13px] text-text-muted mt-1 font-bold">GSTR Summary for compliance</Text>

        <View className="flex-row gap-2 mt-3.5">
          <View className="flex-1">
            <Text className="text-text-muted text-[11px] font-bold tracking-widest uppercase mb-1">From</Text>
            <TextField value={fromDate} onChangeText={setFromDate} placeholder="YYYY-MM-DD" />
          </View>
          <View className="flex-1">
            <Text className="text-text-muted text-[11px] font-bold tracking-widest uppercase mb-1">To</Text>
            <TextField value={toDate} onChangeText={setToDate} placeholder="YYYY-MM-DD" />
          </View>
          <Button onPress={load} disabled={loading} className="self-end px-4">Go</Button>
        </View>

        {!!error && <Text className="text-danger font-bold mt-2.5">{error}</Text>}
        {loading && <Text className="text-text-muted mt-1.5 font-bold">Loading…</Text>}

        {data && (
          <>
            {/* GSTR-3B Summary */}
            <View className="rounded-2xl border border-border bg-surface p-3.5 mt-3.5">
              <Text className="text-text-main font-bold mb-2.5">GSTR-3B Summary (Monthly Return)</Text>
              <View className="flex-row justify-between py-1 border-b border-white/5">
                <Text className="text-text-muted font-bold text-[13px]">Total Sales (Outward)</Text>
                <Text className="text-text-main font-bold text-[13px]">{fmt(data.totalSales)}</Text>
              </View>
              <View className="flex-row justify-between py-1 border-b border-white/5">
                <Text className="text-text-muted font-bold text-[13px]">Total Purchases (Inward)</Text>
                <Text className="text-text-main font-bold text-[13px]">{fmt(data.totalPurchases)}</Text>
              </View>
            </View>

            {/* Output GST */}
            <View className="rounded-2xl border border-border bg-surface p-3.5 mt-3.5">
              <Text className="text-text-main font-bold mb-2.5">Output GST (On Sales)</Text>
              <View className="flex-row justify-between py-1 border-b border-white/5">
                <Text className="text-text-muted font-bold text-[13px]">CGST</Text>
                <Text className="text-text-main font-bold text-[13px]">{fmt(data.outputCGST)}</Text>
              </View>
              <View className="flex-row justify-between py-1 border-b border-white/5">
                <Text className="text-text-muted font-bold text-[13px]">SGST</Text>
                <Text className="text-text-main font-bold text-[13px]">{fmt(data.outputSGST)}</Text>
              </View>
              <View className="flex-row justify-between py-1 border-b border-white/5">
                <Text className="text-text-muted font-bold text-[13px]">Total Output</Text>
                <Text className="font-bold text-[13px] text-danger">{fmt(data.outputCGST + data.outputSGST)}</Text>
              </View>
            </View>

            {/* Input Tax Credit */}
            <View className="rounded-2xl border border-border bg-surface p-3.5 mt-3.5">
              <Text className="text-text-main font-bold mb-2.5">Input Tax Credit (On Purchases)</Text>
              <View className="flex-row justify-between py-1 border-b border-white/5">
                <Text className="text-text-muted font-bold text-[13px]">CGST ITC</Text>
                <Text className="text-text-main font-bold text-[13px]">{fmt(data.inputCGST)}</Text>
              </View>
              <View className="flex-row justify-between py-1 border-b border-white/5">
                <Text className="text-text-muted font-bold text-[13px]">SGST ITC</Text>
                <Text className="text-text-main font-bold text-[13px]">{fmt(data.inputSGST)}</Text>
              </View>
              <View className="flex-row justify-between py-1 border-b border-white/5">
                <Text className="text-text-muted font-bold text-[13px]">Total ITC</Text>
                <Text className="font-bold text-[13px] text-primary">{fmt(data.inputCGST + data.inputSGST)}</Text>
              </View>
            </View>

            {/* Net Payable */}
            <View className={`rounded-2xl border bg-surface p-3.5 mt-3.5 ${data.netPayable >= 0 ? 'border-danger' : 'border-primary'}`}>
              <Text className="text-text-main font-bold mb-2.5">Net GST Payable</Text>
              <Text className={`text-[28px] font-bold mt-1 ${data.netPayable >= 0 ? 'text-danger' : 'text-primary'}`}>
                {fmt(data.netPayable)}
              </Text>
              <Text className="text-text-muted mt-1.5 font-bold text-xs">
                {data.netPayable >= 0 ? 'Amount due to government' : 'ITC excess (carry forward)'}
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
