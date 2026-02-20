import { useEffect, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { Screen } from '../ui/Screen';
import { Button } from '../ui/Button';
import { pcDbQuery } from '../api/pcClient';
import { useThemeMode } from '../theme/ThemeProvider';
import { Ionicons } from '@expo/vector-icons';

type NotifRow = {
  id: number;
  type: string;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
};

export function NotificationsScreen() {
  const [items, setItems] = useState<NotifRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { colors } = useThemeMode();

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await pcDbQuery<NotifRow[]>(
        `SELECT id, type, title, message, is_read, created_at
         FROM notifications
         ORDER BY created_at DESC
         LIMIT 100`,
      );
      setItems(data || []);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const markRead = async (id: number) => {
    try {
      await pcDbQuery('UPDATE notifications SET is_read = 1 WHERE id = ?', [id]);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    } catch { }
  };

  const markAllRead = async () => {
    try {
      await pcDbQuery('UPDATE notifications SET is_read = 1 WHERE is_read = 0');
      setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    } catch { }
  };

  const unreadCount = items.filter((n) => !n.is_read).length;

  const typeIcon = (type: string) => {
    if (type === 'LOW_STOCK') return 'cube-outline';
    if (type === 'ALERT' || type === 'WARNING') return 'alert-circle-outline';
    if (type === 'SUCCESS') return 'checkmark-circle-outline';
    return 'information-circle-outline';
  };

  const typeColor = (type: string) => {
    if (type === 'LOW_STOCK') return '#f59e0b';
    if (type === 'ALERT' || type === 'WARNING') return '#f43f5e';
    if (type === 'SUCCESS') return '#10b981';
    return '#38bdf8';
  };

  return (
    <Screen className="bg-bg">
      <View className="p-5 pb-3">
        <View className="flex-row justify-between items-center">
          <View>
            <Text className="text-[22px] font-bold text-text-main tracking-tight">Notifications</Text>
            <Text className="text-[13px] text-text-muted font-bold mt-1.5 uppercase tracking-wide">
              {loading ? 'Loading…' : `${unreadCount} unread of ${items.length}`}
            </Text>
          </View>
          {unreadCount > 0 && (
            <Button variant="secondary" onPress={markAllRead} className="h-9 px-3 py-0">
              <Text className="text-[11px] font-bold">Mark all read</Text>
            </Button>
          )}
        </View>
        {!!error && <Text className="text-danger font-bold mt-2.5">{error}</Text>}
      </View>

      <FlatList
        data={items}
        keyExtractor={(n) => String(n.id)}
        contentContainerClassName="px-3 pb-10"
        renderItem={({ item }) => (
          <View className={`bg-surface p-3 mb-2.5 rounded-2xl border ${!item.is_read ? 'border-primary/30 bg-primary/5' : 'border-border'}`}>
            <View className="flex-row items-start gap-3">
              <View className={`w-9 h-9 rounded-full items-center justify-center ${!item.is_read ? 'bg-primary/20' : 'bg-muted/30'}`}>
                <Ionicons name={typeIcon(item.type) as any} size={18} color={!item.is_read ? colors.primary : '#94a3b8'} />
              </View>
              <View className="flex-1">
                <Text className={`text-[13px] font-bold ${!item.is_read ? 'text-text-main' : 'text-text-muted'}`}>{item.title}</Text>
                <Text className="text-[12px] text-text-muted mt-0.5 leading-4" numberOfLines={2}>{item.message}</Text>
                <Text className="text-[10px] text-text-muted/60 font-bold mt-1.5 uppercase tracking-wider">{new Date(item.created_at).toLocaleString()}</Text>
              </View>
              {!item.is_read && (
                <Button variant="ghost" onPress={() => markRead(item.id)} className="h-8 px-2">
                  <Ionicons name="checkmark-done" size={16} color={colors.primary} />
                </Button>
              )}
            </View>
          </View>
        )}
        ListEmptyComponent={
          !loading ? <Text className="text-text-muted font-bold text-center py-8">No notifications</Text> : null
        }
      />
    </Screen>
  );
}
