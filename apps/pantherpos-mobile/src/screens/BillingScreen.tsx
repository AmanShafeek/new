import React, { useEffect, useMemo, useState, memo, useCallback } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  Modal,
  Vibration,
  StyleSheet,
  Platform,
  Alert,
  Linking,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Ionicons } from '@expo/vector-icons';
import { useThemeMode } from '../theme/ThemeProvider';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import type { AppScreenParamList } from '../navigation/types';

/* ── UI Components ───────────────────────────────────────── */
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { Button } from '../ui/Button';
import { BottomSheet } from '../ui/BottomSheet';
import { Toast } from '../ui/Toast';
import { pcDbQuery } from '../api/pcClient';
import { getServerIp, getUpiId } from '../storage/serverConfig';
import { useData } from '../store/DataContext';
import { useCart, type ProductRow, type CustomerRow } from '../store/CartContext';
import {
  subscribeBillingCommands,
  type BillingCommand,
} from '../services/billingCommandBus';
import { QRScanner } from '../components/QRScanner';
import { useDebounce } from '../hooks/useDebounce';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PAYMENT_MODES = [
  { id: 'CASH', label: 'Cash', icon: 'cash-outline', color: '#10b981' },
  { id: 'UPI', label: 'UPI / QR', icon: 'qr-code-outline', color: '#3b82f6' },
  { id: 'CARD', label: 'Card', icon: 'card-outline', color: '#8b5cf6' },
  { id: 'DUE', label: 'Credit', icon: 'person-outline', color: '#f59e0b' },
] as const;

type PaymentMode = (typeof PAYMENT_MODES)[number]['id'];

