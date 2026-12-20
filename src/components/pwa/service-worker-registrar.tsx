"use client";

import { useEffect } from "react";

/**
 * Service Worker'ı yalnızca production derlemesinde ve sayfa yüklendikten
 * sonra (LCP'yi etkilemeden, `requestIdleCallback` ile) kaydeder.
 */
export function PwaServiceWorkerRegistrar() {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      typeof window === "undefined" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch((error: unknown) => {
          console.warn("[pwa] service worker kaydı başarısız", error);
        });
    };

    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(register, { timeout: 4000 });
      return () => {
        window.cancelIdleCallback(idleId);
      };
    }

    const timerId = globalThis.setTimeout(register, 2000);
    return () => {
      globalThis.clearTimeout(timerId);
    };
  }, []);

  return null;
}
