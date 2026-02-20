import { useEffect, useState, useRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
  Animated,
  Pressable,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '../ui/Screen';
import { Card } from '../ui/Card';
import { TextField } from '../ui/TextField';
import { Button } from '../ui/Button';
import { Toast } from '../ui/Toast';
import { pcDbQuery, pcStatus } from '../api/pcClient';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;
type UserRow = { id: number; name: string; role: string; pin: string };

const { width } = Dimensions.get('window');

export function LoginScreen({ navigation }: Props) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pcName, setPcName] = useState<string | null>(null);

  // Animation Values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;

  useEffect(() => {
    // Check Status
    pcStatus()
      .then((s) => setPcName(s.hostname))
      .catch(() => setPcName(null));

    // Entry Animation
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();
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
        throw new Error('Invalid PIN Code');
      }
      navigation.replace('AppDrawer', { screen: 'Home' });
    } catch (e: any) {
      setError(e?.message || 'Authentication Failed');
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen className="flex-1 bg-slate-900">
      {/* Immersive Background */}
      <LinearGradient
        colors={['#0f172a', '#1e293b', '#020617']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Decorative Gradient Orbs */}
      <View style={styles.orb1} />
      <View style={styles.orb2} />

      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingBottom: 40, paddingHorizontal: 24 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>

            {/* Logo Section */}
            <View className="items-center mb-10">
              <LinearGradient
                colors={['rgba(16, 185, 129, 0.2)', 'rgba(16, 185, 129, 0.05)']}
                className="w-28 h-28 rounded-[36px] items-center justify-center mb-6 border border-emerald-500/30"
              >
                <Ionicons name="flash" size={56} color="#10b981" style={{ textShadowColor: 'rgba(16, 185, 129, 0.5)', textShadowRadius: 20 }} />
              </LinearGradient>

              <Text className="text-[42px] font-black text-white tracking-tighter text-center">
                PANTHER<Text className="text-emerald-500 font-light">POS</Text>
              </Text>
              <Text className="text-emerald-500/60 font-bold tracking-[6px] text-[10px] mt-1 uppercase">
                Enterprise Terminal
              </Text>

              {/* Status Pill */}
              <View className={`flex-row items-center px-4 py-2 rounded-full mt-6 border ${pcName ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-rose-500/10 border-rose-500/20'}`}>
                <View className={`w-2 h-2 rounded-full mr-2 ${pcName ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.8)]' : 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.8)]'}`} />
                <Text className={`${pcName ? 'text-emerald-500' : 'text-rose-500'} text-[11px] font-bold uppercase tracking-widest`}>
                  {pcName ? `ONLINE: ${pcName}` : 'OFFLINE MODE'}
                </Text>
              </View>
            </View>

            {/* Login Card */}
            <Card variant="glass" className="p-8 border-white/5 bg-white/5 backdrop-blur-xl">
              <Text className="text-2xl font-bold text-white mb-2 text-center">Welcome Back</Text>
              <Text className="text-slate-400 text-[14px] mb-8 text-center font-medium">
                Enter your access PIN to continue
              </Text>

              <TextField
                value={pin}
                onChangeText={setPin}
                placeholder="••••"
                secureTextEntry
                keyboardType="number-pad"
                maxLength={4}
                onSubmitEditing={onLogin}
                inputClassName="text-center text-4xl tracking-[16px] h-20 bg-black/30 border-white/10 text-white font-bold rounded-2xl focus:border-emerald-500/50"
                placeholderTextColor="rgba(255,255,255,0.1)"
              />

              <Button
                onPress={onLogin}
                disabled={pin.length < 4 || busy}
                loading={busy}
                className="mt-8 h-16 w-full shadow-emerald-500/20"
                title="UNLOCK TERMINAL"
                variant="primary"
                textClassName="text-lg tracking-widest font-black"
                icon={<Ionicons name="lock-open" size={20} color="white" />}
              />

              <Toast
                visible={!!error}
                message={error}
                type="error"
                onDismiss={() => setError(null)}
                position="top"
              />
            </Card>

            {/* Footer Actions */}
            <View className="items-center mt-12 gap-6">
              <Pressable
                onPress={() => navigation.replace('Connect')}
                className="px-6 py-3 rounded-full bg-white/5 border border-white/5 active:bg-white/10"
              >
                <Text className="text-slate-400 text-[12px] font-bold tracking-wide">CONFIGURE CONNECTION</Text>
              </Pressable>

              <Text className="text-slate-700 text-[10px] font-black uppercase tracking-[2px]">
                Secured by PantherPOS v2.0
              </Text>
            </View>

          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  orb1: {
    position: 'absolute',
    width: width * 0.8,
    height: width * 0.8,
    borderRadius: width * 0.4,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    top: -100,
    left: -100,
  },
  orb2: {
    position: 'absolute',
    width: width * 0.6,
    height: width * 0.6,
    borderRadius: width * 0.3,
    backgroundColor: 'rgba(139, 92, 246, 0.05)', // Violet hint
    bottom: -50,
    right: -50,
  }
});