const FAST_CASH = [10, 20, 50, 100, 200, 500, 2000];

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function BillingScreen() {
  const { colors } = useThemeMode();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DrawerNavigationProp<AppScreenParamList>>();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const {
    cart,
    selectedCustomer,
    addToCart,
    updateQty,
    setSelectedCustomer,
    clearCart,
    totals,
  } = useCart();

  const { products, customers, refreshProducts, refreshCustomers } = useData();
  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 300);
  const [customerQ, setCustomerQ] = useState('');
  const debouncedCustomerQ = useDebounce(customerQ, 300);
  const [showCart, setShowCart] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [showCustomerPicker, setShowCustomerPicker] = useState(false);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH');
  const [paidAmount, setPaidAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [upiId, setUpiId] = useState<string | null>(null);

  // New Features State
  const [discount, setDiscount] = useState<{ type: 'PERCENT' | 'FIXED', value: number }>({ type: 'FIXED', value: 0 });
  const [billNote, setBillNote] = useState('');

  // Load initial data
  useEffect(() => {
    async function load() {
      try {
        const storedUpi = await getUpiId();
        setUpiId(storedUpi);
      } catch (e: any) {
        setError(e?.message || String(e));
      }
    }
    load();
  }, [showPayment]);

  // Listen for assistant commands
  useEffect(() => {
    const unsub = subscribeBillingCommands((cmd: BillingCommand) => {
      if (cmd.type === 'CLEAR_CART') clearCart();
      if (cmd.type === 'ADD_ITEM_BY_NAME') {
        const p = products.find(x => x.name.toLowerCase().includes(cmd.name.toLowerCase()));
        if (p) addToCart(p);
      }
    });
    return unsub;
  }, [products]);

  // Update paid amount when total changes or mode changes
  useEffect(() => {
    if (showPayment && !paidAmount) {
      setPaidAmount(String(Math.round(totals.total)));
    }
  }, [showPayment, totals.total]);

  const filteredProducts = useMemo(() => {
    const s = debouncedQ.trim().toLowerCase();
    if (!s) return products.slice(0, 40);
    return products.filter(p => p.name.toLowerCase().includes(s) || (p.barcode || '').includes(s));
  }, [products, debouncedQ]);

  const filteredCustomers = useMemo(() => {
    const s = debouncedCustomerQ.trim().toLowerCase();
    if (!s) return customers.slice(0, 10);
    return customers.filter(c => c.name.toLowerCase().includes(s) || (c.phone || '').includes(s));
  }, [customers, debouncedCustomerQ]);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const billNo = `MOB-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-6)}`;
      const date = new Date().toISOString();

      const subtotalWithItemDiscounts = totals.subtotal; // Assuming item discounts already applied in subtotal
      let finalBillTotal = totals.total;
      let billDiscountAmount = 0;

      if (discount.value > 0) {
        if (discount.type === 'PERCENT') {
          billDiscountAmount = (subtotalWithItemDiscounts * discount.value) / 100;
        } else {
          billDiscountAmount = discount.value;
        }
        finalBillTotal -= billDiscountAmount;
        if (finalBillTotal < 0) finalBillTotal = 0;
      }

      await pcDbQuery(
        `INSERT INTO bills (bill_no, date, subtotal, discount_amount, cgst, sgst, igst, gst_total, total, payment_mode, status, customer_id, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          billNo,
          date,
          totals.subtotal,
          totals.discount + billDiscountAmount,
          totals.gst / 2,
          totals.gst / 2,
          0,
          totals.gst,
          finalBillTotal,
          paymentMode,
          'PAID',
          selectedCustomer?.id || null,
          billNote
        ],
      );

      const billRows = await pcDbQuery<{ id: number }[]>('SELECT id FROM bills WHERE bill_no = ? LIMIT 1', [billNo]);
      const billId = billRows?.[0]?.id;
      if (!billId) throw new Error('Failed to create bill');

      for (const ci of cart) {
        const taxable = round2(ci.qty * ci.product.sell_price - ci.discount);
        await pcDbQuery(
          `INSERT INTO bill_items (bill_id, product_id, quantity, price, taxable_value, gst_rate, gst_amount)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [billId, ci.product.id, ci.qty, ci.product.sell_price, taxable, ci.product.gst_rate || 0, (taxable * (ci.product.gst_rate || 0)) / 100],
        );
        await pcDbQuery('UPDATE products SET stock = stock - ? WHERE id = ?', [ci.qty, ci.product.id]);
      }

      await pcDbQuery('INSERT INTO bill_tenders (bill_id, mode, amount) VALUES (?, ?, ?)', [billId, paymentMode, totals.total]);

      setSuccessMsg(`Order Completed! ₹${totals.total}`);
      clearCart();
      setShowCart(false);
      setShowPayment(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleScan = (data: string) => {
    const p = products.find(x => x.barcode === data);
    if (p) {
      addToCart(p);
      Vibration.vibrate(50);
      setSuccessMsg(`Added ${p.name}`);
    } else {
      setError(`Product not found: ${data}`);
      Vibration.vibrate([50, 100, 50]);
    }
  };

  const addCash = (amount: number) => {
    const current = parseFloat(paidAmount) || 0;
    setPaidAmount(String(current + amount));
  };

  const changeDue = (parseFloat(paidAmount) || 0) - totals.total;

  // Generate UPI QR URL
  // Format: upi://pay?pa=ADDRESS&pn=NAME&am=AMOUNT&cu=INR
  const qrUrl = useMemo(() => {
    if (!upiId) return null;
    const upiString = `upi://pay?pa=${upiId}&pn=PantherPOS Merchant&am=${totals.total.toFixed(2)}&cu=INR`;
    return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(upiString)}`;
  }, [upiId, totals.total]);

  const handleParkSale = async () => {
    if (cart.length === 0) {
      // Try to resume
      const saved = await AsyncStorage.getItem('PARKED_SALE');
      if (saved) {
        Alert.alert('Resume Sale', 'Found a parked sale. Restore it?', [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Resume', onPress: async () => {
              try {
                const data = JSON.parse(saved);
                clearCart();

                // Restore cart items logic
                // Since we don't have setCart, we loop addToCart
                // We use a small timeout to let clearCart process if needed, though state updates are batched usually.
                setTimeout(async () => {
                  if (data.cart && Array.isArray(data.cart)) {
                    for (const item of data.cart) {
                      for (let i = 0; i < item.qty; i++) {
                        addToCart(item.product);
                      }
                    }
                  }

                  if (data.customer) setSelectedCustomer(data.customer);
                  if (data.discount) setDiscount(data.discount);
                  if (data.note) setBillNote(data.note);

                  await AsyncStorage.removeItem('PARKED_SALE');
                  setSuccessMsg('Sale Resumed');
                }, 100);

              } catch (e) {
                console.error(e);
                Alert.alert('Error', 'Failed to resume sale');
              }
            }
          }
        ]);
        return;
      }
      return Alert.alert('Hold Cart', 'No items in cart to hold, and no parked sale found.');
    }

    Alert.alert('Park Sale', 'Hold this sale and clear cart? You can resume it later.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Park Sale', onPress: async () => {
          try {
            const data = {
              cart,
              customer: selectedCustomer,
              discount,
              note: billNote,
              date: new Date().getTime()
            };
            await AsyncStorage.setItem('PARKED_SALE', JSON.stringify(data));
            clearCart();
            setSelectedCustomer(null);
            setDiscount({ type: 'FIXED', value: 0 });
            setBillNote('');
            setSuccessMsg('Sale Parked');
          } catch (e) {
            Alert.alert('Error', 'Failed to park sale');
          }
        }
      }
    ]);
  };

  return (
    <Screen className="bg-slate-50 dark:bg-slate-950">

      {/* ── Background Accent ──────────────── */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 200, backgroundColor: '#0f172a' }}>
        <LinearGradient
          colors={['#0f172a', '#1e293b']}
          style={StyleSheet.absoluteFill}
        />
      </View>

      {/* ── Header / Search ─────────────────── */}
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
              <Text className="text-3xl font-black text-white tracking-tight">Billing</Text>
              <Text className="text-emerald-400 font-bold text-xs uppercase tracking-widest mt-1">New Sale</Text>
            </View>
          </View>
          <View className="flex-row gap-3">
            <Pressable
              onPress={handleParkSale}
              className="w-14 h-14 rounded-full bg-amber-500/20 items-center justify-center border border-amber-500/30"
            >
              <Ionicons name="pause" size={24} color="#f59e0b" />
            </Pressable>
            <Pressable
              onPress={() => setShowScanner(true)}
              className="w-14 h-14 rounded-full bg-emerald-500 items-center justify-center shadow-lg shadow-emerald-500/40"
            >
              <Ionicons name="scan" size={24} color="white" />
            </Pressable>
          </View>
        </View>
      </View>

      <View className="px-6 mb-4 z-10">
        <View className="flex-row items-center bg-white/10 border border-white/10 rounded-2xl px-4 h-14 backdrop-blur-md">
          <Ionicons name="search" size={20} color="rgba(255,255,255,0.5)" style={{ marginRight: 12 }} />
          <TextInput
            placeholder="Search products..."
            value={q}
            onChangeText={setQ}
            className="flex-1 text-white text-[16px] font-bold h-full placeholder:text-white/40"
            placeholderTextColor="rgba(255,255,255,0.4)"
            style={{ textAlignVertical: 'center', includeFontPadding: false }}
          />
          {q !== '' && (
            <Pressable onPress={() => setQ('')} hitSlop={15}>
              <Ionicons name="close-circle" size={20} color="rgba(255,255,255,0.5)" />
            </Pressable>
          )}
        </View>
      </View>

      <QRScanner
        visible={showScanner}
        onClose={() => setShowScanner(false)}
        onScan={handleScan}
      />

      {/* ── Product List ────────────────────── */}
      <View className="flex-1 bg-slate-50 dark:bg-[#020617] rounded-t-[32px] overflow-hidden -mt-6 shadow-2xl shadow-black/20">
        <FlashList
          data={filteredProducts}
          keyExtractor={item => item.id.toString()}
          numColumns={isTablet ? 3 : 2}
          contentContainerStyle={{ padding: 16, paddingBottom: 120, paddingTop: 32 }}
          estimatedItemSize={220}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <ProductGridItem
              item={item}
              onPress={() => addToCart(item)}
            />
          )}
        />
      </View>

      {/* ── Bottom Bar / View Cart ──────────── */}
      {cart.length > 0 && (
        <View className="absolute bottom-8 left-6 right-6 z-20">
          <Pressable
            onPress={() => setShowCart(true)}
            className="shadow-2xl shadow-emerald-500/50 rounded-[24px]"
            style={({ pressed }) => [
              pressed && { transform: [{ scale: 0.98 }] }
            ]}
          >
            <LinearGradient
              colors={['#10b981', '#059669']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 24 }}
            >
              <View className="bg-black/20 w-10 h-10 rounded-full items-center justify-center mr-4 border border-white/10">
                <Text className="text-white text-[14px] font-black">{cart.reduce((a, b) => a + b.qty, 0)}</Text>
              </View>
              <View className="flex-1">
                <Text className="text-white text-[16px] font-black tracking-tight">View Cart</Text>
                <Text className="text-emerald-100 text-[11px] font-bold">{cart.length} Items</Text>
              </View>
              <View className="bg-white/20 px-4 py-2 rounded-xl border border-white/20 backdrop-blur-md">
                <Text className="text-white text-[16px] font-black tabular-nums">₹{totals.total.toFixed(2)}</Text>
              </View>
            </LinearGradient>
          </Pressable>
        </View>
      )}

      {/* ── Cart Bottom Sheet ───────────────── */}
      <BottomSheet
        visible={showCart}
        onClose={() => setShowCart(false)}
        title={`Current Order • ${cart.length} Items`}
      >
        <ScrollView className="max-h-[450px] px-2" showsVerticalScrollIndicator={false}>
          {cart.map((item) => (
            <View key={item.product.id} className="flex-row py-4 border-b border-dashed border-border/40">
              <View className="flex-1 justify-center pr-4">
                <Text className="text-[15px] font-bold text-slate-800 dark:text-slate-100 mb-1" numberOfLines={1}>{item.product.name}</Text>
                <Text className="text-[12px] text-slate-400 font-medium">₹{item.product.sell_price} / unit</Text>
              </View>
              <View className="items-end gap-2">
                <View className="flex-row items-center gap-3 bg-slate-100 dark:bg-slate-800 rounded-xl p-1">
                  <Pressable
                    className="w-8 h-8 items-center justify-center bg-white dark:bg-slate-700 rounded-lg shadow-sm"
                    onPress={() => updateQty(item.product.id, -1)}
                  >
                    <Ionicons name="remove" size={16} color={colors.text} />
                  </Pressable>
                  <Text className="text-[15px] font-black text-slate-700 dark:text-white min-w-[20px] text-center">{item.qty}</Text>
                  <Pressable
                    className="w-8 h-8 items-center justify-center bg-white dark:bg-slate-700 rounded-lg shadow-sm"
                    onPress={() => updateQty(item.product.id, 1)}
                  >
                    <Ionicons name="add" size={16} color={colors.text} />
                  </Pressable>
                </View>
                <Text className="text-[14px] font-black text-slate-900 dark:text-white">₹{(item.qty * item.product.sell_price).toFixed(2)}</Text>
              </View>
            </View>
          ))}

          <View className="h-4" />

          {/* Quick Actions Grid */}
          <View className="flex-row gap-3 mb-6">
            <Pressable
              className="flex-1 bg-slate-100 dark:bg-slate-800 p-4 rounded-2xl items-center gap-2 active:opacity-80"
              onPress={() => {
                Alert.prompt('Discount', 'Enter discount value (e.g. 10 for ₹10 off)', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Remove', style: 'destructive', onPress: () => setDiscount({ type: 'FIXED', value: 0 }) },
                  { text: 'Apply (₹)', onPress: (val: string | undefined) => setDiscount({ type: 'FIXED', value: parseFloat(val || '0') }) },
                  { text: 'Apply (%)', onPress: (val: string | undefined) => setDiscount({ type: 'PERCENT', value: parseFloat(val || '0') }) },
                ], 'plain-text', discount.value.toString());
              }}
            >
              <Ionicons name="pricetag" size={20} color="#64748b" />
              <Text className="text-[12px] font-bold text-slate-600 dark:text-slate-400">Discount</Text>
            </Pressable>
            <Pressable
              className="flex-1 bg-slate-100 dark:bg-slate-800 p-4 rounded-2xl items-center gap-2 active:opacity-80"
              onPress={() => {
                Alert.prompt('Bill Notes', 'Enter remarks for this bill', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Save', onPress: (val: string | undefined) => setBillNote(val || '') }
                ], 'plain-text', billNote);
              }}
            >
              <Ionicons name="document-text" size={20} color={billNote ? "#10b981" : "#64748b"} />
              <Text className={`text-[12px] font-bold ${billNote ? "text-emerald-600" : "text-slate-600 dark:text-slate-400"}`}>Notes</Text>
            </Pressable>
            <Pressable
              className="flex-1 bg-rose-50 dark:bg-rose-900/20 p-4 rounded-2xl items-center gap-2 active:opacity-80"
              onPress={clearCart}
            >
              <Ionicons name="trash" size={20} color="#f43f5e" />
              <Text className="text-[12px] font-bold text-rose-600 dark:text-rose-400">Clear</Text>
            </Pressable>
          </View>

          {/* Customer Selection */}
          <Pressable
            className="flex-row items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl mb-6 border border-slate-100 dark:border-slate-800 active:bg-slate-100 dark:active:bg-slate-800"
            onPress={() => setShowCustomerPicker(true)}
          >
            <View className="flex-row items-center gap-3">
              <View className="w-10 h-10 rounded-full bg-blue-500/10 items-center justify-center">
                <Ionicons name="person" size={18} color="#3b82f6" />
              </View>
              <View>
                <Text className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Customer</Text>
                <Text className="text-[15px] font-bold text-slate-900 dark:text-white">{selectedCustomer ? selectedCustomer.name : 'Walk-in Customer'}</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          </Pressable>

          {/* Totals Summary */}
          <View className="bg-slate-50 dark:bg-slate-900/50 rounded-3xl p-6 gap-3 border border-slate-100 dark:border-slate-800">
            <View className="flex-row justify-between">
              <Text className="text-[14px] font-medium text-slate-500">Subtotal</Text>
              <Text className="text-[14px] font-bold text-slate-900 dark:text-white">₹{totals.subtotal.toFixed(2)}</Text>
            </View>
            <View className="flex-row justify-between">
              <Text className="text-[14px] font-medium text-slate-500">Tax (GST)</Text>
              <Text className="text-[14px] font-bold text-slate-900 dark:text-white">₹{totals.gst.toFixed(2)}</Text>
            </View>
            <View className="mt-2 pt-4 border-t border-dashed border-slate-200 dark:border-slate-700">
              {discount.value > 0 && (
                <View className="flex-row justify-between mb-2">
                  <Text className="text-[14px] font-medium text-emerald-600">Discount ({discount.type === 'PERCENT' ? `${discount.value}%` : `₹${discount.value}`})</Text>
                  <Text className="text-[14px] font-bold text-emerald-600">-₹{discount.type === 'PERCENT' ? ((totals.subtotal * discount.value) / 100).toFixed(2) : discount.value.toFixed(2)}</Text>
                </View>
              )}
              <View className="flex-row justify-between items-center">
                <Text className="text-[16px] font-black text-slate-900 dark:text-white">Total Amount</Text>
                <Text className="text-[26px] font-black text-emerald-500">
                  ₹{(totals.total - (discount.type === 'PERCENT' ? (totals.subtotal * discount.value) / 100 : discount.value)).toFixed(2)}
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>

        <View className="p-2 gap-3 flex-row">
          <Button
            title="Add Items"
            variant="secondary"
            onPress={() => setShowCart(false)}
            className="flex-1 h-14 rounded-2xl"
          />
          <Button
            title="Proceed to Pay"
            onPress={() => { setShowCart(false); setShowPayment(true); }}
            className="flex-[2] h-14 rounded-2xl shadow-emerald-500/20"
            variant="primary"
            textClassName="text-[16px] font-bold tracking-wide"
            icon={<Ionicons name="arrow-forward-circle" size={22} color="white" />}
          />
        </View>
      </BottomSheet>

      {/* ── Payment Modal ───────────────────── */}
      <BottomSheet
        visible={showPayment}
        onClose={() => setShowPayment(false)}
        title="Confirm Payment"
      >
        <ScrollView className="px-2 pb-6" showsVerticalScrollIndicator={false}>
          {/* Total Display */}
          <View className="items-center mb-6">
            <Text className="text-[12px] font-black text-slate-400 uppercase tracking-widest mb-1">Total Payable</Text>
            <Text className="text-[40px] font-black text-slate-900 dark:text-white tracking-tighter">₹{totals.total.toFixed(2)}</Text>
          </View>

          {/* Payment Mode Selector */}
          <Text className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-3 pl-1">Select Payment Mode</Text>
          <View className="flex-row gap-3 mb-6">
            {PAYMENT_MODES.map(m => (
              <Pressable
                key={m.id}
                onPress={() => setPaymentMode(m.id)}
                className={`flex-1 py-4 rounded-2xl items-center border ${paymentMode === m.id ? 'bg-slate-900 dark:bg-white border-transparent' : 'bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-800'}`}
              >
                <Ionicons name={m.icon as any} size={24} color={paymentMode === m.id ? ((colors as any).bg === '#020617' ? 'black' : 'white') : m.color} style={{ marginBottom: 4 }} />
                <Text className={`text-[10px] font-black uppercase tracking-wider ${paymentMode === m.id ? 'text-white dark:text-black' : 'text-slate-500'}`}>{m.label}</Text>
              </Pressable>
            ))}
          </View>

          {/* Dynamic Content Based on Mode */}
          {paymentMode === 'UPI' && (
            <View className="items-center bg-white dark:bg-white p-6 rounded-3xl border border-slate-100 dark:border-slate-700 mb-6 shadow-sm">
              {qrUrl ? (
                <View className="bg-white p-0 rounded-2xl shadow-sm mb-4 overflow-hidden">
                  <Image
                    source={{ uri: qrUrl }}
                    style={{ width: 220, height: 220 }}
                    resizeMode="contain"
                  />
                </View>
              ) : (
                <View className="bg-slate-100 dark:bg-slate-200 p-8 rounded-2xl items-center justify-center mb-4">
                  <Ionicons name="qr-code-outline" size={64} color="#94a3b8" />
                  <Text className="text-slate-500 text-xs mt-2 text-center">Configure UPI ID in Settings</Text>
                </View>
              )}

              <Text className="text-[14px] font-bold text-slate-900 dark:text-slate-900">Scan to Pay ₹{totals.total.toFixed(2)}</Text>
              <Text className="text-[11px] text-slate-500 mt-1">Accepts GPay, PhonePe, Paytm</Text>

              {/* Deep Link Button */}
              {qrUrl && (
                <Button
                  title="Open Payment App"
                  variant="secondary"
                  onPress={() => {
                    const upiString = `upi://pay?pa=${upiId}&pn=PantherPOS Merchant&am=${totals.total.toFixed(2)}&cu=INR`;
                    Linking.openURL(upiString).catch(() =>
                      Alert.alert('Error', 'Could not open UPI app. Please scan the QR code instead.')
                    );
                  }}
                  className="mt-4 h-10 px-4 rounded-xl"
                  textClassName="text-[12px] font-bold"
                  icon={<Ionicons name="open-outline" size={16} color="black" />}
                />
              )}
            </View>
          )}

          {paymentMode === 'CASH' && (
            <View className="bg-slate-50 dark:bg-slate-900/50 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 mb-6">
              <Text className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-2">Cash Calculator</Text>

              <View className="flex-row items-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl h-14 px-4 mb-4">
                <Text className="text-[16px] font-bold text-slate-400 mr-2">₹</Text>
                <TextInput
                  value={paidAmount}
                  onChangeText={setPaidAmount}
                  keyboardType="numeric"
                  className="flex-1 text-[20px] font-black text-slate-900 dark:text-white h-full"
                />
                {changeDue > 0 && (
                  <View className="bg-emerald-100 dark:bg-emerald-900/30 px-3 py-1 rounded-lg">
                    <Text className="text-[12px] font-bold text-emerald-700 dark:text-emerald-400">Change: ₹{changeDue.toFixed(2)}</Text>
                  </View>
                )}
              </View>

              <View className="flex-row flex-wrap gap-2">
                {FAST_CASH.map(amt => (
                  <Pressable
                    key={amt}
                    onPress={() => addCash(amt)}
                    className="bg-white dark:bg-slate-800 px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 shadow-sm active:scale-95 transition-transform"
                  >
                    <Text className="font-bold text-slate-700 dark:text-slate-300">+ ₹{amt}</Text>
                  </Pressable>
                ))}
                <Pressable
                  onPress={() => setPaidAmount('')}
                  className="bg-rose-100 dark:bg-rose-900/30 px-4 py-2 rounded-full border border-rose-200 dark:border-rose-800/50"
                >
                  <Text className="font-bold text-rose-700 dark:text-rose-400">Clear</Text>
                </Pressable>
              </View>
            </View>
          )}

          <Button
            title={busy ? "Processing..." : `Confirm ${paymentMode} Payment`}
            onPress={handleCheckout}
            loading={busy}
            className="h-14 rounded-2xl shadow-emerald-500/20"
            variant="primary"
            textClassName="text-[16px] font-bold tracking-wide"
            icon={<Ionicons name="checkmark-circle" size={22} color="white" />}
          />
        </ScrollView>
      </BottomSheet>

      {/* Customer Picker Modal */}
      <Modal visible={showCustomerPicker} animationType="slide" presentationStyle="pageSheet">
        <View className="flex-1 bg-white dark:bg-slate-950">
          <View className="flex-row justify-between items-center p-5 border-b border-slate-100 dark:border-slate-900">
            <Text className="text-[20px] font-black text-slate-900 dark:text-white">Select Customer</Text>
            <Pressable onPress={() => setShowCustomerPicker(false)} className="w-8 h-8 items-center justify-center bg-slate-100 dark:bg-slate-800 rounded-full">
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>
          <View className="p-4">
            <TextField
              placeholder="Search phone or name..."
              value={customerQ}
              onChangeText={setCustomerQ}
              className="mb-2"
              inputClassName="bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800"
            />
          </View>
          <View style={{ flex: 1 }}>
            <FlashList
              data={filteredCustomers}
              keyboardShouldPersistTaps="handled"
              estimatedItemSize={70}
              renderItem={({ item }) => (
                <Pressable
                  className="p-5 border-b border-slate-50 dark:border-slate-900 active:bg-slate-50 dark:active:bg-slate-900"
                  onPress={() => {
                    setSelectedCustomer(item);
                    setShowCustomerPicker(false);
                  }}
                >
                  <Text className="text-[16px] font-bold text-slate-900 dark:text-white mb-1">{item.name}</Text>
                  <Text className="text-[13px] text-slate-500 font-medium">{item.phone || 'No phone'}</Text>
                </Pressable>
              )}
              ListEmptyComponent={
                <View className="p-8 items-center">
                  <Text className="text-slate-400 font-medium">No customers found</Text>
                </View>
              }
            />
          </View>
        </View>
      </Modal>

      {/* Notifications */}
      <Toast
        visible={!!successMsg}
        message={successMsg}
        type="success"
        onDismiss={() => setSuccessMsg(null)}
        position="top"
        topOffset={Platform.OS === 'ios' ? 60 : 40}
      />
      <Toast
        visible={!!error}
        message={error}
        type="error"
        onDismiss={() => setError(null)}
        position="top"
        topOffset={Platform.OS === 'ios' ? 60 : 40}
      />
    </Screen>
  );
}

