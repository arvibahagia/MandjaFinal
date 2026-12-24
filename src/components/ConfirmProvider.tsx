import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Trash2, X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

export type ConfirmVariant = 'danger' | 'warning' | 'primary';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    // Graceful fallback if ever rendered outside provider
    return async (opts) => window.confirm(`${opts.title}\n\n${opts.message}`);
  }
  return ctx;
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((opts) => {
    // Close any previous pending dialog cleanly
    if (resolverRef.current) {
      resolverRef.current(false);
      resolverRef.current = null;
    }
    setOptions(opts);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const handleClose = useCallback((result: boolean) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setOptions(null);
    resolve?.(result);
  }, []);

  useEffect(() => {
    if (!options) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [options, handleClose]);

  const variant = options?.variant || 'primary';
  const Icon =
    variant === 'danger'
      ? Trash2
      : variant === 'warning'
        ? AlertTriangle
        : CheckCircle2;

  const iconTone =
    variant === 'danger'
      ? 'bg-red-500/20 text-red-300 border-red-400/35'
      : variant === 'warning'
        ? 'bg-amber-500/20 text-amber-300 border-amber-400/35'
        : 'bg-emerald-500/20 text-mint-300 border-mint-400/35';

  const confirmBtnTone =
    variant === 'danger'
      ? 'bg-red-600 text-white hover:bg-red-700'
      : variant === 'warning'
        ? 'bg-amber-500 text-ink-950 hover:bg-amber-400'
        : 'bg-emerald-800 text-white hover:bg-emerald-900';

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {options && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-ink-950/75 p-4 backdrop-blur-sm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="simandja-confirm-title"
            aria-describedby="simandja-confirm-desc"
            onClick={() => handleClose(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:max-w-sm sm:rounded-3xl"
            >
              <div className="flex items-center justify-between gap-2 bg-ink-950 px-4 py-3 text-white">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${iconTone}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <h3
                    id="simandja-confirm-title"
                    className="font-display truncate text-xs font-extrabold sm:text-sm"
                  >
                    {options.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleClose(false)}
                  aria-label="Tutup dialog konfirmasi"
                  className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 p-4 sm:p-5">
                <p
                  id="simandja-confirm-desc"
                  className="text-xs leading-relaxed text-slate-700 sm:text-[13px]"
                >
                  {options.message}
                </p>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => handleClose(false)}
                    className="cursor-pointer rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200"
                  >
                    {options.cancelLabel || 'Batal'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleClose(true)}
                    className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition-colors ${confirmBtnTone}`}
                  >
                    {options.confirmLabel ||
                      (variant === 'danger' ? 'Ya, Hapus' : 'Ya, Sudah Benar')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </ConfirmContext.Provider>
  );
}
