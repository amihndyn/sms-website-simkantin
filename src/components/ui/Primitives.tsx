import React, { createContext, useContext, useState, useCallback } from 'react';
import { X, AlertCircle, CheckCircle2, Info, UtensilsCrossed } from 'lucide-react';

// ---- Toast Notification System (NO green colors!) ----
export type ToastKind = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  message?: string;
}

const ToastContext = createContext<{
  pushToast: (kind: ToastKind, title: string, message?: string) => void;
} | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const pushToast = useCallback((kind: ToastKind, title: string, message?: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setItems((prev) => [...prev.slice(-3), { id, kind, title, message }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((x) => x.id !== id));
    }, 4500);
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none no-print">
        {items.map((t) => {
          const borderClass =
            t.kind === 'error'
              ? 'border-[#A63A3A]'
              : t.kind === 'warning'
              ? 'border-[#C6A66B]'
              : 'border-[#243B64]';
          const icon =
            t.kind === 'error' ? (
              <AlertCircle className="w-4 h-4 text-[#A63A3A] shrink-0 mt-0.5" />
            ) : t.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#243B64] shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-[#C6A66B] shrink-0 mt-0.5" />
            );
          return (
            <div
              key={t.id}
              className={`pointer-events-auto bg-white border ${borderClass} rounded-lg shadow-lg p-3.5 flex items-start gap-3 transition-transform duration-150`}
            >
              {icon}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[#30343B] leading-snug">{t.title}</p>
                {t.message && <p className="text-xs text-[#646A75] mt-0.5 leading-relaxed">{t.message}</p>}
              </div>
              <button
                type="button"
                onClick={() => setItems((prev) => prev.filter((x) => x.id !== t.id))}
                className="text-[#646A75] hover:text-[#243B64] p-0.5 cursor-pointer"
                aria-label="Tutup notifikasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast harus digunakan di dalam ToastProvider');
  return ctx;
}

// ---- Reusable Modal Dialog ----
export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B2D4D]/55 backdrop-blur-[2px] p-4 no-print">
      <div className={`bg-white border border-[#EAE2D3] rounded-xl shadow-2xl w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden`}>
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#F2F3F5]">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[#243B64] truncate">{title}</h3>
            {subtitle && <p className="text-xs text-[#646A75] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#646A75] hover:text-[#243B64] p-1 rounded-md hover:bg-[#F2F3F5] transition-colors cursor-pointer"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 py-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

// ---- Zero-Broken-Image Safe Product Image ----
export function SafeImage({
  src,
  alt,
  className = '',
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={`bg-[#F5F0E6] border border-[#EAE2D3] flex flex-col items-center justify-center text-[#243B64]/60 ${className}`}>
        <UtensilsCrossed className="w-6 h-6 mb-1" />
        <span className="text-[11px] font-medium px-2 text-center truncate max-w-full">{alt}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

// ---- Unboxed Semantic Status Label (zero pill discipline, zero green) ----
export function StatusText({
  label,
  tone = 'navy',
}: {
  label: string;
  tone?: 'navy' | 'gold' | 'crimson' | 'muted';
}) {
  const colorMap = {
    navy: 'text-[#243B64] font-medium',
    gold: 'text-[#A6864C] font-medium',
    crimson: 'text-[#A63A3A] font-medium',
    muted: 'text-[#646A75]',
  };
  return <span className={`text-xs whitespace-nowrap ${colorMap[tone]}`}>{label}</span>;
}

// ---- Clean Empty State ----
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-[#EAE2D3] rounded-lg px-6 py-12 text-center flex flex-col items-center">
      <div className="w-11 h-11 rounded-lg bg-[#F5F0E6] text-[#243B64] flex items-center justify-center mb-3">
        {icon}
      </div>
      <h4 className="text-sm font-semibold text-[#243B64]">{title}</h4>
      <p className="text-xs text-[#646A75] mt-1 max-w-sm leading-relaxed">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ---- Error Boundary ----
export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F0E6] flex items-center justify-center p-6">
          <div className="bg-white border border-[#EAE2D3] rounded-xl p-8 max-w-md w-full text-center">
            <h2 className="text-lg font-semibold text-[#243B64]">Terjadi Kendala Tampilan</h2>
            <p className="text-xs text-[#646A75] mt-2 leading-relaxed">{this.state.message || 'Silakan muat ulang halaman.'}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-5 py-2.5 bg-[#243B64] text-white text-sm font-medium rounded-lg hover:bg-[#1B2D4D] transition-colors cursor-pointer"
            >
              Muat Ulang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
