import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'auto' | 'light' | 'dark';
          size?: 'normal' | 'compact' | 'flexible';
          language?: string;
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: (errorCode?: string) => void;
        }
      ) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let scriptPromise: Promise<void> | null = null;

function waitForTurnstileReady(timeoutMs = 5000): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.turnstile && typeof window.turnstile.render === 'function') {
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      if (window.turnstile && typeof window.turnstile.render === 'function') {
        window.clearInterval(timer);
        resolve();
      } else if (Date.now() - start >= timeoutMs) {
        window.clearInterval(timer);
        reject(new Error('Layanan verifikasi keamanan belum merespons. Silakan muat ulang.'));
      }
    }, 15);
  });
}

/** Start fetching the Cloudflare Turnstile script early to overlap with config API calls. */
export function preloadTurnstileScript(): void {
  if (typeof window === 'undefined') return;
  void loadTurnstileScript().catch(() => {
    // Error is handled when the widget actually mounts.
  });
}

function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.turnstile && typeof window.turnstile.render === 'function') {
    return Promise.resolve();
  }
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    let settled = false;
    const finishOk = () => {
      if (settled) return;
      if (window.turnstile && typeof window.turnstile.render === 'function') {
        settled = true;
        window.clearTimeout(hardTimeout);
        resolve();
        return;
      }
      waitForTurnstileReady(5000)
        .then(() => {
          if (settled) return;
          settled = true;
          window.clearTimeout(hardTimeout);
          resolve();
        })
        .catch((err) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(hardTimeout);
          scriptPromise = null;
          reject(err);
        });
    };
    const finishErr = (message: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(hardTimeout);
      scriptPromise = null;
      reject(new Error(message));
    };

    const hardTimeout = window.setTimeout(() => {
      finishErr(
        'Gagal memuat verifikasi keamanan (waktu habis). Periksa koneksi internet, ad-blocker, atau izin domain.'
      );
    }, 10000);

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`
    );
    if (existing) {
      if (window.turnstile) {
        finishOk();
        return;
      }
      existing.addEventListener('load', finishOk, { once: true });
      existing.addEventListener(
        'error',
        () => finishErr('Gagal memuat verifikasi keamanan.'),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = finishOk;
    script.onerror = () =>
      finishErr(
        'Gagal memuat verifikasi keamanan (mungkin diblokir ekstensi/jaringan).'
      );
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export interface CloudflareTurnstileWidgetProps {
  siteKey: string;
  theme?: 'auto' | 'light' | 'dark';
  resetSignal?: number;
  onToken: (token: string) => void;
  onExpire?: () => void;
  onError?: (message: string) => void;
  className?: string;
}

const NORMAL_WIDTH = 300;
const NORMAL_HEIGHT = 65;

export function CloudflareTurnstileWidget({
  siteKey,
  theme = 'auto',
  resetSignal = 0,
  onToken,
  onExpire,
  onError,
  className = '',
}: CloudflareTurnstileWidgetProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const onExpireRef = useRef(onExpire);
  const onErrorRef = useRef(onError);

  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.max(240, window.innerWidth - 64) : NORMAL_WIDTH
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  onTokenRef.current = onToken;
  onExpireRef.current = onExpire;
  onErrorRef.current = onError;

  // Measure real container width with a 2px deadband so sub-pixel shifts never trigger re-renders
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.floor(el.getBoundingClientRect().width);
      if (w > 0) {
        setContainerWidth((prev) => (Math.abs(prev - w) >= 2 ? w : prev));
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0]?.contentRect?.width ?? 0);
      if (w > 0) {
        setContainerWidth((prev) => (Math.abs(prev - w) >= 2 ? w : prev));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Scale smoothly to match the exact form inner width on narrow mobile (<300px) and crisp 300x65 on desktop
  const fitScale = containerWidth > 0 ? Math.max(0.55, containerWidth / NORMAL_WIDTH) : 1;
  const scale = Number(Math.min(1, fitScale).toFixed(3));
  const scaledHeight = Math.ceil(NORMAL_HEIGHT * scale);

  // Load script & explicitly render Turnstile widget EXACTLY ONCE per siteKey/theme/retry
  useEffect(() => {
    if (!siteKey.trim()) return;
    let cancelled = false;
    setLoading(true);
    setLoadError('');

    loadTurnstileScript()
      .then(() => {
        if (cancelled || !mountRef.current || !window.turnstile) return;
        if (widgetIdRef.current) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // ignore cleanup errors
          }
          widgetIdRef.current = null;
        }
        mountRef.current.innerHTML = '';
        const id = window.turnstile.render(mountRef.current, {
          sitekey: siteKey.trim(),
          theme,
          size: 'normal',
          language: 'id',
          callback: (token: string) => {
            if (!cancelled) {
              setLoadError('');
              onTokenRef.current(token);
            }
          },
          'expired-callback': () => {
            if (!cancelled) {
              onTokenRef.current('');
              onExpireRef.current?.();
            }
          },
          'error-callback': () => {
            if (!cancelled) {
              onTokenRef.current('');
              const msg =
                'Verifikasi keamanan mengalami kendala. Silakan klik muat ulang atau coba lagi.';
              setLoadError(msg);
              onErrorRef.current?.(msg);
            }
          },
        });
        widgetIdRef.current = id;
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          (err as Error).message || 'Gagal memuat widget verifikasi keamanan.';
        setLoadError(msg);
        setLoading(false);
        onErrorRef.current?.(msg);
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, theme, retryCount]);

  // Reset widget token when parent increments resetSignal
  useEffect(() => {
    if (resetSignal === 0) return;
    if (widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        setRetryCount((c) => c + 1);
      }
    }
    onTokenRef.current('');
  }, [resetSignal]);

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full min-w-0 max-w-full overflow-hidden ${className}`}
    >
      <div
        className="relative w-full overflow-hidden rounded-xl"
        style={{ height: `${scaledHeight}px` }}
      >
        <div
          ref={mountRef}
          className={`transition-opacity duration-200 ${
            loading ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
          style={{
            position: 'absolute',
            top: 0,
            left: '50%',
            width: `${NORMAL_WIDTH}px`,
            height: `${NORMAL_HEIGHT}px`,
            transform: `translateX(-50%)${scale < 1 ? ` scale(${scale})` : ''}`,
            transformOrigin: 'top center',
          }}
        />

        {loading && !loadError && (
          <div className="absolute inset-0 flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-600">
            <ShieldCheck className="h-4 w-4 shrink-0 animate-pulse text-emerald-700" />
            <span className="truncate">Memuat verifikasi keamanan...</span>
          </div>
        )}
      </div>

      {loadError && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700">
          <span className="min-w-0 flex-1">{loadError}</span>
          <button
            type="button"
            onClick={() => setRetryCount((c) => c + 1)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 transition-colors hover:bg-red-100"
          >
            <RefreshCw className="h-3 w-3" />
            Muat Ulang
          </button>
        </div>
      )}
    </div>
  );
}
