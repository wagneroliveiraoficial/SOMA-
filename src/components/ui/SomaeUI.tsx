import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../../types/somae';
import { maskCurrencyDigits } from '../../utils/money';

export const SOMAE_LOGO_SRC = '/assets/aistudio/somae_logotipo_quadrado_59941e46.png';
export const SOMAE_ICON_SRC = '/assets/aistudio/somae_icone_amarelo_c57c3d4a.png';

export function SomaeLogoImage({
  className = 'w-16 h-16 rounded-2xl',
}: {
  className?: string;
}) {
  const [imgError, setImgError] = React.useState(false);

  if (imgError) {
    return (
      <div
        className={`${className} bg-[#171717] border border-[#F5C400] text-[#F5C400] font-bold flex items-center justify-center shrink-0 select-none`}
      >
        SOMAÊ
      </div>
    );
  }

  return (
    <img
      src={SOMAE_LOGO_SRC}
      alt="Logotipo SOMAÊ — Desafios Financeiros"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${className} object-contain shrink-0 select-none`}
    />
  );
}

export function SomaeBrandMark({
  compact = false,
  inverted = false,
  size = 'md',
}: {
  compact?: boolean;
  inverted?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgError, setImgError] = React.useState(false);

  const imgSizeClass =
    size === 'lg' ? 'w-11 h-11' : size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';
  const textSizeClass =
    size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-base' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      {!imgError ? (
        <img
          src={SOMAE_ICON_SRC}
          alt="Ícone SOMAÊ"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`${imgSizeClass} rounded-xl object-contain shrink-0 shadow-xs`}
        />
      ) : (
        <div
          className={`${imgSizeClass} rounded-xl flex items-center justify-center shrink-0 ${
            inverted ? 'bg-[#F5C400] text-[#171717]' : 'bg-[#171717] text-[#F5C400]'
          } font-bold text-sm`}
        >
          S
        </div>
      )}
      {!compact && (
        <span
          className={`${textSizeClass} font-bold tracking-tight whitespace-nowrap ${
            inverted ? 'text-white' : 'text-[#171717]'
          }`}
        >
          SOMA<span className="text-[#D9AB00]">Ê</span>
        </span>
      )}
    </div>
  );
}

interface AnimatedProgressBarProps {
  percent: number;
  tone?: 'yellow' | 'emerald' | 'dark';
  trackTone?: 'light' | 'dark';
  heightClass?: string;
}

export function AnimatedProgressBar({
  percent,
  tone = 'yellow',
  trackTone = 'light',
  heightClass = 'h-2.5',
}: AnimatedProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, percent));
  const fillClass =
    tone === 'emerald'
      ? 'bg-emerald-600'
      : tone === 'dark'
        ? 'bg-[#171717]'
        : 'bg-[#F5C400]';
  const trackClass = trackTone === 'dark' ? 'bg-white/15' : 'bg-neutral-100';

  return (
    <div className={`w-full ${heightClass} rounded-full ${trackClass} overflow-hidden`}>
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: clamped / 100 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className={`h-full w-full rounded-full origin-left ${fillClass}`}
      />
    </div>
  );
}

interface CurrencyInputProps {
  id?: string;
  value: string;
  onChange: (masked: string) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
}

export function CurrencyInput({
  id,
  value,
  onChange,
  placeholder = '0,00',
  disabled = false,
  error,
}: CurrencyInputProps) {
  return (
    <div>
      <div
        className={`flex items-center rounded-xl border bg-white px-3.5 transition-colors ${
          error
            ? 'border-red-500 focus-within:border-red-600'
            : 'border-neutral-200 hover:border-neutral-300 focus-within:border-[#171717]'
        } ${disabled ? 'opacity-60 bg-neutral-50' : ''}`}
      >
        <span className="text-sm font-semibold text-[#6B7280] select-none mr-2">R$</span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(e) => onChange(maskCurrencyDigits(e.target.value))}
          className="w-full py-2.5 text-sm font-semibold text-[#171717] tabular-nums bg-transparent focus:outline-none placeholder:font-normal placeholder:text-neutral-400"
        />
      </div>
      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
    </div>
  );
}

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancelar',
  variant = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 mb-3">
              <h3 id="confirm-modal-title" className="text-base font-semibold text-[#171717]">
                {title}
              </h3>
              <button
                type="button"
                onClick={onCancel}
                disabled={busy}
                className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#171717] hover:bg-neutral-100 transition-colors"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#6B7280] leading-relaxed mb-6">{description}</p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onCancel}
                disabled={busy}
                className="px-4 py-2.5 rounded-xl border border-neutral-200 text-sm font-medium text-[#171717] hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={busy}
                className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                  variant === 'danger'
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-[#F5C400] text-[#171717] hover:bg-[#E0B200]'
                }`}
              >
                {busy ? 'Processando...' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div
      className="fixed bottom-16 lg:bottom-5 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100%-2rem)] pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto flex items-start gap-3 rounded-xl bg-[#171717] text-white px-4 py-3.5 shadow-xl border border-neutral-800"
          >
            {toast.type === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-[#F5C400] shrink-0 mt-0.5" />
            )}
            {toast.type === 'error' && (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            )}
            {toast.type === 'info' && (
              <Info className="w-4 h-4 text-neutral-300 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium leading-snug">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-neutral-300 mt-0.5 leading-relaxed">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="p-1 text-neutral-400 hover:text-white transition-colors shrink-0"
              aria-label="Fechar notificação"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-neutral-200/80">
      <div className="min-w-0">
        <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-[#171717] [text-wrap:balance]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm text-[#6B7280] leading-relaxed max-w-2xl">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