const ProductGridItem = memo(({ item, onPress }: any) => {
  return (
    <View className="flex-1 shadow-sm h-[220px] rounded-[24px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-800">
      <Pressable
        className="flex-1 overflow-hidden rounded-[24px] active:opacity-90"
        onPress={onPress}
      >
        <View className="p-4 h-full">
          {/* Image / Placeholder */}
          <View className="w-full aspect-square rounded-[18px] mb-3 items-center justify-center bg-slate-50 overflow-hidden relative">
            {item.image ? (
              <Image source={{ uri: item.image }} className="w-full h-full" resizeMode="cover" />
            ) : (
              <LinearGradient
                colors={['#f8fafc', '#f1f5f9']}
                style={StyleSheet.absoluteFill}
                className="items-center justify-center"
              >
                <Ionicons name="image-outline" size={32} color="#cbd5e1" />
              </LinearGradient>
            )}

            {/* Price Badge - Floating */}
            <View className="absolute bottom-2 right-2 bg-slate-900/90 px-2.5 py-1 rounded-lg backdrop-blur-md">
              <Text className="text-white text-[12px] font-bold">₹{item.sell_price}</Text>
            </View>

            {item.stock !== undefined && item.stock <= (item.min_stock_level || 5) && (
              <View className="absolute top-2 left-2 bg-rose-500 px-2 py-0.5 rounded-md">
                <Text className="text-white text-[9px] font-black uppercase tracking-wider">Low Stock</Text>
              </View>
            )}
          </View>

          <View className="flex-1 justify-between">
            <Text className="text-[13px] font-bold text-slate-800 leading-snug" numberOfLines={2}>
              {item.name}
            </Text>
            {item.barcode && (
              <Text className="text-[10px] text-slate-400 font-medium mt-1">#{item.barcode}</Text>
            )}
          </View>
        </View>
      </Pressable>
    </View>
  );
});
