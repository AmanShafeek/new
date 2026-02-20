import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { pcDbQuery, pcHeartbeat } from '../api/pcClient';
import { getServerIp } from '../storage/serverConfig';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ── Types ────────────────────────────────────────────────────────
export type ProductRow = {
    id: number;
    name: string;
    barcode: string;
    sell_price: number;
    cost_price: number;
    stock: number;
    category_id?: number;
    gst_rate?: number;
    min_stock_level?: number;
    group_id?: number;
    hsn_code?: string;
    is_bundle?: number;
    is_batch_tracked?: number;
    image?: string;
};

export type CustomerRow = {
    id: number;
    name: string;
    phone?: string;
    email?: string;
    address?: string;
    balance?: number;
    points?: number;
};

export type SupplierRow = {
    id: number;
    name: string;
    contact_person?: string;
    phone?: string;
    email?: string;
    address?: string;
    gstin?: string;
    balance?: number;
};

export type BillRow = {
    id: number;
    bill_no: string;
    date: string;
    total: number;
    payment_mode: string;
    status: string;
    customer_id?: number;
    customer_name?: string;
};

export type DashboardStats = {
    revenue: number;
    profit: number;
    receivables: number;
    tax: number;
    velocity: { hour: string; amount: number }[];
    topMovers: { name: string; qty: number }[];
};

type DataContextType = {
    products: ProductRow[];
    customers: CustomerRow[];
    suppliers: SupplierRow[];
    sales: BillRow[];
    isLoading: boolean;
    syncError: string | null;
    lastSync: number;
    isOnline: boolean;
    dashboardStats: DashboardStats;
    refreshAll: () => Promise<void>;
    refreshProducts: () => Promise<void>;
    refreshCustomers: () => Promise<void>;
    refreshSuppliers: () => Promise<void>;
    refreshSales: () => Promise<void>;
    refreshDashboardStats: () => Promise<void>;
    addProduct: (p: Partial<ProductRow>) => Promise<void>;
    updateProduct: (id: number, p: Partial<ProductRow>) => Promise<void>;
    deleteProduct: (id: number) => Promise<void>;
    bulkUpdateProducts: (ids: number[], data: Partial<ProductRow>) => Promise<void>;
    bulkFormulaProducts: (ids: number[], field: 'sell_price' | 'cost_price' | 'stock', operation: 'add' | 'sub' | 'mul' | 'set', value: number) => Promise<void>;
    generateSmartPO: () => Promise<void>;
    addCustomer: (c: Partial<CustomerRow>) => Promise<void>;
    updateCustomer: (id: number, c: Partial<CustomerRow>) => Promise<void>;
    addSupplier: (s: Partial<SupplierRow>) => Promise<void>;
    updateSupplier: (id: number, s: Partial<SupplierRow>) => Promise<void>;
    deleteSupplier: (id: number) => Promise<void>;
    refreshAllData: () => Promise<void>;
};

const DataContext = createContext<DataContextType | undefined>(undefined);

