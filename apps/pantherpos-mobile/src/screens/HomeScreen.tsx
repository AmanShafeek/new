import React, { useMemo } from 'react';
import { View, Text, ScrollView, Pressable, Dimensions } from 'react-native';
import { Screen } from '../ui/Screen';
import { useData } from '../store/DataContext';
import { useThemeMode } from '../theme/ThemeProvider';
import { Ionicons } from '@expo/vector-icons';
import { KPICard } from '../ui/KPICard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Card } from '../ui/Card';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

const { width } = Dimensions.get('window');

export function HomeScreen({ navigation: navProp }: any) {
  const { colors } = useThemeMode();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const { dashboardStats: stats, refreshDashboardStats, isLoading } = useData();
  const insets = useSafeAreaInsets();

  // Hourly Velocity Chart Data
  const chartData = useMemo(() => {
    const data = new Array(24).fill(0);
    stats.velocity.forEach(v => {
      const h = parseInt(v.hour, 10);
      if (!isNaN(h)) data[h] = v.amount;
    });
    const max = Math.max(...data, 1);
    return data.map((val, i) => ({
      hour: i,
      value: val,
      height: (val / max) * 100
    }));
  }, [stats.velocity]);

  const currentHour = new Date().getHours();

  return (
    <Screen className="bg-[#f8fafc] dark:bg-[#0f172a]">
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }} showsVerticalScrollIndicator={false}>

        {/* 1. HERO HEADER */}
        <View className="mb-6 bg-[#0f172a] pb-8 rounded-b-[40px] shadow-lg shadow-black/20 overflow-hidden">
          <LinearGradient
            colors={['#0f172a', '#1e293b', '#111827']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          />

          {/* Decorative Background */}
          <View className="absolute top-[-50] right-[-50] w-64 h-64 bg-emerald-500/10 rounded-full blur-[80px]" />

          <View style={{ paddingTop: insets.top + 20 }} className="px-6">
            <View className="flex-row justify-between items-start mb-6">
              <View className="flex-row items-center gap-3">
                <Pressable
                  onPress={() => navigation.openDrawer()}
                  className="w-10 h-10 rounded-full bg-white/10 items-center justify-center active:bg-white/20"
                  hitSlop={10}
                >
                  <Ionicons name="menu" size={24} color="white" />
                </Pressable>
                <View>
                  <Text className="text-[13px] font-black text-emerald-500 uppercase tracking-[3px] mb-1">Command Center</Text>
                  <Text className="text-[28px] font-black text-white tracking-tight">
                    {new Date().toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'long' })}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={refreshDashboardStats}
                className={`w-10 h-10 rounded-full items-center justify-center bg-white/10 border border-white/10 active:bg-white/20 ${isLoading ? 'opacity-50' : ''}`}
              >
                <Ionicons name="refresh" size={20} color="white" />
              </Pressable>
            </View>

            {/* KPI Grid - Overlapping Header */}
            <View className="flex-row flex-wrap gap-3">
              <View className="w-[48%]">
                <KPICard
                  icon="cash"
                  label="Revenue"
                  value={`₹${stats.revenue.toLocaleString()}`}
                  sub="Today's Sales"
                  variant="success"
                  className="h-[140px]"
                />
              </View>
              <View className="w-[48%]">
                <KPICard
                  icon="trending-up"
                  label="Profit"
                  value={`₹${stats.profit.toLocaleString()}`}
                  sub="Est. Net"
                  accentColor="#3b82f6"
                  className="h-[140px]"
                />
              </View>
              <View className="w-[48%]">
                <KPICard
                  icon="people"
                  label="Receivables"
                  value={`₹${stats.receivables.toLocaleString()}`}
                  sub="Pending Dues"
                  variant="warning"
                  className="h-[140px]"
                />
              </View>
              <View className="w-[48%]">
                <KPICard
                  icon="receipt"
                  label="Liability"
                  value={`₹${stats.tax.toLocaleString()}`}
                  sub="GST Due"
                  variant="danger"
                  className="h-[140px]"
                />
              </View>
            </View>
          </View>
        </View>

        {/* 2. HOURLY VELOCITY */}
        <View className="px-6 mb-8">
          <Card variant="default" className="p-5 border-border/60 bg-white dark:bg-slate-900">
            <View className="flex-row justify-between items-center mb-6">
              <View>
                <Text className="text-[16px] font-black text-slate-900 dark:text-white">Hourly Velocity</Text>
                <Text className="text-[11px] font-bold text-slate-400">Sales performance heatmap</Text>
              </View>
              <View className="flex-row items-center gap-1 bg-emerald-500/10 px-2 py-1 rounded-md border border-emerald-500/10">
                <View className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <Text className="text-[10px] font-black text-emerald-600 uppercase">Live</Text>
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 20 }}>
              <View className="flex-row items-end h-[120px] gap-3">
                {chartData.map((bar, i) => {
                  const isActive = i === currentHour;
                  const hasValue = bar.value > 0;
                  return (
                    <View key={i} className="items-center gap-2 w-6">
                      <View className="w-full flex-col-reverse h-full justify-start">
                        <LinearGradient
                          colors={isActive ? ['#10b981', '#059669'] : hasValue ? ['#94a3b8', '#cbd5e1'] : ['#f1f5f9', '#f1f5f9']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 0, y: 1 }}
                          style={{ height: Math.max(6, bar.height), borderRadius: 4, width: '100%' }}
                        />
                      </View>
                      <Text className={`text-[10px] font-bold ${isActive ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {i}
                        <Text className="text-[8px] opacity-70">h</Text>
                      </Text>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </Card>
        </View>

        {/* 3. QUICK ACTIONS */}
        <View className="px-6 mb-8">
          <Text className="text-[12px] font-black text-slate-400 uppercase tracking-widest mb-4">Quick Actions</Text>
          <View className="flex-row gap-4 justify-between">
            <ActionButton
              icon="add-circle"
              label="New Bill"
              color="#10b981"
              onPress={() => navigation.navigate('Billing')}
            />
            <ActionButton
              icon="cube"
              label="Inventory"
              color="#3b82f6"
              onPress={() => navigation.navigate('Products')}
            />
            <ActionButton
              icon="person-add"
              label="Customer"
              color="#8b5cf6"
              onPress={() => navigation.navigate('Customers')}
            />
            <ActionButton
              icon="stats-chart"
              label="Reports"
              color="#f59e0b"
              onPress={() => navigation.navigate('Reports')}
            />
          </View>
        </View>

        {/* 4. TOP MOVERS */}
        <View className="px-6 mb-6">
          <Card variant="outline" className="p-5 border-slate-200/60 dark:border-slate-800">
            <View className="flex-row justify-between items-center mb-4">
              <Text className="text-[16px] font-black text-slate-900 dark:text-white">Top Movers</Text>
              <Ionicons name="trophy" size={16} color="#fbbf24" />
            </View>

            {stats.topMovers.map((item, i) => (
              <View key={i} className="flex-row items-center justify-between mb-4 last:mb-0 pb-4 border-b border-slate-100 last:border-0 last:pb-0">
                <View className="flex-row items-center gap-3">
                  <View className={`w-8 h-8 rounded-full items-center justify-center ${i === 0 ? 'bg-amber-100' : i === 1 ? 'bg-slate-100' : 'bg-orange-50'}`}>
                    <Text className={`text-[12px] font-bold ${i === 0 ? 'text-amber-600' : i === 1 ? 'text-slate-500' : 'text-orange-600'}`}>#{i + 1}</Text>
                  </View>
                  <Text className="text-[14px] font-bold text-slate-700 dark:text-slate-300 w-40" numberOfLines={1}>{item.name}</Text>
                </View>
                <View className="bg-emerald-50 px-2.5 py-1 rounded-md">
                  <Text className="text-[12px] font-black text-emerald-600">{item.qty} units</Text>
                </View>
              </View>
            ))}
            {stats.topMovers.length === 0 && (
              <Text className="text-slate-400 text-center py-4 font-medium italic">No sales activity yet today.</Text>
            )}
          </Card>
        </View>

      </ScrollView>
    </Screen>
  );
}

function ActionButton({ icon, label, color, onPress }: { icon: any, label: string, color: string, onPress: () => void }) {
  return (
    <Pressable
      className="flex-1 items-center gap-2 active:opacity-80"
      onPress={onPress}
    >
      <LinearGradient
        colors={[color, color]} // Gradient can be added here if needed, keeping solid for clarity
        style={{ opacity: 0.1, position: 'absolute', width: '100%', height: '100%', borderRadius: 20 }}
      />
      <View
        className="w-[72px] h-[72px] rounded-[24px] items-center justify-center bg-white shadow-sm shadow-slate-200 border border-slate-100"
      >
        <View
          className="w-10 h-10 rounded-xl items-center justify-center"
          style={{ backgroundColor: color + '15' }}
        >
          <Ionicons name={icon} size={22} color={color} />
        </View>
      </View>
      <Text className="text-[11px] font-bold text-slate-600 text-center mt-1">{label}</Text>
    </Pressable>
  );
}
