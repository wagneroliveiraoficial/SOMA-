import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Plus, Trash2 } from 'lucide-react';
import { useSomae } from '../../context/SomaeContext';
import { addDepositAtomic, deleteDepositAtomic } from '../../services/firestoreService';
import {
  VALIDATION_LIMITS,
  type Deposit,
  type DepositType,
  type NavSection,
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
  isValidCalendarDateISO,
} from '../../utils/schedule';
import { EmptyHistoryIllustration, EmptySavingsIllustration } from '../ui/EmptyIllustrations';
import { ConfirmModal, CurrencyInput, SectionHeader } from '../ui/SomaeUI';

export interface DepositPrefill {
  challengeId?: string;
  amountCents?: number;
  date?: string;
  scheduledDate?: string;
}

interface DepositsViewProps {
  prefill?: DepositPrefill | null;
  onClearPrefill?: () => void;
  onNavigate: (section: NavSection) => void;
}

export function DepositsView({ prefill, onClearPrefill, onNavigate }: DepositsViewProps) {
  const { user, challenges, deposits, showToast } = useSomae();

  const eligibleChallenges = useMemo(
    () => challenges.filter((c) => c.status !== 'completed'),
    [challenges]
  );

  const [challengeId, setChallengeId] = useState(
    prefill?.challengeId || eligibleChallenges[0]?.id || ''
  );
  const [amountInput, setAmountInput] = useState(
    prefill?.amountCents ? centsToEditableString(prefill.amountCents) : ''
  );
  const [date, setDate] = useState(prefill?.date || getTodayISO());
  const [depositType, setDepositType] = useState<DepositType>('scheduled');
  const [scheduledDate, setScheduledDate] = useState(prefill?.scheduledDate || '');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [deletingDeposit, setDeletingDeposit] = useState<Deposit | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    if (prefill) {
      if (prefill.challengeId) setChallengeId(prefill.challengeId);
      if (prefill.amountCents && prefill.amountCents > 0) {
        setAmountInput(centsToEditableString(prefill.amountCents));
      }
      if (prefill.date) setDate(prefill.date);
      if (prefill.scheduledDate) {
        setScheduledDate(prefill.scheduledDate);
        setDepositType('scheduled');
      }
      onClearPrefill?.();
    }
  }, [prefill, onClearPrefill]);

  useEffect(() => {
    if (
      eligibleChallenges.length > 0 &&
      !eligibleChallenges.some((c) => c.id === challengeId)
    ) {
      setChallengeId(eligibleChallenges[0].id);
    }
  }, [challengeId, eligibleChallenges]);

  const selectedChallenge = useMemo(
    () => challenges.find((c) => c.id === challengeId) ?? null,
    [challenges, challengeId]
  );

  const suggestedNextInstallment = useMemo(() => {
    if (!selectedChallenge) return null;
    const chDeposits = deposits.filter((d) => d.challengeId === selectedChallenge.id);
    const items = buildChallengeCalendarInstallments(selectedChallenge, chDeposits, getTodayISO());
    return items.find((i) => i.status !== 'realizado') ?? null;
  }, [selectedChallenge, deposits]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const nextErrors: Record<string, string> = {};
    const amountCents = parseBRLInputToCents(amountInput);

    if (!selectedChallenge || selectedChallenge.status === 'completed') {
      nextErrors.challengeId = 'Selecione um desafio ativo ou pausado.';
    }
    if (amountCents < 1 || amountCents > VALIDATION_LIMITS.MAX_CENTS) {
      nextErrors.amount = 'Informe um valor válido maior que R$ 0,00.';
    }
    if (!isValidCalendarDateISO(date)) {
      nextErrors.date = 'Informe uma data válida no calendário.';
    }
    if (note.trim().length > VALIDATION_LIMITS.MAX_NOTE_LEN) {
      nextErrors.note = 'A observação deve ter no máximo 300 caracteres.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !selectedChallenge) return;

    setSubmitting(true);
    try {
      await addDepositAtomic(user.uid, selectedChallenge, {
        amountCents,
        date,
        depositType,
        scheduledDate: depositType === 'scheduled' ? scheduledDate : '',
        note: note.trim(),
      });
      showToast(
        'success',
        'Depósito registrado',
        `${formatBRL(amountCents)} adicionados em "${selectedChallenge.name}".`
      );
      setAmountInput('');
      setNote('');
      setScheduledDate('');
    } catch {
      showToast('error', 'Erro ao registrar depósito', 'Tente novamente em instantes.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteDeposit = async () => {
    if (!user || !deletingDeposit) return;
    setDeleteBusy(true);
    try {
      const parent = challenges.find((c) => c.id === deletingDeposit.challengeId);
      await deleteDepositAtomic(user.uid, deletingDeposit, parent);
      showToast('info', 'Depósito removido', 'O saldo do desafio foi atualizado.');
      setDeletingDeposit(null);
    } catch {
      showToast('error', 'Erro ao remover depósito', 'Tente novamente em instantes.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Registrar depósito"
        subtitle="Lance depósitos programados, parciais ou extras para atualizar seu progresso em tempo real."
        action={
          <button
            type="button"
            onClick={() => onNavigate('historico')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-neutral-200 bg-white text-sm font-medium text-[#171717] hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Abrir histórico completo</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        }
      />

      {eligibleChallenges.length === 0 ? (
        <div className="bg-white border border-neutral-200/90 rounded-2xl px-6 py-16 text-center">
          <div className="flex justify-center mb-5">
            <EmptySavingsIllustration />
          </div>
          <h2 className="text-lg sm:text-xl font-semibold text-[#171717]">
            {challenges.length === 0
              ? 'Crie um desafio antes de registrar seu primeiro depósito'
              : 'Todos os seus desafios já foram concluídos'}
          </h2>
          <p className="text-sm text-[#6B7280] mt-2 max-w-md mx-auto leading-relaxed">
            Os depósitos ficam sempre vinculados a um desafio ativo para manter seu
            progresso exato em centavos.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('criar-desafio')}
            className="mt-7 inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#E0B200] active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
            <span>{challenges.length === 0 ? 'CRIAR MEU PRIMEIRO DESAFIO' : 'Criar novo desafio'}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Registration Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-6 bg-white border border-neutral-200 rounded-2xl p-6 space-y-5"
          >
            <div>
              <label
                htmlFor="dep-challenge"
                className="block text-xs font-medium text-[#171717] mb-1.5"
              >
                Desafio relacionado
              </label>
              <select
                id="dep-challenge"
                value={challengeId}
                onChange={(e) => {
                  setChallengeId(e.target.value);
                  setScheduledDate('');
                  if (errors.challengeId) setErrors((prev) => ({ ...prev, challengeId: '' }));
                }}
                className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
              >
                {eligibleChallenges.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.name} — {formatBRL(ch.savedAmountCents)} / {formatBRL(ch.targetAmountCents)}
                  </option>
                ))}
              </select>
              {errors.challengeId && (
                <p className="mt-1.5 text-xs text-red-600">{errors.challengeId}</p>
              )}
            </div>

            <div>
              <span className="block text-xs font-medium text-[#171717] mb-1.5">
                Tipo de depósito
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['scheduled', 'partial', 'extra'] as DepositType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setDepositType(type)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                      depositType === type
                        ? 'border-[#171717] bg-[#171717] text-white'
                        : 'border-neutral-200 bg-white text-[#6B7280] hover:text-[#171717]'
                    }`}
                  >
                    {DEPOSIT_TYPE_LABELS[type]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="dep-amount" className="text-xs font-medium text-[#171717]">
                    Valor depositado
                  </label>
                  {suggestedNextInstallment && (
                    <button
                      type="button"
                      onClick={() => {
                        const rem = Math.max(
                          1,
                          suggestedNextInstallment.plannedAmountCents -
                            suggestedNextInstallment.paidAmountCents
                        );
                        setAmountInput(centsToEditableString(rem));
                        setScheduledDate(suggestedNextInstallment.date);
                        setDepositType('scheduled');
                      }}
                      className="text-[11px] font-medium text-[#171717] underline hover:text-[#6B7280] tabular-nums"
                    >
                      Usar parcela ({formatBRL(suggestedNextInstallment.plannedAmountCents)})
                    </button>
                  )}
                </div>
                <CurrencyInput
                  id="dep-amount"
                  value={amountInput}
                  onChange={(val) => {
                    setAmountInput(val);
                    if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
                  }}
                  error={errors.amount}
                />
              </div>

              <div>
                <label htmlFor="dep-date" className="block text-xs font-medium text-[#171717] mb-1.5">
                  Data do depósito
                </label>
                <input
                  id="dep-date"
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    if (errors.date) setErrors((prev) => ({ ...prev, date: '' }));
                  }}
                  className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm text-[#171717] tabular-nums focus:border-[#171717] focus:outline-none"
                />
                {errors.date && <p className="mt-1.5 text-xs text-red-600">{errors.date}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="dep-note" className="block text-xs font-medium text-[#171717] mb-1.5">
                Observação opcional
              </label>
              <textarea
                id="dep-note"
                rows={2}
                maxLength={VALIDATION_LIMITS.MAX_NOTE_LEN}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex.: Economia do almoço, venda de item usado, bônus mensal..."
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none resize-none"
              />
              {errors.note && <p className="mt-1 text-xs text-red-600">{errors.note}</p>}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#DFB200] transition-colors disabled:opacity-60"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{submitting ? 'Registrando...' : 'Confirmar depósito'}</span>
            </button>
          </form>

          {/* Recent Deposits Summary */}
          <aside className="lg:col-span-6 bg-white border border-neutral-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-100 pb-4">
              <div>
                <h2 className="text-base font-semibold text-[#171717]">Últimos depósitos</h2>
                <p className="text-xs text-[#6B7280] mt-0.5 tabular-nums">
                  {deposits.length} registrados no total
                </p>
              </div>
              <span className="text-sm font-bold text-[#171717] tabular-nums">
                {formatBRL(deposits.reduce((s, d) => s + d.amountCents, 0))}
              </span>
            </div>

            {deposits.length === 0 ? (
              <div className="py-10 text-center rounded-xl bg-[#F6F6F3] px-4">
                <div className="flex justify-center mb-3">
                  <EmptyHistoryIllustration className="w-28 h-20" />
                </div>
                <p className="text-sm font-semibold text-[#171717]">
                  Nenhum depósito realizado ainda
                </p>
                <p className="text-xs text-[#6B7280] mt-1">
                  Use o formulário ao lado para registrar o seu primeiro depósito e dar início
                  à sua evolução.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {deposits.slice(0, 8).map((dep) => {
                  const parentChallenge = challenges.find((c) => c.id === dep.challengeId);
                  const canDelete = parentChallenge?.status !== 'completed';
                  return (
                    <li
                      key={dep.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#171717] truncate">
                          {dep.challengeName}
                        </p>
                        <p className="text-xs text-[#6B7280] mt-0.5">
                          {formatDateBR(dep.date)} · {DEPOSIT_TYPE_LABELS[dep.depositType]}
                          {dep.note ? ` · ${dep.note}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-sm font-semibold text-[#171717] tabular-nums whitespace-nowrap">
                          + {formatBRL(dep.amountCents)}
                        </span>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeletingDeposit(dep)}
                            className="p-1.5 rounded-lg text-[#6B7280] hover:text-red-600 hover:bg-red-50 transition-colors"
                            aria-label="Excluir depósito"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deletingDeposit)}
        title="Remover depósito?"
        description={
          deletingDeposit
            ? `O valor de ${formatBRL(deletingDeposit.amountCents)} será estornado do saldo do desafio "${deletingDeposit.challengeName}".`
            : ''
        }
        confirmLabel="Remover depósito"
        variant="danger"
        busy={deleteBusy}
        onConfirm={handleDeleteDeposit}
        onCancel={() => setDeletingDeposit(null)}
      />
    </div>
  );
}
