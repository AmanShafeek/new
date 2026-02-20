import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Screen } from '../ui/Screen';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { TextField } from '../ui/TextField';
import { darkColors as colors, radii } from '../theme/colors';
import { pcTallyProxy } from '../api/pcClient';
import { TallyXMLBuilder } from '../services/tally/TallyXMLBuilder';
import { TallyResponseParser } from '../services/tally/TallyResponseParser';

type TallyConfig = {
    tallyUrl: string;
    targetCompany: string;
    autoSync: boolean;
};

const DEFAULT_CONFIG: TallyConfig = {
    tallyUrl: 'http://localhost:9000',
    targetCompany: '',
    autoSync: false,
};

export function TallySyncScreen() {
    const [config, setConfig] = useState<TallyConfig>(DEFAULT_CONFIG);
    const [status, setStatus] = useState<'DISCONNECTED' | 'CONNECTED' | 'SYNCING'>('DISCONNECTED');
    const [logs, setLogs] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        loadConfig();
    }, []);

    const loadConfig = async () => {
        try {
            const stored = await AsyncStorage.getItem('pos_tally_config');
            if (stored) {
                setConfig(JSON.parse(stored));
            }
            checkConnection(JSON.parse(stored || JSON.stringify(DEFAULT_CONFIG)));
        } catch { }
    };

    const saveConfig = async () => {
        try {
            await AsyncStorage.setItem('pos_tally_config', JSON.stringify(config));
            Alert.alert('Saved', 'Configuration saved successfully');
            checkConnection(config);
        } catch (e) {
            Alert.alert('Error', 'Failed to save config');
        }
    };

    const addLog = (msg: string) => {
        setLogs((prev) => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev].slice(0, 50));
    };

    const checkConnection = async (cfg: TallyConfig) => {
        setStatus('SYNCING');
        addLog(`Checking connection to ${cfg.tallyUrl}...`);
        try {
            // Simple export request to check connection
            const xml = `
        <ENVELOPE>
            <HEADER>
                <TALLYREQUEST>Export Data</TALLYREQUEST>
            </HEADER>
            <BODY>
                <EXPORTDATA>
                    <REQUESTDESC>
                        <REPORTNAME>List of Companies</REPORTNAME>
                    </REQUESTDESC>
                </EXPORTDATA>
            </BODY>
        </ENVELOPE>
    `;
            const res = await pcTallyProxy(xml, cfg.tallyUrl);
            if (res.success && (res.status === 200 || res.status === 201)) { // Axios status
                // Check if data looks like Tally XML
                if (res.data && typeof res.data === 'string' && res.data.includes('<ENVELOPE>')) {
                    setStatus('CONNECTED');
                    addLog('Connected to Tally!');
                } else {
                    setStatus('DISCONNECTED');
                    addLog('Connected to Proxy, but Tally response invalid.');
                }
            } else {
                setStatus('DISCONNECTED');
                addLog(`Connection Failed: ${res.error || 'Unknown Error'}`);
            }
        } catch (e: any) {
            setStatus('DISCONNECTED');
            addLog(`Error: ${e.message}`);
        }
    };

    const syncMasters = async () => {
        if (status !== 'CONNECTED') {
            Alert.alert('Not Connected', 'Please connect to Tally first');
            return;
        }
        setLoading(true);
        addLog('Syncing Masters...');
        try {
            const xml = `
            <ENVELOPE>
                <HEADER>
                    <TALLYREQUEST>Export Data</TALLYREQUEST>
                </HEADER>
                <BODY>
                    <EXPORTDATA>
                        <REQUESTDESC>
                            <REPORTNAME>List of Accounts</REPORTNAME>
                            <STATICVARIABLES>
                                <SVCURRENTCOMPANY>${config.targetCompany || ''}</SVCURRENTCOMPANY>
                                <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
                            </STATICVARIABLES>
                        </REQUESTDESC>
                    </EXPORTDATA>
                </BODY>
            </ENVELOPE>
        `;
            const res = await pcTallyProxy(xml, config.tallyUrl);
            if (res.success && res.data) {
                const ledgers = TallyResponseParser.parseLedgerList(res.data);
                addLog(`Fetched ${ledgers.length} ledgers from Tally.`);
                // In a real app, we would save these to local DB
            } else {
                addLog(`Sync Failed: ${res.error}`);
            }
        } catch (e: any) {
            addLog(`Sync Error: ${e.message}`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Screen>
            <ScrollView contentContainerStyle={styles.container}>
                <Text style={styles.title}>Tally Sync</Text>
                <Text style={[styles.status, status === 'CONNECTED' ? styles.statusOk : styles.statusErr]}>
                    {status}
                </Text>

                <Card style={styles.card}>
                    <Text style={styles.cardTitle}>Configuration</Text>
                    <Text style={styles.label}>Tally URL (Desktop)</Text>
                    <TextField
                        value={config.tallyUrl}
                        onChangeText={(t: string) => setConfig({ ...config, tallyUrl: t })}
                        placeholder="http://localhost:9000"
                        autoCapitalize="none"
                    />
                    <Text style={styles.label}>Target Company</Text>
                    <TextField
                        value={config.targetCompany}
                        onChangeText={(t: string) => setConfig({ ...config, targetCompany: t })}
                        placeholder="e.g. My Company"
                    />
                    <View style={{ height: 12 }} />
                    <Button onPress={saveConfig}>Save & Connect</Button>
                </Card>

                <Card style={styles.card}>
                    <Text style={styles.cardTitle}>Actions</Text>
                    <View style={{ gap: 10 }}>
                        <Button variant="secondary" onPress={() => checkConnection(config)} disabled={loading}>
                            Check Connection
                        </Button>
                        <Button variant="secondary" onPress={syncMasters} disabled={loading || status !== 'CONNECTED'}>
                            Sync Masters (Ledgers)
                        </Button>
                    </View>
                </Card>

                <Card style={styles.card}>
                    <Text style={styles.cardTitle}>Logs</Text>
                    {logs.map((L, i) => (
                        <Text key={i} style={styles.logLine}>{L}</Text>
                    ))}
                    {logs.length === 0 && <Text style={styles.meta}>No logs yet.</Text>}
                </Card>

            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    container: { padding: 20 },
    title: { color: colors.text, fontSize: 22, fontWeight: '700', marginBottom: 4 },
    status: { fontSize: 13, fontWeight: '700', marginBottom: 20, letterSpacing: 1 },
    statusOk: { color: colors.primary },
    statusErr: { color: colors.danger },
    card: { padding: 16, marginBottom: 16 },
    cardTitle: { color: colors.text, fontWeight: '700', marginBottom: 12, fontSize: 16 },
    label: { color: colors.textSecondary, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginTop: 8, marginBottom: 4 },
    logLine: { color: colors.textSecondary, fontSize: 11, fontFamily: 'monospace', marginBottom: 2 },
    meta: { color: colors.textSecondary, fontSize: 12, fontStyle: 'italic' },
});
