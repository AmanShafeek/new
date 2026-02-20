import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View, Pressable, Switch, ActivityIndicator, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../ui/Screen';
import { Card } from '../ui/Card';
import { TextField } from '../ui/TextField';
import { Button } from '../ui/Button';
import { SectionHeader } from '../ui/SectionHeader';
import {
  pcDbQuery,
  pcStatus,
  pcLicenseStatus,
  pcBackupCreate,
  pcBackupList,
  pcBackupRestore,
} from '../api/pcClient';
import { getServerIp, setServerIp, getUpiId, setUpiId, getServerPort, setServerPort } from '../storage/serverConfig';
import { useThemeMode } from '../theme/ThemeProvider';
import { useData } from '../store/DataContext';

type CompanyRow = {
  name?: string;
  street_name?: string;
  city?: string;
  state?: string;
  country?: string;
  phone_number?: string;
  email?: string;
  tax_number?: string;
};

export function SettingsScreen() {
  const navigation = useNavigation();
  const { mode, toggleMode } = useThemeMode();
  const { refreshAllData } = useData();
  const [company, setCompany] = useState<Partial<CompanyRow>>({});
  const [license, setLicense] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [backups, setBackups] = useState<string[]>([]);
  const [pcIp, setPcIp] = useState('');
  const [pcPort, setPcPort] = useState('3000');
  const [upiId, setLocalUpiId] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ip, port, upi] = await Promise.all([getServerIp(), getServerPort(), getUpiId()]);
      setPcIp(ip || '');
      setPcPort(port || '3000');
      setLocalUpiId(upi || '');

      if (!ip) return; // Don't fetch server data if IP isn't set

      const [companyRows, lic] = await Promise.all([
        pcDbQuery<CompanyRow[]>('SELECT name, street_name, city, state, country, phone_number, email, tax_number FROM company_settings WHERE id = 1'),
        pcLicenseStatus().catch(() => null),
      ]);
      setCompany(companyRows?.[0] || {});
      setLicense(lic);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const saveCompany = async () => {
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      await pcDbQuery(
        `UPDATE company_settings SET name=?, street_name=?, city=?, state=?, country=?, phone_number=?, email=?, tax_number=? WHERE id=1`,
        [company.name || '', company.street_name || '', company.city || '', company.state || '', company.country || '', company.phone_number || '', company.email || '', company.tax_number || ''],
      );
      setMsg('Company info saved!');
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  const saveSettings = async () => {
    setSaving(true);
    try {
      await setServerIp(pcIp);
      await setServerPort(pcPort);
      await setUpiId(upiId);
      setMsg('Settings updated!');
      // Trigger a data refresh if IP changed
      refreshAllData().catch(() => { });
      setTimeout(() => setMsg(null), 3000);
    } finally {
      setSaving(false);
    }
  };

  const createBackup = async () => {
    setMsg(null); setError(null);
    try {
      const res = await pcBackupCreate();
      if (res?.success) { setMsg(`Backup created!`); loadBackups(); }
    } catch (e: any) { setError(e.message); }
  };

  const loadBackups = async () => {
    try {
      const res = await pcBackupList();
      setBackups(res?.backups || []);
    } catch { }
  };

  useEffect(() => { loadBackups(); }, []);

  const restoreBackup = async (filename: string) => {
    Alert.alert('Confirm Restore', `Are you sure you want to restore ${filename}? Current data will be overwritten.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Restore', style: 'destructive', onPress: async () => {
          setMsg(null); setError(null);
          try {
            const res = await pcBackupRestore(filename);
            if (res?.success) setMsg('Restore complete!');
          } catch (e: any) { setError(e.message); }
        }
      }
    ]);
  };

  const testConnection = async () => {
    setLoading(true);
    setError(null);
    setMsg(null);
    try {
      const status = await pcStatus();
      if (status) {
        Alert.alert('Connection Successful', `Connected to ${status.hostname || 'PantherPOS'} at ${pcIp}.\n\nServer Version: ${status.version || 'Unknown'}`);
      }
    } catch (e: any) {
      Alert.alert(
        'Connection Failed',
        `${e.message}\n\nTroubleshooting:\n• Ensure PC & Mobile are on SAME Wi-Fi.\n• Check if PC IP is correct (${pcIp}).\n• Is Windows Firewall blocking port ${pcPort}?\n• Is the PC app running?`,
        [{ text: 'OK' }, { text: 'Open Connect Guide', onPress: () => (navigation as any).navigate('MobileConnect') }]
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen className="bg-bg">
      <SectionHeader
        title="Settings"
        subtitle="App & Hardware Preferences"
      />

      <ScrollView contentContainerClassName="px-5 pt-2 pb-32">
        {/* PC Connection Card */}
        <Card className="mb-4">
          <View className="flex-row justify-between items-center mb-4">
            <Text className="text-base font-extrabold text-slate-900 tracking-tight">🌐 Connection & Payments</Text>
            <Pressable onPress={testConnection} className="bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-100 flex-row items-center gap-1.5 active:bg-emerald-100">
              <View className="w-2 h-2 rounded-full bg-emerald-500" />
              <Text className="text-[11px] font-black text-emerald-600 uppercase">Test Link</Text>
            </Pressable>
          </View>

          <View className="flex-row gap-3">
            <View className="flex-[3]">
              <TextField
                label="Server IP Address"
                value={pcIp}
                onChangeText={setPcIp}
                placeholder="192.168.x.x"
                keyboardType="numeric"
                className="h-12 mb-3"
              />
            </View>
            <View className="flex-[1]">
              <TextField
                label="Port"
                value={pcPort}
                onChangeText={setPcPort}
                placeholder="3000"
                keyboardType="numeric"
                className="h-12 mb-3"
              />
            </View>
          </View>
          <TextField
            label="Merchant UPI ID (VPA)"
            value={upiId}
            onChangeText={setLocalUpiId}
            placeholder="merchant@upi"
            className="h-12"
          />
          <View className="flex-row gap-2 mt-4">
            <Button
              variant="secondary"
              title="Update Settings"
              onPress={saveSettings}
              className="flex-1 h-12"
            />
            <Button
              variant="secondary"
              title="Connection Guide"
              onPress={() => (navigation as any).navigate('MobileConnect')}
              className="flex-1 h-12"
            >
              <View className="flex-row items-center gap-2">
                <Text className="text-secondary-foreground font-bold">Connection Guide</Text>
              </View>
            </Button>
          </View>
        </Card>

        {/* Appearance Card */}
        <Card className="mb-4">
          <Text className="text-base font-extrabold text-slate-900 mb-4 tracking-tight">🎨 Appearance</Text>
          <View className="flex-row justify-between items-center">
            <Text className="text-[14px] font-semibold text-slate-600">Dark Mode</Text>
            <Switch
              value={mode === 'dark'}
              onValueChange={toggleMode}
              trackColor={{ false: '#94a3b8', true: '#10b981' }}
              thumbColor="white"
            />
          </View>
        </Card>

        {/* Company Info Card */}
        <Card className="mb-4">
          <Text className="text-base font-extrabold text-slate-900 mb-4 tracking-tight">🏢 Company Details</Text>
          <TextField label="Business Name" value={company.name} onChangeText={t => setCompany(p => ({ ...p, name: t }))} className="mb-3 h-12" />
          <TextField label="GSTIN / Tax ID" value={company.tax_number} onChangeText={t => setCompany(p => ({ ...p, tax_number: t }))} className="mb-3 h-12" />
          <TextField label="Phone" value={company.phone_number} onChangeText={t => setCompany(p => ({ ...p, phone_number: t }))} keyboardType="phone-pad" className="mb-3 h-12" />
          <TextField label="Email" value={company.email} onChangeText={t => setCompany(p => ({ ...p, email: t }))} keyboardType="email-address" autoCapitalize="none" className="mb-4 h-12" />

          <Button title={saving ? "Saving..." : "Save Company Info"} onPress={saveCompany} loading={saving} className="h-14" />
        </Card>

        {/* License Card */}
        <Card className="mb-4">
          <Text className="text-base font-extrabold text-slate-900 mb-4 tracking-tight">🔑 License Status</Text>
          {license ? (
            <View className={`p-3 rounded-xl items-center ${license.ok ? 'bg-primary/5' : 'bg-danger/5'}`}>
              <Text className={`text-[14px] font-black ${license.ok ? 'text-primary' : 'text-danger'}`}>{license.ok ? '✅ ACTIVE' : '❌ INVALID'}</Text>
              {license.payload && (
                <Text className="text-[11px] font-bold text-slate-400 mt-1">{license.payload.customer_name} · Expires {new Date(license.payload.expiry_date).toLocaleDateString()}</Text>
              )}
            </View>
          ) : (
            <ActivityIndicator color="#10b981" />
          )}
        </Card>

        {/* Backup Card */}
        <Card>
          <Text className="text-base font-extrabold text-slate-900 mb-4 tracking-tight">💾 Cloud Backup</Text>
          <Button title="Create Restore Point" onPress={createBackup} variant="secondary" className="h-12" />
          {backups.length > 0 && (
            <View className="mt-4">
              <Text className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-2">Recent Backups</Text>
              {backups.slice(0, 3).map(f => (
                <View key={f} className="flex-row justify-between items-center py-2.5 border-b border-border">
                  <Text className="text-[12px] font-semibold text-slate-700 flex-1 mr-2" numberOfLines={1}>{f}</Text>
                  <Pressable onPress={() => restoreBackup(f)}>
                    <Text className="text-[12px] font-extrabold text-primary">Restore</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </Card>
      </ScrollView>

      {/* Messages */}
      {msg && (
        <View className="absolute bottom-10 left-10 right-10 bg-slate-900 p-4 rounded-full z-50 shadow-lg shadow-black/30">
          <Text className="text-white font-bold text-center text-[13px]">✅ {msg}</Text>
        </View>
      )}
      {error && (
        <View className="absolute bottom-10 left-10 right-10 bg-danger p-4 rounded-full z-50 shadow-lg shadow-rose-900/30">
          <Text className="text-white font-bold text-center text-[13px]">❌ {error}</Text>
        </View>
      )}
    </Screen>
  );
}
