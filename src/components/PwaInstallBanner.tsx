import React, { useEffect, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'simandja_pwa_install_dismissed_at';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    try {
      const dismissedAt = Number(window.localStorage.getItem(DISMISS_KEY) || '0');
      if (dismissedAt && Date.now() - dismissedAt < DISMISS_COOLDOWN_MS) {
        return;
      }
    } catch {
      // Abaikan jika storage dibatasi browser
    }

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setVisible(true);
    };

    const handleInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const handleDismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Abaikan jika storage penuh/diblokir
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt || installing) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setVisible(false);
      }
    } catch {
      // Abaikan bila prompt dibatalkan browser
    } finally {
      setDeferredPrompt(null);
      setInstalling(false);
    }
  };

  if (!visible || !deferredPrompt) return null;

  return (
    <div
      role="region"
      aria-label="Pasang Aplikasi LAPOR SiMandja"
      className="no-print fixed right-3 bottom-20 left-3 z-[120] mx-auto max-w-md sm:right-auto sm:bottom-5 sm:left-5 sm:mx-0 sm:w-[340px]"
    >
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-ink-950/95 p-3 text-white shadow-2xl shadow-black/40 backdrop-blur-md">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-mint-300 ring-1 ring-emerald-400/30">
          <Smartphone className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-white">Pasang LAPOR SiMandja</p>
          <p className="text-[11px] leading-snug text-slate-300">
            Akses lebih cepat langsung dari layar utama HP.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleInstall}
            disabled={installing}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-mint-400 px-3 py-1.5 text-[11px] font-extrabold text-ink-950 transition-colors hover:bg-mint-300 disabled:cursor-wait disabled:opacity-70"
          >
            <Download className="h-3.5 w-3.5" />
            {installing ? 'Memasang...' : 'Pasang'}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Tutup ajakan pasang aplikasi"
            className="inline-flex h-11 w-11 sm:h-7 sm:w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
