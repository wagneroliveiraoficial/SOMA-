import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Calculator,
  Check,
  CheckCircle2,
  ChevronRight,
  Equal,
  Lock,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useSomae } from '../../context/SomaeContext';
import { createChallenge, updateChallengeDetails } from '../../services/firestoreService';
import {
  VALIDATION_LIMITS,
  type Challenge,
  type ChallengeFrequency,
  type ChallengeMode,
} from '../../types/somae';
import {
  centsToEditableString,
  formatBRL,
  formatBRLCompact,
  maskCurrencyDigits,
  parseBRLInputToCents,
} from '../../utils/money';
import {
  addDaysISO,
  addMonthsISO,
  computeFixedTargetFromDeposit,
  computeProgressiveTargetFromStep,
  FREQUENCY_LABELS,
  formatDateBR,
  formatShortDateBR,
  generateScheduleDates,
  getTodayISO,
  isValidCalendarDateISO,
  MODE_LABELS,
  simulateChallengeEditPlan,
  simulateChallengePlan,
  validateChallengePlanInput,
  type CustomScheduleEntry,
} from '../../utils/schedule';
import { EmptySavingsIllustration } from '../ui/EmptyIllustrations';
import { CurrencyInput, SectionHeader } from '../ui/SomaeUI';

interface CreateChallengeViewProps {
  editingChallenge?: Challenge | null;
  onSuccess: () => void;
  onCancel?: () => void;
}

interface CustomDraftRow {
  id: string;
  date: string;
  amountStr: string;
}

const DURATION_SHORTCUTS = [30, 60, 90, 180, 365, 730];

let rowSeq = 1;
function nextRowId(): string {
  rowSeq += 1;
  return `row_${rowSeq}`;
}

function formatDurationHuman(days: number): string {
  if (!Number.isFinite(days) || days <= 0) return '';
  if (days < 30) return `${days} ${days === 1 ? 'dia' : 'dias'}`;
  if (days < 365) {
    const months = Math.floor(days / 30);
    const remDays = days % 30;
    return remDays > 0
      ? `~${months} ${months === 1 ? 'mês' : 'meses'} e ${remDays}d`
      : `~${months} ${months === 1 ? 'mês' : 'meses'}`;
  }
  const years = Math.floor(days / 365);
  const remMonths = Math.round((days % 365) / 30);
  return remMonths > 0
    ? `~${years} ${years === 1 ? 'ano' : 'anos'} e ${remMonths} ${remMonths === 1 ? 'mês' : 'meses'}`
    : `~${years} ${years === 1 ? 'ano' : 'anos'}`;
}

