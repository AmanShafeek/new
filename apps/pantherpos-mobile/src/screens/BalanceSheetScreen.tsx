import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Screen } from '../ui/Screen';
import { pcDbQuery } from '../api/pcClient';
import { useThemeMode } from '../theme/ThemeProvider';

type GroupTotal = { type: string; total: number; accounts: { name: string; balance: number }[] };

export function BalanceSheetScreen() {
  const { colors } = useThemeMode();
  const [assets, setAssets] = useState<GroupTotal>({ type: 'ASSET', total: 0, accounts: [] });
  const [liabilities, setLiabilities] = useState<GroupTotal>({ type: 'LIABILITY', total: 0, accounts: [] });
  const [equity, setEquity] = useState<GroupTotal>({ type: 'EQUITY', total: 0, accounts: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    pcDbQuery<{ name: string; type: string; balance: number }[]>(
      `SELECT name, type, balance FROM accounts WHERE balance != 0 AND type IN ('ASSET','LIABILITY','EQUITY') ORDER BY type, name`,
    )
      .then((data) => {
        const groups: Record<string, GroupTotal> = {
          ASSET: { type: 'ASSET', total: 0, accounts: [] },
          LIABILITY: { type: 'LIABILITY', total: 0, accounts: [] },
          EQUITY: { type: 'EQUITY', total: 0, accounts: [] },
        };
        for (const a of data || []) {
          const bal = Math.abs(Number(a.balance || 0));
          groups[a.type].accounts.push({ name: a.name, balance: bal });
          groups[a.type].total += bal;
        }
        setAssets(groups.ASSET);
        setLiabilities(groups.LIABILITY);
        setEquity(groups.EQUITY);
      })
      .catch((e: any) => setError(e?.message || String(e)))
      .finally(() => setLoading(false));
  }, []);

  const fmt = (n: number) => `₹${n.toFixed(2)}`;

  const Section = ({ group, color }: { group: GroupTotal; color: string }) => (
    <View className="rounded-2xl border border-border bg-surface p-3.5 mt-3.5">
      <Text className="font-bold mb-2 text-[14px]" style={{ color }}>{group.type}</Text>
      {group.accounts.map((a, i) => (
        <View key={i} className="flex-row justify-between py-1 border-b border-white/5">
          <Text className="text-text font-bold text-xs">{a.name}</Text>
          <Text className="text-text font-bold text-xs">{fmt(a.balance)}</Text>
        </View>
      ))}
      <View className="flex-row justify-between pt-2 mt-1">
        <Text className="font-bold text-[13px]" style={{ color }}>Total {group.type}</Text>
        <Text className="font-bold text-[13px]" style={{ color }}>{fmt(group.total)}</Text>
      </View>
    </View>
  );

  return (
    <Screen>
      <ScrollView contentContainerClassName="p-5 pb-10">
        <Text className="text-[22px] font-bold text-text-main tracking-tight">Balance Sheet</Text>
        <Text className="text-[13px] text-text-muted mt-1 font-bold">Financial position snapshot</Text>
        {!!error && <Text className="text-danger font-bold mt-2.5">{error}</Text>}
        {loading && <Text className="text-text-muted mt-1.5 font-bold">Loading…</Text>}

        <Section group={assets} color="#3b82f6" />
        <Section group={liabilities} color="#ef4444" />
        <Section group={equity} color="#a855f7" />

        <View className="rounded-2xl border bg-surface p-3.5 mt-3.5 border-primary">
          <View className="flex-row justify-between pt-2 mt-1">
            <Text className="text-text font-bold text-[13px]">Total Assets</Text>
            <Text className="text-primary font-bold text-[13px]">{fmt(assets.total)}</Text>
          </View>
          <View className="flex-row justify-between pt-2 mt-1">
            <Text className="text-text font-bold text-[13px]">Total Liabilities + Equity</Text>
            <Text className="text-primary font-bold text-[13px]">{fmt(liabilities.total + equity.total)}</Text>
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