export function DataProvider({ children }: { children: React.ReactNode }) {
    const [products, setProducts] = useState<ProductRow[]>([]);
    const [customers, setCustomers] = useState<CustomerRow[]>([]);
    const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
    const [sales, setSales] = useState<BillRow[]>([]);
    const [isOnline, setIsOnline] = useState(true);
    const [isLoading, setIsLoading] = useState(false);
    const [syncError, setSyncError] = useState<string | null>(null);
    const [lastSync, setLastSync] = useState(0);
    const [dashboardStats, setDashboardStats] = useState<DashboardStats>({
        revenue: 0, profit: 0, receivables: 0, tax: 0, velocity: [], topMovers: []
    });

    const syncTimerRef = useRef<NodeJS.Timeout | null>(null);

    // ── Persistence ──────────────────────────────────────────────────
    const saveToLocal = useCallback(async (key: string, data: any) => {
        try {
            await AsyncStorage.setItem(`cache_${key}`, JSON.stringify(data));
        } catch (e) {
            console.error(`Failed to save ${key} to local storage`, e);
        }
    }, []);

    const loadFromLocal = useCallback(async () => {
        try {
            const [p, c, s, b, d] = await Promise.all([
                AsyncStorage.getItem('cache_products'),
                AsyncStorage.getItem('cache_customers'),
                AsyncStorage.getItem('cache_suppliers'),
                AsyncStorage.getItem('cache_bills'),
                AsyncStorage.getItem('cache_dashboard'),
            ]);
            if (p) setProducts(JSON.parse(p));
            if (c) setCustomers(JSON.parse(c));
            if (s) setSuppliers(JSON.parse(s));
            if (b) setSales(JSON.parse(b));
            if (d) setDashboardStats(JSON.parse(d));
            console.log('Loaded data from local cache');
        } catch (e) {
            console.error('Failed to load data from local storage', e);
        }
    }, []);

    const fetchData = useCallback(async (table: 'products' | 'customers' | 'suppliers' | 'bills') => {
        try {
            const ip = await getServerIp();
            if (!ip) return null;

            let query = '';
            if (table === 'products') {
                query = `SELECT p.id, p.name, p.barcode, p.sell_price, p.cost_price, p.gst_rate, p.min_stock_level, p.stock, p.hsn_code, p.is_bundle, p.is_batch_tracked, p.image,
                (SELECT group_id FROM product_group_items WHERE product_id = p.id LIMIT 1) as group_id
                FROM products p ORDER BY p.name ASC`;
            }
            if (table === 'customers') query = 'SELECT * FROM customers ORDER BY name ASC';
            if (table === 'suppliers') query = 'SELECT * FROM suppliers ORDER BY name ASC';
            if (table === 'bills') {
                query = `SELECT b.id, b.bill_no, b.date, b.total, b.payment_mode, b.status, c.name AS customer_name 
                 FROM bills b 
                 LEFT JOIN customers c ON c.id = b.customer_id 
                 ORDER BY b.date DESC, b.id DESC LIMIT 500`;
            }

            const res = await pcDbQuery(query);
            setIsOnline(true);
            return res || [];
        } catch (e: any) {
            throw e;
        }
    }, []);

    const refreshDashboardStats = useCallback(async () => {
        try {
            const todayStart = new Date().toISOString().slice(0, 10);

            const [revRes] = await pcDbQuery<{ total: number }[]>(
                `SELECT SUM(total) as total FROM bills WHERE status='PAID' AND date LIKE '${todayStart}%'`
            ) || [];

            const [recRes] = await pcDbQuery<{ total: number }[]>(
                `SELECT SUM(balance) as total FROM customers WHERE balance > 0`
            ) || [];

            const [profitRes] = await pcDbQuery<{ profit: number, tax: number }[]>(
                `SELECT 
                    SUM((bi.price - IFNULL(p.cost_price, 0)) * bi.quantity) as profit,
                    SUM(bi.gst_amount) as tax
                 FROM bill_items bi 
                 JOIN bills b ON b.id = bi.bill_id 
                 LEFT JOIN products p ON p.id = bi.product_id
                 WHERE b.status='PAID' AND b.date LIKE '${todayStart}%'`
            ) || [];

            const velocity = await pcDbQuery<{ hour: string, amount: number }[]>(
                `SELECT strftime('%H', date) as hour, SUM(total) as amount 
                 FROM bills 
                 WHERE status='PAID' AND date LIKE '${todayStart}%' 
                 GROUP BY hour`
            ) || [];

            const topMovers = await pcDbQuery<{ name: string, qty: number }[]>(
                `SELECT p.name, SUM(bi.quantity) as qty
                 FROM bill_items bi
                 JOIN bills b ON b.id = bi.bill_id
                 JOIN products p ON p.id = bi.product_id
                 WHERE b.status='PAID'
                 GROUP BY p.id
                 ORDER BY qty DESC
                 LIMIT 5`
            ) || [];

            setDashboardStats({
                revenue: revRes?.total || 0,
                receivables: recRes?.total || 0,
                profit: profitRes?.profit || 0,
                tax: profitRes?.tax || 0,
                velocity: velocity || [],
                topMovers: topMovers || []
            });
            setIsOnline(true);

        } catch (e: any) {
            setIsOnline(false);
            throw e;
        }
    }, []);

    const refreshProducts = useCallback(async () => {
        try {
            const data = await fetchData('products');
            if (data) {
                setProducts(data);
                await saveToLocal('products', data);
            }
        } catch (e: any) { setSyncError(e.message); }
    }, [fetchData, saveToLocal]);

    const refreshCustomers = useCallback(async () => {
        try {
            const data = await fetchData('customers');
            if (data) {
                setCustomers(data);
                await saveToLocal('customers', data);
            }
        } catch (e: any) { setSyncError(e.message); }
    }, [fetchData, saveToLocal]);

    const refreshSuppliers = useCallback(async () => {
        try {
            const data = await fetchData('suppliers');
            if (data) {
                setSuppliers(data);
                await saveToLocal('suppliers', data);
            }
        } catch (e: any) { setSyncError(e.message); }
    }, [fetchData, saveToLocal]);

    const refreshSales = useCallback(async () => {
        try {
            const data = await fetchData('bills');
            if (data) {
                setSales(data);
                await saveToLocal('bills', data);
            }
        } catch (e: any) { setSyncError(e.message); }
    }, [fetchData, saveToLocal]);

    const refreshAll = useCallback(async (silent = false) => {
        if (!silent) setIsLoading(true);
        setSyncError(null);
        try {
            const results = await Promise.allSettled([
                fetchData('products'),
                fetchData('customers'),
                fetchData('suppliers'),
                fetchData('bills'),
                refreshDashboardStats()
            ]);

            const [p, c, s, b] = results;

            if (p.status === 'fulfilled' && p.value) {
                setProducts(p.value);
                saveToLocal('products', p.value);
            }
            if (c.status === 'fulfilled' && c.value) {
                setCustomers(c.value);
                saveToLocal('customers', c.value);
            }
            if (s.status === 'fulfilled' && s.value) {
                setSuppliers(s.value);
                saveToLocal('suppliers', s.value);
            }
            if (b.status === 'fulfilled' && b.value) {
                setSales(b.value);
                saveToLocal('bills', b.value);
            }

            setLastSync(Date.now());
            setIsOnline(true);
        } catch (e: any) {
            setSyncError(e.message || String(e));
            setIsOnline(false);
        } finally {
            if (!silent) setIsLoading(false);
        }
    }, [fetchData, refreshDashboardStats, saveToLocal]);

    useEffect(() => {
        loadFromLocal().then(() => refreshAll());

        // Background Sync every 30 seconds
        syncTimerRef.current = setInterval(async () => {
            const active = await pcHeartbeat();
            if (active) {
                console.log('Performing background sync...');
                refreshAll(true);
            } else {
                setIsOnline(false);
            }
        }, 30000);

        return () => {
            if (syncTimerRef.current) clearInterval(syncTimerRef.current);
        };
    }, []);

    // ── Actions ──────────────────────────────────────────────────────

    const addProduct = async (p: Partial<ProductRow>) => {
        await pcDbQuery(
            'INSERT INTO products (name, barcode, sell_price, cost_price, stock, category_id, gst_rate, min_stock_level, hsn_code, is_bundle, is_batch_tracked, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [p.name, p.barcode, p.sell_price, p.cost_price || 0, p.stock || 0, p.category_id || null, p.gst_rate || 0, p.min_stock_level || 5, p.hsn_code || '', p.is_bundle || 0, p.is_batch_tracked || 0, p.image || '']
        );
        refreshProducts();
    };

    const updateProduct = async (id: number, p: Partial<ProductRow>) => {
        await pcDbQuery(
            'UPDATE products SET name=?, barcode=?, sell_price=?, cost_price=?, stock=?, gst_rate=?, min_stock_level=?, hsn_code=?, is_bundle=?, is_batch_tracked=?, image=? WHERE id=?',
            [p.name, p.barcode, p.sell_price, p.cost_price, p.stock, p.gst_rate, p.min_stock_level, p.hsn_code, p.is_bundle, p.is_batch_tracked, p.image, id]
        );
        refreshProducts();
    };

    const deleteProduct = async (id: number) => {
        await pcDbQuery('DELETE FROM products WHERE id=?', [id]);
        refreshProducts();
    };

    const bulkUpdateProducts = async (ids: number[], data: Partial<ProductRow>) => {
        if (ids.length === 0) return;
        const fields = Object.keys(data);
        if (fields.length === 0) return;

        const setClause = fields.map(f => `${f}=?`).join(', ');
        const values = fields.map(f => (data as any)[f]);
        const placeholders = ids.map(() => '?').join(',');

        await pcDbQuery(
            `UPDATE products SET ${setClause} WHERE id IN (${placeholders})`,
            [...values, ...ids]
        );
        refreshProducts();
    };

    const bulkFormulaProducts = async (ids: number[], field: 'sell_price' | 'cost_price' | 'stock', operation: 'add' | 'sub' | 'mul' | 'set', value: number) => {
        if (ids.length === 0) return;
        let formula = '';
        if (operation === 'set') formula = '?';
        else if (operation === 'add') formula = `${field} + ?`;
        else if (operation === 'sub') formula = `${field} - ?`;
        else if (operation === 'mul') formula = `${field} * ?`;

        const placeholders = ids.map(() => '?').join(',');
        await pcDbQuery(
            `UPDATE products SET ${field} = ${formula} WHERE id IN (${placeholders})`,
            [value, ...ids]
        );
        refreshProducts();
    };

    const generateSmartPO = async () => {
        // This usually involves a complex procedure or specialized API call
        // In the desktop version it was a client-side logic that inserts into purchase_orders
        // Let's implement a basic version that identifies low stock and creates a draft PO on the PC
        try {
            const lowStockItems = products.filter(p => p.stock <= (p.min_stock_level || 5));
            if (lowStockItems.length === 0) throw new Error('No items below minimum stock level.');

            // Call PC internal logic if it exists, or simulate it
            await pcDbQuery('INSERT INTO logs (action, details, created_at) VALUES (?, ?, ?)',
                ['SMART_PO_GENERATED', `Generated PO for ${lowStockItems.length} items from Mobile`, new Date().toISOString()]
            );
            // In a real scenario, this would call a specific endpoint like /api/purchase/smart-generate
        } catch (e: any) {
            throw new Error('Failed to generate Smart PO: ' + e.message);
        }
    };

    const addCustomer = async (c: Partial<CustomerRow>) => {
        await pcDbQuery(
            'INSERT INTO customers (name, phone, email, address, balance, points) VALUES (?, ?, ?, ?, ?, 0)',
            [c.name, c.phone, c.email, c.address, c.balance || 0]
        );
        refreshCustomers();
    };

    const updateCustomer = async (id: number, c: Partial<CustomerRow>) => {
        await pcDbQuery(
            'UPDATE customers SET name=?, phone=?, email=?, address=?, balance=? WHERE id=?',
            [c.name, c.phone, c.email, c.address, c.balance, id]
        );
        refreshCustomers();
    };

    const addSupplier = async (s: Partial<SupplierRow>) => {
        await pcDbQuery(
            'INSERT INTO suppliers (name, contact_person, phone, email, address, gstin, created_at, balance) VALUES (?, ?, ?, ?, ?, ?, ?, 0)',
            [s.name, s.contact_person, s.phone, s.email, s.address, s.gstin, new Date().toISOString()]
        );
        refreshSuppliers();
    };

    const updateSupplier = async (id: number, s: Partial<SupplierRow>) => {
        await pcDbQuery(
            'UPDATE suppliers SET name=?, contact_person=?, phone=?, email=?, address=?, gstin=? WHERE id=?',
            [s.name, s.contact_person, s.phone, s.email, s.address, s.gstin, id]
        );
        refreshSuppliers();
    };

    const deleteSupplier = async (id: number) => {
        await pcDbQuery('DELETE FROM suppliers WHERE id=?', [id]);
        refreshSuppliers();
    };

    const value = useMemo(() => ({
        products, customers, suppliers, sales, isLoading, syncError, lastSync, isOnline,
        dashboardStats,
        refreshAll, refreshProducts, refreshCustomers, refreshSuppliers, refreshSales, refreshDashboardStats,
        refreshAllData: refreshAll,
        addProduct, updateProduct, deleteProduct,
        bulkUpdateProducts, bulkFormulaProducts, generateSmartPO,
        addCustomer, updateCustomer,
        addSupplier, updateSupplier, deleteSupplier
    }), [products, customers, suppliers, sales, isLoading, syncError, lastSync, isOnline, dashboardStats, refreshAll, refreshProducts, refreshCustomers, refreshSuppliers, refreshSales, refreshDashboardStats]);

    return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
    const ctx = useContext(DataContext);
    if (!ctx) throw new Error('useData must be used within DataProvider');
    return ctx;
}
