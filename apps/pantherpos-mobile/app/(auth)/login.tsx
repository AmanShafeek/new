import { useEffect, useState } from 'react';
import {
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    Text,
    View,
    Pressable,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Screen } from '../../src/ui/Screen';
import { Card } from '../../src/ui/Card';
import { TextField } from '../../src/ui/TextField';
import { Button } from '../../src/ui/Button';
import { pcDbQuery, pcStatus } from '../../src/api/pcClient';

type UserRow = { id: number; name: string; role: string; pin: string };

export default function LoginScreen() {
    const router = useRouter();
    const [pin, setPin] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [pcName, setPcName] = useState<string | null>(null);

    useEffect(() => {
        pcStatus()
            .then((s) => setPcName(s.hostname))
            .catch(() => setPcName(null));
    }, []);

    const onLogin = async () => {
        const p = pin.trim();
        if (!p) return;
        setBusy(true);
        setError(null);
        try {
            const users = await pcDbQuery<UserRow[]>(
                'SELECT id, name, role, pin FROM users WHERE pin = ? LIMIT 1',
                [p],
            );
            if (!users || users.length === 0) {
                throw new Error('Invalid PIN');
            }
            router.replace('/(app)/(tabs)');
        } catch (e: any) {
            setError(e?.message || String(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Screen className="flex-1 bg-[#0a0c12]">
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                className="flex-1"
            >
                <ScrollView
                    contentContainerClassName="flex-1 justify-center p-6"
                    keyboardShouldPersistTaps="handled"
                >
                    {/* Logo */}
                    <View className="items-center mb-12">
                        <LinearGradient
                            colors={['#10b981', '#059669']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            className="w-24 h-24 rounded-[32px] items-center justify-center shadow-2xl shadow-primary/50 mb-6"
                        >
                            <Ionicons name="flash" size={48} color="white" />
                        </LinearGradient>
                        <Text className="text-4xl font-black text-white tracking-tighter">
                            PANTHER<Text className="text-primary font-light">POS</Text>
                        </Text>
                        {pcName && (
                            <Text className="text-primary text-sm font-bold mt-2">
                                Connected to {pcName}
                            </Text>
                        )}
                    </View>

                    {/* Login Card */}
                    <Card variant="default" className="p-8 rounded-[32px] bg-[#13151d] border-slate-800">
                        <View className="mb-6">
                            <Text className="text-2xl font-black text-white mb-2">
                                Enter PIN
                            </Text>
                            <Text className="text-slate-400 font-bold text-sm">
                                Enter your 4-digit PIN to continue
                            </Text>
                        </View>

                        <TextField
                            label="PIN"
                            placeholder="••••"
                            value={pin}
                            onChangeText={setPin}
                            keyboardType="number-pad"
                            secureTextEntry
                            maxLength={4}
                            editable={!busy}
                            className="mb-6"
                        />

                        {error && (
                            <View className="flex-row items-center bg-red-500/10 p-4 rounded-2xl mb-4 border border-red-500/20">
                                <Ionicons name="alert-circle" size={20} color="#ef4444" />
                                <Text className="text-red-400 font-bold ml-3 flex-1">
                                    {error}
                                </Text>
                            </View>
                        )}

                        <Button
                            label={busy ? 'Logging in...' : 'Login'}
                            onPress={onLogin}
                            disabled={pin.length !== 4 || busy}
                            loading={busy}
                            variant="primary"
                            size="large"
                        />
                    </Card>

                    {/* Back Button */}
                    <Pressable
                        onPress={() => router.back()}
                        className="mt-6 flex-row items-center justify-center"
                    >
                        <Ionicons name="arrow-back" size={16} color="#94a3b8" />
                        <Text className="text-slate-400 font-bold ml-2">
                            Change Server
                        </Text>
                    </Pressable>
                </ScrollView>
            </KeyboardAvoidingView>
        </Screen>
    );
}
