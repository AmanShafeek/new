import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    Alert,
    ActivityIndicator,
    TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Screen } from '../ui/Screen';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { SectionHeader } from '../ui/SectionHeader';
import { pcStatusDirect, pcDbQuery, pcHeartbeatDirect } from '../api/pcClient';
import { getServerIp, setServerIp, getServerPort, setServerPort, getApiKey, setApiKey } from '../storage/serverConfig';
import { useThemeMode } from '../theme/ThemeProvider';
import { useData } from '../store/DataContext';

export function MobileConnectScreen() {
    const { colors } = useThemeMode();
    const { refreshAllData } = useData();
    const [permission, requestPermission] = useCameraPermissions();
    const [scanning, setScanning] = useState(false);
    const [checking, setChecking] = useState(false);
    const [status, setStatus] = useState<string | null>(null);
    const [connected, setConnected] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [manualIp, setManualIp] = useState('');
    const [diagLog, setDiagLog] = useState<string[]>([]);
    const [showDiag, setShowDiag] = useState(false);
    const [savedIp, setLocalSavedIp] = useState<string | null>(null);

    useEffect(() => {
        checkCurrentConnection();
    }, []);

    const runDiagnostics = async () => {
        setShowDiag(true);
        setDiagLog(['🚀 Starting Diagnostics...']);
        const addLog = (m: string) => setDiagLog(prev => [...prev, m]);

        try {
            const ip = manualIp.trim() || savedIp || 'Not Set';
            addLog(`📡 Target IP: ${ip}`);

            if (ip === 'Not Set') {
                addLog('❌ No IP configured. Please enter one above or scan QR.');
                return;
            }

            addLog('🛠️ Step 1: Testing Hub Connection...');
            try {
                const s = await pcStatusDirect(ip, '3000');
                addLog(`✅ SUCCESS: Connected to ${s.hostname}`);
                addLog(`ℹ️ Hub Version: ${s.version}`);
            } catch (e: any) {
                addLog(`❌ Status Check Failed: ${e.message}`);
                addLog('🛠️ Retrying with lightweight Heartbeat...');
                const alive = await pcHeartbeatDirect(ip, '3000');
                if (alive) {
                    addLog('✅ SUCCESS: Heartbeat detected! (CORS or HTTP issues may exist)');
                } else {
                    addLog('❌ FAILED: Hub is completely unreachable.');
                    addLog('🤔 Common issues: Firewall, wrong IP, or PC app closed.');
                }
            }

            addLog('🛠️ Step 2: Browser Verification...');
            addLog(`📝 TRY THIS on PC: visit http://localhost:3000/api/status`);
            addLog(`📝 THEN on Phone: visit http://${ip}:3000/api/status`);

        } catch (e: any) {
            addLog(`⚠️ Error: ${e.message}`);
        }
    };

    const checkCurrentConnection = async () => {
        const ip = await getServerIp();
        const port = await getServerPort();
        const apiKey = await getApiKey();
        setLocalSavedIp(ip);
        if (ip) {
            setChecking(true);
            try {
                const s = await pcStatusDirect(ip, port, apiKey || undefined);
                setStatus(`Connected to ${s.hostname} (v${s.version})`);
                setConnected(true);
            } catch (e: any) {
                const msg = e?.message || String(e);
                if (msg.includes('Connection failed') || msg.includes('Network request failed')) {
                    setStatus('Server unreachable (Check Wi-Fi/IP Address)');
                } else {
                    setStatus(msg);
                }
                setConnected(false);
            } finally {
                setChecking(false);
            }
        }
    };

    const handleManualConnect = async () => {
        if (!manualIp.trim()) {
            Alert.alert('Error', 'Please enter a valid IP address.');
            return;
        }
        setChecking(true);
        setStatus('Testing manual connection...');
        try {
            const s = await pcStatusDirect(manualIp.trim(), '3000');
            await setServerIp(manualIp.trim());
            await setServerPort('3000');
            setLocalSavedIp(manualIp.trim());
            setStatus(`Successfully connected to ${s.hostname}!`);
            setConnected(true);
            Alert.alert('Connected', `Manually paired with ${s.hostname} successfully.`);
        } catch (e: any) {
            Alert.alert('Connection Failed', e.message);
        } finally {
            setChecking(false);
        }
    };

    const handleSync = async () => {
        setSyncing(true);
        try {
            await refreshAllData();
            Alert.alert('Sync Complete', 'Your products and sales history have been downloaded.');
        } catch (e: any) {
            Alert.alert('Sync Failed', e.message);
        } finally {
            setSyncing(false);
        }
    };

    const handleBarCodeScanned = async ({ data }: { data: string }) => {
        setScanning(false);
        let scannedIp = data.trim();
        let scannedPort = '3000';
        let scannedApiKey = '';

        try {
            const parsed = JSON.parse(scannedIp);
            if (parsed.ip) scannedIp = parsed.ip;
            if (parsed.port) scannedPort = parsed.port.toString();
            if (parsed.apiKey) scannedApiKey = parsed.apiKey;
        } catch { }

        if (scannedIp.includes('://') || scannedIp.includes(':')) {
            try {
                const withProto = scannedIp.includes('://') ? scannedIp : `http://${scannedIp}`;
                const url = new URL(withProto);
                scannedIp = url.hostname;
                if (url.port) scannedPort = url.port;
            } catch {
                const parts = scannedIp.split(':');
                scannedIp = parts[0];
                if (parts[1]) scannedPort = parts[1];
            }
        }

        setChecking(true);
        setStatus('Testing connection...');
        try {
            const s = await pcStatusDirect(scannedIp, scannedPort, scannedApiKey || undefined);
            await setServerIp(scannedIp);
            await setServerPort(scannedPort);
            if (scannedApiKey) await setApiKey(scannedApiKey);

            setLocalSavedIp(scannedIp);
            setStatus(`Successfully connected to ${s.hostname}!`);
            setConnected(true);
            Alert.alert('Connected', `Paired with ${s.hostname} successfully.`);
        } catch (e: any) {
            setConnected(false);
            let msg = e?.message || String(e);
            setStatus(`Connection failed: ${msg}`);
            Alert.alert('Connection Failed', msg);
        } finally {
            setChecking(false);
        }
    };

    if (scanning) {
        return (
            <View className="flex-1 bg-black">
                <CameraView
                    style={{ flex: 1 }}
                    onBarcodeScanned={handleBarCodeScanned}
                    barcodeScannerSettings={{
                        barcodeTypes: ['qr'],
                    }}
                >
                    <View className="flex-1 items-center justify-center">
                        <View className="w-64 h-64 border-2 border-primary rounded-3xl" />
                        <Text className="text-white font-bold mt-8 text-center px-10">
                            Point your camera at the QR code on your Desktop screen
                        </Text>
                        <TouchableOpacity
                            onPress={() => setScanning(false)}
                            className="absolute bottom-20 bg-white/20 px-8 py-3 rounded-full border border-white/30"
                        >
                            <Text className="text-white font-bold">CANCEL</Text>
                        </TouchableOpacity>
                    </View>
                </CameraView>
            </View>
        );
    }

    return (
        <Screen className="bg-bg">
            <SectionHeader
                title="Mobile Connect"
                subtitle="Desktop Pairing & Sync"
            />

            <ScrollView contentContainerClassName="px-5 pt-2 pb-32" showsVerticalScrollIndicator={false}>
                {/* 0. CURRENT STATUS */}
                <Card className="mb-6 border-l-4 border-l-primary">
                    <View className="flex-row items-center justify-between mb-2">
                        <Text className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Active Connection</Text>
                        <View className={`px-2 py-0.5 rounded-full ${connected ? 'bg-primary/10' : 'bg-danger/10'}`}>
                            <Text className={`text-[10px] font-bold ${connected ? 'text-primary' : 'text-danger'}`}>
                                {connected ? 'ACTIVE' : 'OFFLINE'}
                            </Text>
                        </View>
                    </View>

                    <View className="flex-row items-center gap-3">
                        <View className={`w-10 h-10 rounded-full items-center justify-center ${connected ? 'bg-primary/10' : 'bg-slate-100'}`}>
                            <Ionicons name={connected ? "cloud-done" : "cloud-offline"} size={20} color={connected ? "#10b981" : "#94a3b8"} />
                        </View>
                        <View className="flex-1">
                            {checking ? (
                                <ActivityIndicator size="small" color="#10b981" />
                            ) : (
                                <View>
                                    <Text className="text-[14px] font-bold text-slate-800">
                                        {status || 'Not connected'}
                                    </Text>
                                    {savedIp && (
                                        <Text className="text-[10px] font-bold text-slate-400 mt-0.5">
                                            Registered Hub: {savedIp}
                                        </Text>
                                    )}
                                </View>
                            )}
                        </View>
                    </View>
                </Card>

                {/* 1. PREREQUISITES */}
                <View className="mb-6">
                    <View className="flex-row items-center gap-3 mb-3">
                        <View className="w-8 h-8 rounded-full bg-slate-900 items-center justify-center">
                            <Text className="text-white font-black text-[14px]">1</Text>
                        </View>
                        <Text className="text-[16px] font-extrabold text-slate-900 tracking-tight">Prerequisites</Text>
                    </View>
                    <Card className="p-4 bg-emerald-50/50 border-emerald-100">
                        <View className="gap-2">
                            <View className="flex-row items-center gap-2">
                                <Ionicons name="wifi" size={14} color="#059669" />
                                <Text className="text-[13px] text-emerald-800 font-medium">Both devices on SAME Wi-Fi.</Text>
                            </View>
                            <View className="flex-row items-center gap-2">
                                <Ionicons name="desktop" size={14} color="#059669" />
                                <Text className="text-[13px] text-emerald-800 font-medium">PantherPOS Desktop is OPEN.</Text>
                            </View>
                            <View className="flex-row items-center gap-2">
                                <Ionicons name="shield-checkmark" size={14} color="#059669" />
                                <Text className="text-[13px] text-emerald-800 font-medium">Firewall allows port 3000.</Text>
                            </View>
                        </View>
                    </Card>
                </View>

                {/* 2. PAIRING */}
                <View className="mb-6">
                    <View className="flex-row items-center gap-3 mb-3">
                        <View className="w-8 h-8 rounded-full bg-slate-900 items-center justify-center">
                            <Text className="text-white font-black text-[14px]">2</Text>
                        </View>
                        <Text className="text-[16px] font-extrabold text-slate-900 tracking-tight">Pair with Desktop</Text>
                    </View>
                    <Card className="p-4">
                        <Text className="text-[13px] text-slate-600 leading-5 mb-4">
                            Tap below and scan the QR code on your PC (Settings → Mobile Connect).
                        </Text>
                        <Button
                            onPress={async () => {
                                const { status } = await requestPermission();
                                if (status === 'granted') {
                                    setScanning(true);
                                } else {
                                    Alert.alert('Permission Denied', 'Camera access is required.');
                                }
                            }}
                            className="h-14"
                        >
                            <View className="flex-row items-center gap-2">
                                <Ionicons name="qr-code" size={20} color="white" />
                                <Text className="text-white font-black text-[15px]">SCAN QR CODE</Text>
                            </View>
                        </Button>

                        <View className="mt-6 pt-6 border-t border-slate-100">
                            <Text className="text-[12px] font-bold text-slate-400 uppercase tracking-widest mb-3">Or Enter IP Manually</Text>
                            <View className="flex-row gap-2">
                                <View className="flex-1 h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 justify-center">
                                    <TextInput
                                        placeholder="e.g. 192.168.1.5"
                                        value={manualIp}
                                        onChangeText={setManualIp}
                                        keyboardType="numeric"
                                        className="text-[14px] font-bold text-slate-800"
                                    />
                                </View>
                                <TouchableOpacity
                                    onPress={handleManualConnect}
                                    disabled={checking}
                                    className="h-12 w-12 bg-primary rounded-xl items-center justify-center shadow-sm"
                                >
                                    <Ionicons name="arrow-forward" size={24} color="white" />
                                </TouchableOpacity>
                            </View>
                        </View>
                    </Card>
                </View>

                {/* 3. SYNC */}
                <View className="mb-6">
                    <View className="flex-row items-center gap-3 mb-3">
                        <View className="w-8 h-8 rounded-full bg-slate-900 items-center justify-center">
                            <Text className="text-white font-black text-[14px]">3</Text>
                        </View>
                        <Text className="text-[16px] font-extrabold text-slate-900 tracking-tight">Data Synchronization</Text>
                    </View>
                    <Card className="p-4">
                        <Text className="text-[13px] text-slate-600 leading-5 mb-4">
                            Once connected, download your products and settings from the PC.
                        </Text>
                        <Button
                            onPress={handleSync}
                            disabled={!connected || syncing}
                            variant={connected ? "primary" : "secondary"}
                            className="h-12"
                        >
                            <View className="flex-row items-center gap-2">
                                <ActivityIndicator animating={syncing} size="small" color="white" />
                                <Text className="text-white font-bold">{syncing ? 'TRANSFERRING...' : 'START SYNC NOW'}</Text>
                            </View>
                        </Button>
                    </Card>
                </View>

                {/* Troubleshooting */}
                <View className="mt-4 p-6 bg-slate-900 rounded-[32px] border border-slate-800">
                    <Text className="text-[14px] font-black text-white mb-4 tracking-wide">🔍 Advanced Troubleshooting</Text>
                    <View className="gap-4">
                        <View className="flex-row gap-3">
                            <View className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2" />
                            <Text className="text-[12px] text-slate-400 leading-5 flex-1">
                                <Text className="font-bold text-white">Find your IP:</Text> Open CMD, type <Text className="text-emerald-400 font-mono">ipconfig</Text> and look for "IPv4 Address".
                            </Text>
                        </View>
                        <View className="flex-row gap-3">
                            <View className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2" />
                            <Text className="text-[12px] text-slate-400 leading-5 flex-1">
                                <Text className="font-bold text-white">Check Server:</Text> PC visit <Text className="text-emerald-400 font-mono">http://localhost:3000/api/status</Text>.
                            </Text>
                        </View>
                        <View className="flex-row gap-3">
                            <View className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2" />
                            <Text className="text-[12px] text-slate-400 leading-5 flex-1">
                                <Text className="font-bold text-white">Firewall:</Text> Set PC Wi-Fi to 'Private' and allow port 3000 Inbound.
                            </Text>
                        </View>
                    </View>

                    <Button
                        title="Run Network Diagnostics"
                        variant="outline"
                        onPress={runDiagnostics}
                        className="mt-6 border-slate-700 h-10"
                    />

                    {showDiag && (
                        <View className="mt-4 bg-black/40 p-4 rounded-2xl border border-white/10">
                            {diagLog.map((log, i) => (
                                <Text key={i} className="text-[10px] font-mono text-slate-400 mb-1 leading-4">
                                    {log}
                                </Text>
                            ))}
                        </View>
                    )}
                </View>
            </ScrollView>
        </Screen>
    );
}
