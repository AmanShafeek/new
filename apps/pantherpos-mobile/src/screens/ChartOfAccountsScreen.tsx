import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View, ActivityIndicator, StyleSheet } from 'react-native';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { pcDbQuery } from '../api/pcClient';
import { useThemeMode } from '../theme/ThemeProvider';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Badge } from '../ui/Badge';

type AccountRow = {
  id: number;
  code: string;
  name: string;
  type: string;
  category?: string;
  balance: number;
  is_system: number;
};

const TYPE_COLORS: Record<string, string> = {
  ASSET: '#3b82f6',
  LIABILITY: '#ef4444',
  INCOME: '#10b981',
  EXPENSE: '#f59e0b',
  EQUITY: '#a855f7',
};

const TYPE_FILTERS = ['ALL', 'ASSET', 'LIABILITY', 'INCOME', 'EXPENSE', 'EQUITY'];

export function ChartOfAccountsScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<AccountRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState('ALL');

  const filtered = useMemo(() => {
    let list = items;
    if (typeFilter !== 'ALL') list = list.filter((a) => a.type === typeFilter);
    const s = q.trim().toLowerCase();
    if (s) {
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(s) ||
          a.code.toLowerCase().includes(s) ||
          (a.category || '').toLowerCase().includes(s),
      );
    }
    return list;
  }, [items, q, typeFilter]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    pcDbQuery<AccountRow[]>(
      'SELECT id, code, name, type, category, balance, is_system FROM accounts ORDER BY code ASC',
    )
      .then((d) => setItems(d || []))
      .catch((e: any) => setError(e?.message || String(e)))
      .finally(() => setLoading(false));
  }, []);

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
          <View>
            <Text className="text-3xl font-black text-white tracking-tight">Accounts</Text>
            <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">{loading ? 'Loading...' : `${filtered.length} accounts found`}</Text>
          </View>
          {/* Add New Button can go here if needed */}
        </View>
      </View>

      {/* 2. SEARCH & FILTERS */}
      <View className="px-6 pb-2 mb-4 z-10 gap-4">
        <View className="flex-row items-center bg-white/10 border border-white/10 rounded-2xl px-4 h-12 backdrop-blur-md">
          <Ionicons name="search" size={18} color="rgba(255,255,255,0.5)" style={{ marginRight: 10 }} />
          <TextField
            value={q}
            onChangeText={setQ}
            placeholder="Search code or name..."
            placeholderTextColor="rgba(255,255,255,0.4)"
            autoCapitalize="none"
            className="flex-1 h-12"
            inputClassName="text-[14px] border-none font-bold h-full bg-transparent text-white placeholder:text-white/40"
          />
        </View>

        <View className="flex-row flex-wrap gap-2">
          {TYPE_FILTERS.map((t) => (
            <Pressable
              key={t}
              onPress={() => setTypeFilter(t)}
              className={`px-3 py-1.5 rounded-full border ${typeFilter === t ? 'bg-white border-white' : 'bg-white/5 border-white/10'}`}
            >
              <Text
                className={`text-[11px] font-black tracking-wider ${typeFilter === t ? 'text-slate-900' : 'text-slate-400'}`}
              >
                {t}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* 3. LIST */}
      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20">
        {loading && items.length === 0 ? (
          <View className="flex-1 items-center justify-center pt-20"><ActivityIndicator size="large" color="#10b981" /></View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(a) => String(a.id)}
            contentContainerStyle={{ padding: 20, paddingBottom: 100 }}
            renderItem={({ item }) => (
              <View className="bg-white dark:bg-slate-900 rounded-[24px] p-4 mb-3 border border-slate-100 dark:border-slate-800 shadow-sm flex-row items-center">
                <View
                  className="w-1.5 h-12 rounded-full mr-4"
                  style={{ backgroundColor: TYPE_COLORS[item.type] || '#94a3b8' }}
                />
                <View className="flex-1">
                  <View className="flex-row items-center gap-2 mb-1">
                    <Text className="text-[12px] font-black text-slate-400 tracking-widest">{item.code}</Text>
                    {!!item.is_system && (
                      <View className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[9px]">
                        <Text className="text-[9px] font-bold text-slate-500 uppercase">SYS</Text>
                      </View>
                    )}
                  </View>
                  <Text className="text-slate-900 dark:text-white font-bold text-[15px]">{item.name}</Text>
                  <Text className="text-slate-500 text-[11px] mt-0.5 font-bold uppercase tracking-wider">
                    {item.type}{item.category ? ` • ${item.category}` : ''}
                  </Text>
                </View>
                <View className="items-end">
                  <Text
                    className="font-black text-[15px] tabular-nums"
                    style={{ color: item.balance >= 0 ? (colors.text || '#020617') : '#ef4444' }}
                  >
                    ₹{Math.abs(item.balance || 0).toFixed(2)}
                  </Text>
                  {item.balance < 0 && <Text className="text-[9px] font-bold text-rose-500 uppercase tracking-widest">DR</Text>}
                </View>
              </View>
            )}
            ListEmptyComponent={
              <View className="items-center justify-center py-20 opacity-50">
                <Ionicons name="folder-open-outline" size={48} color="#94a3b8" />
                <Text className="text-slate-400 font-bold mt-4">No accounts found</Text>
              </View>
            }
          />
        )}
      </View>
    </Screen>
  );
}
