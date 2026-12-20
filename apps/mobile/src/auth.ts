import * as store from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
const storage = {
  async getItem(key: string) {
    const count = Number(await store.getItemAsync(key));
    if (!count) return null;
    let data = '';
    for (let i = 0; i < count; i++) {
      const part = await store.getItemAsync(key + '.' + i);
      if (!part) return null;
      data += part;
    }
    return decodeURIComponent(data);
  },
  async removeItem(key: string) {
    const count = Number(await store.getItemAsync(key));
    await store.deleteItemAsync(key);
    for (let i = 0; i < count; i++) await store.deleteItemAsync(key + '.' + i);
  },
  async setItem(key: string, value: string) {
    const chunks = encodeURIComponent(value).match(/.{1,1700}/g) ?? [];
    await storage.removeItem(key);
    for (const [i, part] of chunks.entries())
      await store.setItemAsync(key + '.' + i, part);
    await store.setItemAsync(key, String(chunks.length));
  },
};
export const auth = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: {
      storage,
      persistSession: true,
      detectSessionInUrl: false,
      autoRefreshToken: true,
    },
  },
).auth;
