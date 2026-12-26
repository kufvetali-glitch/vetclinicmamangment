import { APP_NAME } from "@/lib/brand";
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ClerkProvider } from "@clerk/react";
import { arSA } from "@clerk/localizations";

const appearance = {
  variables: {
    colorPrimary: "#2149D8",
    colorPrimaryForeground: "#FFFFFF",
    colorForeground: "#16203A",
    fontFamily: "'IBM Plex Sans Arabic', system-ui, sans-serif",
    borderRadius: "0.6rem",
  },
};

interface ClerkCfg {
  enabled: boolean;
  publishable_key: string;
  proxy_url: string;
}

// Starts Clerk from the backend's runtime config, so deploy's live keys need no rebuild.
// `offlineFallback` renders instead when the server can't be reached (offline-first).
export default function ClerkAuthProvider({ children, offlineFallback }: { children: ReactNode; offlineFallback?: ReactNode }) {
  const navigate = useNavigate();
  const [config, setConfig] = useState<ClerkCfg | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [notConfigured, setNotConfigured] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async (attempt = 0) => {
      try {
        const cfg = (await (await fetch(`/api/clerk/config`)).json()) as ClerkCfg;
        if (cfg.enabled) {
          if (!cancelled) setConfig(cfg);
          return;
        }
        if (cfg.enabled === false && !offlineFallback) {
          if (!cancelled) setNotConfigured(true);
          return;
        }
      } catch {
        /* retry below */
      }
      if (cancelled) return;
      if (offlineFallback && attempt >= 1) return setUnavailable(true);
      if (attempt >= 20) return setUnavailable(true);
      setTimeout(() => load(attempt + 1), 1500);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [offlineFallback]);

  if (notConfigured)
    return <p dir="rtl" style={{ padding: 24 }}>{APP_NAME}: تسجيل الدخول غير مُعدّ بعد. أضف CLERK_PUBLISHABLE_KEY و CLERK_SECRET_KEY في ملف backend/.env ثم أعد تشغيل التطبيق.</p>;
  if (unavailable)
    return offlineFallback ? <>{offlineFallback}</> : <p style={{ padding: 24 }}>تسجيل الدخول غير متاح حالياً. أعد تحميل الصفحة للمحاولة مجدداً.</p>;
  if (!config) return null;
  return (
    <ClerkProvider
      publishableKey={config.publishable_key}
      proxyUrl={config.proxy_url || undefined}
      appearance={appearance}
      localization={arSA}
      routerPush={(to: string) => navigate(to)}
      routerReplace={(to: string) => navigate(to, { replace: true })}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      afterSignOutUrl="/"
    >
      {children}
    </ClerkProvider>
  );
}
