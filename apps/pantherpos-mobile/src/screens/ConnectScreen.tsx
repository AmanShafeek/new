import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
  Alert,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import { Screen } from '../ui/Screen';
import { Card } from '../ui/Card';
import { TextField } from '../ui/TextField';
import { Button } from '../ui/Button';
import { pcStatusDirect } from '../api/pcClient';
import { setServerIp } from '../storage/serverConfig';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Connect'>;

export function ConnectScreen({ navigation }: Props) {
  const [ip, setIp] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  const normalized = useMemo(() => ip.trim(), [ip]);

  useEffect(() => {
    setError(null);
    setStatusText(null);
  }, [normalized]);

  const onConnect = async (targetIp?: string) => {
    const candidate = targetIp || normalized;
    if (!candidate) return;
    setChecking(true);
    setError(null);
    setStatusText('Checking PC server…');
    try {
      const s = await pcStatusDirect(candidate);
      setStatusText(`Connected to ${s.hostname} (v${s.version})`);
      await setServerIp(candidate);
      navigation.replace('Login');
    } catch (e: any) {
      let msg = e?.message || String(e);
      if (msg.includes('Network request failed')) {
        msg = 'Connection failed. Ensure your PC is on the same Wi-Fi and port 3000 is open in Firewall.';
      }
      setError(msg);
      setStatusText(null);
    } finally {
      setChecking(false);
    }
  };

  const handleBarCodeScanned = async ({ data }: { data: string }) => {
    setScanning(false);
    let scannedIp = data.trim();

    // Support JSON format if scanned from a modern Desktop Hub
    try {
      const parsed = JSON.parse(scannedIp);
      if (parsed.ip) scannedIp = parsed.ip;
    } catch { }

    // Support URL parsing (e.g. http://192.168.1.10:3000 or pantherpos://...)
    if (scannedIp.includes('://') || scannedIp.includes(':')) {
      try {
        // If it's just 192.168.1.10:3000, new URL() might fail without protocol
        const withProto = scannedIp.includes('://') ? scannedIp : `http://${scannedIp}`;
        const url = new URL(withProto);
        scannedIp = url.hostname;
      } catch {
        // Fallback: strip port manually if URL fails
        scannedIp = scannedIp.split(':')[0];
      }
    }

    // Support key-value parsing (e.g. ip=192.168.1.10)
    if (scannedIp.includes('ip=')) {
      const match = scannedIp.match(/ip=([0-9\.]+)/);
      if (match) scannedIp = match[1];
    }

    setIp(scannedIp);
    onConnect(scannedIp);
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
              Scan the QR code from PantherPOS Desktop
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
    <Screen className="flex-1 bg-bg justify-center">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        <ScrollView
          contentContainerClassName="flex-grow justify-center px-8 pb-10"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="items-center mb-10">
            <View className="w-20 h-20 rounded-[24px] bg-primary/10 border border-primary/20 items-center justify-center mb-4">
              <Ionicons name="link" size={40} color="#10b981" />
            </View>
            <Text className="text-[30px] font-black text-text-main tracking-tighter">
              Panther<Text className="text-primary font-light">POS</Text>
            </Text>
            <Text className="text-[10px] font-bold text-primary uppercase tracking-[4px] mt-1">
              Mobile Terminal
            </Text>
          </View>

          <Card className="p-6">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-[18px] font-bold text-text-main tracking-tight">Server Connection</Text>
              <Ionicons name="desktop-outline" size={20} color="#94a3b8" />
            </View>
            <Text className="text-[13px] text-text-muted leading-5 mb-6">
              Enter the local IP address of your PantherPOS PC server to pair this terminal.
            </Text>

            <TextField
              label="PC Server IP"
              value={ip}
              onChangeText={setIp}
              placeholder="e.g. 192.168.1.10"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="numbers-and-punctuation"
              returnKeyType="go"
              onSubmitEditing={() => onConnect()}
            />

            <TouchableOpacity
              onPress={async () => {
                const { status } = await requestPermission();
                if (status === 'granted') {
                  setScanning(true);
                } else {
                  Alert.alert('Permission Denied', 'Camera permission is required to scan the QR code.');
                }
              }}
              className="flex-row items-center justify-center gap-2 py-2 mb-2"
            >
              <Ionicons name="qr-code-outline" size={16} color="#10b981" />
              <Text className="text-primary font-bold text-[13px]">SCAN QR CODE</Text>
            </TouchableOpacity>

            <Button
              onPress={() => onConnect()}
              disabled={!normalized || checking}
              loading={checking}
              className="mt-2 h-13"
            >
              {checking ? 'PAIRING...' : 'CONNECT TERMINAL'}
            </Button>

            {!!statusText && (
              <View className="flex-row items-center gap-2.5 bg-primary/10 px-3 py-2.5 rounded-xl mt-4 border border-primary/20">
                <View className="w-2 h-2 rounded-full bg-primary" />
                <Text className="text-primary font-semibold text-[13px]">{statusText}</Text>
              </View>
            )}

            {!!error && (
              <View className="flex-row items-center gap-2.5 bg-danger/10 px-3 py-2.5 rounded-xl mt-4 border border-danger/20">
                <Ionicons name="alert-circle" size={16} color="#ef4444" />
                <Text className="text-danger font-semibold text-[13px] flex-1">{error}</Text>
              </View>
            )}
          </Card>

          <View className="mt-8 px-4 bg-slate-50 p-6 rounded-[32px] border border-slate-100">
            <Text className="text-slate-900 font-black text-[14px] mb-3 tracking-tight">💡 Connection Tips</Text>
            <View className="gap-2.5">
              <View className="flex-row gap-2.5">
                <View className="w-1.5 h-1.5 rounded-full bg-primary mt-2" />
                <Text className="text-slate-500 text-[12px] leading-5 flex-1">
                  Ensure both your PC and Mobile device are on the <Text className="font-bold text-slate-700">same Wi-Fi</Text> network.
                </Text>
              </View>
              <View className="flex-row gap-2.5">
                <View className="w-1.5 h-1.5 rounded-full bg-primary mt-2" />
                <Text className="text-slate-500 text-[12px] leading-5 flex-1">
                  Ensure the Desktop app is running and showing <Text className="font-bold text-slate-700">"Server Running on Port 3000"</Text>.
                </Text>
              </View>
              <View className="flex-row gap-2.5">
                <View className="w-1.5 h-1.5 rounded-full bg-primary mt-2" />
                <Text className="text-slate-500 text-[12px] leading-5 flex-1">
                  If using Windows, allow <Text className="font-bold text-slate-700">port 3000</Text> in Windows Firewall (Inbound Rules).
                </Text>
              </View>
            </View>
          </View>


        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
