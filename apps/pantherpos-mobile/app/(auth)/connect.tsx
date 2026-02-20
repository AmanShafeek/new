import { useEffect, useMemo, useState } from 'react';
import {
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    Text,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { TextField } from '../../src/ui/TextField';
import { Button } from '../../src/ui/Button';
import { pcStatusDirect } from '../../src/api/pcClient';
import { setServerIp } from '../../src/storage/serverConfig';

export default function ConnectScreen() {
    const router = useRouter();
    const [ip, setIp] = useState('');
    const [checking, setChecking] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [statusText, setStatusText] = useState<string | null>(null);

    const normalized = useMemo(() => ip.trim(), [ip]);

    useEffect(() => {
        setError(null);
        setStatusText(null);
    }, [normalized]);

    const onConnect = async () => {
        const candidate = normalized;
        if (!candidate) return;
        setChecking(true);
        setError(null);
        setStatusText('Checking PC server…');
        try {
            const s = await pcStatusDirect(candidate);
            setStatusText(`Connected to ${s.hostname} (v${s.version})`);
            await setServerIp(candidate);
            router.replace('/(auth)/login');
        } catch (e: any) {
            setError(e?.message || String(e));
            setStatusText(null);
        } finally {
            setChecking(false);
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={{ flex: 1 }}
            >
                <ScrollView
                    contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* Logo */}
                    <View style={{ alignItems: 'center', marginBottom: 48 }}>
                        <View
                            style={{
                                width: 96,
                                height: 96,
                                borderRadius: 32,
                                backgroundColor: '#10b981',
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginBottom: 24,
                            }}
                        >
                            <Ionicons name="flash" size={48} color="white" />
                        </View>
                        <Text style={{ fontSize: 36, fontWeight: '900', color: '#0f172a' }}>
                            PANTHER<Text style={{ color: '#10b981', fontWeight: '300' }}>POS</Text>
                        </Text>
                        <Text style={{ fontSize: 12, fontWeight: '900', color: '#10b981', letterSpacing: 4, marginTop: 8 }}>
                            MOBILE POS V2
                        </Text>
                    </View>

                    {/* Connection Card */}
                    <View style={{ backgroundColor: '#f8fafc', borderRadius: 32, padding: 32, borderWidth: 1, borderColor: '#e2e8f0' }}>
                        <Text style={{ fontSize: 24, fontWeight: '900', color: '#0f172a', marginBottom: 8 }}>
                            Connect to Server
                        </Text>
                        <Text style={{ color: '#64748b', fontWeight: '700', fontSize: 14, marginBottom: 24 }}>
                            Enter your PantherPOS server IP address
                        </Text>

                        <TextField
                            label="Server IP Address"
                            placeholder="192.168.1.100"
                            value={ip}
                            onChangeText={setIp}
                            keyboardType="numeric"
                            autoCapitalize="none"
                            autoCorrect={false}
                            editable={!checking}
                        />

                        {statusText && (
                            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(16,185,129,0.1)', padding: 16, borderRadius: 16, marginTop: 16 }}>
                                <Ionicons name="checkmark-circle" size={20} color="#10b981" />
                                <Text style={{ color: '#10b981', fontWeight: '700', marginLeft: 12, flex: 1 }}>
                                    {statusText}
                                </Text>
                            </View>
                        )}

                        {error && (
                            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fef2f2', padding: 16, borderRadius: 16, marginTop: 16 }}>
                                <Ionicons name="alert-circle" size={20} color="#ef4444" />
                                <Text style={{ color: '#ef4444', fontWeight: '700', marginLeft: 12, flex: 1 }}>
                                    {error}
                                </Text>
                            </View>
                        )}

                        <View style={{ marginTop: 24 }}>
                            <Button
                                label={checking ? 'Connecting...' : 'Connect'}
                                onPress={onConnect}
                                disabled={!normalized || checking}
                                loading={checking}
                                variant="primary"
                                size="large"
                            />
                        </View>
                    </View>

                    {/* Footer */}
                    <Text style={{ textAlign: 'center', color: '#94a3b8', fontSize: 12, fontWeight: '700', marginTop: 32 }}>
                        Make sure your device is on the same network as the server
                    </Text>
                </ScrollView>
            </KeyboardAvoidingView>
        </View>
    );
}
