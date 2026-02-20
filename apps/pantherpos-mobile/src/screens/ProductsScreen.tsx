import React, { useEffect, useMemo, useState, useCallback, memo } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  View,
  Modal,
  Alert,
  Share,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { pcDbQuery } from '../api/pcClient';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { SwipeableCard } from '../ui/SwipeableCard';
import { KPICard } from '../ui/KPICard';
import { BottomSheet } from '../ui/BottomSheet';
import { ActionMenu } from '../ui/ActionMenu';
import { Ionicons } from '@expo/vector-icons';
import { useThemeMode } from '../theme/ThemeProvider';
import { useData, ProductRow } from '../store/DataContext';
import { QRScanner } from '../components/QRScanner';
import { LinearGradient } from 'expo-linear-gradient';
import { GroupManagerBottomSheet } from '../components/GroupManagerBottomSheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

import { useDebounce } from '../hooks/useDebounce';

// Types
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { ProductGridItem } from '../components/ProductGridItem';

type GroupRow = {
  id: number;
  name: string;
  item_count?: number;
};

export function ProductsScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  // Data State
  const { products: items, isLoading, refreshProducts, deleteProduct, addProduct, updateProduct, bulkUpdateProducts, bulkFormulaProducts, generateSmartPO } = useData();
  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 300);
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<number | 'all'>('all');
  const [serverIpMissing, setServerIpMissing] = useState(false);

  // UI State
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkMode, setBulkMode] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [showFilterSheet, setShowFilterSheet] = useState(false);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [sortBy, setSortBy] = useState<'name' | 'price' | 'stock'>('name');
  const [editing, setEditing] = useState<Partial<ProductRow> | null>(null);
  const [saving, setSaving] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [showGroupManager, setShowGroupManager] = useState(false);

  // Shrinkage state
  const [isShrinkageOpen, setIsShrinkageOpen] = useState(false);
  const [shrinkageProduct, setShrinkageProduct] = useState<ProductRow | null>(null);
  const [shrinkageQty, setShrinkageQty] = useState('');
  const [shrinkageReason, setShrinkageReason] = useState('Damaged');

  // Bulk Edit State
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false);
  const [bulkEditField, setBulkEditField] = useState<'sell_price' | 'cost_price' | 'stock'>('sell_price');
  const [bulkEditMode, setBulkEditModeInternal] = useState<'add' | 'sub' | 'mul' | 'set'>('set');
  const [bulkEditValue, setBulkEditValue] = useState('');

  // Stats
  const stats = useMemo(() => {
    const totalProducts = items.length;
    const lowStock = items.filter(p => p.stock <= (p.min_stock_level || 5) && p.stock > 0).length;
    const outOfStock = items.filter(p => p.stock === 0).length;
    const totalValue = items.reduce((acc, p) => acc + (p.sell_price * p.stock), 0);
    const totalCost = items.reduce((acc, p) => acc + (p.cost_price * p.stock), 0);
    const potentialProfit = totalValue - totalCost;
    return { totalProducts, lowStock, outOfStock, totalValue, totalCost, potentialProfit };
  }, [items]);

  // Filtering & Sorting
  const filtered = useMemo(() => {
    let base = [...items];
    if (selectedGroupId !== 'all') {
      base = base.filter(p => p.group_id === selectedGroupId);
    }
    const s = debouncedQ.trim().toLowerCase();
    if (s) {
      base = base.filter(p => p.name.toLowerCase().includes(s) || (p.barcode || '').toLowerCase().includes(s));
    }

    base.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'price') return a.sell_price - b.sell_price;
      if (sortBy === 'stock') return a.stock - b.stock;
      return 0;
    });

    return base;
  }, [items, debouncedQ, selectedGroupId, sortBy]);

  useEffect(() => {
    if (!items.length) refreshProducts();
    loadGroups();
  }, []);

  const loadGroups = async () => {
    try {
      const res = await pcDbQuery<GroupRow[]>('SELECT * FROM product_groups ORDER BY name ASC');
      setGroups(res || []);
    } catch (e) {
      console.error('Groups load error:', e);
    }
  };

  // Handlers
  const toggleSelect = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
    if (next.size === 0) setBulkMode(false);
  };

  const handleDeleteProduct = async (id: number) => {
    try {
      await deleteProduct(id);
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', 'Failed to delete');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    Alert.alert('Bulk Delete', `Delete ${selectedIds.size} items?`, [
      { text: 'Cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          try {
            await Promise.all(Array.from(selectedIds).map(id => deleteProduct(id)));
            setSelectedIds(new Set());
            setBulkMode(false);
          } catch (e) { Alert.alert('Error', 'Failed to delete'); }
        }
      }
    ]);
  };

  const handleExportCSV = async () => {
    try {
      if (selectedIds.size === 0) return Alert.alert('Export', 'No items selected');

      const toExport = items.filter(p => selectedIds.has(p.id));
      const header = 'ID,Name,Barcode,Group,Sell Price,Cost Price,Stock,GST Rate\n';
      const rows = toExport.map(p => {
        const groupName = groups.find(g => g.id === p.group_id)?.name || 'General';
        return `${p.id},"${p.name.replace(/"/g, '""')}","${p.barcode || ''}","${groupName}",${p.sell_price},${p.cost_price},${p.stock},${p.gst_rate}`;
      }).join('\n');

      const csvContent = header + rows;
      const fileUri = (FileSystem as any).documentDirectory + 'products_export.csv';

      await FileSystem.writeAsStringAsync(fileUri, csvContent);
      await Sharing.shareAsync(fileUri);

      setBulkMode(false);
      setSelectedIds(new Set());
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', 'Failed to export CSV');
    }
  };

  const handleImportCSV = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'application/vnd.ms-excel', 'text/comma-separated-values', 'public.comma-separated-values-text', 'text/plain'],
        copyToCacheDirectory: true
      });

      if (res.canceled) return;

      const fileUri = res.assets[0].uri;
      const content = await FileSystem.readAsStringAsync(fileUri);
      const lines = content.split('\n');

      if (lines.length < 2) return Alert.alert('Error', 'Empty or invalid CSV');

      setSaving(true);
      let added = 0;

      // Skip header
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const parts = line.split(',');
        const name = parts[0]?.trim();
        const sell = parseFloat(parts[1]) || 0;
        const cost = parseFloat(parts[2]) || 0;
        const stock = parseFloat(parts[3]) || 0;
        const barcode = parts[4]?.trim() || '';

        if (name) {
          await pcDbQuery(
            'INSERT INTO products (name, barcode, sell_price, cost_price, stock, gst_rate, min_stock_level, is_bundle, is_batch_tracked, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [name, barcode, sell, cost, stock, 0, 5, 0, 0, '']
          );
          added++;
        }
      }

      refreshProducts();
      Alert.alert('Success', `Imported ${added} products.`);

    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', 'Import failed: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleReportShrinkage = async () => {
    if (!shrinkageProduct || !shrinkageQty) return;
    const qty = parseFloat(shrinkageQty);
    if (isNaN(qty) || qty <= 0) return;

    setSaving(true);
    try {
      // 1. Log to shrinkage table (if exists, else just update stock)
      try {
        await pcDbQuery(
          `INSERT INTO inventory_balance (product_id, change_qty, reason, date) VALUES (?, ?, ?, ?)`,
          [shrinkageProduct.id, -qty, `SHRINKAGE: ${shrinkageReason}`, new Date().toISOString()]
        );
      } catch (e) { /* table might not exist in this version */ }

      // 2. Update product stock
      await pcDbQuery(
        `UPDATE products SET stock = stock - ? WHERE id = ?`,
        [qty, shrinkageProduct.id]
      );

      setIsShrinkageOpen(false);
      setShrinkageQty('');
      refreshProducts();
      Alert.alert('Success', 'Stock adjusted successfully');
    } catch (e: any) {
      Alert.alert('Error', 'Adjustment failed');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkEditAction = async () => {
    if (selectedIds.size === 0 || !bulkEditValue) return;
    const val = parseFloat(bulkEditValue);
    if (isNaN(val)) return Alert.alert('Error', 'Invalid value');

    setSaving(true);
    try {
      await bulkFormulaProducts(Array.from(selectedIds), bulkEditField, bulkEditMode, val);
      setIsBulkEditOpen(false);
      setSelectedIds(new Set());
      setBulkMode(false);
      Alert.alert('Success', 'Bulk update applied');
    } catch (e: any) {
      Alert.alert('Error', 'Bulk update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSmartPurchase = async () => {
    setSaving(true);
    try {
      await generateSmartPO();
      Alert.alert('Success', 'Smart PO generated on the server.');
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleScan = (data: string) => {
    setQ(data);
    setShowScanner(false);
  };

  return (
    <Screen className="bg-slate-50 dark:bg-slate-950" style={{ paddingTop: 0 }}>
      <QRScanner
        visible={showScanner}
        onClose={() => setShowScanner(false)}
        onScan={handleScan}
      />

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
          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={() => navigation.openDrawer()}
              className="w-10 h-10 rounded-full bg-white/10 items-center justify-center active:bg-white/20"
              hitSlop={10}
            >
              <Ionicons name="menu" size={24} color="white" />
            </Pressable>
            <View>
              <Text className="text-3xl font-black text-white tracking-tight">Products</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">{isLoading ? 'Updating...' : `${items.length} items`}</Text>
            </View>
          </View>
          <View className="flex-row gap-3">
            <Pressable
              className="w-10 h-10 rounded-full bg-white/10 items-center justify-center border border-white/10"
              onPress={() => setShowActionMenu(true)}
            >
              <Ionicons name="ellipsis-vertical" size={20} color="white" />
            </Pressable>
            <Pressable
              className="w-10 h-10 rounded-full bg-emerald-500 items-center justify-center shadow-lg shadow-emerald-500/40"
              onPress={() => setEditing({ id: 0, name: '', barcode: '', sell_price: 0, stock: 0, cost_price: 0 })}
            >
              <Ionicons name="add" size={24} color="white" />
            </Pressable>
          </View>
        </View>
      </View>

      {/* 2. KPICards Carousel */}
      <View className="mb-6">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}
        >
          <View className="w-[140px]">
            <KPICard
              icon="cube"
              label="Total Items"
              value={stats.totalProducts}
              sub="In Stock"
              variant="default"
              className="h-[100px]"
            />
          </View>
          <View className="w-[140px]">
            <KPICard
              icon="cash"
              label="Revenue"
              value={`₹${(stats.totalValue / 1000).toFixed(1)}k`}
              sub="Sell Value"
              variant="success"
              className="h-[100px]"
            />
          </View>
          <View className="w-[140px]">
            <KPICard
              icon="trending-up"
              label="Profit"
              value={`₹${(stats.potentialProfit / 1000).toFixed(1)}k`}
              sub="Est. Margin"
              variant="default"
              className="h-[100px]"
            />
          </View>
          <View className="w-[140px]">
            <KPICard
              icon="wallet"
              label="Assets"
              value={`₹${(stats.totalCost / 1000).toFixed(1)}k`}
              sub="Cost Value"
              variant="default"
              className="h-[100px]"
            />
          </View>
          <View className="w-[140px]">
            <KPICard
              icon="alert-circle"
              label="Low Stock"
              value={stats.lowStock}
              sub="Restock Now"
              variant="warning"
              className="h-[100px]"
            />
          </View>
        </ScrollView>
      </View>

      {/* 3. SEARCH & FILTER */}
      <View className="flex-row px-5 pb-4 items-center gap-3 z-10">
        <View className="flex-1 flex-row items-center bg-white/10 border border-white/10 rounded-2xl px-4 h-20 backdrop-blur-md">
          <Ionicons name="search" size={32} color="rgba(255,255,255,0.5)" style={{ marginRight: 16 }} />
          <TextField
            value={q}
            onChangeText={setQ}
            placeholder="Search products..."
            className="flex-1 h-full justify-center"
            inputClassName="text-[24px] border-0 font-bold bg-transparent text-white placeholder:text-white/40 h-full py-0"
            style={{ textAlignVertical: 'center', includeFontPadding: false, paddingVertical: 0 }}
          />
          {q.length > 0 ? (
            <Pressable onPress={() => setQ('')} hitSlop={15}>
              <Ionicons name="close-circle" size={32} color="rgba(255,255,255,0.5)" />
            </Pressable>
          ) : (
            <Pressable onPress={() => setShowScanner(true)} hitSlop={15}>
              <Ionicons name="scan" size={32} color="#10b981" />
            </Pressable>
          )}
        </View>
        <Pressable
          className={`w-20 h-20 rounded-2xl items-center justify-center border ${selectedGroupId !== 'all' ? 'bg-emerald-500 border-emerald-500' : 'bg-white/10 border-white/10'}`}
          onPress={() => setShowFilterSheet(true)}
        >
          <Ionicons name="filter" size={32} color={selectedGroupId !== 'all' ? 'white' : 'white'} />
        </Pressable>
        <Pressable
          className={`w-20 h-20 rounded-2xl items-center justify-center border bg-white/10 border-white/10 ml-3`}
          onPress={() => setViewMode(prev => prev === 'list' ? 'grid' : 'list')}
        >
          <Ionicons name={viewMode === 'list' ? 'grid-outline' : 'list-outline'} size={32} color='white' />
        </Pressable>
      </View>

      {/* 4. PRODUCT LIST */}
      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden mt-4 shadow-2xl shadow-black/20">
        {isLoading ? (
          <View className="flex-1 items-center justify-center pt-20">
            <ActivityIndicator size="large" color="#10b981" />
          </View>
        ) : (
          <FlashList
            data={filtered as any}
            keyExtractor={(p: any) => String(p.id)}
            contentContainerStyle={{ padding: 20, paddingBottom: 100 }}
            estimatedItemSize={120}
            showsVerticalScrollIndicator={false}
            numColumns={viewMode === 'grid' ? 2 : 1}
            key={viewMode} // Force re-render on mode change
            renderItem={({ item }: any) => (
              viewMode === 'grid' ? (
                <ProductGridItem
                  item={item}
                  groupName={groups.find(g => g.id === item.group_id)?.name || 'General'}
                  onEdit={() => setEditing(item)}
                  onDelete={handleDeleteProduct}
                  style={{ flex: 1 }}
                />
              ) : (
                <ProductItem
                  item={item}
                  groupName={groups.find(g => g.id === item.group_id)?.name || 'General'}
                  isSelected={selectedIds.has(item.id)}
                  bulkMode={bulkMode}
                  onToggleSelect={toggleSelect}
                  onEdit={setEditing}
                  onReportLoss={(p: ProductRow) => {
                    setShrinkageProduct(p);
                    setIsShrinkageOpen(true);
                  }}
                  onSetBulkMode={setBulkMode}
                  onDelete={handleDeleteProduct}
                />
              )
            )}
            ListEmptyComponent={
              <View className="items-center justify-center py-20 opacity-50">
                <Ionicons name="cube-outline" size={48} color="#94a3b8" />
                <Text className="text-slate-400 font-bold mt-4">No products found</Text>
              </View>
            }
          />
        )}
      </View>

      {/* 5. FLOATING BULK BAR */}
      {selectedIds.size > 0 && (
        <View className="absolute bottom-8 left-5 right-5 bg-slate-900 rounded-2xl p-4 flex-row justify-between items-center shadow-xl shadow-black/30">
          <Text className="text-white font-extrabold text-base ml-2">{selectedIds.size} selected</Text>
          <View className="flex-row gap-3">
            <Pressable className="bg-emerald-500/20 flex-row items-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-500/20" onPress={() => setIsBulkEditOpen(true)}>
              <Ionicons name="create-outline" size={16} color="#10b981" />
              <Text className="text-emerald-400 text-[13px] font-bold">Edit</Text>
            </Pressable>
            <Pressable className="bg-white/15 flex-row items-center gap-1.5 px-4 py-2.5 rounded-xl border border-white/10" onPress={handleExportCSV}>
              <Ionicons name="share-outline" size={16} color="white" />
              <Text className="text-white text-[13px] font-bold">Export</Text>
            </Pressable>
            <Pressable className="bg-rose-500/20 flex-row items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-500/20" onPress={handleBulkDelete}>
              <Ionicons name="trash-outline" size={16} color="#fb7185" />
              <Text className="text-rose-400 text-[13px] font-bold">Delete</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* 6. FILTER & SORT SHEET */}
      <BottomSheet
        visible={showFilterSheet}
        onClose={() => setShowFilterSheet(false)}
        title="Filter & Sort"
      >
        <Text className="text-xs font-black text-slate-400 uppercase tracking-widest mt-4 mb-3">Sort Order</Text>
        <View className="flex-row gap-2 mb-6">
          {(['name', 'price', 'stock'] as const).map(s => (
            <Pressable
              key={s}
              className={`flex-1 py-3 rounded-xl items-center border ${sortBy === s ? 'bg-slate-900 border-slate-900 dark:bg-white dark:border-white' : 'bg-transparent border-slate-200 dark:border-slate-800'}`}
              onPress={() => setSortBy(s)}
            >
              <Text className={`text-[13px] font-black uppercase tracking-wider ${sortBy === s ? 'text-white dark:text-slate-900' : 'text-slate-500'}`}>
                {s}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Categories</Text>
        <ScrollView className="max-h-[300px]">
          <FilterItem
            icon="grid-outline"
            label="All Products"
            count={items.length}
            active={selectedGroupId === 'all'}
            onPress={() => { setSelectedGroupId('all'); setShowFilterSheet(false); }}
          />
          {groups.map(g => (
            <FilterItem
              key={g.id}
              icon="pricetag-outline"
              label={g.name}
              count={g.item_count || 0}
              active={selectedGroupId === g.id}
              onPress={() => { setSelectedGroupId(g.id); setShowFilterSheet(false); }}
            />
          ))}
        </ScrollView>
      </BottomSheet>

      {/* 7. ACTION MENU */}
      <ActionMenu
        visible={showActionMenu}
        onClose={() => setShowActionMenu(false)}
        items={[
          { label: 'Bulk Selection', icon: 'checkbox-outline', onPress: () => setBulkMode(!bulkMode) },
          { label: 'Import CSV', icon: 'cloud-upload-outline', onPress: handleImportCSV },
          { label: 'Smart Purchase', icon: 'flash-outline', onPress: handleSmartPurchase },
          { label: 'Manage Groups', icon: 'layers-outline', onPress: () => setShowGroupManager(true) },
          {
            label: 'Report Stock Loss', icon: 'trending-down-outline', onPress: () => {
              if (selectedIds.size === 1) {
                const id = Array.from(selectedIds)[0];
                const p = items.find(i => i.id === id);
                if (p) {
                  setShrinkageProduct(p);
                  setIsShrinkageOpen(true);
                }
              } else {
                Alert.alert('Selection', 'Please select exactly one item to report loss.');
              }
            }
          },
          { label: 'Refresh Inventory', icon: 'refresh-outline', onPress: refreshProducts },
        ]}
      />

      {/* 8. EDIT MODAL */}
      <Modal visible={editing !== null} animationType="slide" presentationStyle="pageSheet">
        <View className="flex-1 bg-slate-50 dark:bg-slate-950">
          <View className="flex-row justify-between items-center p-5 border-b border-slate-100 dark:border-slate-800">
            <Text className="text-xl font-black text-slate-900 dark:text-white tracking-tight">{editing?.id === 0 ? 'Add Product' : 'Edit Product'}</Text>
            <Pressable onPress={() => setEditing(null)} className="w-8 h-8 items-center justify-center bg-slate-200 dark:bg-slate-800 rounded-full">
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView className="p-5" showsVerticalScrollIndicator={false}>
            <View className="bg-white dark:bg-slate-900 p-5 rounded-3xl mb-6 shadow-sm border border-slate-100 dark:border-slate-800">
              <TextField
                label="Product Name"
                value={editing?.name}
                onChangeText={(t) => setEditing(prev => ({ ...prev!, name: t }))}
                placeholder="e.g. Fresh Milk 1L"
                className="mb-4"
              />
              <TextField
                label="Barcode"
                value={editing?.barcode}
                onChangeText={(t) => setEditing(prev => ({ ...prev!, barcode: t }))}
                placeholder="Scan or enter barcode"
                className="mb-4"
              />

              <Text className="text-xs font-black text-slate-400 uppercase tracking-widest mt-2 mb-3">Category</Text>
              <View className="flex-row flex-wrap gap-2 mb-2">
                <Pressable
                  className={`px-4 py-2 rounded-xl border ${editing?.group_id === undefined ? 'bg-slate-900 border-slate-900 dark:bg-white dark:border-white' : 'bg-transparent border-slate-200 dark:border-slate-800'}`}
                  onPress={() => setEditing(prev => ({ ...prev!, group_id: undefined }))}
                >
                  <Text className={`text-[13px] font-bold ${editing?.group_id === undefined ? 'text-white dark:text-slate-900' : 'text-slate-500'}`}>General</Text>
                </Pressable>
                {groups.map(g => (
                  <Pressable
                    key={g.id}
                    className={`px-4 py-2 rounded-xl border ${editing?.group_id === g.id ? 'bg-slate-900 border-slate-900 dark:bg-white dark:border-white' : 'bg-transparent border-slate-200 dark:border-slate-800'}`}
                    onPress={() => setEditing(prev => ({ ...prev!, group_id: g.id }))}
                  >
                    <Text className={`text-[13px] font-bold ${editing?.group_id === g.id ? 'text-white dark:text-slate-900' : 'text-slate-500'}`}>{g.name}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View className="flex-row gap-4 mb-4">
              <View className="flex-1 bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-100 dark:border-slate-800">
                <TextField
                  label="Sell Price (₹)"
                  value={editing?.sell_price?.toString()}
                  onChangeText={(t) => setEditing(prev => ({ ...prev!, sell_price: parseFloat(t) || 0 }))}
                  keyboardType="decimal-pad"
                />
              </View>
              <View className="flex-1 bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-100 dark:border-slate-800">
                <TextField
                  label="Cost Price (₹)"
                  value={editing?.cost_price?.toString()}
                  onChangeText={(t) => setEditing(prev => ({ ...prev!, cost_price: parseFloat(t) || 0 }))}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <View className="flex-row gap-4 mb-4">
              <View className="flex-1 bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-100 dark:border-slate-800">
                <TextField
                  label="HSN Code"
                  value={editing?.hsn_code}
                  onChangeText={(t) => setEditing(prev => ({ ...prev!, hsn_code: t }))}
                  placeholder="HSN/SAC"
                />
              </View>
              <View className="flex-1 bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-100 dark:border-slate-800">
                <TextField
                  label="Min Stock Lvl"
                  value={editing?.min_stock_level?.toString()}
                  onChangeText={(t) => setEditing(prev => ({ ...prev!, min_stock_level: parseFloat(t) || 0 }))}
                  keyboardType="number-pad"
                />
              </View>
            </View>

            <View className="flex-row gap-4 mb-8">
              <Pressable
                className={`flex-1 flex-row items-center justify-between bg-white dark:bg-slate-900 p-4 rounded-3xl border ${editing?.is_batch_tracked ? 'border-emerald-500' : 'border-slate-100 dark:border-slate-800'}`}
                onPress={() => setEditing(prev => ({ ...prev!, is_batch_tracked: prev?.is_batch_tracked ? 0 : 1 }))}
              >
                <View>
                  <Text className="text-slate-400 font-black text-[11px] uppercase tracking-widest">Batch Track</Text>
                  <Text className="text-slate-900 dark:text-white font-bold">{editing?.is_batch_tracked ? 'Enabled' : 'Disabled'}</Text>
                </View>
                <Ionicons name={editing?.is_batch_tracked ? "checkmark-circle" : "ellipse-outline"} size={24} color={editing?.is_batch_tracked ? "#10b981" : "#cbd5e1"} />
              </Pressable>
              <Pressable
                className={`flex-1 flex-row items-center justify-between bg-white dark:bg-slate-900 p-4 rounded-3xl border ${editing?.is_bundle ? 'border-primary' : 'border-slate-100 dark:border-slate-800'}`}
                onPress={() => setEditing(prev => ({ ...prev!, is_bundle: prev?.is_bundle ? 0 : 1 }))}
              >
                <View>
                  <Text className="text-slate-400 font-black text-[11px] uppercase tracking-widest">Bundle</Text>
                  <Text className="text-slate-900 dark:text-white font-bold">{editing?.is_bundle ? 'Combo' : 'Single'}</Text>
                </View>
                <Ionicons name={editing?.is_bundle ? "grid" : "cube-outline"} size={24} color={editing?.is_bundle ? "#3b82f6" : "#cbd5e1"} />
              </Pressable>
            </View>

            <Button
              title={saving ? "Saving..." : "Save Product"}
              onPress={async () => {
                if (!editing?.name) return Alert.alert('Error', 'Name is required');
                setSaving(true);
                try {
                  if (editing.id === 0) {
                    const res = await pcDbQuery<{ lastID: number }>(
                      'INSERT INTO products (name, barcode, sell_price, cost_price, stock, gst_rate, min_stock_level, hsn_code, is_bundle, is_batch_tracked, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                      [editing.name, editing.barcode || '', editing.sell_price || 0, editing.cost_price || 0, editing.stock || 0, editing.gst_rate || 0, editing.min_stock_level || 5, editing.hsn_code || '', editing.is_bundle || 0, editing.is_batch_tracked || 0, editing.image || '']
                    );
                    const newId = res?.lastID || 0;
                    if (newId && editing.group_id) {
                      await pcDbQuery('INSERT INTO product_group_items (product_id, group_id) VALUES (?, ?)', [newId, editing.group_id]);
                    }
                  } else {
                    await updateProduct(editing.id!, editing);
                    await pcDbQuery('DELETE FROM product_group_items WHERE product_id = ?', [editing.id]);
                    if (editing.group_id) {
                      await pcDbQuery('INSERT INTO product_group_items (product_id, group_id) VALUES (?, ?)', [editing.id, editing.group_id]);
                    }
                  }

                  setEditing(null);
                  refreshProducts();
                  loadGroups();
                } catch (e: any) {
                  Alert.alert('Error', 'Failed to save product: ' + e.message);
                } finally {
                  setSaving(false);
                }
              }}
              variant="primary"
              loading={saving}
              className="h-14 rounded-2xl shadow-lg shadow-emerald-500/30"
              textClassName="text-[16px] font-bold tracking-wide"
            />
            <View className="h-20" />
          </ScrollView>
        </View>
      </Modal>

      {/* Shrinkage BottomSheet */}
      <BottomSheet
        visible={isShrinkageOpen}
        onClose={() => { setIsShrinkageOpen(false); setShrinkageProduct(null); }}
        title="Report Stock Loss"
      >
        <View className="p-5 pb-10">
          <View className="bg-rose-50 dark:bg-rose-900/10 p-6 rounded-3xl items-center mb-6 border border-rose-100 dark:border-rose-900/30">
            <Text className="text-[11px] font-black text-rose-800 dark:text-rose-200 uppercase tracking-widest mb-1">Current Stock</Text>
            <Text className="text-3xl font-black text-rose-600 dark:text-rose-400">{shrinkageProduct?.stock} Units</Text>
            <Text className="text-[13px] font-bold text-slate-500 mt-1">{shrinkageProduct?.name}</Text>
          </View>

          <TextField
            label="Quantity Lost / Adjusted"
            value={shrinkageQty}
            onChangeText={setShrinkageQty}
            keyboardType="numeric"
            className="mb-6"
            placeholder="e.g. 5"
          />

          <Text className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-3 ml-1">Reason for Loss</Text>
          <View className="flex-row flex-wrap gap-2 mb-10">
            {['Damaged', 'Expired', 'Theft', 'Internal'].map(r => (
              <Button
                key={r}
                variant={shrinkageReason === r ? 'danger' : 'secondary'}
                onPress={() => setShrinkageReason(r)}
                className="h-11 px-5 rounded-xl"
              >
                {r}
              </Button>
            ))}
          </View>

          <Button
            onPress={handleReportShrinkage}
            disabled={saving || !shrinkageQty}
            className="h-14 rounded-2xl bg-rose-500 shadow-lg shadow-rose-500/20"
          >
            {saving ? 'Adjusting...' : 'Confirm Adjustment'}
          </Button>
        </View>
      </BottomSheet>

      {/* Bulk Edit BottomSheet */}
      <BottomSheet
        visible={isBulkEditOpen}
        onClose={() => setIsBulkEditOpen(false)}
        title="Bulk Edit Products"
      >
        <View className="p-5 pb-10">
          <Text className="text-slate-500 font-bold mb-4">Editing {selectedIds.size} items</Text>

          <Text className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-3 ml-1">Field to Update</Text>
          <View className="flex-row gap-2 mb-6">
            {(['sell_price', 'cost_price', 'stock'] as const).map(f => (
              <Pressable
                key={f}
                className={`flex-1 py-3 rounded-xl items-center border ${bulkEditField === f ? 'bg-slate-900 border-slate-900 dark:bg-white dark:border-white' : 'bg-transparent border-slate-200 dark:border-slate-800'}`}
                onPress={() => setBulkEditField(f)}
              >
                <Text className={`text-[11px] font-black uppercase tracking-wider ${bulkEditField === f ? 'text-white dark:text-slate-900' : 'text-slate-500'}`}>
                  {f.replace('_', ' ')}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-3 ml-1">Operation</Text>
          <View className="flex-row gap-2 mb-6">
            {(['set', 'add', 'sub', 'mul'] as const).map(m => (
              <Pressable
                key={m}
                className={`flex-1 py-3 rounded-xl items-center border ${bulkEditMode === m ? 'bg-emerald-500 border-emerald-500' : 'bg-transparent border-slate-200 dark:border-slate-800'}`}
                onPress={() => setBulkEditModeInternal(m)}
              >
                <Text className={`text-[11px] font-black uppercase tracking-wider ${bulkEditMode === m ? 'text-white' : 'text-slate-500'}`}>
                  {m === 'set' ? 'Fixed' : m === 'add' ? 'Increase' : m === 'sub' ? 'Decrease' : 'Markup'}
                </Text>
              </Pressable>
            ))}
          </View>

          <TextField
            label="Value / Formula Input"
            value={bulkEditValue}
            onChangeText={setBulkEditValue}
            keyboardType="numeric"
            className="mb-10"
            placeholder="e.g. 10"
          />

          <Button
            onPress={handleBulkEditAction}
            disabled={saving || !bulkEditValue}
            className="h-14 rounded-2xl bg-emerald-500 shadow-lg shadow-emerald-500/20"
          >
            {saving ? 'Updating...' : 'Apply Bulk Changes'}
          </Button>
        </View>
      </BottomSheet>

      <GroupManagerBottomSheet
        visible={showGroupManager}
        onClose={() => setShowGroupManager(false)}
        onGroupsUpdate={loadGroups}
      />
    </Screen>
  );
}


const ProductItem = memo(({ item, groupName, isSelected, bulkMode, onToggleSelect, onEdit, onSetBulkMode, onDelete, onReportLoss }: any) => {
  const isLow = item.stock <= (item.min_stock_level || 5) && item.stock > 0;
  const isOut = item.stock === 0;

  // Internal handlers to prevent prop thrashing
  const handlePress = useCallback(() => {
    if (bulkMode) {
      onToggleSelect(item.id);
    } else {
      onEdit(item);
    }
  }, [bulkMode, item, onToggleSelect, onEdit]);

  const handleLongPress = useCallback(() => {
    onSetBulkMode(true);
    onToggleSelect(item.id);
  }, [item.id, onSetBulkMode, onToggleSelect]);

  const handleEdit = useCallback(() => onEdit(item), [item, onEdit]);
  const handleDelete = useCallback(() => onDelete(item.id), [item.id, onDelete]);
  const handleReportLoss = useCallback(() => onReportLoss(item), [item, onReportLoss]);

  return (
    <View className="mb-3">
      <SwipeableCard
        onEdit={handleEdit}
        onDelete={handleDelete}
        noActionBottomMargin
        renderLeftActions={(progress, dragX) => {
          // Add a custom left action for Reporting Loss
          return (
            <View className="w-20 pl-4 py-0.5">
              <Pressable
                className="flex-1 bg-amber-500 justify-center items-center rounded-3xl mb-0"
                onPress={handleReportLoss}
              >
                <Ionicons name="trending-down" size={24} color="white" />
              </Pressable>
            </View>
          );
        }}
      >
        <Pressable
          className={`bg-white dark:bg-slate-900 rounded-[24px] p-5 flex-row relative border ${isSelected ? 'border-emerald-500 border-2 bg-emerald-50 dark:bg-emerald-900/20' : 'border-slate-100 dark:border-slate-800 shadow-sm'}`}
          style={{ elevation: isSelected ? 0 : 2 }}
          onPress={handlePress}
          onLongPress={handleLongPress}
          delayLongPress={200}
          android_ripple={{ color: 'rgba(16, 185, 129, 0.1)' }}
        >
          <View className="w-14 h-14 rounded-2xl bg-slate-50 dark:bg-slate-800 items-center justify-center mr-4 border border-slate-100 dark:border-slate-700">
            {/* If image exists, show it, else icon */}
            <Text className="text-[24px]">📦</Text>
          </View>

          <View className="flex-1 justify-center">
            <View className="flex-row items-center justify-between mb-1">
              <Text className="text-[16px] font-bold text-slate-800 dark:text-slate-100 leading-tight pr-2" numberOfLines={1}>{item.name}</Text>
            </View>

            <View className="flex-row items-center gap-3">
              <Text className="text-[12px] text-slate-400 font-bold">#{item.barcode || '---'}</Text>
              <View className="w-1 h-1 rounded-full bg-slate-200" />
              <Text className="text-[11px] font-bold text-slate-500 uppercase">{groupName}</Text>
            </View>
          </View>

          <View className="items-end justify-center pl-2 gap-1">
            <View className={`px-2 py-0.5 rounded-md ${isOut ? 'bg-rose-100' : isLow ? 'bg-amber-100' : 'bg-emerald-100'}`}>
              <Text className={`text-[10px] font-black uppercase ${isOut ? 'text-rose-600' : isLow ? 'text-amber-600' : 'text-emerald-600'}`}>
                {isOut ? 'Out Stock' : isLow ? 'Low Stock' : `${item.stock} Stock`}
              </Text>
            </View>
            <Text className="text-[16px] font-black text-slate-900 dark:text-white tabular-nums">₹{item.sell_price}</Text>
          </View>

          {bulkMode && (
            <View className={`absolute -top-1 -left-1 w-7 h-7 rounded-full border-2 border-white items-center justify-center shadow-sm ${isSelected ? 'bg-emerald-500 border-emerald-500' : 'bg-slate-100 border-slate-200'}`}>
              {isSelected && <Ionicons name="checkmark" size={16} color="white" />}
            </View>
          )}
        </Pressable>
      </SwipeableCard>
    </View>
  );
}, (prev, next) => {
  // Custom equality check for performance
  return (
    prev.item === next.item &&
    prev.groupName === next.groupName &&
    prev.isSelected === next.isSelected &&
    prev.bulkMode === next.bulkMode &&
    prev.onReportLoss === next.onReportLoss
  );
});

function FilterItem({ icon, label, count, active, onPress }: { icon: string, label: string, count: number, active: boolean, onPress: () => void }) {
  return (
    <Pressable
      className={`flex-row items-center py-3 px-4 rounded-2xl mb-2 border ${active ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-500' : 'bg-transparent border-transparent active:bg-slate-50 dark:active:bg-slate-800'}`}
      onPress={onPress}
    >
      <View className={`w-10 h-10 rounded-xl items-center justify-center mr-3 ${active ? 'bg-emerald-500' : 'bg-slate-100 dark:bg-slate-800'}`}>
        <Ionicons name={icon as any} size={20} color={active ? 'white' : '#64748b'} />
      </View>
      <Text className={`flex-1 text-[14px] font-bold ${active ? 'text-emerald-700 dark:text-white' : 'text-slate-700 dark:text-slate-300'}`}>{label}</Text>
      <View className={`px-2.5 py-1 rounded-lg min-w-[30px] items-center ${active ? 'bg-emerald-200 dark:bg-emerald-800' : 'bg-slate-100 dark:bg-slate-800'}`}>
        <Text className={`text-[11px] font-black ${active ? 'text-emerald-800 dark:text-white' : 'text-slate-500'}`}>{count}</Text>
      </View>
    </Pressable>
  );
}
