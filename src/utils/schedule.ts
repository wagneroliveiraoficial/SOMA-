import {
  VALIDATION_LIMITS,
  type AchievementItem,
  type CalendarInstallment,
  type Challenge,
  type ChallengeFrequency,
  type ChallengeMode,
  type Deposit,
  type Goal,
  type InstallmentStatus,
  type PlannedInstallment,
} from '../types/somae';
import { formatBRL } from './money';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Strictly validates that an ISO date string (YYYY-MM-DD) represents a real calendar date
 * (e.g., rejects 2026-02-29, 2026-02-30, 2026-13-01, malformed strings).
 */
export function isValidCalendarDateISO(iso: string): boolean {
  if (typeof iso !== 'string' || !VALIDATION_LIMITS.DATE_PATTERN.test(iso)) {
    return false;
  }
  const [yStr, mStr, dStr] = iso.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    return false;
  }
  if (y < 1970 || y > 2150 || m < 1 || m > 12 || d < 1 || d > 31) {
    return false;
  }
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(iso: string, days: number): string {
  const dt = parseISODate(iso);
  dt.setDate(dt.getDate() + days);
  return toISODate(dt);
}

export function addMonthsISO(iso: string, months: number): string {
  const dt = parseISODate(iso);
  const originalDay = dt.getDate();
  dt.setDate(1);
  dt.setMonth(dt.getMonth() + months);
  const maxDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  dt.setDate(Math.min(originalDay, maxDay));
  return toISODate(dt);
}

