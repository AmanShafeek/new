import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  Text,
  View,
  StyleSheet,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { pcDbQuery } from '../api/pcClient';
import { Button } from '../ui/Button';
import { BottomSheet } from '../ui/BottomSheet';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useThemeMode } from '../theme/ThemeProvider';
import { KPICard } from '../ui/KPICard';

type TaskRow = {
  id: number;
  title: string;
  description?: string;
  status: 'TODO' | 'IN_PROGRESS' | 'WAITING' | 'DONE' | 'ARCHIVED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  due_date?: string;
  created_at: string;
};

const STATUS_ORDER: TaskRow['status'][] = ['TODO', 'IN_PROGRESS', 'WAITING', 'DONE'];

const PRIORITY_COLORS: Record<TaskRow['priority'], string> = {
  LOW: '#94a3b8',
  MEDIUM: '#3b82f6',
  HIGH: '#f59e0b',
  CRITICAL: '#ef4444',
};

const STATUS_LABELS: Record<string, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  WAITING: 'Waiting',
  DONE: 'Done',
  ARCHIVED: 'Archived',
};

export function TasksScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<TaskRow> | null>(null);
  const [saving, setSaving] = useState(false);

  const stats = useMemo(() => {
    const total = tasks.length;
    const todo = tasks.filter(t => t.status === 'TODO').length;
    const inProgress = tasks.filter(t => t.status === 'IN_PROGRESS').length;
    const done = tasks.filter(t => t.status === 'DONE').length;
    const high = tasks.filter(t => t.priority === 'HIGH' || t.priority === 'CRITICAL').length;
    return { total, todo, inProgress, done, high };
  }, [tasks]);

  // Use window dimensions to ensure full height util
  const { height: screenHeight } = Dimensions.get('window');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await pcDbQuery<TaskRow[]>(
        `SELECT id, title, description, status, priority, due_date, created_at
         FROM tasks
         WHERE is_archived = 0
         ORDER BY
           CASE status
             WHEN 'TODO' THEN 1
             WHEN 'IN_PROGRESS' THEN 2
             WHEN 'WAITING' THEN 3
             WHEN 'DONE' THEN 4
             ELSE 5
           END,
           created_at DESC`,
      );
      setTasks(data || []);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const grouped = useMemo(() => {
    const map: Record<TaskRow['status'], TaskRow[]> = {
      TODO: [],
      IN_PROGRESS: [],
      WAITING: [],
      DONE: [],
      ARCHIVED: [],
    };
    for (const t of tasks) {
      if (map[t.status]) map[t.status].push(t);
    }
    return map;
  }, [tasks]);

  const startNew = () =>
    setEditing({
      id: 0,
      title: '',
      description: '',
      status: 'TODO',
      priority: 'MEDIUM',
      due_date: '',
    });

  const startEdit = (t: TaskRow) => setEditing({ ...t });
  const resetEdit = () => setEditing(null);

  const handleSave = async () => {
    if (!editing || !editing.title) return;
    setSaving(true);
    setError(null);
    try {
      if (!editing.id) {
        await pcDbQuery(
          `INSERT INTO tasks (title, description, status, priority, due_date, is_archived, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
          [
            editing.title,
            editing.description || null,
            editing.status || 'TODO',
            editing.priority || 'MEDIUM',
            editing.due_date || null,
            new Date().toISOString(),
            new Date().toISOString(),
          ],
        );
      } else {
        await pcDbQuery(
          `UPDATE tasks SET title=?, description=?, status=?, priority=?, due_date=?, updated_at=? WHERE id=?`,
          [
            editing.title,
            editing.description || null,
            editing.status || 'TODO',
            editing.priority || 'MEDIUM',
            editing.due_date || null,
            new Date().toISOString(),
            editing.id,
          ],
        );
      }
      resetEdit();
      load();
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing?.id) return;
    setSaving(true);
    setError(null);
    try {
      await pcDbQuery(`DELETE FROM tasks WHERE id=?`, [editing.id]);
      resetEdit();
      load();
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen className="flex-1" style={{ backgroundColor: '#0f172a' }}>
      {/* ── Full Screen Background ──────────────── */}
      <LinearGradient
        colors={['#0f172a', '#1e293b', '#0f172a']}
        style={StyleSheet.absoluteFill}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
      />

      <View style={{ flex: 1 }}>
        {/* ── Header ─────────────────────────── */}
        <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 24, paddingBottom: 20 }}>
          <View className="flex-row items-center justify-between mb-2">
            <View>
              <Text className="text-3xl font-black text-white tracking-tight">Tasks</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">Kanban Board</Text>
            </View>
            <Pressable
              className="bg-emerald-500 h-10 px-4 rounded-full flex-row items-center justify-center active:bg-emerald-600 shadow-lg shadow-emerald-500/20 gap-2"
              onPress={startNew}
            >
              <Ionicons name="add" size={20} color="white" />
              <Text className="text-white font-bold text-[13px] uppercase tracking-wider">New Task</Text>
            </Pressable>
          </View>
        </View>

        {/* ── KPI Cards ─────────────────────── */}
        <View className="mb-6">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
            <View className="w-[140px]">
              <KPICard icon="list" value={stats.total} label="Total Tasks" className="h-[90px]" />
            </View>
            <View className="w-[140px]">
              <KPICard icon="time" value={stats.inProgress} label="In Progress" variant="warning" className="h-[90px]" />
            </View>
            <View className="w-[140px]">
              <KPICard icon="alert-circle" value={stats.high} label="High Priority" variant="danger" className="h-[90px]" />
            </View>
            <View className="w-[140px]">
              <KPICard icon="checkmark-circle" value={stats.done} label="Completed" variant="success" className="h-[90px]" />
            </View>
          </ScrollView>
        </View>

        {/* ── Kanban Columns ─────────────────── */}
        <View style={{ flex: 1 }}>
          <ScrollView
            horizontal
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 20, gap: 16, flexGrow: 1 }}
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={296} // 280 width + 16 gap
            snapToAlignment="start"
          >
            {STATUS_ORDER.map((status) => {
              const columnTasks = grouped[status];
              return (
                <View key={status} className="w-[280px] bg-white/5 rounded-3xl p-2 border border-white/10" style={{ height: '100%' }}>
                  {/* Column Header */}
                  <View className="flex-row items-center justify-between mb-3 px-2 pt-2">
                    <View className="flex-row items-center gap-2">
                      <View className={`w-2 h-2 rounded-full ${status === 'DONE' ? 'bg-emerald-500' : status === 'TODO' ? 'bg-slate-400' : 'bg-blue-500'}`} />
                      <Text className="text-white font-black text-[12px] uppercase tracking-wider">
                        {STATUS_LABELS[status]}
                      </Text>
                    </View>
                    <View className="bg-white/10 px-2 py-0.5 rounded-md">
                      <Text className="text-[10px] font-bold text-slate-300">{columnTasks.length}</Text>
                    </View>
                  </View>

                  {/* Tasks List */}
                  <FlatList
                    data={columnTasks}
                    keyExtractor={(t) => String(t.id)}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ paddingBottom: 20, flexGrow: 1 }}
                    renderItem={({ item }) => (
                      <Pressable
                        onPress={() => startEdit(item)}
                        className="bg-slate-800/80 p-4 mb-3 rounded-2xl border border-slate-700 shadow-sm"
                        style={({ pressed }) => [
                          pressed && { opacity: 0.7, transform: [{ scale: 0.98 }] }
                        ]}
                      >
                        <View className="flex-row justify-between items-start mb-2">
                          <View className={`px-2 py-0.5 rounded-md border border-slate-700 bg-slate-900`}>
                            <Text className="text-[9px] font-black uppercase tracking-wider" style={{ color: PRIORITY_COLORS[item.priority] }}>
                              {item.priority}
                            </Text>
                          </View>
                          {item.due_date && (
                            <View className="flex-row items-center gap-1">
                              <Ionicons name="calendar-outline" size={10} color="#94a3b8" />
                              <Text className="text-[10px] font-bold text-slate-400">
                                {new Date(item.due_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                              </Text>
                            </View>
                          )}
                        </View>

                        <Text className="text-white font-bold text-[14px] leading-snug mb-1">{item.title}</Text>

                        {!!item.description && (
                          <Text className="text-slate-400 text-[11px] leading-relaxed" numberOfLines={2}>
                            {item.description}
                          </Text>
                        )}
                      </Pressable>
                    )}
                    ListEmptyComponent={
                      <View className="items-center justify-center flex-1 border-2 border-dashed border-slate-700 rounded-2xl bg-white/5 mx-2 my-4 min-h-[200px]">
                        <Text className="text-slate-500 text-[11px] font-bold">No tasks</Text>
                      </View>
                    }
                  />
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>

      {/* ── Edit Sheet ─────────────────────── */}
      <BottomSheet
        visible={!!editing}
        onClose={resetEdit}
        title={editing?.id ? 'Edit Task' : 'New Task'}
      >
        {editing && (
          <ScrollView className="p-5 pb-10" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 mb-6 shadow-sm">
              <TextField
                label="Task Title"
                value={editing.title ?? ''}
                onChangeText={(t) => setEditing((e) => e ? { ...e, title: t } : e)}
                className="mb-6"
                inputClassName="h-16 text-lg font-bold"
              />

              <TextField
                label="Description"
                value={editing.description ?? ''}
                onChangeText={(t) => setEditing((e) => e ? { ...e, description: t } : e)}
                className="mb-6"
                inputClassName="min-h-[140px] py-4 text-base leading-relaxed"
                multiline
                textAlignVertical="top"
              />

              <Text className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-2 pl-1">Status</Text>
              <View className="flex-row flex-wrap gap-2 mb-4">
                {['TODO', 'IN_PROGRESS', 'WAITING', 'DONE'].map((s: any) => (
                  <Pressable
                    key={s}
                    onPress={() => setEditing((e) => e ? { ...e, status: s } : e)}
                    className={`px-3 py-1.5 rounded-lg border ${editing.status === s ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white' : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}
                  >
                    <Text className={`text-[10px] font-bold uppercase ${editing.status === s ? 'text-white dark:text-black' : 'text-slate-500'}`}>{STATUS_LABELS[s]}</Text>
                  </Pressable>
                ))}
              </View>

              <Text className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-2 pl-1">Priority</Text>
              <View className="flex-row flex-wrap gap-2">
                {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((p: any) => (
                  <Pressable
                    key={p}
                    onPress={() => setEditing((e) => e ? { ...e, priority: p } : e)}
                    className={`px-3 py-1.5 rounded-lg border ${editing.priority === p ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white' : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}
                  >
                    <Text className={`text-[10px] font-bold uppercase ${editing.priority === p ? 'text-white dark:text-black' : 'text-slate-500'}`}>{p}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View className="flex-row gap-2.5 mb-10">
              <Button variant="secondary" onPress={resetEdit} className="flex-1 h-14 rounded-2xl" title="Cancel" />
              {!!editing.id && <Button variant="danger" onPress={handleDelete} className="flex-1 h-14 rounded-2xl" title="Delete" />}
              <Button onPress={handleSave} disabled={saving || !editing.title} className="flex-1 h-14 rounded-2xl" title={saving ? 'Saving...' : 'Save'} />
            </View>
          </ScrollView>
        )}
      </BottomSheet>
    </Screen>
  );
}