export function CreateChallengeView({
  editingChallenge = null,
  onSuccess,
  onCancel,
}: CreateChallengeViewProps) {
  const { user, deposits, showToast } = useSomae();

  const existingDeposits = useMemo(
    () =>
      editingChallenge
        ? deposits.filter((d) => d.challengeId === editingChallenge.id)
        : [],
    [editingChallenge, deposits]
  );

  const hasPreservedDeposits = Boolean(
    editingChallenge &&
      (editingChallenge.savedAmountCents > 0 || existingDeposits.length > 0)
  );
  const preservedSavedCents = editingChallenge?.savedAmountCents ?? 0;

  const [name, setName] = useState(editingChallenge?.name ?? '');
  const [description, setDescription] = useState(editingChallenge?.description ?? '');
  const [targetInput, setTargetInput] = useState(
    editingChallenge ? centsToEditableString(editingChallenge.targetAmountCents) : ''
  );
  const [startDate, setStartDate] = useState(editingChallenge?.startDate ?? getTodayISO());
  const [durationDays, setDurationDays] = useState(
    editingChallenge ? String(editingChallenge.durationDays) : '90'
  );
  const [frequency, setFrequency] = useState<ChallengeFrequency>(
    editingChallenge?.frequency ?? 'weekly'
  );
  const [mode, setMode] = useState<ChallengeMode>(editingChallenge?.mode ?? 'fixed');

  // Fixed mode sub-option: plan by Total Target OR by Constant Deposit Value
  const [fixedInputStrategy, setFixedInputStrategy] = useState<'byTarget' | 'byDeposit'>('byTarget');
  const [fixedConstantInput, setFixedConstantInput] = useState(
    editingChallenge && editingChallenge.mode === 'fixed'
      ? centsToEditableString(editingChallenge.firstInstallmentCents)
      : ''
  );

  // Progressive mode sub-option: plan by Total Target (+ optional 1st) OR by 1st + Step
  const [progressiveStrategy, setProgressiveStrategy] = useState<'byTarget' | 'byStep'>('byTarget');
  const [progressiveInitialInput, setProgressiveInitialInput] = useState(
    editingChallenge && editingChallenge.mode === 'progressive'
      ? centsToEditableString(editingChallenge.firstInstallmentCents)
      : ''
  );
  const [progressiveStepInput, setProgressiveStepInput] = useState(
    editingChallenge && editingChallenge.mode === 'progressive' && editingChallenge.stepCents > 0
      ? centsToEditableString(editingChallenge.stepCents)
      : ''
  );

  // Custom mode manual rows (manual dates + manual amounts)
  const [customRows, setCustomRows] = useState<CustomDraftRow[]>(() => {
    if (editingChallenge && editingChallenge.mode === 'custom') {
      const amounts = editingChallenge.customAmountsCents ?? [];
      const dates = editingChallenge.customDates ?? [];
      if (amounts.length > 0) {
        const fallbackDates =
          dates.length === amounts.length
            ? dates
            : generateScheduleDates(
                editingChallenge.recalculatedFromDate || editingChallenge.startDate,
                editingChallenge.durationDays,
                editingChallenge.frequency
              ).dates;
        return amounts.map((amt, idx) => ({
          id: nextRowId(),
          date: fallbackDates[idx] ?? addDaysISO(getTodayISO(), idx * 7),
          amountStr: centsToEditableString(amt),
        }));
      }
    }
    return [];
  });

  const [simulated, setSimulated] = useState(Boolean(editingChallenge));
  const [visibleScheduleRows, setVisibleScheduleRows] = useState(60);
  const [confirmEditModalOpen, setConfirmEditModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const targetAmountCents = useMemo(() => parseBRLInputToCents(targetInput), [targetInput]);
  const parsedDuration = useMemo(() => {
    if (!durationDays.trim()) return 0;
    const n = Number(durationDays);
    return Number.isFinite(n) ? n : 0;
  }, [durationDays]);

  const progressiveInitialCents = useMemo(
    () => parseBRLInputToCents(progressiveInitialInput),
    [progressiveInitialInput]
  );

  // Minimum allowed future date when editing a challenge that already has deposits
  const minFutureCustomDate = useMemo(() => {
    if (!hasPreservedDeposits) return undefined;
    const today = getTodayISO();
    const sorted = [...existingDeposits].sort((a, b) => a.date.localeCompare(b.date));
    const lastDate = sorted[sorted.length - 1]?.date ?? '';
    return lastDate && lastDate >= today ? addDaysISO(lastDate, 1) : today;
  }, [hasPreservedDeposits, existingDeposits]);

  // Helper to seed custom rows when user switches into "Personalizada" mode
  const seedCustomRowsFromCurrentPlan = (
    baseTargetCents: number,
    baseStart: string,
    baseDays: number,
    baseFreq: ChallengeFrequency
  ) => {
    const effectiveTarget = hasPreservedDeposits
      ? Math.max(100, baseTargetCents - preservedSavedCents)
      : Math.max(100, baseTargetCents);
    const effectiveStart =
      hasPreservedDeposits && minFutureCustomDate
        ? minFutureCustomDate
        : isValidCalendarDateISO(baseStart)
          ? baseStart
          : getTodayISO();
    const effectiveDays = Math.max(1, Math.min(VALIDATION_LIMITS.MAX_DURATION_DAYS, baseDays || 30));

    const { dates } = generateScheduleDates(effectiveStart, effectiveDays, baseFreq);
    const limitedDates = dates.slice(0, Math.min(12, VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS));
    const n = Math.max(1, limitedDates.length);
    const base = Math.floor(effectiveTarget / n);
    const rem = effectiveTarget - base * n;

    setCustomRows(
      limitedDates.map((d, idx) => ({
        id: nextRowId(),
        date: d,
        amountStr: centsToEditableString(base + (idx >= n - rem ? 1 : 0)),
      }))
    );
  };

  const handleSelectMode = (nextMode: ChallengeMode) => {
    setMode(nextMode);
    setErrors((prev) => ({
      ...prev,
      custom: '',
      progressiveInitial: '',
      target: '',
    }));

    if (nextMode === 'custom' && customRows.length === 0) {
      seedCustomRowsFromCurrentPlan(targetAmountCents, startDate, parsedDuration, frequency);
    }
  };

  // Sync Meta Total when user uses Fixed -> "Valor fixo do depósito"
  const handleFixedConstantChange = (masked: string) => {
    setFixedConstantInput(masked);
    const unitCents = parseBRLInputToCents(masked);
    if (
      unitCents > 0 &&
      isValidCalendarDateISO(startDate) &&
      parsedDuration >= 1 &&
      !hasPreservedDeposits
    ) {
      const calc = computeFixedTargetFromDeposit({
        constantDepositCents: unitCents,
        startDate,
        durationDays: parsedDuration,
        frequency,
      });
      if (calc.targetAmountCents <= VALIDATION_LIMITS.MAX_CENTS) {
        setTargetInput(centsToEditableString(calc.targetAmountCents));
      }
    } else if (unitCents > 0 && hasPreservedDeposits && editingChallenge) {
      // Calculate based on future installments count
      const futureBaseDate = minFutureCustomDate || getTodayISO();
      const targetEnd = isValidCalendarDateISO(startDate)
        ? addDaysISO(startDate, Math.max(0, parsedDuration - 1))
        : editingChallenge.endDate;
      if (targetEnd >= futureBaseDate) {
        const span = Math.max(1, generateScheduleDates(futureBaseDate, Math.max(1, Math.round((new Date(targetEnd).getTime() - new Date(futureBaseDate).getTime()) / 86400000) + 1), frequency).dates.length);
        const total = preservedSavedCents + unitCents * span;
        if (total <= VALIDATION_LIMITS.MAX_CENTS) {
          setTargetInput(centsToEditableString(total));
        }
      }
    }
  };

  // Sync Meta Total when user uses Progressive -> "1º depósito + incremento"
  const syncProgressiveByStep = (initMasked: string, stepMasked: string) => {
    const a1 = parseBRLInputToCents(initMasked);
    const step = parseBRLInputToCents(stepMasked);
    if (
      a1 > 0 &&
      isValidCalendarDateISO(startDate) &&
      parsedDuration >= 1 &&
      !hasPreservedDeposits
    ) {
      const calc = computeProgressiveTargetFromStep({
        initialCents: a1,
        stepCents: step,
        startDate,
        durationDays: parsedDuration,
        frequency,
      });
      if (calc.targetAmountCents <= VALIDATION_LIMITS.MAX_CENTS) {
        setTargetInput(centsToEditableString(calc.targetAmountCents));
      }
    }
  };

  // When duration or frequency changes while in "byDeposit" or "byStep" helper mode, keep total synced
  const handleDurationChange = (nextDaysStr: string) => {
    setDurationDays(nextDaysStr);
    if (errors.durationDays) setErrors((prev) => ({ ...prev, durationDays: '' }));
    const nextDays = Number(nextDaysStr);
    if (!Number.isInteger(nextDays) || nextDays < 1 || !isValidCalendarDateISO(startDate) || hasPreservedDeposits) {
      return;
    }
    if (mode === 'fixed' && fixedInputStrategy === 'byDeposit') {
      const unitCents = parseBRLInputToCents(fixedConstantInput);
      if (unitCents > 0) {
        const calc = computeFixedTargetFromDeposit({
          constantDepositCents: unitCents,
          startDate,
          durationDays: nextDays,
          frequency,
        });
        if (calc.targetAmountCents <= VALIDATION_LIMITS.MAX_CENTS) {
          setTargetInput(centsToEditableString(calc.targetAmountCents));
        }
      }
    } else if (mode === 'progressive' && progressiveStrategy === 'byStep') {
      const a1 = parseBRLInputToCents(progressiveInitialInput);
      const step = parseBRLInputToCents(progressiveStepInput);
      if (a1 > 0) {
        const calc = computeProgressiveTargetFromStep({
          initialCents: a1,
          stepCents: step,
          startDate,
          durationDays: nextDays,
          frequency,
        });
        if (calc.targetAmountCents <= VALIDATION_LIMITS.MAX_CENTS) {
          setTargetInput(centsToEditableString(calc.targetAmountCents));
        }
      }
    }
  };

  const handleFrequencyChange = (nextFreq: ChallengeFrequency) => {
    setFrequency(nextFreq);
    if (!isValidCalendarDateISO(startDate) || !Number.isInteger(parsedDuration) || parsedDuration < 1 || hasPreservedDeposits) {
      return;
    }
    if (mode === 'fixed' && fixedInputStrategy === 'byDeposit') {
      const unitCents = parseBRLInputToCents(fixedConstantInput);
      if (unitCents > 0) {
        const calc = computeFixedTargetFromDeposit({
          constantDepositCents: unitCents,
          startDate,
          durationDays: parsedDuration,
          frequency: nextFreq,
        });
        if (calc.targetAmountCents <= VALIDATION_LIMITS.MAX_CENTS) {
          setTargetInput(centsToEditableString(calc.targetAmountCents));
        }
      }
    } else if (mode === 'progressive' && progressiveStrategy === 'byStep') {
      const a1 = parseBRLInputToCents(progressiveInitialInput);
      const step = parseBRLInputToCents(progressiveStepInput);
      if (a1 > 0) {
        const calc = computeProgressiveTargetFromStep({
          initialCents: a1,
          stepCents: step,
          startDate,
          durationDays: parsedDuration,
          frequency: nextFreq,
        });
        if (calc.targetAmountCents <= VALIDATION_LIMITS.MAX_CENTS) {
          setTargetInput(centsToEditableString(calc.targetAmountCents));
        }
      }
    }
  };

  const customEntries: CustomScheduleEntry[] = useMemo(
    () =>
      customRows.map((row) => ({
        date: row.date,
        amountCents: parseBRLInputToCents(row.amountStr),
      })),
    [customRows]
  );

  // Live edit preview when editing an existing challenge
  const editPreview = useMemo(() => {
    if (!editingChallenge) return null;
    return simulateChallengeEditPlan({
      originalChallenge: editingChallenge,
      existingDeposits,
      draft: {
        name,
        description,
        targetAmountCents,
        startDate,
        durationDays: parsedDuration,
        frequency,
        mode,
        progressiveInitialCents:
          mode === 'progressive' && progressiveInitialCents > 0
            ? progressiveInitialCents
            : undefined,
        customEntries: mode === 'custom' ? customEntries : undefined,
      },
    });
  }, [
    editingChallenge,
    existingDeposits,
    name,
    description,
    targetAmountCents,
    startDate,
    parsedDuration,
    frequency,
    mode,
    progressiveInitialCents,
    customEntries,
  ]);

  // Live simulation when creating a brand-new challenge
  const createSimulation = useMemo(() => {
    if (editingChallenge) return null;
    if (targetAmountCents <= 0) return null;

    if (mode === 'custom') {
      if (customEntries.length === 0) return null;
      return simulateChallengePlan({
        targetAmountCents,
        startDate: isValidCalendarDateISO(startDate) ? startDate : getTodayISO(),
        durationDays: Math.max(1, parsedDuration || 1),
        frequency,
        mode: 'custom',
        customEntries,
      });
    }

    if (
      !Number.isInteger(parsedDuration) ||
      parsedDuration < VALIDATION_LIMITS.MIN_DURATION_DAYS ||
      parsedDuration > VALIDATION_LIMITS.MAX_DURATION_DAYS ||
      !isValidCalendarDateISO(startDate)
    ) {
      return null;
    }

    return simulateChallengePlan({
      targetAmountCents,
      startDate,
      durationDays: parsedDuration,
      frequency,
      mode,
      progressiveInitialCents:
        mode === 'progressive' && progressiveInitialCents > 0
          ? progressiveInitialCents
          : undefined,
    });
  }, [
    editingChallenge,
    targetAmountCents,
    parsedDuration,
    startDate,
    frequency,
    mode,
    customEntries,
    progressiveInitialCents,
  ]);

  const activeSimulation = editingChallenge
    ? editPreview?.futureSimulation ?? null
    : createSimulation;

  // Custom rows reconciliation numbers
  const customExpectedTargetCents = hasPreservedDeposits
    ? Math.max(0, targetAmountCents - preservedSavedCents)
    : targetAmountCents;
  const customSumCents = useMemo(
    () => customEntries.reduce((sum, item) => sum + item.amountCents, 0),
    [customEntries]
  );
  const customDiffCents = customExpectedTargetCents - customSumCents;

  // Custom row actions
  const handleAddCustomRow = () => {
    if (customRows.length >= VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS) {
      showToast(
        'info',
        'Limite atingido',
        `O plano personalizado suporta até ${VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS} depósitos.`
      );
      return;
    }
    const lastDate = customRows[customRows.length - 1]?.date;
    let nextDate = minFutureCustomDate || (isValidCalendarDateISO(startDate) ? startDate : getTodayISO());
    if (lastDate && isValidCalendarDateISO(lastDate)) {
      nextDate =
        frequency === 'monthly'
          ? addMonthsISO(lastDate, 1)
          : addDaysISO(lastDate, frequency === 'daily' ? 1 : frequency === 'weekly' ? 7 : 14);
    }
    const suggestedAmount = customDiffCents > 0 ? customDiffCents : 1000;
    setCustomRows((prev) => [
      ...prev,
      {
        id: nextRowId(),
        date: nextDate,
        amountStr: centsToEditableString(suggestedAmount),
      },
    ]);
    setErrors((prev) => ({ ...prev, custom: '' }));
  };

  const handleRemoveCustomRow = (id: string) => {
    if (customRows.length <= 1) return;
    setCustomRows((prev) => prev.filter((r) => r.id !== id));
    setErrors((prev) => ({ ...prev, custom: '' }));
  };

  const handleSortCustomRows = () => {
    setCustomRows((prev) => [...prev].sort((a, b) => a.date.localeCompare(b.date)));
  };

  const handleDistributeCustomEvenly = () => {
    if (customRows.length === 0 || customExpectedTargetCents < customRows.length) return;
    const n = customRows.length;
    const base = Math.floor(customExpectedTargetCents / n);
    const rem = customExpectedTargetCents - base * n;
    setCustomRows((prev) =>
      prev.map((row, idx) => ({
        ...row,
        amountStr: centsToEditableString(base + (idx >= n - rem ? 1 : 0)),
      }))
    );
    setErrors((prev) => ({ ...prev, custom: '' }));
  };

  const handleAdjustLastCustomRow = () => {
    if (customRows.length === 0) return;
    const lastIdx = customRows.length - 1;
    const lastAmt = parseBRLInputToCents(customRows[lastIdx].amountStr);
    const adjusted = lastAmt + customDiffCents;
    if (adjusted < 1) {
      showToast(
        'error',
        'Não foi possível ajustar a última parcela',
        'A última parcela ficaria menor que R$ 0,01. Redistribua igualmente ou atualize a meta.'
      );
      return;
    }
    setCustomRows((prev) =>
      prev.map((row, idx) =>
        idx === lastIdx ? { ...row, amountStr: centsToEditableString(adjusted) } : row
      )
    );
    setErrors((prev) => ({ ...prev, custom: '' }));
  };

  const handleSyncTargetToCustomSum = () => {
    const newTotal = preservedSavedCents + customSumCents;
    if (newTotal <= 0 || newTotal > VALIDATION_LIMITS.MAX_CENTS) return;
    setTargetInput(centsToEditableString(newTotal));
    setErrors((prev) => ({ ...prev, custom: '', target: '' }));
  };

  const runValidation = (): boolean => {
    if (editingChallenge && editPreview) {
      setErrors(editPreview.errors);
      return editPreview.valid;
    }
    const result = validateChallengePlanInput({
      name,
      description,
      targetAmountCents,
      startDate,
      durationDays: parsedDuration,
      frequency,
      mode,
      progressiveInitialCents:
        mode === 'progressive' && progressiveInitialCents > 0
          ? progressiveInitialCents
          : undefined,
      customEntries: mode === 'custom' ? customEntries : undefined,
    });
    setErrors(result.errors);
    return result.valid && Boolean(createSimulation && createSimulation.isExactMatch);
  };

  const handleSimulate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!runValidation()) {
      showToast(
        'error',
        'Revise os campos destacados',
        'Corrija os valores ou datas inconsistentes antes de simular.'
      );
      return;
    }
    setSimulated(true);
    setVisibleScheduleRows(60);
    showToast(
      'info',
      'Simulação atualizada',
      'Confira o cronograma completo com centavos exatos antes de confirmar.'
    );
  };

  const handleRequestSave = () => {
    if (!runValidation()) {
      showToast(
        'error',
        'Planejamento inconsistente',
        'Verifique os avisos de validação antes de salvar.'
      );
      return;
    }
    if (editingChallenge) {
      setConfirmEditModalOpen(true);
    } else {
      void executeSave();
    }
  };

  const executeSave = async () => {
    if (!user) return;
    if (!runValidation()) return;

    setSubmitting(true);
    try {
      if (editingChallenge && editPreview) {
        const futureSim = editPreview.futureSimulation;
        const payload = {
          name: name.trim(),
          description: description.trim(),
          targetAmountCents,
          startDate: editPreview.newStartDate,
          endDate: editPreview.newEndDate,
          durationDays: editPreview.newDurationDays,
          frequency,
          mode,
          installmentCount: futureSim?.installmentCount ?? 1,
          firstInstallmentCents: futureSim?.firstInstallmentCents ?? 0,
          lastInstallmentCents: futureSim?.lastInstallmentCents ?? 0,
          stepCents: futureSim?.stepCents ?? 0,
          customAmountsCents:
            mode === 'custom' && futureSim
              ? futureSim.installments
                  .slice(0, VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS)
                  .map((i) => i.plannedAmountCents)
              : [],
          customDates:
            mode === 'custom' && futureSim
              ? futureSim.installments
                  .slice(0, VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS)
                  .map((i) => i.date)
              : [],
          recalculatedFromDate: editPreview.recalculatedFromDate,
          preservedSavedCents: editPreview.preservedSavedCents,
        };

        await updateChallengeDetails(user.uid, editingChallenge.id, payload);
        setConfirmEditModalOpen(false);
        showToast(
          'success',
          'Planejamento atualizado',
          editPreview.hasPreservedDeposits
            ? `Seus ${editPreview.preservedDepositCount} depósito(s) foram preservados e somente as parcelas futuras foram recalculadas.`
            : `"${payload.name}" foi atualizado com sucesso.`
        );
        onSuccess();
      } else if (createSimulation) {
        const payload = {
          name: name.trim(),
          description: description.trim(),
          targetAmountCents: createSimulation.totalPlannedCents,
          startDate: createSimulation.startDate,
          endDate: createSimulation.endDate,
          durationDays: createSimulation.durationDays,
          frequency,
          mode,
          installmentCount: createSimulation.installmentCount,
          firstInstallmentCents: createSimulation.firstInstallmentCents,
          lastInstallmentCents: createSimulation.lastInstallmentCents,
          stepCents: createSimulation.stepCents,
          customAmountsCents:
            mode === 'custom'
              ? createSimulation.installments
                  .slice(0, VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS)
                  .map((i) => i.plannedAmountCents)
              : [],
          customDates:
            mode === 'custom'
              ? createSimulation.installments
                  .slice(0, VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS)
                  .map((i) => i.date)
              : [],
          recalculatedFromDate: '',
          preservedSavedCents: 0,
        };

        await createChallenge(user.uid, payload);
        showToast('success', 'Desafio criado', `"${payload.name}" já está ativo no seu painel.`);
        onSuccess();
      }
    } catch {
      showToast(
        'error',
        'Erro ao salvar desafio',
        'Verifique os dados informados e tente novamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const chartData = useMemo(() => {
    if (!activeSimulation) return [];
    const list = activeSimulation.installments;
    const step = Math.max(1, Math.ceil(list.length / 28));
    return list
      .filter((_, idx) => idx % step === 0 || idx === list.length - 1)
      .map((inst) => ({
        label: `#${inst.index}`,
        date: formatShortDateBR(inst.date),
        valorReais: inst.plannedAmountCents / 100,
      }));
  }, [activeSimulation]);

  const totalAccumulatedInPlanCents = editingChallenge
    ? preservedSavedCents + (activeSimulation?.totalPlannedCents ?? 0)
    : activeSimulation?.totalPlannedCents ?? 0;

  const grandDifferenceCents = totalAccumulatedInPlanCents - targetAmountCents;
  const isGrandExactMatch =
    targetAmountCents > 0 &&
    grandDifferenceCents === 0 &&
    (Boolean(activeSimulation && activeSimulation.installmentCount > 0) ||
      (hasPreservedDeposits && targetAmountCents === preservedSavedCents));

  return (
    <div className="space-y-7">
      <SectionHeader
        title={editingChallenge ? 'Editar planejamento do desafio' : 'Criar novo desafio'}
        subtitle={
          editingChallenge
            ? 'Ajuste meta, prazo, frequência ou modalidade. Seus depósitos já realizados nunca serão apagados.'
            : 'Crie desafios com qualquer valor e duração nas modalidades fixa, progressiva ou personalizada, com simulação exata em centavos.'
        }
        action={
          onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-sm font-medium text-[#171717] hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0"
            >
              Voltar
            </button>
          ) : undefined
        }
      />

      {hasPreservedDeposits && (
        <div className="rounded-2xl bg-[#171717] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#F5C400]/15 text-[#F5C400] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">
                Histórico protegido: {existingDeposits.length}{' '}
                {existingDeposits.length === 1 ? 'depósito realizado' : 'depósitos realizados'} (
                {formatBRL(preservedSavedCents)})
              </p>
              <p className="text-xs text-neutral-300 mt-1 leading-relaxed">
                Ao modificar o prazo, a meta ou a modalidade, seus registros existentes permanecem
                intactos e somente os depósitos futuros são recalculados.
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right shrink-0">
            <p className="text-[11px] text-neutral-400">Saldo restante a planejar</p>
            <p className="text-lg font-bold text-[#F5C400] tabular-nums">
              {formatBRL(Math.max(0, targetAmountCents - preservedSavedCents))}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Structured 3-Step Form */}
        <form
          onSubmit={handleSimulate}
          className="xl:col-span-6 bg-white border border-neutral-200/90 rounded-2xl p-6 sm:p-7 space-y-7"
        >
          {/* Step 1: Identification */}
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#171717]">
                01. Identificação do desafio
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Dê um nome claro para o objetivo que você quer conquistar.
              </p>
            </div>

            <div>
              <label htmlFor="ch-name" className="block text-xs font-medium text-[#171717] mb-1.5">
                Nome do desafio
              </label>
              <input
                id="ch-name"
                type="text"
                maxLength={VALIDATION_LIMITS.MAX_NAME_LEN}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="Ex.: Reserva de emergência, Viagem, Entrada do carro"
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-[#171717] transition-colors focus:outline-none ${
                  errors.name
                    ? 'border-red-500'
                    : 'border-neutral-200 hover:border-neutral-300 focus:border-[#171717]'
                }`}
              />
              {errors.name && <p className="mt-1.5 text-xs text-red-600">{errors.name}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="ch-desc" className="text-xs font-medium text-[#171717]">
                  Descrição opcional
                </label>
                <span className="text-[11px] text-[#6B7280] tabular-nums">
                  {description.length}/{VALIDATION_LIMITS.MAX_DESC_LEN}
                </span>
              </div>
              <textarea
                id="ch-desc"
                rows={2}
                maxLength={VALIDATION_LIMITS.MAX_DESC_LEN}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Anote sua motivação ou uma regra pessoal para manter a constância..."
                className="w-full rounded-xl border border-neutral-200 hover:border-neutral-300 px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none resize-none transition-colors"
              />
              {errors.description && (
                <p className="mt-1.5 text-xs text-red-600">{errors.description}</p>
              )}
            </div>
          </div>

          {/* Step 2: Target & Timeline */}
          <div className="space-y-4 pt-6 border-t border-neutral-100">
            <div>
              <h2 className="text-sm font-semibold text-[#171717]">02. Meta e duração</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Escolha qualquer valor e qualquer duração para o seu desafio.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="ch-target" className="block text-xs font-medium text-[#171717] mb-1.5">
                  Valor total da meta
                </label>
                <CurrencyInput
                  id="ch-target"
                  value={targetInput}
                  onChange={(val) => {
                    setTargetInput(val);
                    if (mode === 'fixed' && fixedInputStrategy === 'byDeposit') {
                      setFixedInputStrategy('byTarget');
                    }
                    if (mode === 'progressive' && progressiveStrategy === 'byStep') {
                      setProgressiveStrategy('byTarget');
                    }
                    if (errors.target) setErrors((prev) => ({ ...prev, target: '' }));
                  }}
                  error={errors.target}
                />
              </div>

              <div>
                <label htmlFor="ch-start" className="block text-xs font-medium text-[#171717] mb-1.5">
                  Data de início{' '}
                  {hasPreservedDeposits && (
                    <span className="text-[11px] font-normal text-[#6B7280]">(origem)</span>
                  )}
                </label>
                <input
                  id="ch-start"
                  type="date"
                  value={startDate}
                  disabled={hasPreservedDeposits}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (errors.startDate) setErrors((prev) => ({ ...prev, startDate: '' }));
                  }}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-medium text-[#171717] tabular-nums focus:outline-none ${
                    hasPreservedDeposits ? 'bg-neutral-50 opacity-75 cursor-not-allowed' : ''
                  } ${
                    errors.startDate
                      ? 'border-red-500'
                      : 'border-neutral-200 hover:border-neutral-300 focus:border-[#171717]'
                  }`}
                />
                {errors.startDate && (
                  <p className="mt-1.5 text-xs text-red-600">{errors.startDate}</p>
                )}
              </div>
            </div>

            {mode !== 'custom' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="ch-days" className="text-xs font-medium text-[#171717]">
                    Prazo em dias
                  </label>
                  {parsedDuration > 0 && (
                    <span className="text-[11px] text-[#6B7280] tabular-nums">
                      {formatDurationHuman(parsedDuration)}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="ch-days"
                    type="number"
                    min={1}
                    max={VALIDATION_LIMITS.MAX_DURATION_DAYS}
                    step={1}
                    value={durationDays}
                    onChange={(e) => handleDurationChange(e.target.value)}
                    className={`w-28 rounded-xl border px-3.5 py-2.5 text-sm font-semibold text-[#171717] tabular-nums focus:outline-none ${
                      errors.durationDays
                        ? 'border-red-500'
                        : 'border-neutral-200 hover:border-neutral-300 focus:border-[#171717]'
                    }`}
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {DURATION_SHORTCUTS.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => handleDurationChange(String(d))}
                        className={`px-3 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                          parsedDuration === d
                            ? 'bg-[#171717] text-white'
                            : 'bg-[#F6F6F3] text-[#6B7280] hover:text-[#171717]'
                        }`}
                      >
                        {d >= 365 ? `${d / 365} ${d === 365 ? 'ano' : 'anos'}` : `${d} dias`}
                      </button>
                    ))}
                  </div>
                </div>
                {errors.durationDays && (
                  <p className="mt-1.5 text-xs text-red-600">{errors.durationDays}</p>
                )}
              </div>
            )}
          </div>

          {/* Step 3: Frequency & Modality */}
          <div className="space-y-4 pt-6 border-t border-neutral-100">
            <div>
              <h2 className="text-sm font-semibold text-[#171717]">
                03. Frequência e modalidade
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Escolha o ritmo dos seus depósitos e a modalidade de economia ideal.
              </p>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#171717] mb-1.5">
                Frequência dos depósitos
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['daily', 'weekly', 'biweekly', 'monthly'] as ChallengeFrequency[]).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => handleFrequencyChange(freq)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                      frequency === freq
                        ? 'border-[#171717] bg-[#171717] text-white'
                        : 'border-neutral-200 bg-white text-[#6B7280] hover:border-neutral-300 hover:text-[#171717]'
                    }`}
                  >
                    {FREQUENCY_LABELS[freq]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#171717] mb-1.5">
                Modalidade de economia
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      key: 'fixed' as ChallengeMode,
                      title: 'FIXA',
                      desc: 'Valor constante em cada depósito.',
                      Icon: Equal,
                    },
                    {
                      key: 'progressive' as ChallengeMode,
                      title: 'PROGRESSIVA',
                      desc: 'Valores aumentam gradualmente.',
                      Icon: TrendingUp,
                    },
                    {
                      key: 'custom' as ChallengeMode,
                      title: 'PERSONALIZADA',
                      desc: 'Defina manualmente datas e valores.',
                      Icon: SlidersHorizontal,
                    },
                  ]
                ).map(({ key, title, desc, Icon }) => {
                  const selected = mode === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectMode(key)}
                      className={`text-left p-4 rounded-xl border transition-all ${
                        selected
                          ? 'border-[#171717] bg-[#F5C400]/15'
                          : 'border-neutral-200 bg-white hover:border-neutral-300'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center mb-2.5 ${
                          selected
                            ? 'bg-[#171717] text-[#F5C400]'
                            : 'bg-[#F6F6F3] text-[#171717]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <p className="text-xs font-bold tracking-wide text-[#171717]">{title}</p>
                      <p className="text-[11px] text-[#6B7280] mt-1 leading-snug">{desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* FIXA Config Panel */}
            {mode === 'fixed' && (
              <div className="p-4 rounded-xl bg-[#F6F6F3] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#171717]">
                    Configuração da modalidade FIXA
                  </span>
                  <div className="inline-flex p-0.5 rounded-lg bg-white border border-neutral-200 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setFixedInputStrategy('byTarget')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                        fixedInputStrategy === 'byTarget'
                          ? 'bg-[#171717] text-white'
                          : 'text-[#6B7280] hover:text-[#171717]'
                      }`}
                    >
                      Pela meta total
                    </button>
                    <button
                      type="button"
                      onClick={() => setFixedInputStrategy('byDeposit')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                        fixedInputStrategy === 'byDeposit'
                          ? 'bg-[#171717] text-white'
                          : 'text-[#6B7280] hover:text-[#171717]'
                      }`}
                    >
                      Por valor fixo do depósito
                    </button>
                  </div>
                </div>

                {fixedInputStrategy === 'byDeposit' ? (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="ch-fixed-unit"
                      className="block text-xs font-medium text-[#171717]"
                    >
                      Valor constante de cada depósito
                    </label>
                    <CurrencyInput
                      id="ch-fixed-unit"
                      value={fixedConstantInput}
                      onChange={handleFixedConstantChange}
                      placeholder="Ex.: 50,00"
                    />
                    <p className="text-[11px] text-[#6B7280]">
                      O valor total da meta é calculado automaticamente multiplicando este valor
                      constante pela quantidade de depósitos no prazo.
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#6B7280] leading-relaxed">
                    A meta total é dividida igualmente entre todos os depósitos previstos, com
                    ajuste automático de centavos nas últimas parcelas para soma 100% exata.
                  </p>
                )}
              </div>
            )}

            {/* PROGRESSIVA Config Panel */}
            {mode === 'progressive' && (
              <div className="p-4 rounded-xl bg-[#F6F6F3] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#171717]">
                    Configuração da modalidade PROGRESSIVA
                  </span>
                  {!hasPreservedDeposits && (
                    <div className="inline-flex p-0.5 rounded-lg bg-white border border-neutral-200 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setProgressiveStrategy('byTarget')}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                          progressiveStrategy === 'byTarget'
                            ? 'bg-[#171717] text-white'
                            : 'text-[#6B7280] hover:text-[#171717]'
                        }`}
                      >
                        Pela meta total
                      </button>
                      <button
                        type="button"
                        onClick={() => setProgressiveStrategy('byStep')}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                          progressiveStrategy === 'byStep'
                            ? 'bg-[#171717] text-white'
                            : 'text-[#6B7280] hover:text-[#171717]'
                        }`}
                      >
                        1º depósito + incremento
                      </button>
                    </div>
                  )}
                </div>

                {progressiveStrategy === 'byStep' && !hasPreservedDeposits ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="ch-prog-init-step"
                        className="block text-xs font-medium text-[#171717] mb-1"
                      >
                        1º depósito
                      </label>
                      <CurrencyInput
                        id="ch-prog-init-step"
                        value={progressiveInitialInput}
                        onChange={(val) => {
                          setProgressiveInitialInput(val);
                          syncProgressiveByStep(val, progressiveStepInput);
                        }}
                        placeholder="Ex.: 10,00"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="ch-prog-step"
                        className="block text-xs font-medium text-[#171717] mb-1"
                      >
                        Incremento por depósito
                      </label>
                      <CurrencyInput
                        id="ch-prog-step"
                        value={progressiveStepInput}
                        onChange={(val) => {
                          setProgressiveStepInput(val);
                          syncProgressiveByStep(progressiveInitialInput, val);
                        }}
                        placeholder="Ex.: 5,00"
                      />
                    </div>
                    <p className="sm:col-span-2 text-[11px] text-[#6B7280]">
                      Cada parcela cresce pelo incremento escolhido e atualiza automaticamente a
                      meta exata.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="ch-prog-init"
                      className="block text-xs font-medium text-[#171717]"
                    >
                      {hasPreservedDeposits
                        ? 'Valor sugerido do próximo depósito futuro (opcional)'
                        : 'Valor sugerido do 1º depósito (opcional)'}
                    </label>
                    <CurrencyInput
                      id="ch-prog-init"
                      value={progressiveInitialInput}
                      onChange={(val) => {
                        setProgressiveInitialInput(val);
                        if (errors.progressiveInitial) {
                          setErrors((prev) => ({ ...prev, progressiveInitial: '' }));
                        }
                      }}
                      placeholder="Automático (40% da média)"
                      error={errors.progressiveInitial}
                    />
                    <p className="text-[11px] text-[#6B7280]">
                      Os valores crescem gradualmente sem nunca diminuir e fecham exatamente na meta
                      em centavos.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* PERSONALIZADA Manual Dates & Amounts Editor */}
            {mode === 'custom' && (
              <div className="p-4 rounded-xl bg-[#F6F6F3] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-[#171717] block">
                      {hasPreservedDeposits
                        ? 'Definir datas e valores dos depósitos futuros'
                        : 'Definir manualmente datas e valores dos depósitos'}
                    </span>
                    <span className="text-[11px] text-[#6B7280]">
                      {customRows.length} de {VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS} depósitos
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleSortCustomRows}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-neutral-200 text-[11px] font-medium text-[#171717] hover:bg-neutral-50 transition-colors"
                    >
                      <ArrowUpDown className="w-3 h-3" />
                      <span>Ordenar datas</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDistributeCustomEvenly}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-neutral-200 text-[11px] font-medium text-[#171717] hover:bg-neutral-50 transition-colors"
                    >
                      Distribuir igualmente
                    </button>
                    <button
                      type="button"
                      onClick={handleAddCustomRow}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#171717] text-white text-[11px] font-medium hover:bg-neutral-800 transition-colors"
                    >
                      <Plus className="w-3 h-3 text-[#F5C400]" />
                      <span>Adicionar</span>
                    </button>
                  </div>
                </div>

                {/* Reconciliation Summary Bar */}
                <div
                  className={`rounded-xl px-3.5 py-2.5 border text-xs flex flex-wrap items-center justify-between gap-2 ${
                    customDiffCents === 0 && customSumCents > 0
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-950'
                  }`}
                >
                  <div className="space-y-0.5 tabular-nums">
                    <p className="font-semibold">
                      Soma manual: {formatBRL(customSumCents)} ·{' '}
                      {hasPreservedDeposits ? 'Restante da meta' : 'Meta'}:{' '}
                      {formatBRL(customExpectedTargetCents)}
                    </p>
                    <p className="text-[11px]">
                      {customDiffCents === 0 && customSumCents > 0
                        ? 'Soma exata! Corresponde 100% à meta considerando centavos.'
                        : customDiffCents > 0
                          ? `Faltam ${formatBRL(customDiffCents)} para fechar a meta.`
                          : `Excede a meta em ${formatBRL(Math.abs(customDiffCents))}.`}
                    </p>
                  </div>

                  {customDiffCents !== 0 && customRows.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleAdjustLastCustomRow}
                        className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-[11px] font-semibold text-[#171717] hover:bg-amber-100 transition-colors"
                      >
                        Ajustar última parcela
                      </button>
                      <button
                        type="button"
                        onClick={handleSyncTargetToCustomSum}
                        className="px-2.5 py-1 rounded-lg bg-[#171717] text-[11px] font-semibold text-[#F5C400] hover:bg-neutral-800 transition-colors"
                      >
                        Usar soma como meta
                      </button>
                    </div>
                  )}
                </div>

                {errors.custom && (
                  <p className="text-xs font-medium text-red-600 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{errors.custom}</span>
                  </p>
                )}

                <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                  {customRows.map((row, idx) => {
                    const validRowDate = isValidCalendarDateISO(row.date);
                    const rowAmt = parseBRLInputToCents(row.amountStr);
                    return (
                      <div
                        key={row.id}
                        className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-white border border-neutral-200 rounded-xl px-3 py-2"
                      >
                        <span className="text-xs font-semibold text-[#6B7280] tabular-nums w-7 shrink-0">
                          #{idx + 1}
                        </span>
                        <input
                          type="date"
                          value={row.date}
                          min={minFutureCustomDate}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCustomRows((prev) =>
                              prev.map((r) => (r.id === row.id ? { ...r, date: val } : r))
                            );
                            if (errors.custom) setErrors((prev) => ({ ...prev, custom: '' }));
                          }}
                          className={`flex-1 min-w-[130px] rounded-lg border px-2.5 py-1.5 text-xs font-medium text-[#171717] tabular-nums focus:outline-none ${
                            !validRowDate
                              ? 'border-red-500'
                              : 'border-neutral-200 focus:border-[#171717]'
                          }`}
                        />
                        <div
                          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 w-32 shrink-0 ${
                            rowAmt <= 0
                              ? 'border-red-500'
                              : 'border-neutral-200 focus-within:border-[#171717]'
                          }`}
                        >
                          <span className="text-[11px] text-[#6B7280]">R$</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={row.amountStr}
                            onChange={(e) => {
                              const masked = maskCurrencyDigits(e.target.value);
                              setCustomRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, amountStr: masked } : r
                                )
                              );
                              if (errors.custom) setErrors((prev) => ({ ...prev, custom: '' }));
                            }}
                            className="w-full text-right text-xs font-semibold text-[#171717] tabular-nums focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomRow(row.id)}
                          disabled={customRows.length <= 1}
                          className="p-1.5 rounded-lg text-[#6B7280] hover:text-red-600 hover:bg-red-50 disabled:opacity-30 transition-colors shrink-0"
                          aria-label={`Remover depósito #${idx + 1}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-neutral-100 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#171717] text-white text-sm font-medium hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Calculator className="w-4 h-4 text-[#F5C400] shrink-0" />
              <span>Simular planejamento</span>
            </button>
            <button
              type="button"
              disabled={submitting || !isGrandExactMatch}
              onClick={handleRequestSave}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#E0B200] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Check className="w-4 h-4 stroke-[2.5] shrink-0" />
              <span>
                {submitting
                  ? 'Salvando...'
                  : editingChallenge
                    ? 'Revisar e salvar alterações'
                    : 'Confirmar e criar desafio'}
              </span>
            </button>
          </div>
        </form>

        {/* Complete Simulation Preview Panel */}
        <aside className="xl:col-span-6 bg-white border border-neutral-200/90 rounded-2xl p-6 sm:p-7 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#171717]">
                Simulação completa do planejamento
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                {activeSimulation
                  ? `${MODE_LABELS[mode]} · Frequência ${FREQUENCY_LABELS[frequency].toLowerCase()}`
                  : 'Preencha o valor e a duração para visualizar a simulação completa'}
              </p>
            </div>
            {activeSimulation && (
              <span className="text-xs font-semibold text-[#171717] bg-[#F6F6F3] px-3 py-1 rounded-lg tabular-nums whitespace-nowrap">
                Conclusão: {formatDateBR(activeSimulation.completionDate)}
              </span>
            )}
          </div>

          {!activeSimulation && !(hasPreservedDeposits && targetAmountCents === preservedSavedCents) ? (
            <div className="py-12 text-center px-6 rounded-xl bg-[#F6F6F3]">
              <div className="flex justify-center mb-4">
                <EmptySavingsIllustration className="w-36 h-26" />
              </div>
              <p className="text-sm font-semibold text-[#171717]">
                Pronto para simular seu plano
              </p>
              <p className="text-xs text-[#6B7280] mt-1.5 max-w-xs mx-auto leading-relaxed">
                Informe a meta, a data de início e o prazo (ou suas datas personalizadas) para ver
                todas as parcelas, datas programadas e total acumulado em centavos exatos.
              </p>
            </div>
          ) : (
            <>
              {/* Dark Highlighted 6-Metric Complete Simulation Summary */}
              <div className="rounded-2xl bg-[#171717] text-white p-5 space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-[11px] text-neutral-400">Valor total acumulado no planejamento</p>
                    <p className="text-2xl sm:text-3xl font-bold text-[#F5C400] tabular-nums mt-0.5">
                      {formatBRL(totalAccumulatedInPlanCents)}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-[11px] text-neutral-400">Valor total da meta</p>
                    <p className="text-base font-bold text-white tabular-nums mt-0.5">
                      {formatBRL(targetAmountCents)}
                    </p>
                  </div>
                </div>

                {/* Exact Centavo Verification Strip */}
                <div
                  className={`rounded-xl px-3.5 py-2 text-xs flex items-center justify-between gap-2 ${
                    isGrandExactMatch
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                      : 'bg-amber-500/15 text-amber-200 border border-amber-500/25'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    {isGrandExactMatch ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Soma exata garantida em centavos</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Diferença pendente: {formatBRL(Math.abs(grandDifferenceCents))}
                        </span>
                      </>
                    )}
                  </span>
                  <span className="tabular-nums font-semibold">
                    Diferença: {formatBRL(Math.abs(grandDifferenceCents))}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/10 text-xs tabular-nums">
                  <div>
                    <p className="text-neutral-400">
                      {hasPreservedDeposits ? 'Depósitos futuros' : 'Qtd. depósitos'}
                    </p>
                    <p className="font-semibold text-white mt-0.5">
                      {activeSimulation?.installmentCount ?? 0}x
                    </p>
                  </div>
                  <div>
                    <p className="text-neutral-400">
                      {hasPreservedDeposits ? 'Próxima parcela' : '1º depósito'}
                    </p>
                    <p className="font-semibold text-white mt-0.5">
                      {formatBRL(activeSimulation?.firstInstallmentCents ?? 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-neutral-400">Último depósito</p>
                    <p className="font-semibold text-white mt-0.5">
                      {formatBRL(activeSimulation?.lastInstallmentCents ?? 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-neutral-400">Data de conclusão</p>
                    <p className="font-semibold text-white mt-0.5">
                      {formatDateBR(
                        activeSimulation?.completionDate ?? editPreview?.newEndDate ?? ''
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {chartData.length > 1 && (
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFEFED" vertical={false} />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 10, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={(v: number) => formatBRLCompact(Math.round(v * 100))}
                        tick={{ fontSize: 10, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                        width={66}
                      />
                      <Tooltip
                        formatter={(value: unknown) => [
                          formatBRL(Math.round(Number(value) * 100)),
                          'Valor do depósito',
                        ]}
                        contentStyle={{
                          backgroundColor: '#171717',
                          border: 'none',
                          borderRadius: '10px',
                          color: '#FFFFFF',
                          fontSize: '12px',
                        }}
                        itemStyle={{ color: '#F5C400', fontWeight: 600 }}
                        labelStyle={{ color: '#A3A3A3' }}
                      />
                      <Bar dataKey="valorReais" fill="#F5C400" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Preserved Deposits + Future Schedule Table */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#171717]">
                    {hasPreservedDeposits
                      ? 'Cronograma: depósitos preservados + parcelas futuras recalculadas'
                      : 'Cronograma completo de datas e valores'}
                  </p>
                  {activeSimulation && (
                    <span className="text-[11px] text-[#6B7280] tabular-nums">
                      Média: {formatBRL(activeSimulation.averageInstallmentCents)}
                      {mode === 'progressive' && activeSimulation.stepCents > 0
                        ? ` · +${formatBRL(activeSimulation.stepCents)}/parcela`
                        : ''}
                    </span>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto border border-neutral-200 rounded-xl">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-[#F6F6F3] border-b border-neutral-200 text-[11px] text-[#6B7280] z-10">
                      <tr>
                        <th className="py-2.5 px-3 font-medium">#</th>
                        <th className="py-2.5 px-3 font-medium">Data programada</th>
                        <th className="py-2.5 px-3 font-medium text-right">Valor</th>
                        <th className="py-2.5 px-3 font-medium text-right">Acumulado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 text-xs tabular-nums">
                      {/* Preserved historical deposits shown first when editing */}
                      {hasPreservedDeposits &&
                        editPreview &&
                        editPreview.preservedDeposits.length > 0 && (() => {
                          let run = 0;
                          return editPreview.preservedDeposits.map((dep, i) => {
                            run += dep.amountCents;
                            return (
                              <tr key={dep.id} className="bg-emerald-50/50">
                                <td className="py-2 px-3 text-emerald-700 font-medium">
                                  <span className="inline-flex items-center gap-1">
                                    <Lock className="w-3 h-3" />
                                    {i + 1}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-emerald-900">
                                  {formatDateBR(dep.date)}{' '}
                                  <span className="text-[10px] text-emerald-700 font-medium">
                                    (Preservado)
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-right font-semibold text-emerald-800">
                                  {formatBRL(dep.amountCents)}
                                </td>
                                <td className="py-2 px-3 text-right text-emerald-700">
                                  {formatBRL(run)}
                                </td>
                              </tr>
                            );
                          });
                        })()}

                      {/* Recalculated / Planned Installments */}
                      {(activeSimulation?.installments ?? [])
                        .slice(0, visibleScheduleRows)
                        .map((inst) => (
                          <tr key={`${inst.index}_${inst.date}`} className="hover:bg-[#F6F6F3]/60">
                            <td className="py-2 px-3 text-[#6B7280]">
                              {(editPreview?.preservedDeposits.length ?? 0) + inst.index}
                            </td>
                            <td className="py-2 px-3 text-[#171717]">
                              {formatDateBR(inst.date)}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold text-[#171717]">
                              {formatBRL(inst.plannedAmountCents)}
                            </td>
                            <td className="py-2 px-3 text-right text-[#6B7280]">
                              {formatBRL(inst.cumulativeTargetCents)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>

                  {activeSimulation && activeSimulation.installmentCount > visibleScheduleRows && (
                    <div className="py-2.5 px-3 bg-[#F6F6F3] border-t border-neutral-200 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#6B7280]">
                        Exibindo {visibleScheduleRows} de {activeSimulation.installmentCount}{' '}
                        depósitos previstos.
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleScheduleRows((prev) =>
                            Math.min(activeSimulation.installmentCount, prev + 200)
                          )
                        }
                        className="font-semibold text-[#171717] hover:underline whitespace-nowrap"
                      >
                        Mostrar mais
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-4">
                <p className="text-xs text-[#6B7280]">
                  {editingChallenge
                    ? 'Revise as alterações antes de confirmar a atualização.'
                    : simulated
                      ? 'Simulação verificada. Confirme para iniciar o desafio.'
                      : 'Confira a simulação completa e confirme para começar.'}
                </p>
                <button
                  type="button"
                  disabled={submitting || !isGrandExactMatch}
                  onClick={handleRequestSave}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#F5C400] text-[#171717] text-xs font-semibold hover:bg-[#E0B200] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <span>
                    {submitting
                      ? 'Salvando...'
                      : editingChallenge
                        ? 'Revisar e confirmar'
                        : 'Iniciar desafio'}
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </>
          )}
        </aside>
      </div>

      {/* Before vs After Edit Confirmation Modal */}
      <AnimatePresence>
        {confirmEditModalOpen && editingChallenge && editPreview && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-confirm-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-xl rounded-2xl bg-white border border-neutral-200 p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 id="edit-confirm-title" className="text-base font-semibold text-[#171717]">
                    Confirmar alterações no planejamento
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Confira o resumo comparativo antes de aplicar as mudanças em &ldquo;{name.trim()}&rdquo;.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmEditModalOpen(false)}
                  disabled={submitting}
                  className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#171717] hover:bg-neutral-100"
                  aria-label="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {editPreview.hasPreservedDeposits && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-900 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-semibold">
                      Registros preservados: {editPreview.preservedDepositCount} depósito(s) ·{' '}
                      {formatBRL(editPreview.preservedSavedCents)}
                    </p>
                    <p className="text-emerald-800">
                      Nenhum depósito anterior será apagado. Apenas o saldo restante (
                      {formatBRL(editPreview.remainingTargetCents)}) foi redistribuído a partir de{' '}
                      {formatDateBR(editPreview.recalculatedFromDate)}.
                    </p>
                  </div>
                </div>
              )}

              {/* Before vs After Comparison Table */}
              <div className="border border-neutral-200 rounded-xl overflow-hidden text-xs">
                <div className="grid grid-cols-3 bg-[#F6F6F3] px-4 py-2.5 font-semibold text-[#6B7280] border-b border-neutral-200">
                  <span>Item</span>
                  <span>Antes</span>
                  <span className="text-[#171717]">Depois</span>
                </div>
                <div className="divide-y divide-neutral-100 tabular-nums">
                  {[
                    {
                      label: 'Meta total',
                      before: formatBRL(editPreview.beforeSummary.targetAmountCents),
                      after: formatBRL(editPreview.afterSummary.targetAmountCents),
                    },
                    {
                      label: 'Prazo / Conclusão',
                      before: `${editPreview.beforeSummary.durationDays}d · ${formatDateBR(editPreview.beforeSummary.endDate)}`,
                      after: `${editPreview.afterSummary.durationDays}d · ${formatDateBR(editPreview.afterSummary.endDate)}`,
                    },
                    {
                      label: 'Modalidade',
                      before: MODE_LABELS[editPreview.beforeSummary.mode],
                      after: MODE_LABELS[editPreview.afterSummary.mode],
                    },
                    {
                      label: 'Frequência',
                      before: FREQUENCY_LABELS[editPreview.beforeSummary.frequency],
                      after: FREQUENCY_LABELS[editPreview.afterSummary.frequency],
                    },
                    {
                      label: 'Parcelas futuras',
                      before: `${editPreview.beforeSummary.futureInstallmentCount}x`,
                      after: `${editPreview.afterSummary.futureInstallmentCount}x`,
                    },
                    {
                      label: 'Próxima parcela',
                      before: formatBRL(editPreview.beforeSummary.firstFutureInstallmentCents),
                      after: formatBRL(editPreview.afterSummary.firstFutureInstallmentCents),
                    },
                    {
                      label: 'Saldo restante',
                      before: formatBRL(editPreview.beforeSummary.remainingToSaveCents),
                      after: formatBRL(editPreview.afterSummary.remainingToSaveCents),
                    },
                  ].map((row) => {
                    const changed = row.before !== row.after;
                    return (
                      <div
                        key={row.label}
                        className={`grid grid-cols-3 px-4 py-2.5 items-center gap-2 ${
                          changed ? 'bg-[#F5C400]/10' : ''
                        }`}
                      >
                        <span className="font-medium text-[#6B7280]">{row.label}</span>
                        <span className="text-[#6B7280]">{row.before}</span>
                        <span className="font-semibold text-[#171717] inline-flex items-center gap-1">
                          {changed && <ArrowRight className="w-3 h-3 text-[#D9AB00] shrink-0" />}
                          <span>{row.after}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmEditModalOpen(false)}
                  disabled={submitting}
                  className="px-4 py-2.5 rounded-xl border border-neutral-200 text-sm font-medium text-[#171717] hover:bg-neutral-50 transition-colors"
                >
                  Voltar e ajustar
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void executeSave()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#E0B200] transition-colors disabled:opacity-60"
                >
                  <Check className="w-4 h-4 stroke-[2.5]" />
                  <span>{submitting ? 'Salvando...' : 'Confirmar alterações'}</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
