import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator } from 'react-native';
import { BottomSheet } from '../ui/BottomSheet';
import { TextField } from '../ui/TextField';
import { Button } from '../ui/Button';
import { Ionicons } from '@expo/vector-icons';
import { pcDbQuery } from '../api/pcClient';

type GroupRow = {
    id: number;
    name: string;
    item_count?: number;
};

interface GroupManagerProps {
    visible: boolean;
    onClose: () => void;
    onGroupsUpdate?: () => void;
}

export function GroupManagerBottomSheet({ visible, onClose, onGroupsUpdate }: GroupManagerProps) {
    const [groups, setGroups] = useState<GroupRow[]>([]);
    const [loading, setLoading] = useState(false);
    const [newGroupName, setNewGroupName] = useState('');
    const [editingGroup, setEditingGroup] = useState<GroupRow | null>(null);

    useEffect(() => {
        if (visible) {
            loadGroups();
        }
    }, [visible]);

    const loadGroups = async () => {
        setLoading(true);
        try {
            const res = await pcDbQuery<GroupRow[]>(
                'SELECT pg.*, (SELECT COUNT(*) FROM product_group_items pgi WHERE pgi.group_id = pg.id) as item_count FROM product_groups pg ORDER BY name ASC'
            );
            setGroups(res || []);
        } catch (e) {
            console.error('Failed to load groups:', e);
        } finally {
            setLoading(false);
        }
    };

    const handleAddGroup = async () => {
        if (!newGroupName.trim()) return;
        try {
            await pcDbQuery('INSERT INTO product_groups (name) VALUES (?)', [newGroupName.trim()]);
            setNewGroupName('');
            loadGroups();
            onGroupsUpdate?.();
        } catch (e) {
            Alert.alert('Error', 'Failed to add group');
        }
    };

    const handleUpdateGroup = async () => {
        if (!editingGroup || !editingGroup.name.trim()) return;
        try {
            await pcDbQuery('UPDATE product_groups SET name = ? WHERE id = ?', [editingGroup.name.trim(), editingGroup.id]);
            setEditingGroup(null);
            loadGroups();
            onGroupsUpdate?.();
        } catch (e) {
            Alert.alert('Error', 'Failed to update group');
        }
    };

    const handleDeleteGroup = async (id: number) => {
        Alert.alert('Delete Group', 'Are you sure? Products in this group will be moved to General.', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                    try {
                        await pcDbQuery('DELETE FROM product_group_items WHERE group_id = ?', [id]);
                        await pcDbQuery('DELETE FROM product_groups WHERE id = ?', [id]);
                        loadGroups();
                        onGroupsUpdate?.();
                    } catch (e) {
                        Alert.alert('Error', 'Failed to delete group');
                    }
                },
            },
        ]);
    };

    return (
        <BottomSheet visible={visible} onClose={onClose} title="Manage Categories">
            <View className="p-5 pb-10">
                {/* Add Section */}
                <View className="flex-row gap-3 mb-6">
                    <TextField
                        placeholder="New category name..."
                        value={newGroupName}
                        onChangeText={setNewGroupName}
                        className="flex-1"
                    />
                    <Pressable
                        className="w-14 h-14 bg-emerald-500 rounded-2xl items-center justify-center shadow-lg shadow-emerald-500/30"
                        onPress={handleAddGroup}
                    >
                        <Ionicons name="add" size={28} color="white" />
                    </Pressable>
                </View>

                <Text className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-4 ml-1">Existing Categories</Text>

                {loading ? (
                    <ActivityIndicator color="#10b981" className="py-10" />
                ) : (
                    <ScrollView className="max-h-[400px]" showsVerticalScrollIndicator={false}>
                        {groups.length === 0 ? (
                            <View className="py-10 items-center opacity-30">
                                <Ionicons name="folder-open-outline" size={48} color="#64748b" />
                                <Text className="text-slate-500 font-bold mt-2">No categories yet</Text>
                            </View>
                        ) : (
                            groups.map((g) => (
                                <View
                                    key={g.id}
                                    className="bg-white dark:bg-slate-950 p-4 rounded-2xl mb-3 border border-slate-100 dark:border-slate-800 flex-row items-center justify-between"
                                >
                                    {editingGroup?.id === g.id ? (
                                        <TextField
                                            value={editingGroup.name}
                                            onChangeText={(t) => setEditingGroup({ ...editingGroup, name: t })}
                                            className="flex-1 mr-3 h-10"
                                            autoFocus
                                        />
                                    ) : (
                                        <View className="flex-1">
                                            <Text className="text-[16px] font-bold text-slate-800 dark:text-slate-100">{g.name}</Text>
                                            <Text className="text-[11px] font-bold text-slate-400 uppercase">{g.item_count} Products</Text>
                                        </View>
                                    )}

                                    <View className="flex-row gap-2">
                                        {editingGroup?.id === g.id ? (
                                            <Pressable
                                                onPress={handleUpdateGroup}
                                                className="w-10 h-10 bg-emerald-500 rounded-xl items-center justify-center"
                                            >
                                                <Ionicons name="checkmark" size={20} color="white" />
                                            </Pressable>
                                        ) : (
                                            <Pressable
                                                onPress={() => setEditingGroup(g)}
                                                className="w-10 h-10 bg-slate-100 dark:bg-slate-800 rounded-xl items-center justify-center"
                                            >
                                                <Ionicons name="create-outline" size={18} color="#64748b" />
                                            </Pressable>
                                        )}
                                        <Pressable
                                            onPress={() => handleDeleteGroup(g.id)}
                                            className="w-10 h-10 bg-rose-50 dark:bg-rose-950 rounded-xl items-center justify-center"
                                        >
                                            <Ionicons name="trash-outline" size={18} color="#fb7185" />
                                        </Pressable>
                                    </View>
                                </View>
                            ))
                        )}
                    </ScrollView>
                )}

                <View className="h-6" />
                <Button title="Close" variant="secondary" onPress={onClose} />
            </View>
        </BottomSheet>
    );
}
