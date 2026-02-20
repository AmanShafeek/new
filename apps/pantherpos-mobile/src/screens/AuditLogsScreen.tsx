import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { pcDbQuery } from '../api/pcClient';
import { useThemeMode } from '../theme/ThemeProvider';

type LogRow = {
  id: number;
  user_name?: string;
  action: string;
  details?: string;
  severity: string;
  timestamp: string;
};

const SEVERITY_FILTERS = ['ALL', 'INFO', 'WARN', 'ERROR', 'CRITICAL'];

export function AuditLogsScreen() {
  const { colors } = useThemeMode();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [expanded, setExpanded] = useState<number | null>(null);

  const SEVERITY_COLOR: Record<string, string> = {
    INFO: colors.textSecondary,
    WARN: colors.warning,
    ERROR: colors.danger,
    CRITICAL: '#ff0000',
  };

  const filtered = useMemo(() => {
    let list = items;
    if (severityFilter !== 'ALL') {
      list = list.filter((l) => l.severity === severityFilter);
    }
    const s = q.trim().toLowerCase();
    if (s) {
      list = list.filter(
        (l) =>
          l.action.toLowerCase().includes(s) ||
          (l.user_name || '').toLowerCase().includes(s) ||
          (l.details || '').toLowerCase().includes(s),
      );
    }
    return list;
  }, [items, q, severityFilter]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await pcDbQuery<LogRow[]>(
        `SELECT id, user_name, action, details, severity, timestamp
         FROM audit_logs
         ORDER BY timestamp DESC
         LIMIT 500`,
      );
      setItems(data || []);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  return (
    <Screen>
      <View className="p-5 pb-3">
        <Text className="text-[22px] font-bold text-text-main tracking-tight">Audit Logs</Text>
        <Text className="text-[13px] text-text-muted mt-1.5 font-bold">{loading ? 'Loading…' : `${filtered.length} of ${items.length} entries`}</Text>
        <View className="h-2.5" />
        <TextField value={q} onChangeText={setQ} placeholder="Search action, user, details…" autoCapitalize="none" autoCorrect={false} />
        <View className="flex-row gap-1.5 mt-2.5">
          {SEVERITY_FILTERS.map((s) => (
            <Pressable
              key={s}
              onPress={() => setSeverityFilter(s)}
              className={`px-2.5 py-1.5 rounded-lg border bg-surface ${severityFilter === s ? 'border-primary bg-primary/10' : 'border-border'}`}
            >
              <Text className={`text-[11px] font-bold ${severityFilter === s ? 'text-text-main' : 'text-text-muted'}`} style={s !== 'ALL' ? { color: SEVERITY_COLOR[s] } : undefined}>
                {s}
              </Text>
            </Pressable>
          ))}
        </View>
        {!!error && <Text className="text-danger font-bold mt-2.5">{error}</Text>}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(l) => String(l.id)}
        contentContainerClassName="p-3 pt-0 pb-10"
        renderItem={({ item }) => (
          <Pressable onPress={() => setExpanded(expanded === item.id ? null : item.id)}>
            <View className="flex-row items-start p-2.5 rounded-lg border border-border bg-surface/5 mb-2">
              <View
                className="w-2 h-2 rounded-full mt-1.5 mr-2.5"
                style={{ backgroundColor: SEVERITY_COLOR[item.severity] || colors.textSecondary }}
              />
              <View className="flex-1">
                <Text className="text-text-main font-bold text-[13px]">{item.action}</Text>
                <Text className="text-text-muted text-[10px] mt-0.5 font-bold">
                  {item.user_name || 'System'} · {new Date(item.timestamp).toLocaleString()}
                </Text>
                {expanded === item.id && !!item.details && (
                  <Text className="text-text-muted text-[11px] mt-1.5 font-semibold leading-4">{item.details}</Text>
                )}
              </View>
              <Text className="text-[10px] font-bold ml-2" style={{ color: SEVERITY_COLOR[item.severity] || colors.textSecondary }}>
                {item.severity}
              </Text>
            </View>
          </Pressable>
        )}
      />
    </Screen>
  );
}
