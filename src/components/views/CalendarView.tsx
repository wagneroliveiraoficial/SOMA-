import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
} from 'lucide-react';
import { useSomae } from '../../context/SomaeContext';
import { addDepositAtomic } from '../../services/firestoreService';
import type {
  CalendarInstallment,
  Deposit,
  DepositType,
  InstallmentStatus,
  NavSection,
} from '../../types/somae';
import {
  centsToEditableString,
  formatBRL,
  parseBRLInputToCents,
} from '../../utils/money';
import {
  buildChallengeCalendarInstallments,
  DEPOSIT_TYPE_LABELS,
  formatDateBR,
  getTodayISO,
} from '../../utils/schedule';
import { EmptyCalendarIllustration } from '../ui/EmptyIllustrations';
import { CurrencyInput, SectionHeader } from '../ui/SomaeUI';

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAYS_SUN = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAYS_MON = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

const STATUS_META: Record<
  InstallmentStatus,
  { label: string; dotClass: string; textClass: string }
> = {
  realizado: {
    label: 'Realizado',
    dotClass: 'bg-emerald-600',
    textClass: 'text-emerald-700',
  },
  programado: {
    label: 'Programado',
    dotClass: 'bg-[#F5C400]',
    textClass: 'text-[#171717]',
  },
  pendente: {
    label: 'Pendente',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-700',
  },
  atrasado: {
    label: 'Atrasado',
    dotClass: 'bg-red-600',
    textClass: 'text-red-600',
  },
};

