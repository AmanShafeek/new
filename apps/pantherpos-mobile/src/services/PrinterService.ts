import { pcPrintRaw } from '../api/pcClient';

export const PrinterService = {
    /**
     * Generates ESC/POS commands for a bill and sends to desktop printer
     */
    printBill: async (bill: any, settings: any = {}) => {
        try {
            const bytes = generateReceiptBytes(bill, settings);
            const res = await pcPrintRaw(bytes);
            return res;
        } catch (e: any) {
            return { success: false, error: e.message };
        }
    },
};

const ESC = 0x1B;
const GS = 0x1D;

function generateReceiptBytes(bill: any, settings: any): number[] {
    const bytes: number[] = [];

    const text = (str: string) => {
        for (let i = 0; i < str.length; i++) {
            bytes.push(str.charCodeAt(i));
        }
    };

    const newline = () => bytes.push(0x0A);

    const center = () => {
        bytes.push(ESC, 0x61, 0x01);
    };

    const left = () => {
        bytes.push(ESC, 0x61, 0x00);
    };

    const boldOn = () => {
        bytes.push(ESC, 0x45, 0x01);
    };

    const boldOff = () => {
        bytes.push(ESC, 0x45, 0x00);
    };

    const cut = () => {
        bytes.push(GS, 0x56, 0x41, 0x03);
    };

    // Header
    // Initialize
    bytes.push(ESC, 0x40);

    center();
    boldOn();
    text(settings.store_name || 'PantherPOS Store');
    newline();
    boldOff();
    text(settings.store_address || 'Store Address');
    newline();
    if (settings.gst_no) {
        text(`GSTIN: ${settings.gst_no}`);
        newline();
    }
    if (settings.phone) {
        text(`Phone: ${settings.phone}`);
        newline();
    }

    newline();
    left();
    text(`Bill No: ${bill.bill_no}`);
    newline();
    text(`Date: ${new Date(bill.date).toLocaleString()}`);
    newline();
    text('--------------------------------'); // 32 chars for 58mm/80mm default
    newline();

    // Items
    text('Item              Qty    Total');
    newline();
    text('--------------------------------');
    newline();

    if (bill.items && Array.isArray(bill.items)) {
        for (const item of bill.items) {
            const name = (item.name || item.productName || 'Item').substring(0, 16).padEnd(17);
            const qty = String(item.quantity || 0).padStart(3);
            const price = (item.total || (item.quantity * item.price)).toFixed(2).padStart(8);

            text(`${name} ${qty} ${price}`);
            newline();
        }
    }

    text('--------------------------------');
    newline();

    // Totals
    const total = Number(bill.total || 0).toFixed(2);
    const sub = Number(bill.subtotal || 0).toFixed(2);

    boldOn();
    text(`TOTAL:           Rs.${total}`);
    boldOff();
    newline();

    newline();
    center();
    text('Thank you!');
    newline();
    newline();
    newline();

    cut();

    return bytes;
}
