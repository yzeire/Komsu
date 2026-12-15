import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { enforceSecureAuthCookieOptions } from "./cookies";

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  return Boolean(
    url &&
      anonKey &&
      !url.includes("your-project-id.supabase.co") &&
      !anonKey.includes("your-public-anon-key"),
  );
}

export function isDatabaseConfigured(): boolean {
  const dbUrl = process.env.DATABASE_URL;
  return Boolean(
    dbUrl &&
      !dbUrl.includes("your-project-id.supabase.co") &&
      !dbUrl.includes("postgres:password@"),
  );
}

export function canUseLocalDevFallback(): boolean {
  if (process.env.KOMSU_ENABLE_LOCAL_AUTH_FALLBACK === "true") {
    return true;
  }
  return process.env.NODE_ENV !== "production";
}

/**
 * Server Components, Server Actions ve Route Handlers için
 * HttpOnly + Secure çerez zorlamalı Supabase SSR istemcisi.
 */
export async function createSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey || !isSupabaseConfigured()) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            const secureOptions = enforceSecureAuthCookieOptions(options);
            cookieStore.set(name, value, secureOptions);
          }
        } catch {
          // Server Component render aşamasında salt-okunur cookieStore uyarılarını yut;
          // oturum yenileme yazımı middleware katmanında gerçekleşir.
        }
      },
    },
  });
}

/**
 * Yalnızca doğrulanmış sunucu tarafı hesap silme (`auth.admin.deleteUser`) gibi
 * yönetici işlemleri için kullanılan Service Role istemcisi. Asla istemciye sızdırılmaz.
 */
export function createSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (
    !url ||
    !serviceRoleKey ||
    !isSupabaseConfigured() ||
    serviceRoleKey.includes("your-secret-service-role-key")
  ) {
    return null;
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
