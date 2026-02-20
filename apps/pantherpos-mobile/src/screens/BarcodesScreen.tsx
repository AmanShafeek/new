import { useEffect, useMemo, useState, memo } from 'react';
import { Pressable, Text, View, ScrollView, ActivityIndicator, StyleSheet, TextInput, Alert, Modal, Switch } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Screen } from '../ui/Screen';
import { Button } from '../ui/Button';
import { pcDbQuery, pcPrintRaw } from '../api/pcClient';
import { KPICard } from '../ui/KPICard';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';
import { QRScanner } from '../components/QRScanner';
import { printAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';
import { BottomSheet } from '../ui/BottomSheet';
import { TextField } from '../ui/TextField';

type ProductRow = {
  id: number;
  name: string;
  barcode: string;
  sell_price: number;
};

type QueueItem = { product: ProductRow; copies: number };

type LabelSettings = {
  type: 'thermal' | 'a4';
  width: number; // mm
  height: number; // mm
  cols: number; // For A4: number of columns
  rows: number; // For A4: number of rows
  gap: number; // mm
  showPrice: boolean;
  showName: boolean;
  showBarcode: boolean;
};

export function BarcodesScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const [q, setQ] = useState('');
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [activeTab, setActiveTab] = useState<'products' | 'queue'>('products');
  const [showSettings, setShowSettings] = useState(false);

  // Default Settings
  const [settings, setSettings] = useState<LabelSettings>({
    type: 'thermal',
    width: 50,
    height: 25,
    cols: 3,
    rows: 8,
    gap: 2,
    showPrice: true,
    showName: true,
    showBarcode: true,
  });

  useEffect(() => {
    pcDbQuery<ProductRow[]>(
      'SELECT id, name, barcode, sell_price FROM products WHERE barcode IS NOT NULL AND barcode != \'\' ORDER BY name ASC',
    )
      .then(setProducts)
      .catch((e: any) => setError(e?.message || String(e)));
  }, []);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return products.slice(0, 50);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(s) ||
          (p.barcode || '').toLowerCase().includes(s),
      )
      .slice(0, 100);
  }, [products, q]);

  const stats = useMemo(() => {
    const totalProducts = products.length;
    const withBarcodes = products.filter(p => p.barcode).length;
    const queuedLabels = queue.reduce((sum, qi) => sum + qi.copies, 0);
    return { totalProducts, withBarcodes, withoutBarcodes: totalProducts - withBarcodes, queuedLabels };
  }, [products, queue]);

  const addToQueue = (p: ProductRow) => {
    setQueue((prev) => {
      const idx = prev.findIndex((x) => x.product.id === p.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], copies: copy[idx].copies + 1 };
        return copy;
      }
      return [...prev, { product: p, copies: 1 }];
    });
    setMsg(`Added "${p.name}" to queue`);
    setTimeout(() => setMsg(null), 2000);
  };

  const updateCopies = (productId: number, delta: number) => {
    setQueue((prev) => {
      const copy = [...prev];
      const idx = copy.findIndex((x) => x.product.id === productId);
      if (idx < 0) return prev;
      const newCopies = copy[idx].copies + delta;
      if (newCopies <= 0) return copy.filter((_, i) => i !== idx);
      copy[idx] = { ...copy[idx], copies: newCopies };
      return copy;
    });
  };

  const removeFromQueue = (productId: number) => {
    setQueue((prev) => prev.filter((x) => x.product.id !== productId));
  };

  const totalLabels = queue.reduce((sum, qi) => sum + qi.copies, 0);

  const printLabels = async () => {
    if (queue.length === 0) return;
    setPrinting(true);
    setError(null);
    setMsg(null);

    try {
      if (settings.type === 'thermal') {
        await printThermal();
      } else {
        await printPdf();
      }
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setPrinting(false);
    }
  };

  const printThermal = async () => {
    const encoder = new TextEncoder();
    const lines: number[] = [];
    const ESC = 0x1b;
    const GS = 0x1d;
    const LF = 0x0a;

    for (const qi of queue) {
      for (let i = 0; i < qi.copies; i++) {
        lines.push(ESC, 0x40); // Init

        // Name
        if (settings.showName) {
          lines.push(ESC, 0x61, 0x01); // Center
          lines.push(ESC, 0x45, 0x01); // Bold
          const nameBytes = Array.from(encoder.encode(qi.product.name.slice(0, 25)));
          lines.push(...nameBytes, LF);
          lines.push(ESC, 0x45, 0x00);
        }

        // Barcode
        if (settings.showBarcode && qi.product.barcode) {
          lines.push(GS, 0x48, 0x02); // Text below
          lines.push(GS, 0x68, 60);   // Height
          lines.push(GS, 0x77, 0x02); // Width
          const bcBytes = Array.from(encoder.encode(qi.product.barcode));
          // Code 128 (Type B)
          lines.push(GS, 0x6b, 0x49, bcBytes.length + 2, 0x7b, 0x42, ...bcBytes);
          lines.push(LF);
        }

        // Price
        if (settings.showPrice) {
          const priceStr = `Rs. ${Number(qi.product.sell_price || 0).toFixed(2)}`;
          const priceBytes = Array.from(encoder.encode(priceStr));
          lines.push(ESC, 0x45, 0x01);
          lines.push(...priceBytes, LF);
          lines.push(ESC, 0x45, 0x00);
        }

        lines.push(LF, LF);
        lines.push(GS, 0x56, 0x41, 0x03); // Cut
      }
    }

    const res = await pcPrintRaw(lines);
    if (res?.success) {
      setMsg(`Sent ${totalLabels} label(s) to thermal printer!`);
      setQueue([]);
    } else {
      throw new Error(`Print failed: ${res?.error || 'unknown'}`);
    }
  };

  const printPdf = async () => {
    // Generate HTML for A4 Sheet
    const labelW = settings.width + 'mm';
    const labelH = settings.height + 'mm';

    let labelsHTML = '';
    for (const qi of queue) {
      for (let i = 0; i < qi.copies; i++) {
        labelsHTML += `
            <div class="label">
                ${settings.showName ? `<div class="name">${qi.product.name}</div>` : ''}
                ${settings.showBarcode ? `
                    <div class="barcode-container">
                        <img class="barcode" src="https://bwipjs-api.metafloor.com/?bcid=code128&text=${qi.product.barcode}&scale=2&height=10&includetext" />
                    </div>
                ` : ''}
                ${settings.showPrice ? `<div class="price">Rs. ${qi.product.sell_price}</div>` : ''}
            </div>
            `;
      }
    }

    const html = `
      <html>
        <head>
          <style>
            @page { size: A4; margin: 0; }
            body { margin: 10mm; display: flex; flex-wrap: wrap; gap: ${settings.gap}mm; }
            .label {
                width: ${settings.width}mm;
                height: ${settings.height}mm;
                border: 1px dashed #ccc; /* Helper border, maybe remove for prod */
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                box-sizing: border-box;
                padding: 2mm;
                overflow: hidden;
            }
            .name { font-size: 10px; font-weight: bold; text-align: center; margin-bottom: 2px; max-height: 12px; overflow: hidden; }
            .barcode-container { margin: 2px 0; }
            .barcode { height: 12mm; max-width: 100%; object-fit: contain; }
            .price { font-size: 12px; font-weight: bold; margin-top: 2px; }
          </style>
        </head>
        <body>
          ${labelsHTML}
        </body>
      </html>
    `;

    await printAsync({ html });
    setMsg('PDF Generated!');
    // Don't clear queue immediately for PDF, user might want to reprint or save
  };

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
      <View style={{ paddingTop: insets.top + 16, paddingHorizontal: 24, paddingBottom: 24 }}>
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
              <Text className="text-3xl font-black text-white tracking-tight">Barcodes</Text>
              <Text className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-1">Label Printing</Text>
            </View>
          </View>
          <View className="flex-row gap-3">
            <Pressable
              className="bg-white/10 h-10 px-4 rounded-full flex-row items-center justify-center active:bg-white/20 gap-2"
              onPress={() => setShowSettings(true)}
            >
              <Ionicons name="settings-outline" size={18} color="white" />
            </Pressable>
            {queue.length > 0 && (
              <Pressable
                className="bg-emerald-500 h-10 px-4 rounded-full flex-row items-center justify-center active:bg-emerald-600 shadow-lg shadow-emerald-500/20 gap-2"
                onPress={printLabels}
                disabled={printing}
              >
                <Ionicons name="print" size={18} color="white" />
                <Text className="text-white font-bold text-[13px] uppercase tracking-wider">
                  {printing ? '...' : `Print (${totalLabels})`}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* TABS */}
        <View className="flex-row bg-white/10 p-1 rounded-2xl mt-4">
          <Pressable
            onPress={() => setActiveTab('products')}
            className={`flex-1 py-2.5 rounded-xl items-center ${activeTab === 'products' ? 'bg-white shadow-sm' : ''}`}
          >
            <Text className={`font-bold text-[13px] ${activeTab === 'products' ? 'text-slate-900' : 'text-slate-400'}`}>Select Products</Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab('queue')}
            className={`flex-1 py-2.5 rounded-xl items-center flex-row justify-center gap-2 ${activeTab === 'queue' ? 'bg-white shadow-sm' : ''}`}
          >
            <Text className={`font-bold text-[13px] ${activeTab === 'queue' ? 'text-slate-900' : 'text-slate-400'}`}>Print Queue</Text>
            {queue.length > 0 && <View className="bg-emerald-500 rounded-full px-1.5 py-0.5"><Text className="text-white text-[10px] font-bold">{totalLabels}</Text></View>}
          </Pressable>
        </View>
      </View>

      {/* 2. KPIs (Only on Products tab for space) */}
      {activeTab === 'products' && (
        <View className="mb-5">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
            <View className="w-[130px]">
              <KPICard icon="cube" value={stats.totalProducts} label="Products" className="h-[90px]" />
            </View>
            <View className="w-[130px]">
              <KPICard icon="barcode" value={stats.withBarcodes} label="Ready" variant="success" className="h-[90px]" />
            </View>
            <View className="w-[130px]">
              <KPICard icon="alert-circle" value={stats.withoutBarcodes} label="Missing Barcode" variant="danger" className="h-[90px]" />
            </View>
          </ScrollView>
        </View>
      )}

      {/* 3. CONTENT */}
      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden shadow-2xl shadow-black/20 pt-6 px-5 relative">

        {/* Toast Msg */}
        {msg && (
          <View className="absolute top-4 left-0 right-0 items-center z-50">
            <View className="bg-emerald-500 px-4 py-2 rounded-full shadow-lg">
              <Text className="text-white font-bold text-xs">{msg}</Text>
            </View>
          </View>
        )}

        {activeTab === 'products' ? (
          <>
            <View className="flex-row gap-3 mb-4">
              <View className="flex-1 flex-row items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 h-12">
                <Ionicons name="search" size={20} color="#94a3b8" style={{ marginRight: 12 }} />
                <TextInput
                  value={q}
                  onChangeText={setQ}
                  placeholder="Search products..."
                  placeholderTextColor="#94a3b8"
                  className="flex-1 text-slate-900 dark:text-white text-[16px] font-bold h-full"
                />
                {q.length > 0 && (
                  <Pressable onPress={() => setQ('')}>
                    <Ionicons name="close-circle" size={20} color="#94a3b8" />
                  </Pressable>
                )}
              </View>
              <Pressable
                className="w-12 h-12 bg-slate-900 dark:bg-slate-800 rounded-2xl items-center justify-center active:bg-slate-800"
                onPress={() => setShowScanner(true)}
              >
                <Ionicons name="scan" size={20} color="white" />
              </Pressable>
            </View>

            <FlashList
              data={filtered}
              keyExtractor={(p) => String(p.id)}
              renderItem={({ item }) => (
                <BarcodeProductItem item={item} onAdd={() => addToQueue(item)} />
              )}
              contentContainerStyle={{ paddingBottom: 100 }}
              estimatedItemSize={80}
            />
          </>
        ) : (
          <>
            <FlashList
              data={queue}
              keyExtractor={(qi) => String(qi.product.id)}
              ListEmptyComponent={
                <View className="items-center justify-center py-20 opacity-50">
                  <Ionicons name="print-outline" size={48} color="#94a3b8" />
                  <Text className="text-slate-400 font-bold mt-4">Queue is empty</Text>
                </View>
              }
              renderItem={({ item }) => (
                <QueueItemComponent
                  item={item}
                  onUpdateCopies={updateCopies}
                  onRemove={removeFromQueue}
                />
              )}
              contentContainerStyle={{ paddingBottom: 100 }}
              estimatedItemSize={100}
            />
            {queue.length > 0 && (
              <View className="absolute bottom-5 left-5 right-5">
                <Button onPress={printLabels} disabled={printing} variant="primary" className="h-14 rounded-2xl shadow-xl shadow-emerald-500/20">
                  {printing ? 'Generating...' : `Print ${totalLabels} Labels (${settings.type.toUpperCase()})`}
                </Button>
              </View>
            )}
          </>
        )}
      </View>

      <QRScanner
        visible={showScanner}
        onClose={() => setShowScanner(false)}
        onScan={(data) => { setQ(data); setShowScanner(false); }}
      />

      {/* SETTINGS MODAL */}
      <BottomSheet visible={showSettings} onClose={() => setShowSettings(false)} title="Label Settings">
        <ScrollView className="p-5 pb-10">
          {/* Type Selector */}
          <View className="flex-row bg-slate-100 dark:bg-slate-800 p-1 rounded-xl mb-6">
            <Pressable
              onPress={() => setSettings(s => ({ ...s, type: 'thermal' }))}
              className={`flex-1 py-3 rounded-lg items-center ${settings.type === 'thermal' ? 'bg-white shadow-sm' : ''}`}
            >
              <Text className={`font-bold ${settings.type === 'thermal' ? 'text-slate-900' : 'text-slate-400'}`}>Thermal Roll</Text>
            </Pressable>
            <Pressable
              onPress={() => setSettings(s => ({ ...s, type: 'a4' }))}
              className={`flex-1 py-3 rounded-lg items-center ${settings.type === 'a4' ? 'bg-white shadow-sm' : ''}`}
            >
              <Text className={`font-bold ${settings.type === 'a4' ? 'text-slate-900' : 'text-slate-400'}`}>A4 Sheet</Text>
            </Pressable>
          </View>

          <Text className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Dimensions (mm)</Text>
          <View className="flex-row gap-4 mb-6">
            <View className="flex-1">
              <Text className="text-slate-500 text-xs font-bold mb-1">Width</Text>
              <TextInput
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 h-12 font-bold text-slate-900 dark:text-white"
                keyboardType="numeric"
                value={String(settings.width)}
                onChangeText={t => setSettings(s => ({ ...s, width: Number(t) }))}
              />
            </View>
            <View className="flex-1">
              <Text className="text-slate-500 text-xs font-bold mb-1">Height</Text>
              <TextInput
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 h-12 font-bold text-slate-900 dark:text-white"
                keyboardType="numeric"
                value={String(settings.height)}
                onChangeText={t => setSettings(s => ({ ...s, height: Number(t) }))}
              />
            </View>
          </View>

          <Text className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Content</Text>
          <View className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 overflow-hidden mb-6">
            {(['showName', 'showBarcode', 'showPrice'] as const).map((key) => (
              <View key={key} className="flex-row items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800">
                <Text className="font-bold text-slate-700 dark:text-slate-200 capitalize">
                  {key.replace('show', '')}
                </Text>
                <Switch
                  value={settings[key]}
                  onValueChange={v => setSettings(s => ({ ...s, [key]: v }))}
                  trackColor={{ false: '#767577', true: '#10b981' }}
                />
              </View>
            ))}
          </View>

          <Button onPress={() => setShowSettings(false)} className="h-14 rounded-2xl">Done</Button>
        </ScrollView>
      </BottomSheet>

    </Screen>
  );
}
const BarcodeProductItem = memo(({ item, onAdd }: { item: ProductRow, onAdd: () => void }) => (
  <Pressable
    className="flex-row items-center p-4 rounded-2xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 mb-3 active:scale-[0.99] transition-transform shadow-sm"
    onPress={onAdd}
  >
    <View className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center mr-3">
      <Ionicons name="cube-outline" size={20} color="#64748b" />
    </View>
    <View className="flex-1">
      <Text className="text-slate-900 dark:text-white font-bold text-[14px]">{item.name}</Text>
      <Text className="text-slate-500 dark:text-slate-400 font-bold text-[11px] mt-0.5">{item.barcode || 'NO BARCODE'} · ₹{item.sell_price}</Text>
    </View>
    <Pressable onPress={onAdd} className="bg-emerald-50 dark:bg-emerald-500/10 p-2 rounded-full">
      <Ionicons name="add" size={20} color="#10b981" />
    </Pressable>
  </Pressable>
));

