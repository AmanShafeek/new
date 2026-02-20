import { createContext, useContext, useState, useMemo, useCallback } from 'react';

export type ProductRow = {
    id: number;
    name: string;
    barcode: string;
    sell_price: number;
    gst_rate?: number;
    image?: string | null;
    stock?: number;
    min_stock_level?: number;
};

export type CustomerRow = { id: number; name: string; phone?: string };
export type CartItem = { product: ProductRow; qty: number; discount: number };

type CartContextType = {
    cart: CartItem[];
    selectedCustomer: CustomerRow | null;
    addToCart: (p: ProductRow) => void;
    updateQty: (productId: number, delta: number) => void;
    removeItem: (productId: number) => void;
    setItemDiscount: (productId: number, disc: number) => void;
    setSelectedCustomer: (c: CustomerRow | null) => void;
    clearCart: () => void;
    totals: {
        subtotal: number;
        discount: number;
        gst: number;
        total: number;
    };
};

const CartContext = createContext<CartContextType | undefined>(undefined);

function round2(n: number) {
    return Math.round(n * 100) / 100;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
    const [cart, setCart] = useState<CartItem[]>([]);
    const [selectedCustomer, setSelectedCustomer] = useState<CustomerRow | null>(null);

    const addToCart = useCallback((p: ProductRow) => {
        setCart((prev) => {
            const idx = prev.findIndex((x) => x.product.id === p.id);
            if (idx >= 0) {
                const copy = [...prev];
                copy[idx] = { ...copy[idx], qty: copy[idx].qty + 1 };
                return copy;
            }
            return [...prev, { product: p, qty: 1, discount: 0 }];
        });
    }, []);

    const updateQty = useCallback((productId: number, delta: number) => {
        setCart((prev) => {
            const copy = [...prev];
            const idx = copy.findIndex((x) => x.product.id === productId);
            if (idx < 0) return prev;
            const newQty = copy[idx].qty + delta;
            if (newQty <= 0) return copy.filter((_, i) => i !== idx);
            copy[idx] = { ...copy[idx], qty: newQty };
            return copy;
        });
    }, []);

    const removeItem = useCallback((productId: number) => {
        setCart((prev) => prev.filter((x) => x.product.id !== productId));
    }, []);

    const setItemDiscount = useCallback((productId: number, disc: number) => {
        setCart((prev) =>
            prev.map((ci) =>
                ci.product.id === productId ? { ...ci, discount: disc } : ci,
            ),
        );
    }, []);

    const clearCart = useCallback(() => {
        setCart([]);
        setSelectedCustomer(null);
    }, []);

    const totals = useMemo(() => {
        let subtotal = 0;
        let gst = 0;
        let discountTotal = 0;
        for (const ci of cart) {
            const price = Number(ci.product.sell_price || 0);
            const linePrice = ci.qty * price;
            const lineDiscount = ci.discount || 0;
            const taxable = linePrice - lineDiscount;
            subtotal += linePrice;
            discountTotal += lineDiscount;
            const rate = Number(ci.product.gst_rate || 0);
            gst += (taxable * rate) / 100;
        }
        const total = subtotal - discountTotal + gst;
        return {
            subtotal: round2(subtotal),
            discount: round2(discountTotal),
            gst: round2(gst),
            total: round2(total),
        };
    }, [cart]);

    return (
        <CartContext.Provider
            value={{
                cart,
                selectedCustomer,
                addToCart,
                updateQty,
                removeItem,
                setItemDiscount,
                setSelectedCustomer,
                clearCart,
                totals,
            }}
        >
            {children}
        </CartContext.Provider>
    );
}

export function useCart() {
    const context = useContext(CartContext);
    if (!context) throw new Error('useCart must be used within a CartProvider');
    return context;
}
