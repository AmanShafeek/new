import { useEffect, useState, useMemo, useRef } from 'react';
import {
    View,
    Text,
    Pressable,
    TextInput,
    Alert,
    StyleSheet,
    ActivityIndicator,
    Vibration,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Screen } from '../ui/Screen';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { pcDbQuery } from '../api/pcClient';
import { TextField } from '../ui/TextField';
import { Button } from '../ui/Button';
import { SwipeableCard } from '../ui/SwipeableCard';
import { QRScanner } from '../components/QRScanner';

type StocktakeItem = {
    id?: number;
    product_id: number;
    product_name: string;
    barcode: string;
    system_stock: number;
    counted_stock: number;
    variance: number;
};

type RouteParams = RouteProp<RootStackParamList, 'StocktakeCount'>;

export function StocktakeCountScreen() {
    const insets = useSafeAreaInsets();
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    const route = useRoute<RouteParams>();
    const { sessionId, sessionName } = route.params;

    const [items, setItems] = useState<StocktakeItem[]>([]);

    const [loading, setLoading] = useState(false);
    const [q, setQ] = useState('');
    const [showScanner, setShowScanner] = useState(false);
    const [continuous, setContinuous] = useState(false);
    const searchInputRef = useRef<TextInput>(null);

    const loadItems = async () => {
        setLoading(true);
        try {
            const data = await pcDbQuery<StocktakeItem[]>(
                `SELECT sti.*, p.name as product_name, p.barcode
         FROM stocktake_items sti
         LEFT JOIN products p ON p.id = sti.product_id
         WHERE sti.session_id = ?`,
                [sessionId]
            );
            setItems(data || []);
        } catch (e) {
            console.error(e);
            Alert.alert('Error', 'Failed to load items');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadItems();
    }, [sessionId]);

    const handleScan = async (code: string) => {
        if (!continuous) setShowScanner(false);
        await processProduct(code);
    };

    const handleSearchSubmit = async () => {
        if (!q.trim()) return;
        await processProduct(q.trim());
        setQ('');
    };

    const processProduct = async (term: string) => {
        try {
            // 1. Find Product
            const products = await pcDbQuery<{ id: number; name: string; barcode: string; stock: number }[]>(
                `SELECT id, name, barcode, stock FROM products WHERE barcode = ? OR name LIKE ? LIMIT 1`,
                [term, `%${term}%`]
            );

            if (!products || products.length === 0) {
                Alert.alert('Not Found', 'Product not found');
                return;
            }

            const product = products[0];

            // 2. Add/Update Stocktake Item
            // Check if already in list
            const existing = items.find(i => i.product_id === product.id);

            let newCount = 1;
            if (existing) {
                newCount = existing.counted_stock + 1;
                // Optimistic Update
                setItems(prev => prev.map(i => i.product_id === product.id ? { ...i, counted_stock: newCount, variance: newCount - i.system_stock } : i));

                // DB Update
                await pcDbQuery(
                    `UPDATE stocktake_items SET counted_stock = ?, variance = ? WHERE session_id = ? AND product_id = ?`,
                    [newCount, newCount - existing.system_stock, sessionId, product.id]
                );
            } else {
                // Insert new
                const variance = 1 - product.stock;
                await pcDbQuery(
                    `INSERT INTO stocktake_items (session_id, product_id, system_stock, counted_stock, variance) VALUES (?, ?, ?, ?, ?)`,
                    [sessionId, product.id, product.stock, 1, variance]
                );

                setItems(prev => [{
                    product_id: product.id,
                    product_name: product.name,
                    barcode: product.barcode,
                    system_stock: product.stock,
                    counted_stock: 1,
                    variance: variance
                }, ...prev]);
            }

            Vibration.vibrate();

        } catch (e) {
            console.error(e);
            Alert.alert('Error', 'Failed to process product');
        }
    };

    const updateCount = async (item: StocktakeItem, newCount: number) => {
        const variance = newCount - item.system_stock;
        setItems(prev => prev.map(i => i.product_id === item.product_id ? { ...i, counted_stock: newCount, variance } : i));

        await pcDbQuery(
            `UPDATE stocktake_items SET counted_stock = ?, variance = ? WHERE session_id = ? AND product_id = ?`,
            [newCount, variance, sessionId, item.product_id]
        );
    };

    const handleComplete = () => {
        Alert.alert(
            'Complete Stocktake',
            'Are you sure? This will finalize the session and update your inventory stock. This cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Complete & Update Stock',
                    style: 'destructive',
                    onPress: async () => {
                        setLoading(true);
                        try {
                            // 1. Get all items for strict safety (or use local state)
                            const finalItems = items;

                            if (finalItems.length === 0) {
                                Alert.alert('Error', 'No items to update.');
                                return;
                            }

                            // 2. Update Products
                            for (const item of finalItems) {
                                await pcDbQuery(
                                    'UPDATE products SET stock = ? WHERE id = ?',
                                    [item.counted_stock, item.product_id]
                                );
                            }

                            // 3. Update Session
                            await pcDbQuery(
                                `UPDATE stocktake_sessions SET status=?, finalized_at=? WHERE id=?`,
                                ['COMPLETED', new Date().toISOString(), sessionId]
                            );

                            Alert.alert('Success', 'Stocktake Completed & Inventory Updated!', [
                                { text: 'OK', onPress: () => navigation.goBack() }
                            ]);
                        } catch (e) {
                            Alert.alert('Error', 'Failed to complete stocktake');
                        } finally {
                            setLoading(false);
                        }
                    }
                }
            ]
        );
    };

    const renderItem = ({ item }: { item: StocktakeItem }) => (
        <View className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 mb-3 flex-row justify-between items-center shadow-sm">
            <View className="flex-1 pr-4">
                <Text className="font-bold text-slate-900 dark:text-white text-[15px]" numberOfLines={1}>{item.product_name}</Text>
                <Text className="text-[12px] text-slate-400 mt-1">
                    Expected: <Text className="text-slate-600 dark:text-slate-300 font-bold">{item.system_stock}</Text>
                    {'  '}•{'  '}
                    Var: <Text className={`${item.variance < 0 ? 'text-red-500' : item.variance > 0 ? 'text-emerald-500' : 'text-slate-400'} font-black`}>
                        {item.variance > 0 ? '+' : ''}{item.variance}
                    </Text>
                </Text>
            </View>

            <View className="flex-row items-center bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <Pressable
                    className="w-10 h-10 items-center justify-center active:bg-slate-200 dark:active:bg-slate-700 rounded-l-xl"
                    onPress={() => updateCount(item, Math.max(0, item.counted_stock - 1))}
                >
                    <Ionicons name="remove" size={18} color="#64748b" />
                </Pressable>
                <TextInput
                    className="w-12 text-center font-black text-slate-800 dark:text-slate-200 text-lg"
                    value={String(item.counted_stock)}
                    keyboardType="numeric"
                    onChangeText={(t) => updateCount(item, parseInt(t) || 0)}
                />
                <Pressable
                    className="w-10 h-10 items-center justify-center active:bg-slate-200 dark:active:bg-slate-700 rounded-r-xl"
                    onPress={() => updateCount(item, item.counted_stock + 1)}
                >
                    <Ionicons name="add" size={18} color="#64748b" />
                </Pressable>
            </View>
        </View>
    );

    return (
        <Screen className="bg-slate-50 dark:bg-slate-950">
            <QRScanner
                visible={showScanner}
                onClose={() => setShowScanner(false)}
                onScan={handleScan}
                continuous={continuous}
                onToggleContinuous={() => setContinuous(!continuous)}
            />

            {/* Header */}
            <View style={{ paddingTop: insets.top, backgroundColor: '#0f172a' }} className="pb-4 px-4 shadow-xl z-20">
                <View className="flex-row items-center gap-3 mb-4 mt-2">
                    <Pressable onPress={() => navigation.goBack()} className="w-10 h-10 rounded-full bg-white/10 items-center justify-center">
                        <Ionicons name="arrow-back" size={24} color="white" />
                    </Pressable>
                    <View className="flex-1">
                        <Text className="text-white font-bold text-lg" numberOfLines={1}>{sessionName}</Text>
                        <Text className="text-slate-400 text-xs uppercase tracking-widest font-bold">Stocktake in progress</Text>
                    </View>
                    <Pressable onPress={() => setShowScanner(true)} className="w-10 h-10 rounded-full bg-emerald-500 items-center justify-center shadow-lg shadow-emerald-500/20">
                        <Ionicons name="scan" size={20} color="white" />
                    </Pressable>
                </View>

                <View className="flex-row gap-2">
                    <View className="flex-1 h-12 bg-white/10 rounded-xl flex-row items-center px-3 border border-white/10">
                        <Ionicons name="search" size={18} color="rgba(255,255,255,0.5)" />
                        <TextInput
                            ref={searchInputRef}
                            className="flex-1 ml-2 text-white font-bold text-[15px] h-full"
                            placeholder="Scan or type barcode/name..."
                            placeholderTextColor="rgba(255,255,255,0.4)"
                            value={q}
                            onChangeText={setQ}
                            onSubmitEditing={handleSearchSubmit}
                            autoCapitalize="none"
                        />
                        {q.length > 0 && (
                            <Pressable onPress={handleSearchSubmit}>
                                <View className="bg-white/20 px-2 py-1 rounded text-white text-xs"><Text className="text-white text-xs font-bold">ADD</Text></View>
                            </Pressable>
                        )}
                    </View>
                </View>


                {/* Complete Button */}
                {items.length > 0 && (
                    <View className="mt-3">
                        <Button
                            title="Complete Stocktake"
                            variant="primary"
                            onPress={handleComplete}
                            className="h-12 rounded-xl"
                        />
                    </View>
                )}
            </View>

            <View className="flex-1 bg-slate-50 dark:bg-[#020617]">
                {items.length === 0 && !loading ? (
                    <View className="flex-1 items-center justify-center opacity-40">
                        <Ionicons name="barcode-outline" size={64} color="#94a3b8" />
                        <Text className="text-slate-500 font-bold mt-4 text-center">Scan items to start counting</Text>
                    </View>
                ) : (
                    <FlashList<StocktakeItem>
                        data={items}
                        keyExtractor={item => String(item.product_id)}
                        contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
                        // @ts-ignore
                        estimatedItemSize={80}
                        renderItem={renderItem}
                    />
                )}
            </View>

        </Screen >
    );
}
