import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_IP = 'pos_pc_server_ip';
const KEY_PORT = 'pos_pc_server_port';
const KEY_API_KEY = 'pos_lan_api_key';
const KEY_UPI = 'pos_upi_id';

// In-memory cache
let _cacheIp: string | null = null;
let _cachePort: string | null = null;
let _cacheApiKey: string | null = null;
let _cacheUpi: string | null = null;

// Initialize cache from storage (call this on app start if possible, but lazy load is fine too)
async function loadCache() {
  const [ip, port, key, upi] = await Promise.all([
    AsyncStorage.getItem(KEY_IP),
    AsyncStorage.getItem(KEY_PORT),
    AsyncStorage.getItem(KEY_API_KEY),
    AsyncStorage.getItem(KEY_UPI),
  ]);
  _cacheIp = ip && ip.trim().length > 0 ? ip.trim() : null;
  _cachePort = port && port.trim().length > 0 ? port.trim() : '3000';
  _cacheApiKey = key && key.trim().length > 0 ? key.trim() : null;
  _cacheUpi = upi && upi.trim().length > 0 ? upi.trim() : null;
}

export async function getServerIp(): Promise<string | null> {
  if (_cacheIp !== null) return _cacheIp;
  const ip = await AsyncStorage.getItem(KEY_IP);
  _cacheIp = ip && ip.trim().length > 0 ? ip.trim() : null;
  return _cacheIp;
}

export async function setServerIp(ip: string): Promise<void> {
  const val = ip.trim();
  _cacheIp = val.length > 0 ? val : null;
  await AsyncStorage.setItem(KEY_IP, val);
}

export async function getServerPort(): Promise<string> {
  if (_cachePort !== null) return _cachePort;
  const port = await AsyncStorage.getItem(KEY_PORT);
  _cachePort = port && port.trim().length > 0 ? port.trim() : '3000';
  return _cachePort!;
}

export async function setServerPort(port: string): Promise<void> {
  const val = port.trim();
  _cachePort = val.length > 0 ? val : '3000';
  await AsyncStorage.setItem(KEY_PORT, val);
}

export async function getApiKey(): Promise<string | null> {
  if (_cacheApiKey !== null) return _cacheApiKey;
  _cacheApiKey = await AsyncStorage.getItem(KEY_API_KEY);
  return _cacheApiKey;
}

export async function setApiKey(key: string): Promise<void> {
  const val = key.trim();
  _cacheApiKey = val;
  await AsyncStorage.setItem(KEY_API_KEY, val);
}

export async function getUpiId(): Promise<string | null> {
  if (_cacheUpi !== null) return _cacheUpi;
  const id = await AsyncStorage.getItem(KEY_UPI);
  _cacheUpi = id && id.trim().length > 0 ? id.trim() : null;
  return _cacheUpi;
}

export async function setUpiId(id: string): Promise<void> {
  const val = id.trim();
  _cacheUpi = val.length > 0 ? val : null;
  await AsyncStorage.setItem(KEY_UPI, val);
}

export async function clearServerIp(): Promise<void> {
  _cacheIp = null;
  await AsyncStorage.removeItem(KEY_IP);
}
