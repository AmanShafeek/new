import { useEffect, useState } from 'react';
import { ScrollView, Text, View, StyleSheet, Pressable } from 'react-native';
import { Screen } from '../ui/Screen';
import { pcDbQuery } from '../api/pcClient';
import { useThemeMode } from '../theme/ThemeProvider';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { KPICard } from '../ui/KPICard';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

type Insight = {
  dormantCustomers: number;
  topCategory: string;
  avgOrderValue: number;
  repeatRate: number;
};

import { MobileCatalogueBuilder } from '../components/MobileCatalogueBuilder';

export function MarketingScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'catalogue' | 'campaigns'>('dashboard');

  // Insight State
  const [insight, setInsight] = useState<Insight | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab === 'dashboard') loadInsights();
  }, [activeTab]);

  const loadInsights = async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        dormantResult,
        avgResult,
        topProdResult,
        totalCustResult,
        repeatCustResult
      ] = await Promise.all([
        pcDbQuery<{ cnt: number }[]>(
          `SELECT COUNT(*) AS cnt FROM customers
           WHERE id NOT IN (
             SELECT DISTINCT customer_id FROM bills
             WHERE customer_id IS NOT NULL AND date(date) >= date('now', '-30 days')
           )`,
        ),
        pcDbQuery<{ avg: number }[]>(
          `SELECT AVG(total) AS avg FROM bills WHERE status = 'PAID' OR status IS NULL`,
        ),
        pcDbQuery<{ name: string }[]>(
          `SELECT p.name FROM bill_items bi
           JOIN products p ON p.id = bi.product_id
           GROUP BY bi.product_id
           ORDER BY SUM(bi.quantity) DESC LIMIT 1`,
        ),
        pcDbQuery<{ cnt: number }[]>(
          `SELECT COUNT(DISTINCT customer_id) AS cnt FROM bills WHERE customer_id IS NOT NULL`,
        ),
        pcDbQuery<{ cnt: number }[]>(
          `SELECT COUNT(*) AS cnt FROM (
               SELECT customer_id FROM bills WHERE customer_id IS NOT NULL GROUP BY customer_id HAVING COUNT(*) > 1
             )`,
        )
      ]);

      const dormant = dormantResult?.[0];
      const avgRow = avgResult?.[0];
      const topProd = topProdResult?.[0];
      const totalCust = totalCustResult?.[0];
      const repeatCust = repeatCustResult?.[0];

      const tc = Number(totalCust?.cnt || 1);
      const rc = Number(repeatCust?.cnt || 0);

      setInsight({
        dormantCustomers: Number(dormant?.cnt || 0),
        topCategory: topProd?.name || 'N/A',
        avgOrderValue: Number(avgRow?.avg || 0),
        repeatRate: tc > 0 ? (rc / tc) * 100 : 0,
      });
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: 'grid-outline' },
    { id: 'catalogue', label: 'Catalogue', icon: 'book-outline' },
    { id: 'campaigns', label: 'Campaigns', icon: 'megaphone-outline' },
  ] as const;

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
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 24, paddingBottom: 20 }}>
        <View className="flex-row items-center gap-3 mb-4">
          <Pressable
            onPress={() => navigation.openDrawer()}
            className="w-10 h-10 rounded-full bg-white/10 items-center justify-center active:bg-white/20"
            hitSlop={10}
          >
            <Ionicons name="menu" size={24} color="white" />
          </Pressable>
          <View>
            <Text className="text-3xl font-black text-white tracking-tight">Marketing</Text>
            <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">Growth & Insights</Text>
          </View>
        </View>

        {/* Tabs */}
        <View className="flex-row bg-white/10 p-1 rounded-xl">
          {tabs.map(t => (
            <Pressable
              key={t.id}
              onPress={() => setActiveTab(t.id)}
              className={`flex-1 flex-row items-center justify-center h-9 rounded-lg gap-2 ${activeTab === t.id ? 'bg-white/20 shadow-sm' : ''}`}
            >
              <Ionicons name={t.icon as any} size={14} color={activeTab === t.id ? 'white' : 'rgba(255,255,255,0.5)'} />
              <Text className={`text-xs font-bold ${activeTab === t.id ? 'text-white' : 'text-white/50'}`}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* 2. CONTENT AREA */}
      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20">

        {activeTab === 'dashboard' && (
          <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 100 }}>
            {!!error && (
              <View className="bg-rose-50 dark:bg-rose-900/10 p-4 rounded-2xl border border-rose-100 dark:border-rose-900/20 mb-6 flex-row items-center gap-3">
                <Ionicons name="alert-circle" size={20} color="#e11d48" />
                <Text className="text-rose-600 dark:text-rose-400 font-bold flex-1">{error}</Text>
              </View>
            )}

            {insight && (
              <>
                <View className="flex-row gap-4 mb-4">
                  <KPICard icon="people" value={insight.dormantCustomers} label="Dormant" variant="warning" sub="Last 30 days" className="flex-1" />
                  <KPICard icon="cash" value={`₹${insight.avgOrderValue.toFixed(0)}`} label="Avg Order" sub="All-time" className="flex-1" />
                </View>
                <View className="flex-row gap-4 mb-8">
                  <KPICard icon="repeat" value={`${insight.repeatRate.toFixed(1)}%`} label="Repeat Rate" variant="success" sub="Retention" className="flex-1" />
                  <KPICard icon="stats-chart" value={insight.topCategory} label="Top Product" variant="danger" sub="Best seller" className="flex-1" />
                </View>

                <Text className="text-slate-900 dark:text-white font-black text-lg mb-4 ml-1">Engagement Tools</Text>

                <Pressable onPress={() => setActiveTab('catalogue')} className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-sm mb-4 active:scale-[0.98] transition-all">
                  <View className="flex-row items-center gap-3 mb-4">
                    <View className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-900/20 items-center justify-center">
                      <Ionicons name="book" size={20} color="#6366f1" />
                    </View>
                    <Text className="text-slate-900 dark:text-white font-black text-lg">Digital Catalogue</Text>
                  </View>
                  <Text className="text-slate-500 dark:text-slate-400 font-bold leading-5 mb-4">
                    Create product catalogues for WhatsApp sharing. Build product lookbooks from your inventory to share with customers via messaging apps.
                  </Text>
                  <View className="flex-row items-center gap-2 bg-slate-50 dark:bg-slate-800 p-3 rounded-xl">
                    <Ionicons name="phone-portrait-outline" size={16} color="#10b981" />
                    <Text className="text-emerald-600 dark:text-emerald-400 font-bold text-xs uppercase tracking-wider">Now Available on Mobile</Text>
                  </View>
                </Pressable>

                <Pressable onPress={() => setActiveTab('campaigns')} className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-sm mb-4 active:scale-[0.98] transition-all">
                  <View className="flex-row items-center gap-3 mb-4">
                    <View className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-900/20 items-center justify-center">
                      <Ionicons name="megaphone" size={20} color="#10b981" />
                    </View>
                    <Text className="text-slate-900 dark:text-white font-black text-lg">Campaign Manager</Text>
                  </View>
                  <Text className="text-slate-500 dark:text-slate-400 font-bold leading-5 mb-4">
                    Schedule WhatsApp campaigns, send promotional messages, and track customer engagement. Use pre-built templates for faster reach.
                  </Text>
                  <View className="flex-row items-center gap-2 bg-slate-50 dark:bg-slate-800 p-3 rounded-xl">
                    <Ionicons name="desktop" size={16} color="#94a3b8" />
                    <Text className="text-slate-400 font-bold text-xs uppercase tracking-wider">Managed from PC app</Text>
                  </View>
                </Pressable>

                <View className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-sm mb-10">
                  <View className="flex-row items-center gap-3 mb-4">
                    <View className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-900/20 items-center justify-center">
                      <Ionicons name="star" size={20} color="#f59e0b" />
                    </View>
                    <Text className="text-slate-900 dark:text-white font-black text-lg">Loyalty Program</Text>
                  </View>
                  <Text className="text-slate-500 dark:text-slate-400 font-bold leading-5 mb-4">
                    Configure loyalty points, redemption rules, and rewards. Points are automatically earned on every purchase by your customers.
                  </Text>
                  <Pressable
                    onPress={() => navigation.navigate('Promotions' as any)}
                    className="flex-row items-center gap-2 bg-amber-500 p-4 rounded-2xl justify-center active:opacity-90 active:scale-95 transition-all"
                  >
                    <Text className="text-white font-black text-[15px] uppercase tracking-wider">Go to Promotions</Text>
                    <Ionicons name="arrow-forward" size={18} color="white" />
                  </Pressable>
                </View>
              </>
            )}
          </ScrollView>
        )}

        {activeTab === 'catalogue' && <MobileCatalogueBuilder />}

        {activeTab === 'campaigns' && (
          <View className="flex-1 items-center justify-center p-10 opacity-60">
            <View className="w-20 h-20 bg-slate-100 dark:bg-slate-800 rounded-full items-center justify-center mb-6">
              <Ionicons name="megaphone" size={40} color="#94a3b8" />
            </View>
            <Text className="text-xl font-black text-slate-400 dark:text-slate-500 text-center mb-2">Campaign Manager</Text>
            <Text className="text-sm font-bold text-slate-300 dark:text-slate-600 text-center leading-6">
              Bulk messaging and automated campaigns are currently available on the Desktop app. Mobile support coming soon.
            </Text>
          </View>
        )}

      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // styles...
});