export function CalendarView({ onNavigate }: { onNavigate: (section: NavSection) => void }) {
  const { user, profile, challenges, deposits, showToast } = useSomae();

  const todayISO = getTodayISO();
  const [todayYear, todayMonth] = todayISO.split('-').map(Number);

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth - 1); // 0-indexed
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [challengeFilter, setChallengeFilter] = useState<string>('all');

  // Direct deposit registration state from calendar
  const [quickForm, setQuickForm] = useState<{
    challengeId: string;
    amountInput: string;
    scheduledDate: string;
    depositType: DepositType;
    note: string;
  } | null>(null);
  const [savingQuick, setSavingQuick] = useState(false);

  const weekStartsOnMonday = profile?.weekStartsOnMonday ?? false;
  const weekdayLabels = weekStartsOnMonday ? WEEKDAYS_MON : WEEKDAYS_SUN;

  const filteredChallenges = useMemo(
    () =>
      challengeFilter === 'all'
        ? challenges
        : challenges.filter((c) => c.id === challengeFilter),
    [challenges, challengeFilter]
  );

  const allInstallments = useMemo(() => {
    const list: CalendarInstallment[] = [];
    for (const ch of filteredChallenges) {
      const chDeposits = deposits.filter((d) => d.challengeId === ch.id);
      const items = buildChallengeCalendarInstallments(ch, chDeposits, todayISO);
      list.push(...items);
    }
    return list;
  }, [filteredChallenges, deposits, todayISO]);

  const installmentsByDate = useMemo(() => {
    const map = new Map<string, CalendarInstallment[]>();
    for (const inst of allInstallments) {
      const existing = map.get(inst.date) ?? [];
      existing.push(inst);
      map.set(inst.date, existing);
    }
    return map;
  }, [allInstallments]);

  const depositsByDate = useMemo(() => {
    const map = new Map<string, Deposit[]>();
    for (const dep of deposits) {
      if (challengeFilter !== 'all' && dep.challengeId !== challengeFilter) continue;
      const existing = map.get(dep.date) ?? [];
      existing.push(dep);
      map.set(dep.date, existing);
    }
    return map;
  }, [deposits, challengeFilter]);

  // Build calendar cells for current month
  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    let startOffset = firstDay.getDay(); // 0 = Sun
    if (weekStartsOnMonday) {
      startOffset = (startOffset + 6) % 7;
    }

    const cells: Array<{ iso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ iso: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const m = String(viewMonth + 1).padStart(2, '0');
      const dayStr = String(d).padStart(2, '0');
      cells.push({ iso: `${viewYear}-${m}-${dayStr}`, dayNum: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ iso: null, dayNum: null });
    }
    return cells;
  }, [viewYear, viewMonth, weekStartsOnMonday]);

  const monthSummary = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    const counts = { realizado: 0, programado: 0, pendente: 0, atrasado: 0 };
    for (const inst of allInstallments) {
      if (inst.date.startsWith(prefix)) {
        counts[inst.status] += 1;
      }
    }
    return counts;
  }, [allInstallments, viewYear, viewMonth]);

  const selectedInstallments = installmentsByDate.get(selectedDate) ?? [];
  const selectedDeposits = depositsByDate.get(selectedDate) ?? [];

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    setViewYear(todayYear);
    setViewMonth(todayMonth - 1);
    setSelectedDate(todayISO);
  };

  const openQuickDepositForInstallment = (inst: CalendarInstallment) => {
    const remaining = Math.max(100, inst.plannedAmountCents - inst.paidAmountCents);
    setQuickForm({
      challengeId: inst.challengeId,
      amountInput: centsToEditableString(remaining),
      scheduledDate: inst.date,
      depositType: 'scheduled',
      note: '',
    });
  };

  const openFreeDepositForDate = () => {
    const active = challenges.find((c) => c.status !== 'completed');
    if (!active) return;
    setQuickForm({
      challengeId: active.id,
      amountInput: '',
      scheduledDate: '',
      depositType: 'extra',
      note: '',
    });
  };

  const handleQuickDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !quickForm) return;
    const challenge = challenges.find((c) => c.id === quickForm.challengeId);
    const amountCents = parseBRLInputToCents(quickForm.amountInput);
    if (!challenge || challenge.status === 'completed') {
      showToast('error', 'Desafio indisponível', 'Selecione um desafio ativo ou pausado.');
      return;
    }
    if (amountCents < 1) {
      showToast('error', 'Valor inválido', 'Informe um valor maior que R$ 0,00.');
      return;
    }

    setSavingQuick(true);
    try {
      await addDepositAtomic(user.uid, challenge, {
        amountCents,
        date: selectedDate,
        depositType: quickForm.depositType,
        scheduledDate: quickForm.scheduledDate,
        note: quickForm.note.trim(),
      });
      showToast(
        'success',
        'Depósito registrado pelo calendário',
        `${formatBRL(amountCents)} registrados em ${formatDateBR(selectedDate)}.`
      );
      setQuickForm(null);
    } catch {
      showToast('error', 'Erro ao registrar depósito', 'Tente novamente em instantes.');
    } finally {
      setSavingQuick(false);
    }
  };

  const activeChallenges = challenges.filter((c) => c.status !== 'completed');

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Calendário financeiro"
        subtitle="Acompanhe depósitos programados, realizados, pendentes e atrasados e registre diretamente pelo dia."
        action={
          challenges.length > 0 ? (
            <select
              value={challengeFilter}
              onChange={(e) => setChallengeFilter(e.target.value)}
              aria-label="Filtrar calendário por desafio"
              className="rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-[#171717] focus:border-[#171717] focus:outline-none"
            >
              <option value="all">Todos os desafios</option>
              {challenges.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </select>
          ) : undefined
        }
      />

      {challenges.length === 0 ? (
        <div className="bg-white border border-neutral-200/90 rounded-2xl px-6 py-16 text-center">
          <div className="flex justify-center mb-5">
            <EmptyCalendarIllustration />
          </div>
          <h2 className="text-lg sm:text-xl font-semibold text-[#171717]">
            Seu calendário financeiro espera o primeiro plano
          </h2>
          <p className="text-sm text-[#6B7280] mt-2 max-w-md mx-auto leading-relaxed">
            Ao criar um desafio, todas as datas de depósito aparecem automaticamente aqui
            para você acompanhar cada conquista e registrar em um clique.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('criar-desafio')}
            className="mt-7 inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#E0B200] active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
            <span>CRIAR MEU PRIMEIRO DESAFIO</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Calendar Grid */}
          <section className="xl:col-span-8 bg-white border border-neutral-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-2 rounded-lg border border-neutral-200 text-[#171717] hover:bg-neutral-50 transition-colors"
                  aria-label="Mês anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <h2 className="text-base font-semibold text-[#171717] min-w-36 text-center">
                  {MONTH_NAMES_PT[viewMonth]} {viewYear}
                </h2>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-2 rounded-lg border border-neutral-200 text-[#171717] hover:bg-neutral-50 transition-colors"
                  aria-label="Próximo mês"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleGoToday}
                className="px-3.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-[#171717] hover:bg-neutral-50 transition-colors whitespace-nowrap"
              >
                Ir para hoje
              </button>
            </div>

            {/* Accessible Legend with Monthly Counts */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#6B7280] pb-3 border-b border-neutral-100 tabular-nums">
              {(['realizado', 'programado', 'pendente', 'atrasado'] as InstallmentStatus[]).map(
                (st) => (
                  <div key={st} className="inline-flex items-center gap-1.5">
                    <span className={`w-2.5 h-2.5 rounded-sm ${STATUS_META[st].dotClass}`} />
                    <span>
                      {STATUS_META[st].label}:{' '}
                      <strong className="font-semibold text-[#171717]">{monthSummary[st]}</strong>
                    </span>
                  </div>
                )
              )}
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {weekdayLabels.map((wd) => (
                <div key={wd} className="py-1.5 text-xs font-medium text-[#6B7280]">
                  {wd}
                </div>
              ))}

              {/* Day Cells */}
              {calendarCells.map((cell, idx) => {
                if (!cell.iso || cell.dayNum === null) {
                  return <div key={`empty_${idx}`} className="min-h-[72px] sm:min-h-[92px] rounded-xl" />;
                }

                const dayInsts = installmentsByDate.get(cell.iso) ?? [];
                const dayDeps = depositsByDate.get(cell.iso) ?? [];
                const isSelected = cell.iso === selectedDate;
                const isToday = cell.iso === todayISO;

                // Build unified list of deposit items to display inside the calendar cell
                const cellItems: Array<{
                  key: string;
                  amountCents: number;
                  status: InstallmentStatus;
                  label: string;
                }> = dayInsts.map((inst) => ({
                  key: `inst_${inst.challengeId}_${inst.index}`,
                  amountCents: inst.plannedAmountCents,
                  status: inst.status,
                  label: `${inst.challengeName}: ${formatBRL(inst.plannedAmountCents)} (${STATUS_META[inst.status].label})`,
                }));

                // Include extra/unscheduled deposits made on days without a matching installment
                const scheduledChallengeIds = new Set(dayInsts.map((i) => i.challengeId));
                for (const dep of dayDeps) {
                  if (dep.depositType === 'extra' || !scheduledChallengeIds.has(dep.challengeId)) {
                    cellItems.push({
                      key: `dep_${dep.id}`,
                      amountCents: dep.amountCents,
                      status: 'realizado',
                      label: `${dep.challengeName} (${DEPOSIT_TYPE_LABELS[dep.depositType]}): ${formatBRL(dep.amountCents)}`,
                    });
                  }
                }

                const dayTotalCents = cellItems.reduce((sum, item) => sum + item.amountCents, 0);
                const cellTooltip =
                  cellItems.length > 0
                    ? `${formatDateBR(cell.iso)} — ${cellItems.map((i) => i.label).join(' | ')}`
                    : formatDateBR(cell.iso);

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    title={cellTooltip}
                    onClick={() => {
                      setSelectedDate(cell.iso!);
                      setQuickForm(null);
                    }}
                    className={`min-h-[72px] sm:min-h-[92px] rounded-xl border p-1.5 sm:p-2 flex flex-col justify-between text-left transition-colors overflow-hidden ${
                      isSelected
                        ? 'border-[#171717] bg-[#F5C400]/15'
                        : isToday
                          ? 'border-[#F5C400] bg-white'
                          : 'border-neutral-100 bg-white hover:border-neutral-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span
                        className={`text-xs font-semibold tabular-nums leading-none ${
                          isSelected || isToday ? 'text-[#171717]' : 'text-[#6B7280]'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {isToday && (
                        <span className="text-[9px] sm:text-[10px] font-semibold text-[#171717] leading-none">
                          Hoje
                        </span>
                      )}
                    </div>

                    {cellItems.length > 0 && (
                      <div className="w-full space-y-1 mt-1">
                        {/* Mobile compact view: show exact deposit amount (or day total if multiple) */}
                        <div className="sm:hidden">
                          <div className="flex items-center gap-1">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                STATUS_META[cellItems[0].status].dotClass
                              }`}
                            />
                            <span
                              className={`text-[10px] font-semibold tabular-nums truncate leading-tight ${
                                STATUS_META[cellItems[0].status].textClass
                              }`}
                            >
                              {formatBRL(dayTotalCents).replace('R$\u00a0', 'R$')}
                            </span>
                          </div>
                          {cellItems.length > 1 && (
                            <span className="block text-[9px] text-[#6B7280] leading-none mt-0.5 tabular-nums">
                              {cellItems.length} dep.
                            </span>
                          )}
                        </div>

                        {/* Tablet & Desktop view: show each deposit value individually (up to 2, plus overflow count) */}
                        <div className="hidden sm:flex sm:flex-col gap-1">
                          {cellItems.slice(0, 2).map((item) => (
                            <div
                              key={item.key}
                              className="flex items-center gap-1.5 rounded-md bg-[#F6F6F3] px-1.5 py-0.5 min-w-0"
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  STATUS_META[item.status].dotClass
                                }`}
                              />
                              <span
                                className={`text-[10px] font-semibold tabular-nums truncate leading-tight ${
                                  STATUS_META[item.status].textClass
                                }`}
                              >
                                {formatBRL(item.amountCents)}
                              </span>
                            </div>
                          ))}
                          {cellItems.length > 2 && (
                            <span className="text-[10px] font-medium text-[#6B7280] px-1 leading-none tabular-nums">
                              +{cellItems.length - 2} ({formatBRL(dayTotalCents)})
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Day Detail + Direct Deposit Registration */}
          <aside className="xl:col-span-4 bg-white border border-neutral-200 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-3 border-b border-neutral-100 pb-4">
              <div>
                <p className="text-xs text-[#6B7280]">Dia selecionado</p>
                <h3 className="text-lg font-semibold text-[#171717] tabular-nums">
                  {formatDateBR(selectedDate)}
                </h3>
              </div>
              {activeChallenges.length > 0 && !quickForm && (
                <button
                  type="button"
                  onClick={openFreeDepositForDate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#171717] text-white text-xs font-medium hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Depositar</span>
                </button>
              )}
            </div>

            {quickForm && (
              <form
                onSubmit={handleQuickDepositSubmit}
                className="p-4 rounded-xl bg-[#F8F8F6] border border-neutral-200 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#171717]">
                    Registrar depósito em {formatDateBR(selectedDate)}
                  </p>
                  <button
                    type="button"
                    onClick={() => setQuickForm(null)}
                    className="text-xs text-[#6B7280] hover:text-[#171717]"
                  >
                    Fechar
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Desafio
                  </label>
                  <select
                    value={quickForm.challengeId}
                    onChange={(e) =>
                      setQuickForm((prev) =>
                        prev ? { ...prev, challengeId: e.target.value } : null
                      )
                    }
                    className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-[#171717]"
                  >
                    {activeChallenges.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Valor
                  </label>
                  <CurrencyInput
                    value={quickForm.amountInput}
                    onChange={(val) =>
                      setQuickForm((prev) => (prev ? { ...prev, amountInput: val } : null))
                    }
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Observação opcional
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={quickForm.note}
                    onChange={(e) =>
                      setQuickForm((prev) => (prev ? { ...prev, note: e.target.value } : null))
                    }
                    placeholder="Opcional..."
                    className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-[#171717]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingQuick}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#F5C400] text-[#171717] text-xs font-semibold hover:bg-[#DFB200] transition-colors disabled:opacity-60"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingQuick ? 'Registrando...' : 'Confirmar depósito'}</span>
                </button>
              </form>
            )}

            {/* Scheduled Installments on Selected Date */}
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#171717]">
                Parcelas previstas ({selectedInstallments.length})
              </p>
              {selectedInstallments.length === 0 ? (
                <p className="text-xs text-[#6B7280]">
                  Nenhuma parcela programada para esta data.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {selectedInstallments.map((inst) => (
                    <div
                      key={`${inst.challengeId}_${inst.index}`}
                      className="p-3.5 rounded-xl border border-neutral-200 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#171717] truncate">
                            {inst.challengeName}
                          </p>
                          <p className="text-[11px] text-[#6B7280] tabular-nums">
                            Parcela #{inst.index} · Previsto: {formatBRL(inst.plannedAmountCents)}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${STATUS_META[inst.status].textClass}`}
                        >
                          {inst.status === 'realizado' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {inst.status === 'atrasado' && <AlertCircle className="w-3.5 h-3.5" />}
                          {inst.status === 'pendente' && <Clock className="w-3.5 h-3.5" />}
                          {STATUS_META[inst.status].label}
                        </span>
                      </div>

                      {inst.status !== 'realizado' && inst.challengeStatus !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => openQuickDepositForInstallment(inst)}
                          className="w-full py-2 rounded-lg bg-[#F5C400] text-[#171717] text-xs font-semibold hover:bg-[#DFB200] transition-colors"
                        >
                          Registrar este depósito
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Real Deposits Recorded on Selected Date */}
            <div className="space-y-3 pt-4 border-t border-neutral-100">
              <p className="text-xs font-semibold text-[#171717]">
                Depósitos realizados neste dia ({selectedDeposits.length})
              </p>
              {selectedDeposits.length === 0 ? (
                <p className="text-xs text-[#6B7280]">
                  Nenhum depósito lançado nesta data.
                </p>
              ) : (
                <ul className="divide-y divide-neutral-100">
                  {selectedDeposits.map((dep) => (
                    <li
                      key={dep.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#171717] truncate">
                          {dep.challengeName}
                        </p>
                        <p className="text-[11px] text-[#6B7280]">
                          {DEPOSIT_TYPE_LABELS[dep.depositType]}
                          {dep.note ? ` · ${dep.note}` : ''}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        + {formatBRL(dep.amountCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
