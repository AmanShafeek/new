
import { app } from 'electron';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import os from 'os';
import fs from 'fs';
import * as licensing from './licensing';

let server: any = null;

const getBestLanIp = () => {
    const networks = os.networkInterfaces();
    let externalIps: string[] = [];

    for (const name of Object.keys(networks)) {
        for (const net of networks[name] || []) {
            if (net.family === 'IPv4' && !net.internal) {
                externalIps.push(net.address);
            }
        }
    }

    // Prioritize common home network ranges
    const preferred = externalIps.find(ip => ip.startsWith('192.168.0.') || ip.startsWith('192.168.1.'));
    if (preferred) return preferred;

    // Next priority: any 192.168.x.x
    const common = externalIps.find(ip => ip.startsWith('192.168.'));
    if (common) return common;

    // Next priority: 10.x.x.x
    const corp = externalIps.find(ip => ip.startsWith('10.'));
    if (corp) return corp;

    return externalIps[0] || '127.0.0.1';
};

const getAllLanIps = () => {
    const networks = os.networkInterfaces();
    let ips: string[] = [];
    for (const name of Object.keys(networks)) {
        for (const net of networks[name] || []) {
            if (net.family === 'IPv4' && !net.internal) {
                ips.push(net.address);
            }
        }
    }
    return ips;
};

