import { VALIDATION_LIMITS } from '../types/somae';

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const brlCompactFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

/**
 * Formats integer cents to Brazilian Real string (e.g. 12345 -> "R$ 123,45").
 */
export function formatBRL(cents: number): string {
  const safeCents = Number.isFinite(cents) ? Math.round(cents) : 0;
  return brlFormatter.format(safeCents / 100);
}

/**
 * Formats integer cents compactly for chart axes (e.g. 150000 -> "R$ 1,5 mil").
 */
export function formatBRLCompact(cents: number): string {
  const safeCents = Number.isFinite(cents) ? Math.round(cents) : 0;
  if (Math.abs(safeCents) < 100000) {
    return brlFormatter.format(safeCents / 100);
  }
  return brlCompactFormatter.format(safeCents / 100);
}

/**
 * Parses a Brazilian currency input string (e.g. "1.250,50" or "250") into integer cents.
 * Always returns a non-negative integer bounded by VALIDATION_LIMITS.MAX_CENTS.
 */
export function parseBRLInputToCents(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return 0;

  // Handle Brazilian format with comma as decimal separator (e.g. "1.200,50" or "50,5")
  let normalized = cleaned;
  if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    const integerPart = parts[0].replace(/\./g, '');
    const decimalPart = (parts[1] ?? '').replace(/\D/g, '').slice(0, 2).padEnd(2, '0');
    const parsedInt = Number.parseInt(integerPart || '0', 10);
    const parsedDec = Number.parseInt(decimalPart || '0', 10);
    const total = parsedInt * 100 + parsedDec;
    return clampCents(total);
  }

  // Handle dot as decimal if only 1 dot and <= 2 trailing digits, else thousands separator
  const dotParts = cleaned.split('.');
  if (dotParts.length === 2 && dotParts[1].length <= 2) {
    const parsedInt = Number.parseInt(dotParts[0] || '0', 10);
    const parsedDec = Number.parseInt(dotParts[1].padEnd(2, '0'), 10);
    return clampCents(parsedInt * 100 + parsedDec);
  }

  normalized = cleaned.replace(/\./g, '');
  const whole = Number.parseInt(normalized, 10);
  if (!Number.isFinite(whole) || whole < 0) return 0;
  return clampCents(whole * 100);
}

/**
 * Formats integer cents as an editable Brazilian decimal string (e.g. 125050 -> "1.250,50").
 */
export function centsToEditableString(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  const reais = Math.floor(safe / 100);
  const centavos = safe % 100;
  const reaisFormatted = reais.toLocaleString('pt-BR');
  return `${reaisFormatted},${String(centavos).padStart(2, '0')}`;
}

/**
 * Masks raw user keystrokes into a Brazilian currency input (ATM style: typing "15000" -> "150,00").
 */
export function maskCurrencyDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const cents = clampCents(Number.parseInt(digits, 10));
  return centsToEditableString(cents);
}

export function clampCents(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(Math.round(value), VALIDATION_LIMITS.MAX_CENTS);
}

export function calculatePercent(savedCents: number, targetCents: number): number {
  if (targetCents <= 0) return 0;
  const pct = (Math.max(0, savedCents) / targetCents) * 100;
  return Math.min(100, Math.round(pct * 10) / 10);
}