export function formatDateBR(iso: string): string {
  if (!iso || iso.length !== 10) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function formatShortDateBR(iso: string): string {
  if (!iso || iso.length !== 10) return '—';
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const a = parseISODate(fromISO).getTime();
  const b = parseISODate(toISO).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export const FREQUENCY_LABELS: Record<ChallengeFrequency, string> = {
  daily: 'Diária',
  weekly: 'Semanal',
  biweekly: 'Quinzenal',
  monthly: 'Mensal',
};

export const MODE_LABELS: Record<ChallengeMode, string> = {
  fixed: 'Depósitos fixos',
  custom: 'Depósitos personalizados',
  progressive: 'Depósitos progressivos',
};

export const CHALLENGE_STATUS_LABELS: Record<Challenge['status'], string> = {
  active: 'Ativo',
  paused: 'Pausado',
  completed: 'Concluído',
};

export const DEPOSIT_TYPE_LABELS: Record<Deposit['depositType'], string> = {
  scheduled: 'Programado',
  partial: 'Parcial',
  extra: 'Extra',
};

export interface CustomScheduleEntry {
  date: string; // YYYY-MM-DD
  amountCents: number;
}

/**
 * Generates scheduled deposit dates starting from startDate within durationDays.
 */
export function generateScheduleDates(
  startDate: string,
  durationDays: number,
  frequency: ChallengeFrequency
): { dates: string[]; endDate: string } {
  const safeDays = Math.max(
    VALIDATION_LIMITS.MIN_DURATION_DAYS,
    Math.min(VALIDATION_LIMITS.MAX_DURATION_DAYS, Math.round(durationDays))
  );
  const endDate = addDaysISO(startDate, Math.max(0, safeDays - 1));
  const dates: string[] = [];

  if (frequency === 'monthly') {
    const maxMonths = Math.min(VALIDATION_LIMITS.MAX_INSTALLMENTS, Math.ceil(safeDays / 28) + 2);
    let monthIndex = 0;
    while (monthIndex <= maxMonths) {
      const candidate = addMonthsISO(startDate, monthIndex);
      if (candidate > endDate && dates.length > 0) break;
      dates.push(candidate);
      monthIndex += 1;
      if (candidate >= endDate) break;
    }
    return { dates, endDate };
  }

  const stepDays = frequency === 'daily' ? 1 : frequency === 'weekly' ? 7 : 14;
  for (let offset = 0; offset < safeDays; offset += stepDays) {
    dates.push(addDaysISO(startDate, offset));
    if (dates.length >= VALIDATION_LIMITS.MAX_INSTALLMENTS) break;
  }

  if (dates.length === 0) {
    dates.push(startDate);
  }

  return { dates, endDate };
}

/**
 * Computes exact total target in cents for Fixed mode when the user chooses a constant deposit value.
 */
export function computeFixedTargetFromDeposit(params: {
  constantDepositCents: number;
  startDate: string;
  durationDays: number;
  frequency: ChallengeFrequency;
}): { installmentCount: number; targetAmountCents: number; endDate: string } {
  const { dates, endDate } = generateScheduleDates(
    params.startDate,
    params.durationDays,
    params.frequency
  );
  const unit = Math.max(0, Math.round(params.constantDepositCents));
  return {
    installmentCount: dates.length,
    targetAmountCents: unit * dates.length,
    endDate,
  };
}

/**
 * Computes exact total target in cents for Progressive mode when the user specifies
 * both initial deposit (a1) and fixed step increment (d):
 *   S = n * a1 + d * n * (n - 1) / 2
 */
export function computeProgressiveTargetFromStep(params: {
  initialCents: number;
  stepCents: number;
  startDate: string;
  durationDays: number;
  frequency: ChallengeFrequency;
}): {
  installmentCount: number;
  targetAmountCents: number;
  lastInstallmentCents: number;
  endDate: string;
} {
  const { dates, endDate } = generateScheduleDates(
    params.startDate,
    params.durationDays,
    params.frequency
  );
  const n = dates.length;
  const a1 = Math.max(0, Math.round(params.initialCents));
  const step = Math.max(0, Math.round(params.stepCents));
  const targetAmountCents = n * a1 + Math.round((step * n * (n - 1)) / 2);
  const lastInstallmentCents = a1 + step * Math.max(0, n - 1);
  return {
    installmentCount: n,
    targetAmountCents,
    lastInstallmentCents,
    endDate,
  };
}

export interface PlanSimulationResult {
  startDate: string;
  endDate: string;
  completionDate: string; // Final date of the challenge (max of endDate and last installment date)
  durationDays: number;
  installments: PlannedInstallment[];
  installmentCount: number;
  firstInstallmentCents: number;
  lastInstallmentCents: number;
  minInstallmentCents: number;
  maxInstallmentCents: number;
  averageInstallmentCents: number;
  stepCents: number;
  targetAmountCents: number;
  totalPlannedCents: number;
  differenceCents: number; // totalPlannedCents - targetAmountCents (0 means exact match!)
  isExactMatch: boolean;
}

/**
 * Builds an exact integer-cent schedule for fixed, progressive, or custom saving modes.
 * Mathematical invariants guaranteed when inputs are valid:
 *  - Fixed & Progressive (when targetAmountCents >= installmentCount):
 *      sum(installments.plannedAmountCents) === targetAmountCents (exact to the centavo!)
 *      every installment >= 1 centavo
 *  - Progressive:
 *      installments[i].plannedAmountCents <= installments[i+1].plannedAmountCents (monotonic non-decreasing!)
 *  - Custom:
 *      uses manually specified dates and amounts sorted chronologically; reports exact differenceCents vs targetAmountCents
 */
export function simulateChallengePlan(params: {
  targetAmountCents: number;
  startDate: string;
  durationDays: number;
  frequency: ChallengeFrequency;
  mode: ChallengeMode;
  customAmountsCents?: number[];
  customDates?: string[];
  customEntries?: CustomScheduleEntry[];
  progressiveInitialCents?: number;
  cumulativeOffsetCents?: number; // Used when simulating future portion of an edited challenge
}): PlanSimulationResult {
  const target = Math.max(0, Math.round(params.targetAmountCents));
  const cumulativeOffset = Math.max(0, Math.round(params.cumulativeOffsetCents ?? 0));

  if (params.mode === 'custom') {
    let entries: CustomScheduleEntry[] = [];

    if (params.customEntries && params.customEntries.length > 0) {
      entries = params.customEntries
        .slice(0, VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS)
        .map((e) => ({
          date: e.date,
          amountCents: Math.max(0, Math.round(e.amountCents)),
        }));
    } else if (
      params.customDates &&
      params.customDates.length > 0 &&
      params.customAmountsCents &&
      params.customAmountsCents.length > 0
    ) {
      const len = Math.min(
        params.customDates.length,
        params.customAmountsCents.length,
        VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS
      );
      for (let i = 0; i < len; i++) {
        entries.push({
          date: params.customDates[i],
          amountCents: Math.max(0, Math.round(params.customAmountsCents[i])),
        });
      }
    } else {
      // Fallback for legacy custom challenges (amounts only, without customDates)
      const { dates } = generateScheduleDates(
        params.startDate,
        params.durationDays,
        params.frequency
      );
      const n = Math.min(dates.length, VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS);
      const provided = (params.customAmountsCents ?? []).filter(
        (v) => Number.isFinite(v) && v > 0
      );

      if (provided.length >= n) {
        for (let i = 0; i < n; i++) {
          entries.push({ date: dates[i], amountCents: Math.round(provided[i]) });
        }
      } else if (provided.length > 0) {
        let sumProvided = 0;
        for (let i = 0; i < provided.length; i++) {
          const val = Math.round(provided[i]);
          entries.push({ date: dates[i], amountCents: val });
          sumProvided += val;
        }
        const remainingSlots = n - provided.length;
        const remainingCents = Math.max(remainingSlots, target - sumProvided);
        const base = Math.floor(remainingCents / remainingSlots);
        const rem = remainingCents - base * remainingSlots;
        for (let j = 0; j < remainingSlots; j++) {
          entries.push({
            date: dates[provided.length + j],
            amountCents: base + (j >= remainingSlots - rem ? 1 : 0),
          });
        }
      } else {
        const base = n > 0 ? Math.floor(target / n) : 0;
        const rem = target - base * n;
        for (let i = 0; i < n; i++) {
          entries.push({
            date: dates[i],
            amountCents: base + (i >= n - rem ? 1 : 0),
          });
        }
      }
    }

    // Sort valid dates chronologically while preserving original order for equal dates
    const sorted = entries
      .map((item, origIdx) => ({ ...item, origIdx }))
      .sort((a, b) => {
        const cmp = a.date.localeCompare(b.date);
        return cmp !== 0 ? cmp : a.origIdx - b.origIdx;
      });

    let cumulative = cumulativeOffset;
    let totalPlannedCents = 0;
    const installments: PlannedInstallment[] = sorted.map((entry, idx) => {
      totalPlannedCents += entry.amountCents;
      cumulative += entry.amountCents;
      return {
        index: idx + 1,
        date: entry.date,
        plannedAmountCents: entry.amountCents,
        cumulativeTargetCents: cumulative,
      };
    });

    const n = installments.length;
    const firstDate = installments[0]?.date || params.startDate;
    const lastDate = installments[n - 1]?.date || params.startDate;
    const computedDuration =
      isValidCalendarDateISO(firstDate) && isValidCalendarDateISO(lastDate)
        ? Math.max(1, diffDaysISO(firstDate, lastDate) + 1)
        : Math.max(1, Math.round(params.durationDays));

    const amounts = installments.map((i) => i.plannedAmountCents);
    const minInstallmentCents = n > 0 ? Math.min(...amounts) : 0;
    const maxInstallmentCents = n > 0 ? Math.max(...amounts) : 0;
    const differenceCents = totalPlannedCents - target;

    return {
      startDate: firstDate,
      endDate: lastDate,
      completionDate: lastDate,
      durationDays: computedDuration,
      installments,
      installmentCount: n,
      firstInstallmentCents: installments[0]?.plannedAmountCents ?? 0,
      lastInstallmentCents: installments[n - 1]?.plannedAmountCents ?? 0,
      minInstallmentCents,
      maxInstallmentCents,
      averageInstallmentCents: n > 0 ? Math.round(totalPlannedCents / n) : 0,
      stepCents: 0,
      targetAmountCents: target,
      totalPlannedCents,
      differenceCents,
      isExactMatch: differenceCents === 0 && n > 0,
    };
  }

  // Fixed or Progressive mode
  const { dates, endDate } = generateScheduleDates(
    params.startDate,
    params.durationDays,
    params.frequency
  );
  const n = dates.length;
  const amounts: number[] = [];
  let stepCents = 0;

  if (params.mode === 'fixed') {
    const base = Math.floor(target / n);
    const remainder = target - base * n;
    for (let i = 0; i < n; i++) {
      // Distribute remainder centavos onto the final installments so sum === target exactly
      amounts.push(base + (i >= n - remainder ? 1 : 0));
    }
  } else {
    // Progressive mode: provably monotonic non-decreasing & exact centavo sum === target
    if (n === 1) {
      amounts.push(target);
      stepCents = 0;
    } else if (target < n) {
      // Edge case where target < n (will also be rejected by validator)
      const base = Math.floor(target / n);
      const rem = target - base * n;
      for (let i = 0; i < n; i++) {
        amounts.push(base + (i >= n - rem ? 1 : 0));
      }
      stepCents = 0;
    } else {
      const avgFloor = Math.floor(target / n);
      const defaultA1 = Math.max(1, Math.min(avgFloor, Math.floor(avgFloor * 0.4)));
      const requestedA1 =
        params.progressiveInitialCents !== undefined && params.progressiveInitialCents > 0
          ? Math.round(params.progressiveInitialCents)
          : defaultA1;

      // Clamp a1 into [1, avgFloor] so sequence is always ascending (step >= 0)
      const a1 = Math.max(1, Math.min(requestedA1, avgFloor));
      const denom = (n * (n - 1)) / 2;
      const rawStep = Math.max(0, Math.floor((target - n * a1) / denom));
      stepCents = rawStep;

      let running = 0;
      for (let i = 0; i < n; i++) {
        const val = a1 + i * rawStep;
        amounts.push(val);
        running += val;
      }

      // Provably monotonic exact-centavo remainder distribution:
      // 1. Add fullLift = floor(diff / n) uniformly to all installments (preserves monotonicity)
      // 2. Add +1 to the final (diff % n) installments (suffix boost preserves monotonicity)
      const diff = target - running;
      if (diff > 0) {
        const fullLift = Math.floor(diff / n);
        const suffixRem = diff - fullLift * n;
        for (let i = 0; i < n; i++) {
          amounts[i] += fullLift + (i >= n - suffixRem ? 1 : 0);
        }
      }
    }
  }

  let cumulative = cumulativeOffset;
  let totalPlannedCents = 0;
  const installments: PlannedInstallment[] = dates.map((date, idx) => {
    const amt = amounts[idx] ?? 0;
    totalPlannedCents += amt;
    cumulative += amt;
    return {
      index: idx + 1,
      date,
      plannedAmountCents: amt,
      cumulativeTargetCents: cumulative,
    };
  });

  const minInstallmentCents = n > 0 ? Math.min(...amounts) : 0;
  const maxInstallmentCents = n > 0 ? Math.max(...amounts) : 0;
  const differenceCents = totalPlannedCents - target;
  const lastScheduled = installments[n - 1]?.date ?? endDate;
  const completionDate = endDate >= lastScheduled ? endDate : lastScheduled;

  return {
    startDate: params.startDate,
    endDate,
    completionDate,
    durationDays: Math.max(1, Math.round(params.durationDays)),
    installments,
    installmentCount: n,
    firstInstallmentCents: installments[0]?.plannedAmountCents ?? 0,
    lastInstallmentCents: installments[n - 1]?.plannedAmountCents ?? 0,
    minInstallmentCents,
    maxInstallmentCents,
    averageInstallmentCents: n > 0 ? Math.round(totalPlannedCents / n) : 0,
    stepCents,
    targetAmountCents: target,
    totalPlannedCents,
    differenceCents,
    isExactMatch: differenceCents === 0 && n > 0,
  };
}

export interface ChallengePlanValidationInput {
  name: string;
  description: string;
  targetAmountCents: number;
  startDate: string;
  durationDays: number;
  frequency: ChallengeFrequency;
  mode: ChallengeMode;
  progressiveInitialCents?: number;
  customEntries?: CustomScheduleEntry[];
  /** When editing an existing challenge with deposits: */
  preservedSavedCents?: number;
  minAllowedDateForCustom?: string;
}

export interface ChallengePlanValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

/**
 * Comprehensive validation preventing negative values, invalid calendar dates,
 * and mathematically inconsistent challenge plans.
 */
export function validateChallengePlanInput(
  input: ChallengePlanValidationInput
): ChallengePlanValidationResult {
  const errors: Record<string, string> = {};
  const preserved = Math.max(0, Math.round(input.preservedSavedCents ?? 0));

  const trimmedName = input.name.trim();
  if (trimmedName.length < VALIDATION_LIMITS.MIN_NAME_LEN) {
    errors.name = 'Informe um nome com pelo menos 2 caracteres.';
  } else if (trimmedName.length > VALIDATION_LIMITS.MAX_NAME_LEN) {
    errors.name = `O nome deve ter no máximo ${VALIDATION_LIMITS.MAX_NAME_LEN} caracteres.`;
  }

  if (input.description.trim().length > VALIDATION_LIMITS.MAX_DESC_LEN) {
    errors.description = `A descrição deve ter no máximo ${VALIDATION_LIMITS.MAX_DESC_LEN} caracteres.`;
  }

  if (!Number.isFinite(input.targetAmountCents) || input.targetAmountCents < 0) {
    errors.target = 'O valor da meta não pode ser negativo.';
  } else if (input.targetAmountCents < VALIDATION_LIMITS.MIN_CENTS) {
    errors.target = 'Informe uma meta maior que R$ 0,00.';
  } else if (input.targetAmountCents > VALIDATION_LIMITS.MAX_CENTS) {
    errors.target = `A meta máxima permitida é ${formatBRL(VALIDATION_LIMITS.MAX_CENTS)}.`;
  } else if (preserved > 0 && input.targetAmountCents < preserved) {
    errors.target = `A nova meta não pode ser menor que o valor já economizado (${formatBRL(preserved)}).`;
  }

  if (input.mode !== 'custom') {
    if (!isValidCalendarDateISO(input.startDate)) {
      errors.startDate = 'Informe uma data de início válida no calendário.';
    }

    if (!Number.isFinite(input.durationDays) || input.durationDays <= 0) {
      errors.durationDays = 'O prazo deve ser de pelo menos 1 dia (não negativo).';
    } else if (!Number.isInteger(input.durationDays)) {
      errors.durationDays = 'Informe um número inteiro de dias.';
    } else if (input.durationDays > VALIDATION_LIMITS.MAX_DURATION_DAYS) {
      errors.durationDays = `O prazo máximo permitido é ${VALIDATION_LIMITS.MAX_DURATION_DAYS.toLocaleString('pt-BR')} dias.`;
    }
  }

  const remainingToPlan = Math.max(0, Math.round(input.targetAmountCents) - preserved);

  if (input.mode === 'custom') {
    const entries = input.customEntries ?? [];
    if (remainingToPlan > 0) {
      if (entries.length === 0) {
        errors.custom = 'Adicione pelo menos 1 depósito personalizado.';
      } else if (entries.length > VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS) {
        errors.custom = `O planejamento personalizado aceita no máximo ${VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS} depósitos.`;
      } else {
        let sum = 0;
        for (let i = 0; i < entries.length; i++) {
          const item = entries[i];
          if (!isValidCalendarDateISO(item.date)) {
            errors.custom = `O depósito #${i + 1} possui uma data inválida.`;
            break;
          }
          if (
            input.minAllowedDateForCustom &&
            isValidCalendarDateISO(input.minAllowedDateForCustom) &&
            item.date < input.minAllowedDateForCustom
          ) {
            errors.custom = `O depósito futuro #${i + 1} (${formatDateBR(item.date)}) deve ser igual ou posterior a ${formatDateBR(input.minAllowedDateForCustom)}.`;
            break;
          }
          if (!Number.isFinite(item.amountCents) || item.amountCents <= 0) {
            errors.custom = `O depósito #${i + 1} precisa ter um valor positivo maior que R$ 0,00.`;
            break;
          }
          if (item.amountCents > VALIDATION_LIMITS.MAX_CENTS) {
            errors.custom = `O depósito #${i + 1} excede o limite permitido.`;
            break;
          }
          sum += Math.round(item.amountCents);
        }

        if (!errors.custom && sum !== remainingToPlan) {
          const diff = remainingToPlan - sum;
          const label = preserved > 0 ? 'saldo restante da meta' : 'meta total';
          errors.custom =
            diff > 0
              ? `A soma das parcelas (${formatBRL(sum)}) está ${formatBRL(diff)} abaixo do ${label} (${formatBRL(remainingToPlan)}).`
              : `A soma das parcelas (${formatBRL(sum)}) excede o ${label} (${formatBRL(remainingToPlan)}) em ${formatBRL(Math.abs(diff))}.`;
        }
      }
    }
  } else if (!errors.startDate && !errors.durationDays && !errors.target && remainingToPlan > 0) {
    const { dates } = generateScheduleDates(input.startDate, input.durationDays, input.frequency);
    if (remainingToPlan < dates.length && preserved === 0) {
      errors.target = `Para ${dates.length} depósitos, a meta mínima é ${formatBRL(dates.length)} (R$ 0,01 por parcela).`;
    }

    if (input.mode === 'progressive' && input.progressiveInitialCents !== undefined) {
      if (input.progressiveInitialCents < 0) {
        errors.progressiveInitial = 'O valor inicial não pode ser negativo.';
      } else if (
        preserved === 0 &&
        dates.length > 1 &&
        input.progressiveInitialCents > Math.floor(remainingToPlan / dates.length)
      ) {
        errors.progressiveInitial = `Para crescer gradualmente, o 1º depósito deve ser de no máximo ${formatBRL(
          Math.floor(remainingToPlan / dates.length)
        )} (a média por parcela).`;
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface EditPlanSnapshotSummary {
  targetAmountCents: number;
  durationDays: number;
  startDate: string;
  endDate: string;
  frequency: ChallengeFrequency;
  mode: ChallengeMode;
  futureInstallmentCount: number;
  firstFutureInstallmentCents: number;
  lastFutureInstallmentCents: number;
  remainingToSaveCents: number;
}

export interface EditChallengePreviewResult {
  valid: boolean;
  errors: Record<string, string>;
  hasPreservedDeposits: boolean;
  preservedSavedCents: number;
  preservedDepositCount: number;
  remainingTargetCents: number;
  recalculatedFromDate: string;
  newStartDate: string;
  newEndDate: string;
  newDurationDays: number;
  futureSimulation: PlanSimulationResult | null;
  preservedDeposits: Deposit[];
  beforeSummary: EditPlanSnapshotSummary;
  afterSummary: EditPlanSnapshotSummary;
  hasScheduleChanges: boolean;
}

/**
 * Computes a safe edit plan for an existing challenge:
 * - Preserves 100% of existing deposits and savedAmountCents
 * - Recalculates ONLY future installments to match (newTargetAmountCents - savedAmountCents) exactly
 * - Produces a full Before vs. After diff preview so the user can review changes before confirming
 */
export function simulateChallengeEditPlan(params: {
  originalChallenge: Challenge;
  existingDeposits: Deposit[];
  draft: {
    name: string;
    description: string;
    targetAmountCents: number;
    startDate: string;
    durationDays: number;
    frequency: ChallengeFrequency;
    mode: ChallengeMode;
    progressiveInitialCents?: number;
    customEntries?: CustomScheduleEntry[];
  };
  todayISO?: string;
}): EditChallengePreviewResult {
  const todayISO = params.todayISO ?? getTodayISO();
  const { originalChallenge, existingDeposits, draft } = params;

  const sortedExistingDeposits = [...existingDeposits].sort((a, b) => a.date.localeCompare(b.date));
  const preservedSavedCents = originalChallenge.savedAmountCents;
  const preservedDepositCount = existingDeposits.length;
  const hasPreservedDeposits = preservedSavedCents > 0 || preservedDepositCount > 0;

  // Build "Before" summary from current live installments
  const currentCalendar = buildChallengeCalendarInstallments(
    originalChallenge,
    sortedExistingDeposits,
    todayISO
  );
  const currentUnpaid = currentCalendar.filter((inst) => inst.status !== 'realizado');
  const beforeSummary: EditPlanSnapshotSummary = {
    targetAmountCents: originalChallenge.targetAmountCents,
    durationDays: originalChallenge.durationDays,
    startDate: originalChallenge.startDate,
    endDate: originalChallenge.endDate,
    frequency: originalChallenge.frequency,
    mode: originalChallenge.mode,
    futureInstallmentCount: currentUnpaid.length,
    firstFutureInstallmentCents:
      currentUnpaid[0] ? Math.max(0, currentUnpaid[0].plannedAmountCents - currentUnpaid[0].paidAmountCents) : 0,
    lastFutureInstallmentCents:
      currentUnpaid[currentUnpaid.length - 1]
        ? Math.max(
            0,
            currentUnpaid[currentUnpaid.length - 1].plannedAmountCents -
              currentUnpaid[currentUnpaid.length - 1].paidAmountCents
          )
        : 0,
    remainingToSaveCents: Math.max(0, originalChallenge.targetAmountCents - preservedSavedCents),
  };

  // Determine the earliest valid future date when preserving deposits
  const lastDepositDate =
    sortedExistingDeposits.length > 0
      ? sortedExistingDeposits[sortedExistingDeposits.length - 1].date
      : '';
  const minFutureCustomDate =
    hasPreservedDeposits
      ? lastDepositDate && lastDepositDate >= todayISO
        ? addDaysISO(lastDepositDate, 1)
        : todayISO
      : undefined;

  const validation = validateChallengePlanInput({
    name: draft.name,
    description: draft.description,
    targetAmountCents: draft.targetAmountCents,
    startDate: draft.startDate,
    durationDays: draft.durationDays,
    frequency: draft.frequency,
    mode: draft.mode,
    progressiveInitialCents: draft.progressiveInitialCents,
    customEntries: draft.customEntries,
    preservedSavedCents: hasPreservedDeposits ? preservedSavedCents : 0,
    minAllowedDateForCustom: minFutureCustomDate,
  });

  const errors: Record<string, string> = { ...validation.errors };
  const remainingTargetCents = Math.max(0, Math.round(draft.targetAmountCents) - preservedSavedCents);

  // Case A: No deposits yet -> full clean recalculation from draft.startDate
  if (!hasPreservedDeposits) {
    const canSim =
      !errors.target &&
      (draft.mode === 'custom'
        ? (draft.customEntries?.length ?? 0) > 0 &&
          (draft.customEntries ?? []).every((e) => isValidCalendarDateISO(e.date))
        : !errors.startDate && !errors.durationDays);

    const sim = canSim
      ? simulateChallengePlan({
          targetAmountCents: draft.targetAmountCents,
          startDate: draft.startDate,
          durationDays: draft.durationDays,
          frequency: draft.frequency,
          mode: draft.mode,
          progressiveInitialCents: draft.progressiveInitialCents,
          customEntries: draft.customEntries,
        })
      : null;

    const newStartDate = sim?.startDate ?? draft.startDate;
    const newEndDate = sim?.endDate ?? originalChallenge.endDate;
    const newDurationDays = sim?.durationDays ?? draft.durationDays;

    const afterSummary: EditPlanSnapshotSummary = {
      targetAmountCents: draft.targetAmountCents,
      durationDays: newDurationDays,
      startDate: newStartDate,
      endDate: newEndDate,
      frequency: draft.frequency,
      mode: draft.mode,
      futureInstallmentCount: sim?.installmentCount ?? 0,
      firstFutureInstallmentCents: sim?.firstInstallmentCents ?? 0,
      lastFutureInstallmentCents: sim?.lastInstallmentCents ?? 0,
      remainingToSaveCents: draft.targetAmountCents,
    };

    const hasScheduleChanges =
      beforeSummary.targetAmountCents !== afterSummary.targetAmountCents ||
      beforeSummary.durationDays !== afterSummary.durationDays ||
      beforeSummary.startDate !== afterSummary.startDate ||
      beforeSummary.endDate !== afterSummary.endDate ||
      beforeSummary.frequency !== afterSummary.frequency ||
      beforeSummary.mode !== afterSummary.mode ||
      beforeSummary.futureInstallmentCount !== afterSummary.futureInstallmentCount ||
      beforeSummary.firstFutureInstallmentCents !== afterSummary.firstFutureInstallmentCents;

    return {
      valid: Object.keys(errors).length === 0 && Boolean(sim && sim.isExactMatch),
      errors,
      hasPreservedDeposits: false,
      preservedSavedCents: 0,
      preservedDepositCount: 0,
      remainingTargetCents: draft.targetAmountCents,
      recalculatedFromDate: '',
      newStartDate,
      newEndDate,
      newDurationDays,
      futureSimulation: sim,
      preservedDeposits: [],
      beforeSummary,
      afterSummary,
      hasScheduleChanges,
    };
  }

  // Case B: Has existing deposits -> preserve history, recalculate ONLY future installments!
  if (remainingTargetCents === 0) {
    // New target equals already saved amount -> 0 remaining future installments
    const computedEndDate =
      isValidCalendarDateISO(draft.startDate) && draft.durationDays >= 1
        ? addDaysISO(draft.startDate, Math.max(0, draft.durationDays - 1))
        : originalChallenge.endDate;

    const afterSummary: EditPlanSnapshotSummary = {
      targetAmountCents: draft.targetAmountCents,
      durationDays: draft.durationDays,
      startDate: originalChallenge.startDate,
      endDate: computedEndDate,
      frequency: draft.frequency,
      mode: draft.mode,
      futureInstallmentCount: 0,
      firstFutureInstallmentCents: 0,
      lastFutureInstallmentCents: 0,
      remainingToSaveCents: 0,
    };

    return {
      valid: Object.keys(errors).length === 0,
      errors,
      hasPreservedDeposits: true,
      preservedSavedCents,
      preservedDepositCount,
      remainingTargetCents: 0,
      recalculatedFromDate: todayISO,
      newStartDate: originalChallenge.startDate,
      newEndDate: computedEndDate,
      newDurationDays: Math.max(1, diffDaysISO(originalChallenge.startDate, computedEndDate) + 1),
      futureSimulation: null,
      preservedDeposits: sortedExistingDeposits,
      beforeSummary,
      afterSummary,
      hasScheduleChanges: true,
    };
  }

  // Has existing deposits AND remainingTargetCents > 0
  if (draft.mode === 'custom') {
    const entries = draft.customEntries ?? [];
    const canSimCustom =
      entries.length > 0 && entries.every((e) => isValidCalendarDateISO(e.date));

    const futureSim = canSimCustom
      ? simulateChallengePlan({
          targetAmountCents: remainingTargetCents,
          startDate: entries[0].date,
          durationDays: 1,
          frequency: draft.frequency,
          mode: 'custom',
          customEntries: entries,
          cumulativeOffsetCents: preservedSavedCents,
        })
      : null;

    const recalcFrom = futureSim?.startDate ?? (minFutureCustomDate || todayISO);
    const newStartDate = originalChallenge.startDate;
    const newEndDate = futureSim?.endDate ?? originalChallenge.endDate;
    const newDurationDays =
      isValidCalendarDateISO(newStartDate) && isValidCalendarDateISO(newEndDate)
        ? Math.max(1, diffDaysISO(newStartDate, newEndDate) + 1)
        : originalChallenge.durationDays;

    const afterSummary: EditPlanSnapshotSummary = {
      targetAmountCents: draft.targetAmountCents,
      durationDays: newDurationDays,
      startDate: newStartDate,
      endDate: newEndDate,
      frequency: draft.frequency,
      mode: draft.mode,
      futureInstallmentCount: futureSim?.installmentCount ?? 0,
      firstFutureInstallmentCents: futureSim?.firstInstallmentCents ?? 0,
      lastFutureInstallmentCents: futureSim?.lastInstallmentCents ?? 0,
      remainingToSaveCents: remainingTargetCents,
    };

    return {
      valid: Object.keys(errors).length === 0 && Boolean(futureSim && futureSim.isExactMatch),
      errors,
      hasPreservedDeposits: true,
      preservedSavedCents,
      preservedDepositCount,
      remainingTargetCents,
      recalculatedFromDate: recalcFrom,
      newStartDate,
      newEndDate,
      newDurationDays,
      futureSimulation: futureSim,
      preservedDeposits: sortedExistingDeposits,
      beforeSummary,
      afterSummary,
      hasScheduleChanges: true,
    };
  }

  // Fixed or Progressive edit with existing deposits preserved
  if (errors.startDate || errors.durationDays) {
    return {
      valid: false,
      errors,
      hasPreservedDeposits: true,
      preservedSavedCents,
      preservedDepositCount,
      remainingTargetCents,
      recalculatedFromDate: '',
      newStartDate: originalChallenge.startDate,
      newEndDate: originalChallenge.endDate,
      newDurationDays: originalChallenge.durationDays,
      futureSimulation: null,
      preservedDeposits: sortedExistingDeposits,
      beforeSummary,
      afterSummary: beforeSummary,
      hasScheduleChanges: false,
    };
  }

  const fullRange = generateScheduleDates(draft.startDate, draft.durationDays, draft.frequency);
  const targetEndDate = fullRange.endDate;

  if (targetEndDate < todayISO) {
    errors.durationDays = `A nova data final (${formatDateBR(targetEndDate)}) já passou. Estenda o prazo para incluir depósitos futuros.`;
    return {
      valid: false,
      errors,
      hasPreservedDeposits: true,
      preservedSavedCents,
      preservedDepositCount,
      remainingTargetCents,
      recalculatedFromDate: '',
      newStartDate: draft.startDate,
      newEndDate: targetEndDate,
      newDurationDays: draft.durationDays,
      futureSimulation: null,
      preservedDeposits: sortedExistingDeposits,
      beforeSummary,
      afterSummary: {
        ...beforeSummary,
        targetAmountCents: draft.targetAmountCents,
        durationDays: draft.durationDays,
        endDate: targetEndDate,
        frequency: draft.frequency,
        mode: draft.mode,
      },
      hasScheduleChanges: true,
    };
  }

  // Find the first cadence date >= todayISO and strictly after lastDepositDate (if already deposited today)
  const firstFutureCandidate = fullRange.dates.find(
    (d) => d >= todayISO && (!lastDepositDate || d > lastDepositDate)
  );

  // If no cadence slot falls strictly after lastDepositDate within targetEndDate,
  // allow targetEndDate itself if targetEndDate >= todayISO
  const recalculatedFromDate = firstFutureCandidate ?? targetEndDate;
  const futureSpanDays = Math.max(1, diffDaysISO(recalculatedFromDate, targetEndDate) + 1);

  const futureDatesCheck = generateScheduleDates(
    recalculatedFromDate,
    futureSpanDays,
    draft.frequency
  );
  if (remainingTargetCents < futureDatesCheck.dates.length) {
    errors.target = `O saldo restante (${formatBRL(remainingTargetCents)}) é menor que R$ 0,01 por parcela para ${futureDatesCheck.dates.length} depósitos futuros.`;
  }

  if (
    draft.mode === 'progressive' &&
    draft.progressiveInitialCents !== undefined &&
    draft.progressiveInitialCents > 0 &&
    futureDatesCheck.dates.length > 1 &&
    draft.progressiveInitialCents > Math.floor(remainingTargetCents / futureDatesCheck.dates.length)
  ) {
    errors.progressiveInitial = `Para crescer gradualmente nas parcelas futuras, o próximo depósito deve ser de no máximo ${formatBRL(
      Math.floor(remainingTargetCents / futureDatesCheck.dates.length)
    )}.`;
  }

  const futureSim = simulateChallengePlan({
    targetAmountCents: remainingTargetCents,
    startDate: recalculatedFromDate,
    durationDays: futureSpanDays,
    frequency: draft.frequency,
    mode: draft.mode,
    progressiveInitialCents: draft.progressiveInitialCents,
    cumulativeOffsetCents: preservedSavedCents,
  });

  const afterSummary: EditPlanSnapshotSummary = {
    targetAmountCents: draft.targetAmountCents,
    durationDays: draft.durationDays,
    startDate: draft.startDate,
    endDate: targetEndDate,
    frequency: draft.frequency,
    mode: draft.mode,
    futureInstallmentCount: futureSim.installmentCount,
    firstFutureInstallmentCents: futureSim.firstInstallmentCents,
    lastFutureInstallmentCents: futureSim.lastInstallmentCents,
    remainingToSaveCents: remainingTargetCents,
  };

  const hasScheduleChanges =
    beforeSummary.targetAmountCents !== afterSummary.targetAmountCents ||
    beforeSummary.durationDays !== afterSummary.durationDays ||
    beforeSummary.startDate !== afterSummary.startDate ||
    beforeSummary.endDate !== afterSummary.endDate ||
    beforeSummary.frequency !== afterSummary.frequency ||
    beforeSummary.mode !== afterSummary.mode ||
    beforeSummary.futureInstallmentCount !== afterSummary.futureInstallmentCount ||
    beforeSummary.firstFutureInstallmentCents !== afterSummary.firstFutureInstallmentCents;

  return {
    valid: Object.keys(errors).length === 0 && futureSim.isExactMatch,
    errors,
    hasPreservedDeposits: true,
    preservedSavedCents,
    preservedDepositCount,
    remainingTargetCents,
    recalculatedFromDate,
    newStartDate: draft.startDate,
    newEndDate: targetEndDate,
    newDurationDays: draft.durationDays,
    futureSimulation: futureSim,
    preservedDeposits: sortedExistingDeposits,
    beforeSummary,
    afterSummary,
    hasScheduleChanges,
  };
}

/**
 * Reconstructs a challenge's scheduled installments and matches them against real deposits.
 * Supports:
 *  - Fixed, Progressive, and Custom (with manual customDates) plans
 *  - Recalculated challenges (preserving historical deposits and applying new deposits to future installments)
 */
export function buildChallengeCalendarInstallments(
  challenge: Challenge,
  challengeDeposits: Deposit[],
  todayISO: string = getTodayISO()
): CalendarInstallment[] {
  const preservedSavedCents = Math.max(0, challenge.preservedSavedCents ?? 0);
  const recalcDate =
    challenge.recalculatedFromDate && isValidCalendarDateISO(challenge.recalculatedFromDate)
      ? challenge.recalculatedFromDate
      : '';

  // Case 1: Challenge was edited after deposits existed -> show preserved deposits + recalculated future schedule
  if (recalcDate && preservedSavedCents > 0) {
    const remainingTarget = Math.max(0, challenge.targetAmountCents - preservedSavedCents);
    const futureSpanDays = Math.max(1, diffDaysISO(recalcDate, challenge.endDate) + 1);

    const futureSim =
      remainingTarget > 0
        ? simulateChallengePlan({
            targetAmountCents: remainingTarget,
            startDate: recalcDate,
            durationDays: futureSpanDays,
            frequency: challenge.frequency,
            mode: challenge.mode,
            customAmountsCents: challenge.customAmountsCents,
            customDates: challenge.customDates,
            progressiveInitialCents:
              challenge.mode === 'progressive' && challenge.firstInstallmentCents > 0
                ? challenge.firstInstallmentCents
                : undefined,
            cumulativeOffsetCents: preservedSavedCents,
          })
        : null;

    const futureDatesSet = new Set((futureSim?.installments ?? []).map((i) => i.date));
    const directByDate = new Map<string, number>();
    let directSum = 0;
    let totalDeposited = 0;

    for (const dep of challengeDeposits) {
      totalDeposited += dep.amountCents;
      if (dep.scheduledDate && futureDatesSet.has(dep.scheduledDate)) {
        directByDate.set(
          dep.scheduledDate,
          (directByDate.get(dep.scheduledDate) ?? 0) + dep.amountCents
        );
        directSum += dep.amountCents;
      }
    }

    // Build preserved realized rows from historical deposits up to preservedSavedCents
    const sortedDeps = [...challengeDeposits].sort((a, b) => a.date.localeCompare(b.date));
    const preservedRows: CalendarInstallment[] = [];
    let historicalRunning = 0;
    let rowIdx = 1;

    for (const dep of sortedDeps) {
      if (dep.scheduledDate && futureDatesSet.has(dep.scheduledDate)) continue;
      if (historicalRunning >= preservedSavedCents) break;
      const portion = Math.min(dep.amountCents, preservedSavedCents - historicalRunning);
      historicalRunning += portion;
      preservedRows.push({
        index: rowIdx++,
        date: dep.date,
        plannedAmountCents: portion,
        cumulativeTargetCents: historicalRunning,
        challengeId: challenge.id,
        challengeName: challenge.name,
        challengeStatus: challenge.status,
        status: 'realizado',
        paidAmountCents: portion,
      });
    }

    let postRecalcUnallocated = Math.max(0, totalDeposited - preservedSavedCents - directSum);

    const futureRows: CalendarInstallment[] = (futureSim?.installments ?? []).map((inst) => {
      let paid = directByDate.get(inst.date) ?? 0;
      if (paid < inst.plannedAmountCents && postRecalcUnallocated > 0) {
        const needed = inst.plannedAmountCents - paid;
        const applied = Math.min(needed, postRecalcUnallocated);
        paid += applied;
        postRecalcUnallocated -= applied;
      }

      let status: InstallmentStatus;
      if (paid >= inst.plannedAmountCents || challenge.status === 'completed') {
        status = 'realizado';
      } else if (inst.date < todayISO) {
        status = 'atrasado';
      } else if (inst.date === todayISO) {
        status = 'pendente';
      } else {
        status = 'programado';
      }

      return {
        ...inst,
        index: rowIdx++,
        challengeId: challenge.id,
        challengeName: challenge.name,
        challengeStatus: challenge.status,
        status,
        paidAmountCents: paid,
      };
    });

    return [...preservedRows, ...futureRows];
  }

  // Case 2: Standard challenge (never recalculated after deposits)
  const sim = simulateChallengePlan({
    targetAmountCents: challenge.targetAmountCents,
    startDate: challenge.startDate,
    durationDays: challenge.durationDays,
    frequency: challenge.frequency,
    mode: challenge.mode,
    customAmountsCents: challenge.customAmountsCents,
    customDates: challenge.customDates,
    progressiveInitialCents:
      challenge.mode === 'progressive' && challenge.firstInstallmentCents > 0
        ? challenge.firstInstallmentCents
        : undefined,
  });

  // First match deposits explicitly linked to a scheduledDate; remaining deposits fill chronologically
  const directByDate = new Map<string, number>();
  let unallocatedCents = 0;

  for (const dep of challengeDeposits) {
    if (dep.scheduledDate && sim.installments.some((inst) => inst.date === dep.scheduledDate)) {
      directByDate.set(
        dep.scheduledDate,
        (directByDate.get(dep.scheduledDate) ?? 0) + dep.amountCents
      );
    } else {
      unallocatedCents += dep.amountCents;
    }
  }

  return sim.installments.map((inst) => {
    let paid = directByDate.get(inst.date) ?? 0;
    if (paid < inst.plannedAmountCents && unallocatedCents > 0) {
      const needed = inst.plannedAmountCents - paid;
      const applied = Math.min(needed, unallocatedCents);
      paid += applied;
      unallocatedCents -= applied;
    }

    let status: InstallmentStatus;
    if (paid >= inst.plannedAmountCents || challenge.status === 'completed') {
      status = 'realizado';
    } else if (inst.date < todayISO) {
      status = 'atrasado';
    } else if (inst.date === todayISO) {
      status = 'pendente';
    } else {
      status = 'programado';
    }

    return {
      ...inst,
      challengeId: challenge.id,
      challengeName: challenge.name,
      challengeStatus: challenge.status,
      status,
      paidAmountCents: paid,
    };
  });
}

/**
 * Finds the next unpaid scheduled deposit across all active challenges.
 */
export function findNextScheduledDeposit(
  challenges: Challenge[],
  deposits: Deposit[],
  todayISO: string = getTodayISO()
): CalendarInstallment | null {
  const activeChallenges = challenges.filter((c) => c.status === 'active');
  if (activeChallenges.length === 0) return null;

  const candidates: CalendarInstallment[] = [];
  for (const ch of activeChallenges) {
    const chDeposits = deposits.filter((d) => d.challengeId === ch.id);
    const items = buildChallengeCalendarInstallments(ch, chDeposits, todayISO);
    const nextUnpaid = items.find((item) => item.status !== 'realizado');
    if (nextUnpaid) {
      candidates.push(nextUnpaid);
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.date.localeCompare(b.date));
  return candidates[0];
}

/**
 * Computes longest & current unique-day deposit streak from real user deposits.
 */
export function computeDepositStreak(deposits: Deposit[]): {
  currentStreak: number;
  bestStreak: number;
  uniqueDepositDays: number;
} {
  if (deposits.length === 0) {
    return { currentStreak: 0, bestStreak: 0, uniqueDepositDays: 0 };
  }

  const uniqueDates = Array.from(new Set(deposits.map((d) => d.date))).sort();
  let best = 1;
  let running = 1;

  for (let i = 1; i < uniqueDates.length; i++) {
    const diff = diffDaysISO(uniqueDates[i - 1], uniqueDates[i]);
    if (diff === 1) {
      running += 1;
      if (running > best) best = running;
    } else {
      running = 1;
    }
  }

  const today = getTodayISO();
  const yesterday = addDaysISO(today, -1);
  const lastDate = uniqueDates[uniqueDates.length - 1];
  const current = lastDate === today || lastDate === yesterday ? running : 0;

  return {
    currentStreak: current,
    bestStreak: best,
    uniqueDepositDays: uniqueDates.length,
  };
}

/**
 * Computes achievements dynamically from real user Firestore data.
 * For a brand-new user with 0 records, every achievement is locked with 0 progress.
 */
export function computeAchievements(
  challenges: Challenge[],
  deposits: Deposit[],
  goals: Goal[]
): AchievementItem[] {
  const totalSavedChallenges = challenges.reduce((acc, c) => acc + c.savedAmountCents, 0);
  const totalSavedGoals = goals.reduce((acc, g) => acc + g.currentAmountCents, 0);
  const totalSavedCents = totalSavedChallenges + totalSavedGoals;
  const completedChallenges = challenges.filter((c) => c.status === 'completed').length;
  const completedGoals = goals.filter((g) => g.status === 'completed').length;
  const extraDeposits = deposits.filter((d) => d.depositType === 'extra').length;
  const { bestStreak } = computeDepositStreak(deposits);

  return [
    {
      id: 'first-challenge',
      title: 'Primeiro Planejamento',
      description: 'Crie seu primeiro desafio financeiro no SOMAÊ.',
      category: 'inicio',
      unlocked: challenges.length >= 1,
      progressCurrent: Math.min(challenges.length, 1),
      progressTarget: 1,
      progressLabel: `${Math.min(challenges.length, 1)} / 1 desafio`,
      iconKey: 'flag',
    },
    {
      id: 'first-deposit',
      title: 'Primeiro Passo',
      description: 'Registre o seu primeiro depósito em qualquer desafio.',
      category: 'inicio',
      unlocked: deposits.length >= 1,
      progressCurrent: Math.min(deposits.length, 1),
      progressTarget: 1,
      progressLabel: `${Math.min(deposits.length, 1)} / 1 depósito`,
      iconKey: 'spark',
    },
    {
      id: 'extra-deposit',
      title: 'Além do Planejado',
      description: 'Realize um depósito extra para acelerar sua meta.',
      category: 'consistencia',
      unlocked: extraDeposits >= 1,
      progressCurrent: Math.min(extraDeposits, 1),
      progressTarget: 1,
      progressLabel: `${Math.min(extraDeposits, 1)} / 1 depósito extra`,
      iconKey: 'plus',
    },
    {
      id: 'five-deposits',
      title: 'Ritmo Constante',
      description: 'Acumule 5 depósitos registrados em seus desafios.',
      category: 'consistencia',
      unlocked: deposits.length >= 5,
      progressCurrent: Math.min(deposits.length, 5),
      progressTarget: 5,
      progressLabel: `${Math.min(deposits.length, 5)} / 5 depósitos`,
      iconKey: 'flame',
    },
    {
      id: 'streak-3',
      title: 'Sequência de 3 Dias',
      description: 'Registre depósitos por 3 dias consecutivos.',
      category: 'consistencia',
      unlocked: bestStreak >= 3,
      progressCurrent: Math.min(bestStreak, 3),
      progressTarget: 3,
      progressLabel: `${Math.min(bestStreak, 3)} / 3 dias seguidos`,
      iconKey: 'flame',
    },
    {
      id: 'streak-7',
      title: 'Semana Imbatível',
      description: 'Mantenha uma sequência de 7 dias consecutivos economizando.',
      category: 'consistencia',
      unlocked: bestStreak >= 7,
      progressCurrent: Math.min(bestStreak, 7),
      progressTarget: 7,
      progressLabel: `${Math.min(bestStreak, 7)} / 7 dias seguidos`,
      iconKey: 'flame',
    },
    {
      id: 'saved-100',
      title: 'Primeira Centena',
      description: 'Alcance R$ 100,00 acumulados em economias.',
      category: 'economia',
      unlocked: totalSavedCents >= 10_000,
      progressCurrent: Math.min(totalSavedCents, 10_000),
      progressTarget: 10_000,
      progressLabel: `${formatBRL(Math.min(totalSavedCents, 10_000))} / R$ 100,00`,
      iconKey: 'coins',
    },
    {
      id: 'saved-1000',
      title: 'Marco dos R$ 1.000',
      description: 'Acumule R$ 1.000,00 entre desafios e metas pessoais.',
      category: 'economia',
      unlocked: totalSavedCents >= 100_000,
      progressCurrent: Math.min(totalSavedCents, 100_000),
      progressTarget: 100_000,
      progressLabel: `${formatBRL(Math.min(totalSavedCents, 100_000))} / R$ 1.000,00`,
      iconKey: 'coins',
    },
    {
      id: 'saved-5000',
      title: 'Reserva Sólida',
      description: 'Atinja R$ 5.000,00 economizados com disciplina.',
      category: 'economia',
      unlocked: totalSavedCents >= 500_000,
      progressCurrent: Math.min(totalSavedCents, 500_000),
      progressTarget: 500_000,
      progressLabel: `${formatBRL(Math.min(totalSavedCents, 500_000))} / R$ 5.000,00`,
      iconKey: 'crown',
    },
    {
      id: 'first-completed-challenge',
      title: 'Desafio Conquistado',
      description: 'Conclua seu primeiro desafio financeiro.',
      category: 'conclusao',
      unlocked: completedChallenges >= 1,
      progressCurrent: Math.min(completedChallenges, 1),
      progressTarget: 1,
      progressLabel: `${Math.min(completedChallenges, 1)} / 1 desafio concluído`,
      iconKey: 'trophy',
    },
    {
      id: 'three-completed-challenges',
      title: 'Mestre dos Desafios',
      description: 'Conclua 3 desafios financeiros completos.',
      category: 'conclusao',
      unlocked: completedChallenges >= 3,
      progressCurrent: Math.min(completedChallenges, 3),
      progressTarget: 3,
      progressLabel: `${Math.min(completedChallenges, 3)} / 3 desafios concluídos`,
      iconKey: 'crown',
    },
    {
      id: 'first-completed-goal',
      title: 'Objetivo Alcançado',
      description: 'Complete sua primeira meta financeira personalizada.',
      category: 'conclusao',
      unlocked: completedGoals >= 1,
      progressCurrent: Math.min(completedGoals, 1),
      progressTarget: 1,
      progressLabel: `${Math.min(completedGoals, 1)} / 1 meta alcançada`,
      iconKey: 'target',
    },
  ];
}