export const startServer = async (dbModule: any, log: (msg: string) => void = console.log) => {
    if (server) return; // Already running

    server = Fastify({ logger: false });

    // Enable CORS to allow requests from Android app on the network
    await server.register(cors, {
        origin: '*', // Explicitly allow all origins for mobile/IoT devices
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
        allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key']
    });

    log(`[API] Network Discovery:`);
    const allIps = getAllLanIps();
    allIps.forEach(ip => log(`      - Found Interface: ${ip}`));
    log(`      - Best LAN IP: ${getBestLanIp()}`);

    // --- ENDPOINTS ---

    // 1. Status Check
    server.get('/api/status', async () => {
        // Get API Key from DB or default to 'panther-default-key'
        let apiKey = 'panther-default-key';
        try {
            const settings = await dbModule.query("SELECT value FROM store_settings WHERE key = 'api_key'");
            if (settings && settings.length > 0) apiKey = settings[0].value;
        } catch (e) { /* ignore */ }

        return {
            status: 'online',
            app_name: 'PantherPOS Hub',
            version: app.getVersion(),
            hostname: os.hostname(),
            ip: getBestLanIp(),
            all_ips: getAllLanIps(),
            port: 3000,
            apiKey: apiKey
        };
    });

    // Heartbeat for mobile connection testing
    server.get('/api/heartbeat', async () => {
        return { status: 'pulsing', timestamp: new Date().toISOString() };
    });

    // 2. Products List
    server.get('/api/products', async () => {
        try {
            const sql = "SELECT * FROM products ORDER BY name ASC";
            const products = await dbModule.query(sql);
            return { success: true, count: products.length, data: products };
        } catch (e: any) {
            return { success: false, error: e.message };
        }
    });

    // 3. Customers List
    server.get('/api/customers', async () => {
        try {
            const sql = "SELECT * FROM customers ORDER BY name ASC";
            const customers = await dbModule.query(sql);
            return { success: true, count: customers.length, data: customers };
        } catch (e: any) {
            return { success: false, error: e.message };
        }
    });

    // 4. Create Order (Bill)
    server.post('/api/orders', async (request: any, reply: any) => {
        try {
            const { bill_no, date, subtotal, total, payment_mode, customer_id, items, tenders } = request.body;

            log(`[API] Received Order: ${bill_no} Total: ${total}`);

            // Basic Validation
            if (!bill_no || !items || items.length === 0) {
                return reply.code(400).send({ success: false, error: 'Invalid order data' });
            }

            // Using transaction if dbModule supports it, else sequential
            // Note: sql.js is synchronous, so simple sequence is fine

            // 1. Insert Bill
            const billSql = `
                INSERT INTO bills (bill_no, date, subtotal, total, payment_mode, customer_id, status)
                VALUES (?, ?, ?, ?, ?, ?, 'PAID')
            `;
            await dbModule.query(billSql, [bill_no, date, subtotal, total, payment_mode, customer_id]);

            // Get Bill ID
            const billIdRes = await dbModule.query("SELECT id FROM bills WHERE bill_no = ?", [bill_no]);
            if (!billIdRes || billIdRes.length === 0) throw new Error('Failed to retrieve bill ID');
            const billId = billIdRes[0].id;

            // 2. Insert Items
            for (const item of items) {
                await dbModule.query(
                    `INSERT INTO bill_items (bill_id, product_id, quantity, price, taxable_value, gst_rate, gst_amount)
                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [billId, item.product_id, item.quantity, item.price, item.taxable_value, item.gst_rate, item.gst_amount]
                );

                // Update Stock
                await dbModule.query(
                    "UPDATE products SET stock = stock - ? WHERE id = ?",
                    [item.quantity, item.product_id]
                );
            }

            // 3. Insert Tenders (if any)
            if (tenders && Array.isArray(tenders)) {
                for (const t of tenders) {
                    await dbModule.query(
                        "INSERT INTO bill_tenders (bill_id, mode, amount) VALUES (?, ?, ?)",
                        [billId, t.mode, t.amount]
                    );
                }
            }

            // 4. Update Customer Balance / Points (Optional - can be added later)
            // For now, simpler implementation

            return { success: true, bill_id: billId };
        } catch (e: any) {
            log(`[API] Order Error: ${e.message}`);
            return reply.code(500).send({ success: false, error: e.message });
        }
    });

    // 5. Database Export (Sync)
    server.get('/api/sync/export', async (request: any, reply: any) => {
        try {
            const dbPath = dbModule.getDbPath();
            if (!fs.existsSync(dbPath)) {
                return reply.code(404).send({ success: false, error: 'Database file not found' });
            }

            // Sync the in-memory state to disk before exporting
            // Assuming dbModule.query('VACUUM') or similar isn't needed here as save() is called on writes

            const buffer = fs.readFileSync(dbPath);
            const base64 = buffer.toString('base64');

            // Diagnostics info
            const products = await dbModule.query("SELECT COUNT(*) as count FROM products");
            const bills = await dbModule.query("SELECT COUNT(*) as count FROM bills");

            return {
                success: true,
                filename: 'pos.db',
                data: base64,
                size: buffer.byteLength,
                counts: {
                    products: products[0]?.count || 0,
                    bills: bills[0]?.count || 0
                },
                timestamp: new Date().toISOString()
            };
        } catch (e: any) {
            log(`[API] Export Error: ${e.message}`);
            return reply.code(500).send({ success: false, error: e.message });
        }
    });

    // 6. Remote Query Proxy (Two-Way Sync)
    server.post('/api/db/query', async (request: any, reply: any) => {
        try {
            const { sql, params } = request.body;
            if (!sql) {
                return reply.code(400).send({ success: false, error: 'SQL query is required' });
            }

            const result = await dbModule.query(sql, params || []);
            return { success: true, data: result };
        } catch (e: any) {
            log(`[API] Query Error: ${e.message}`);
            return reply.code(500).send({ success: false, error: e.message });
        }
    });

    // 7. Customer View (Mobile Bill)
    server.get('/view/:billNo', async (request: any, reply: any) => {
        try {
            const { billNo } = request.params;
            const bills = await dbModule.query("SELECT * FROM bills WHERE bill_no = ?", [billNo]);

            if (!bills || bills.length === 0) {
                return reply.type('text/html').send('<h1>Bill Not Found</h1>');
            }

            const bill = bills[0];
            const items = await dbModule.query("SELECT * FROM bill_items WHERE bill_id = ?", [bill.id]);
            const products = await dbModule.query("SELECT id, name FROM products");
            const productMap = new Map(products.map((p: any) => [p.id, p.name]));

            // Generate HTML
            const itemsHtml = items.map((item: any) => `
                <div class="item">
                    <div class="row">
                        <span class="name">${productMap.get(item.product_id) || 'Unknown Item'}</span>
                        <span class="price">₹${item.price}</span>
                    </div>
                    <div class="row sub">
                        <span>x${item.quantity}</span>
                        <span>₹${item.taxable_value + item.gst_amount}</span>
                    </div>
                </div>
            `).join('');

            const html = `
<!DOCTYPE html>
<html>
<head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Bill ${billNo}</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f4f4f5; margin: 0; padding: 20px; color: #18181b; }
        .card { background: white; border-radius: 16px; padding: 24px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); max-width: 400px; margin: 0 auto; }
        .header { text-align: center; margin-bottom: 24px; }
        .store-name { font-size: 24px; font-weight: 800; color: #27272a; margin-bottom: 4px; }
        .bill-no { color: #71717a; font-size: 14px; font-family: monospace; }
        .divider { height: 1px; background: #e4e4e7; margin: 16px 0; border: none; }
        .item { margin-bottom: 12px; }
        .row { display: flex; justify-content: space-between; align-items: baseline; }
        .name { font-weight: 500; }
        .sub { font-size: 13px; color: #71717a; margin-top: 2px; }
        .total-section { background: #f8fafc; margin: 20px -24px -24px; padding: 24px; border-radius: 0 0 16px 16px; border-top: 1px dashed #e2e8f0; }
        .total-row { display: flex; justify-content: space-between; font-size: 18px; font-weight: 800; margin-bottom: 16px; }
        .pay-btn { display: block; width: 100%; background: #22c55e; color: white; text-align: center; padding: 16px; border-radius: 12px; text-decoration: none; font-weight: 700; font-size: 16px; box-shadow: 0 4px 12px rgba(34, 197, 94, 0.3); }
        .pay-btn:active { transform: scale(0.98); }
    </style>
</head>
<body>
    <div class="card">
        <div class="header">
            <div class="store-name">PantherPOS Store</div>
            <div class="bill-no">#${billNo}</div>
        </div>
        
        <div class="items">
            ${itemsHtml}
        </div>

        <div class="total-section">
            <div class="total-row">
                <span>Total Payload</span>
                <span>₹${bill.total}</span>
            </div>
            <!-- UPI Deep Link (Mock ID) -->
            <a href="upi://pay?pa=mockmerchant@upi&pn=PantherPOS&am=${bill.total}&tr=${billNo}&tn=Bill ${billNo}" class="pay-btn">
                Pay ₹${bill.total} with UPI
            </a>
        </div>
    </div>
</body>
</html>
            `;

            return reply.type('text/html').send(html);
        } catch (e: any) {
            return reply.code(500).send(`Error: ${e.message}`);
        }
    });
    // 8. IP Address Discovery
    log('Registering /api/ip endpoint...');
    server.get('/api/ip', async (request: any, reply: any) => {
        try {
            log('Hit /api/ip endpoint');
            const networks = os.networkInterfaces();
            let bestIp = 'localhost';

            for (const name of Object.keys(networks)) {
                for (const net of networks[name] || []) {
                    // Skip internal (127.0.0.1) and non-IPv4
                    if (net.family === 'IPv4' && !net.internal) {
                        // Prefer 192.168.x.x or 10.x.x.x
                        if (net.address.startsWith('192.168.') || net.address.startsWith('10.')) {
                            log(`Found preferred IP: ${net.address}`);
                            return { ip: net.address };
                        }
                        bestIp = net.address;
                    }
                }
            }
            log(`Returning best match IP: ${bestIp}`);
            return { ip: bestIp };
        } catch (e: any) {
            log(`Error in /api/ip: ${e.message}`);
            return { ip: 'localhost' };
        }
    });

    // 9. License status (for mobile client)
    server.get('/api/license/status', async () => {
        try {
            const status = await licensing.validateCachedLicenseOffline();
            return status;
        } catch (e: any) {
            log(`[API] License status error: ${e.message}`);
            return { ok: false, reason: 'LICENSE_ERROR', details: e.message };
        }
    });

    // 10. Hardware: raw print (ESC/POS) and cash drawer pulse
    server.post('/api/hardware/print-raw', async (request: any) => {
        try {
            const { data } = request.body || {};
            if (!Array.isArray(data)) {
                return { success: false, error: 'data must be number[]' };
            }
            const buffer = Buffer.from(data);
            log(`[API][Printer] ESC/POS payload: ${buffer.toString('hex')}`);
            // In this implementation we log and simulate success.
            // Real integration can route to OS printer from here.
            return { success: true };
        } catch (e: any) {
            log(`[API][Printer] Error: ${e.message}`);
            return { success: false, error: e.message };
        }
    });

    server.post('/api/hardware/open-drawer', async () => {
        try {
            // Standard pulse: ESC p m t1 t2
            const pulse = [0x1B, 0x70, 0x00, 50, 50];
            const buffer = Buffer.from(pulse);
            log(`[API][Drawer] Pulse command: ${buffer.toString('hex')}`);
            return { success: true };
        } catch (e: any) {
            log(`[API][Drawer] Error: ${e.message}`);
            return { success: false, error: e.message };
        }
    });

    // 11. Hardware: Scale read (re-uses DB settings)
    server.get('/api/hardware/scale/read-weight', async () => {
        try {
            // Lazy import to avoid overhead when unused
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            const { SerialPort } = require('serialport');
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            const { ReadlineParser } = require('@serialport/parser-readline');

            const settings = await dbModule.query(
                'SELECT * FROM store_settings WHERE key IN (?, ?, ?, ?)',
                ['scale_enabled', 'scale_port', 'scale_baud_rate', 'scale_protocol']
            );

            const scaleSettings: any = {};
            settings.forEach((row: any) => {
                scaleSettings[row.key] = row.value;
            });

            if (scaleSettings.scale_enabled !== 'true') {
                return { success: false, error: 'Scale is disabled' };
            }

            const port = new SerialPort({
                path: scaleSettings.scale_port || 'COM1',
                baudRate: parseInt(scaleSettings.scale_baud_rate) || 9600,
                dataBits: 8,
                parity: 'none',
                stopBits: 1
            });

            const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }));

            return await new Promise((resolve) => {
                const timeout = setTimeout(() => {
                    port.close();
                    resolve({ success: false, error: 'Scale read timeout' });
                }, 3000);

                parser.once('data', (data: string) => {
                    clearTimeout(timeout);
                    port.close();
                    const match = data.match(/([0-9]+\.?[0-9]*)/);
                    if (match) {
                        const weight = parseFloat(match[1]);
                        log(`[API][Scale] Weight: ${weight}kg`);
                        resolve({ success: true, weight });
                    } else {
                        resolve({ success: false, error: 'Invalid weight data' });
                    }
                });

                port.on('error', (err: any) => {
                    clearTimeout(timeout);
                    port.close();
                    resolve({ success: false, error: err.message });
                });
            });
        } catch (e: any) {
            log(`[API][Scale] Error: ${e.message}`);
            return { success: false, error: e.message };
        }
    });

    // 12. DB backups / restore (remote triggers)
    server.post('/api/db/backup/create', async () => {
        try {
            if (!dbModule.backup) return { success: false, error: 'Backup not supported' };
            const res = await dbModule.backup();
            return res;
        } catch (e: any) {
            log(`[API][Backup] Create error: ${e.message}`);
            return { success: false, error: e.message };
        }
    });

    server.get('/api/db/backup/list', async () => {
        try {
            if (!dbModule.getBackups) return [];
            return dbModule.getBackups();
        } catch (e: any) {
            log(`[API][Backup] List error: ${e.message}`);
            return [];
        }
    });

    server.post('/api/db/backup/restore', async (request: any) => {
        try {
            const { filename } = request.body || {};
            if (!filename) return { success: false, error: 'filename is required' };
            if (!dbModule.restoreBackup) return { success: false, error: 'Restore not supported' };
            const res = dbModule.restoreBackup(filename);
            return res;
        } catch (e: any) {
            log(`[API][Backup] Restore error: ${e.message}`);
            return { success: false, error: e.message };
        }
    });

    // 13. AI Chatbot (for mobile AI Assist screen)
    server.post('/api/ai/chat', async (request: any) => {
        try {
            const { message } = request.body || {};
            if (!message || typeof message !== 'string') {
                return { success: false, error: 'message is required' };
            }
            log(`[API][AI] User: ${message}`);
            const lower = message.toLowerCase().trim();
            const today = new Date().toISOString().split('T')[0];

            // ── Sales / Revenue ──────────────────────────────
            if (/sale|revenue|billing|transaction|today/i.test(lower)) {
                const [salesRow] = await dbModule.query(
                    "SELECT COUNT(*) as count, COALESCE(SUM(total),0) as total FROM bills WHERE (status='PAID' OR status IS NULL OR status='') AND date LIKE ?",
                    [`${today}%`]
                );
                const tenders = await dbModule.query(
                    "SELECT bt.mode, COUNT(*) as count, COALESCE(SUM(bt.amount),0) as total FROM bill_tenders bt JOIN bills b ON bt.bill_id=b.id WHERE (b.status='PAID' OR b.status IS NULL OR b.status='') AND b.date LIKE ? GROUP BY bt.mode ORDER BY total DESC",
                    [`${today}%`]
                );
                const tenderBreakdown = tenders.map((t: any) => `  • ${t.mode}: ₹${Number(t.total).toLocaleString()} (${t.count} txns)`).join('\n');
                return {
                    success: true,
                    reply: `**📊 Today's Sales Summary**\n\n🧾 Total Bills: **${salesRow?.count || 0}**\n💰 Revenue: **₹${Number(salesRow?.total || 0).toLocaleString()}**\n📈 Avg Ticket: **₹${salesRow?.count ? (salesRow.total / salesRow.count).toFixed(0) : '0'}**\n\n**Payment Breakdown:**\n${tenderBreakdown || '  No transactions yet'}`,
                    action: 'show_report',
                    data: { type: 'sales_summary', salesRow, tenders },
                };
            }

            // ── Profit / Margin ──────────────────────────────
            if (/profit|margin|earning/i.test(lower)) {
                const [profitRow] = await dbModule.query(
                    `SELECT COALESCE(SUM((bi.price - IFNULL(p.cost_price,0)) * bi.quantity),0) as profit,
                            COALESCE(SUM(bi.price * bi.quantity),0) as revenue,
                            COALESCE(SUM(p.cost_price * bi.quantity),0) as cost
                     FROM bill_items bi JOIN bills b ON b.id=bi.bill_id LEFT JOIN products p ON p.id=bi.product_id
                     WHERE (b.status='PAID' OR b.status IS NULL OR b.status='') AND b.date LIKE ?`,
                    [`${today}%`]
                );
                const margin = profitRow?.revenue > 0 ? ((profitRow.profit / profitRow.revenue) * 100).toFixed(1) : '0';
                return {
                    success: true,
                    reply: `**💹 Profit Analysis (Today)**\n\n📈 Revenue: ₹${Number(profitRow?.revenue || 0).toLocaleString()}\n💸 Cost: ₹${Number(profitRow?.cost || 0).toLocaleString()}\n✅ **Gross Profit: ₹${Number(profitRow?.profit || 0).toLocaleString()}**\n📊 Margin: **${margin}%**`,
                    action: 'show_report',
                    data: { type: 'profit_analysis', ...profitRow, margin },
                };
            }

            // ── GST / Tax ────────────────────────────────────
            if (/gst|tax|cgst|sgst|igst/i.test(lower)) {
                const gstRows = await dbModule.query(
                    `SELECT bi.gst_rate, COALESCE(SUM(bi.taxable_value),0) as taxable, COALESCE(SUM(bi.gst_amount),0) as gst
                     FROM bill_items bi JOIN bills b ON b.id=bi.bill_id
                     WHERE (b.status='PAID' OR b.status IS NULL OR b.status='') AND b.date LIKE ?
                     GROUP BY bi.gst_rate ORDER BY bi.gst_rate ASC`,
                    [`${today}%`]
                );
                const totalGst = gstRows.reduce((s: number, r: any) => s + (r.gst || 0), 0);
                const breakdown = gstRows.map((r: any) => `  • GST @${r.gst_rate}%: Taxable ₹${Number(r.taxable).toLocaleString()} → Tax ₹${Number(r.gst).toLocaleString()}`).join('\n');
                return {
                    success: true,
                    reply: `**🏛️ GST Summary (Today)**\n\n${breakdown || 'No GST data available'}\n\n🧮 **Total Tax Collected: ₹${Number(totalGst).toLocaleString()}**`,
                    action: 'show_report',
                    data: { type: 'gst_summary', data: { netPayable: totalGst, rows: gstRows } },
                };
            }

            // ── Low Stock / Inventory Alerts ─────────────────
            if (/low.?stock|stock.?alert|reorder|inventory.?alert|critical/i.test(lower)) {
                const lowStock = await dbModule.query(
                    "SELECT name, stock, min_stock_level, sell_price FROM products WHERE stock <= min_stock_level AND min_stock_level > 0 ORDER BY stock ASC LIMIT 15"
                );
                const items = lowStock.map((p: any) => `  • **${p.name}**: ${p.stock} left (min: ${p.min_stock_level})`).join('\n');
                return {
                    success: true,
                    reply: `**⚠️ Low Stock Alert** — ${lowStock.length} items need reorder:\n\n${items || '✅ All items are well-stocked!'}`,
                    action: 'show_report',
                    data: { type: 'low_stock', items: lowStock },
                };
            }

            // ── Top Sellers / Best Products ──────────────────
            if (/top.?sell|best.?sell|popular|most.?sold|top.?product|top.?item/i.test(lower)) {
                const topSellers = await dbModule.query(
                    `SELECT p.name, COALESCE(SUM(bi.quantity),0) as qty, COALESCE(SUM(bi.price*bi.quantity),0) as revenue
                     FROM bill_items bi JOIN bills b ON b.id=bi.bill_id JOIN products p ON p.id=bi.product_id
                     WHERE (b.status='PAID' OR b.status IS NULL OR b.status='')
                     GROUP BY p.id ORDER BY qty DESC LIMIT 10`
                );
                const items = topSellers.map((p: any, i: number) => `  ${i + 1}. **${p.name}** — ${p.qty} sold (₹${Number(p.revenue).toLocaleString()})`).join('\n');
                return {
                    success: true,
                    reply: `**🏆 Top Selling Products (All Time)**\n\n${items || 'No sales data yet'}`,
                    data: topSellers,
                };
            }

            // ── Customer Aging / Receivables ─────────────────
            if (/customer.?a[ge]|receivable|due|outstanding|credit|balance/i.test(lower)) {
                const customers = await dbModule.query(
                    "SELECT name, phone, balance FROM customers WHERE balance > 0 ORDER BY balance DESC LIMIT 15"
                );
                const total = customers.reduce((s: number, c: any) => s + (c.balance || 0), 0);
                const items = customers.map((c: any) => `  • **${c.name}**: ₹${Number(c.balance).toLocaleString()}`).join('\n');
                return {
                    success: true,
                    reply: `**💳 Customer Receivables**\n\n${items || 'No outstanding balances!'}\n\n📌 **Total Outstanding: ₹${Number(total).toLocaleString()}**`,
                    action: 'show_report',
                    data: { type: 'ageing_summary', data: { total, items: customers } },
                };
            }

            // ── Expense Report ───────────────────────────────
            if (/expense|cost|spending|payout/i.test(lower)) {
                const expenses = await dbModule.query(
                    `SELECT type, COALESCE(SUM(total_amount),0) as total, COUNT(*) as cnt
                     FROM vouchers WHERE type IN ('EXPENSE','PAYMENT','PURCHASE') AND date LIKE ?
                     GROUP BY type ORDER BY total DESC`,
                    [`${today}%`]
                );
                const totalExp = expenses.reduce((s: number, e: any) => s + (e.total || 0), 0);
                const items = expenses.map((e: any) => `  • ${e.type}: ₹${Number(e.total).toLocaleString()} (${e.cnt} entries)`).join('\n');
                return {
                    success: true,
                    reply: `**💸 Expense Report (Today)**\n\n${items || 'No expenses recorded today'}\n\n🧮 **Total: ₹${Number(totalExp).toLocaleString()}**`,
                    data: { type: 'expense_report', expenses, total: totalExp },
                };
            }

            // ── Daybook / Transactions ───────────────────────
            if (/daybook|daily.?trans|ledger|journal/i.test(lower)) {
                const txns = await dbModule.query(
                    `SELECT voucher_no, type, total_amount, notes, date FROM vouchers WHERE date LIKE ? ORDER BY date DESC LIMIT 20`,
                    [`${today}%`]
                );
                const items = txns.map((t: any) => {
                    const sign = (t.type === 'RECEIPT' || t.type === 'SALES') ? '+' : '-';
                    return `  • #${t.voucher_no} ${t.type}: ${sign}₹${Number(t.total_amount).toLocaleString()}`;
                }).join('\n');
                return {
                    success: true,
                    reply: `**📒 Today's Daybook**\n\n${items || 'No transactions today'}`,
                    action: 'show_report',
                    data: { type: 'daybook', data: txns },
                };
            }

            // ── Product Search / Price Check ─────────────────
            if (/price.?of|how.?much|find.?product|search.?product|look.?up/i.test(lower)) {
                // Extract product name after keyword
                const nameMatch = lower.replace(/price.?of|how.?much.?is|find|search|look.?up/gi, '').trim();
                if (nameMatch) {
                    const products = await dbModule.query(
                        "SELECT name, sell_price, cost_price, stock, barcode FROM products WHERE LOWER(name) LIKE ? LIMIT 5",
                        [`%${nameMatch}%`]
                    );
                    if (products.length > 0) {
                        const items = products.map((p: any) => `  • **${p.name}**\n    Price: ₹${p.sell_price} | Stock: ${p.stock} | Barcode: ${p.barcode || 'N/A'}`).join('\n');
                        return { success: true, reply: `**🔍 Product Search: "${nameMatch}"**\n\n${items}`, data: products };
                    }
                    return { success: true, reply: `No products found matching "${nameMatch}". Try a different search term.` };
                }
            }

            // ── Stock / Product count ────────────────────────
            if (/how.?many.?product|product.?count|total.?product|inventory.?count|stock.?count/i.test(lower)) {
                const [res] = await dbModule.query("SELECT COUNT(*) as total, COALESCE(SUM(stock),0) as totalStock FROM products");
                return {
                    success: true,
                    reply: `**📦 Inventory Overview**\n\n🏷️ Total Products: **${res?.total || 0}**\n📊 Total Stock Units: **${Number(res?.totalStock || 0).toLocaleString()}**`,
                    data: res,
                };
            }

            // ── Staff Performance ────────────────────────────
            if (/staff|employee|user.?perf|cashier/i.test(lower)) {
                const staff = await dbModule.query(
                    `SELECT u.username, COUNT(b.id) as bills, COALESCE(SUM(b.total),0) as revenue
                     FROM users u LEFT JOIN bills b ON b.cashier_id=u.id AND (b.status='PAID' OR b.status IS NULL)
                     GROUP BY u.id ORDER BY revenue DESC LIMIT 10`
                );
                const items = staff.map((s: any, i: number) => `  ${i + 1}. **${s.username}**: ${s.bills} bills — ₹${Number(s.revenue).toLocaleString()}`).join('\n');
                return {
                    success: true,
                    reply: `**👥 Staff Performance**\n\n${items || 'No staff data'}`,
                    data: staff,
                };
            }

            // ── Health Check ─────────────────────────────────
            if (/health|check|status|system|diagnostic/i.test(lower)) {
                const [products] = await dbModule.query("SELECT COUNT(*) as cnt FROM products");
                const [customers] = await dbModule.query("SELECT COUNT(*) as cnt FROM customers");
                const [bills] = await dbModule.query("SELECT COUNT(*) as cnt FROM bills WHERE date LIKE ?", [`${today}%`]);
                const [lowStock] = await dbModule.query("SELECT COUNT(*) as cnt FROM products WHERE stock <= min_stock_level AND min_stock_level > 0");
                const score = lowStock.cnt > 10 ? 'NEEDS ATTENTION' : lowStock.cnt > 3 ? 'GOOD' : 'EXCELLENT';
                return {
                    success: true,
                    reply: `**🏥 System Health Check**\n\n📊 Health Score: **${score}**\n🏷️ Products: ${products.cnt}\n👥 Customers: ${customers.cnt}\n🧾 Today's Bills: ${bills.cnt}\n⚠️ Low Stock Items: ${lowStock.cnt}`,
                    action: 'show_health_card',
                    data: { healthScore: score, products: products.cnt, customers: customers.cnt, todayBills: bills.cnt, lowStock: lowStock.cnt },
                };
            }

            // ── Forecast ─────────────────────────────────────
            if (/forecast|predict|project|future|trend/i.test(lower)) {
                const dailySales = await dbModule.query(
                    `SELECT date(date, 'localtime') as day, COALESCE(SUM(total),0) as total
                     FROM bills WHERE (status='PAID' OR status IS NULL OR status='')
                     GROUP BY date(date, 'localtime') ORDER BY day DESC LIMIT 30`
                );
                const avg = dailySales.length > 0
                    ? dailySales.reduce((s: number, d: any) => s + d.total, 0) / dailySales.length
                    : 0;
                const trend = dailySales.length >= 7
                    ? (dailySales.slice(0, 7).reduce((s: number, d: any) => s + d.total, 0) / 7 > avg ? 'growing' : 'declining')
                    : 'insufficient data';
                return {
                    success: true,
                    reply: `**🔮 30-Day Forecast**\n\n📈 Average Daily Sales: **₹${avg.toFixed(0)}**\n📊 Trend: **${trend.toUpperCase()}**\n🗓️ Projected Monthly: **₹${(avg * 30).toFixed(0)}**\n📋 Data Points: ${dailySales.length} days`,
                    action: 'show_forecast',
                    data: { avg_daily: avg.toFixed(0), trend, forecast_data: dailySales, projected_monthly: (avg * 30).toFixed(0) },
                };
            }

            // ── Supplier Info ────────────────────────────────
            if (/supplier|vendor/i.test(lower)) {
                const suppliers = await dbModule.query(
                    "SELECT name, contact_person, phone, balance FROM suppliers ORDER BY name ASC LIMIT 10"
                );
                const items = suppliers.map((s: any) => `  • **${s.name}** — ${s.contact_person || 'N/A'} | ${s.phone || 'N/A'} | Bal: ₹${s.balance || 0}`).join('\n');
                return {
                    success: true,
                    reply: `**🚚 Suppliers**\n\n${items || 'No suppliers found'}`,
                    data: suppliers,
                };
            }

            // ── Jokes / Fun ──────────────────────────────────
            if (/joke|funny|laugh|humor/i.test(lower)) {
                const jokes = [
                    "Why did the barcode scanner go to therapy? It couldn't handle the pressure of checking out!",
                    "Why was the cash register good at math? It could always count on itself!",
                    "What did the receipt say to the customer? I'm just here to give you a breakdown!",
                    "Why don't POS systems ever get lonely? Because they always have a transaction going!",
                ];
                return {
                    success: true,
                    reply: `😄 **POS Humor:**\n\n${jokes[Math.floor(Math.random() * jokes.length)]}`,
                };
            }

            // ── Help / Default ───────────────────────────────
            return {
                success: true,
                reply: `**🤖 PantherPOS AI Assistant**\n\nI can help you with:\n\n📊 **Reports** — "Sales Report", "Show Profit", "GST Summary"\n📦 **Inventory** — "Low Stock", "Top Sellers", "Find product milk"\n💳 **Finance** — "Customer Aging", "Expense Report", "Daybook"\n🔮 **Intelligence** — "Forecast", "Health Check", "Staff Performance"\n🚚 **Data** — "Suppliers", "How many products?"\n\nJust type naturally — e.g. *"How are my sales today?"* or *"Show low stock items"*`,
            };
        } catch (e: any) {
            log(`[API][AI] Error: ${e.message}`);
            return { success: false, error: e.message };
        }
    });

    // 14. Dashboard Stats (for mobile home screen)
    server.get('/api/stats', async () => {
        try {
            const today = new Date().toISOString().split('T')[0];
            const [salesResult, productCount, customerCount, lowStock] = await Promise.all([
                dbModule.query("SELECT COUNT(*) as count, COALESCE(SUM(total),0) as total FROM bills WHERE date LIKE ?", [`${today}%`]),
                dbModule.query("SELECT COUNT(*) as count FROM products"),
                dbModule.query("SELECT COUNT(*) as count FROM customers"),
                dbModule.query("SELECT COUNT(*) as count FROM products WHERE stock <= min_stock AND min_stock > 0"),
            ]);
            return {
                success: true,
                data: {
                    todaySales: salesResult[0]?.total || 0,
                    todayBills: salesResult[0]?.count || 0,
                    totalProducts: productCount[0]?.count || 0,
                    totalCustomers: customerCount[0]?.count || 0,
                    lowStockCount: lowStock[0]?.count || 0,
                },
            };
        } catch (e: any) {
            log(`[API][Stats] Error: ${e.message}`);
            return { success: false, error: e.message };
        }
    });

    // 15. Notifications (for mobile)
    server.get('/api/notifications', async () => {
        try {
            const lowStock = await dbModule.query(
                "SELECT id, name, stock, min_stock FROM products WHERE stock <= min_stock AND min_stock > 0 ORDER BY stock ASC LIMIT 20"
            );
            const notifications = lowStock.map((p: any) => ({
                id: `low-stock-${p.id}`,
                type: 'warning',
                title: `Low Stock: ${p.name}`,
                message: `Only ${p.stock} units left (min: ${p.min_stock})`,
                timestamp: Date.now(),
            }));
            return { success: true, data: notifications };
        } catch (e: any) {
            return { success: false, error: e.message };
        }
    });

    // Start Listening
    try {
        const port = 3000;
        await server.listen({ port, host: '0.0.0.0' }); // Listen on all interfaces
        log(`API Server listening on http://0.0.0.0:${port}`);

        // Log IP addresses for user convenience
        const networks = os.networkInterfaces();
        for (const name of Object.keys(networks)) {
            for (const net of networks[name] || []) {
                if (net.family === 'IPv4' && !net.internal) {
                    log(`Network Interface: ${name} -> ${net.address}`);
                }
            }
        }
    } catch (err: any) {
        log(`Server startup error: ${err.message}`);
        process.exit(1);
    }
};