const QueueItemComponent = memo(({ item, onUpdateCopies, onRemove }: {
  item: QueueItem,
  onUpdateCopies: (id: number, delta: number) => void,
  onRemove: (id: number) => void
}) => (
  <View className="flex-row items-center p-4 rounded-2xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 mb-3 shadow-sm">
    <View className="flex-1">
      <Text className="text-slate-900 dark:text-white font-bold text-[14px]">{item.product.name}</Text>
      <View className="flex-row items-center mt-3 gap-3">
        <Pressable onPress={() => onUpdateCopies(item.product.id, -1)} className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 justify-center items-center border border-slate-200 dark:border-slate-700">
          <Ionicons name="remove" size={16} color="#64748b" />
        </Pressable>
        <Text className="text-slate-900 dark:text-white font-black text-lg w-6 text-center">{item.copies}</Text>
        <Pressable onPress={() => onUpdateCopies(item.product.id, 1)} className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 justify-center items-center border border-slate-200 dark:border-slate-700">
          <Ionicons name="add" size={16} color="#64748b" />
        </Pressable>
      </View>
    </View>
    <Pressable onPress={() => onRemove(item.product.id)} className="p-2">
      <Ionicons name="trash-outline" size={20} color="#ef4444" />
    </Pressable>
  </View>
));
