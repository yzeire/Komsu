"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

export function isSupabaseBrowserConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  return Boolean(
    url &&
      anonKey &&
      !url.includes("your-project-id.supabase.co") &&
      !anonKey.includes("your-public-anon-key"),
  );
}

/**
 * İstemci bileşenlerinde Supabase Realtime abonelikleri (sohbet & bildirimler)
 * için yalnızca NEXT_PUBLIC_* anahtarlarını kullanan güvenli tarayıcı istemcisi.
 */
export function createSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseBrowserConfigured()) {
    return null;
  }

  if (browserClient) {
    return browserClient;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  browserClient = createBrowserClient(url, anonKey);
  return browserClient;
}
