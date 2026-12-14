import { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Pause,
  Play,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useSomae } from '../../context/SomaeContext';
import {
  deleteChallengeAndDeposits,
  updateChallengeStatus,
} from '../../services/firestoreService';
import type { Challenge, ChallengeStatus, NavSection } from '../../types/somae';
import { calculatePercent, formatBRL } from '../../utils/money';
import {
  buildChallengeCalendarInstallments,
  CHALLENGE_STATUS_LABELS,
  FREQUENCY_LABELS,
  formatDateBR,
  MODE_LABELS,
} from '../../utils/schedule';
import { EmptySavingsIllustration } from '../ui/EmptyIllustrations';
import { AnimatedProgressBar, ConfirmModal, SectionHeader } from '../ui/SomaeUI';
import { CreateChallengeView } from './CreateChallengeView';

interface ChallengesViewProps {
  onNavigate: (section: NavSection) => void;
  onQuickDeposit: (params: { challengeId: string }) => void;
}

type StatusFilter = 'all' | ChallengeStatus;

export function ChallengesView({ onNavigate, onQuickDeposit }: ChallengesViewProps) {
  const { user, challenges, deposits, showToast } = useSomae();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingChallenge, setEditingChallenge] = useState<Challenge | null>(null);
  const [expandedScheduleId, setExpandedScheduleId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    type: 'pause' | 'resume' | 'complete' | 'delete';
    challenge: Challenge;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return challenges.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [challenges, statusFilter, searchQuery]);

  if (editingChallenge) {
    return (
      <CreateChallengeView
        editingChallenge={editingChallenge}
        onSuccess={() => setEditingChallenge(null)}
        onCancel={() => setEditingChallenge(null)}
      />
    );
  }

  const handleConfirmAction = async () => {
    if (!user || !confirmState) return;
    setActionBusy(true);
    const { type, challenge } = confirmState;
    try {
      if (type === 'pause') {
        await updateChallengeStatus(user.uid, challenge.id, 'paused');
        showToast('info', 'Desafio pausado', `"${challenge.name}" foi pausado.`);
      } else if (type === 'resume') {
        await updateChallengeStatus(user.uid, challenge.id, 'active');
        showToast('success', 'Desafio retomado', `"${challenge.name}" voltou a ficar ativo.`);
      } else if (type === 'complete') {
        await updateChallengeStatus(user.uid, challenge.id, 'completed');
        showToast('success', 'Desafio concluído', `Parabéns por concluir "${challenge.name}"!`);
      } else if (type === 'delete') {
        const related = deposits.filter((d) => d.challengeId === challenge.id);
        await deleteChallengeAndDeposits(user.uid, challenge.id, related);
        showToast('info', 'Desafio excluído', `"${challenge.name}" e seus depósitos foram removidos.`);
      }
      setConfirmState(null);
    } catch {
      showToast('error', 'Não foi possível concluir a ação', 'Tente novamente em instantes.');
    } finally {
      setActionBusy(false);
    }
  };

  const confirmCopy = confirmState
    ? {
        pause: {
          title: 'Pausar desafio?',
          description: `O desafio "${confirmState.challenge.name}" ficará pausado e seus lembretes serão suspensos até você retomá-lo.`,
          confirmLabel: 'Pausar desafio',
          variant: 'primary' as const,
        },
        resume: {
          title: 'Retomar desafio?',
          description: `O desafio "${confirmState.challenge.name}" voltará a ficar ativo no seu painel e calendário.`,
          confirmLabel: 'Retomar desafio',
          variant: 'primary' as const,
        },
        complete: {
          title: 'Concluir desafio?',
          description: `Ao marcar "${confirmState.challenge.name}" como concluído, ele entrará no seu histórico de conquistas e não poderá mais ser editado.`,
          confirmLabel: 'Confirmar conclusão',
          variant: 'primary' as const,
        },
        delete: {
          title: 'Excluir desafio permanentemente?',
          description: `Isso excluirá "${confirmState.challenge.name}" e todos os depósitos vinculados a ele. Esta ação não pode ser desfeita.`,
          confirmLabel: 'Excluir desafio',
          variant: 'danger' as const,
        },
      }[confirmState.type]
    : null;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Meus desafios"
        subtitle="Gerencie todos os seus desafios financeiros sem limite de quantidade."
        action={
          <button
            type="button"
            onClick={() => onNavigate('criar-desafio')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#E0B200] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
            <span>Criar novo desafio</span>
          </button>
        }
      />

      {challenges.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-neutral-200/90 self-start">
            {(
              [
                { key: 'all', label: 'Todos' },
                { key: 'active', label: 'Ativos' },
                { key: 'paused', label: 'Pausados' },
                { key: 'completed', label: 'Concluídos' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === tab.key
                    ? 'bg-[#171717] text-white'
                    : 'text-[#6B7280] hover:text-[#171717]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar desafio..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
            />
          </div>
        </div>
      )}

      {challenges.length === 0 ? (
        <div className="bg-white border border-neutral-200/90 rounded-2xl px-6 py-16 text-center">
          <div className="flex justify-center mb-6">
            <EmptySavingsIllustration />
          </div>
          <h2 className="text-lg sm:text-xl font-semibold text-[#171717] max-w-md mx-auto [text-wrap:balance]">
            Você ainda não tem desafios. Que tal começar a economizar?
          </h2>
          <p className="text-sm text-[#6B7280] mt-2.5 max-w-md mx-auto leading-relaxed">
            Cada objetivo financeiro fica mais leve quando dividido em depósitos regulares.
            Crie quantos desafios quiser no seu ritmo.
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
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-neutral-200/90 rounded-2xl p-12 text-center">
          <p className="text-sm font-semibold text-[#171717]">
            Nenhum desafio encontrado com este filtro.
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('all');
              setSearchQuery('');
            }}
            className="mt-3 text-xs font-medium text-[#171717] underline"
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((challenge) => {
            const remainingCents = Math.max(
              0,
              challenge.targetAmountCents - challenge.savedAmountCents
            );
            const pct = calculatePercent(
              challenge.savedAmountCents,
              challenge.targetAmountCents
            );

            return (
              <article
                key={challenge.id}
                className="bg-white border border-neutral-200/90 hover:border-neutral-300 rounded-2xl p-6 flex flex-col justify-between gap-5 transition-colors"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold text-[#171717] truncate">
                        {challenge.name}
                      </h2>
                      <p className="text-xs text-[#6B7280] mt-0.5">
                        {MODE_LABELS[challenge.mode]} · {FREQUENCY_LABELS[challenge.frequency]} ·{' '}
                        {challenge.durationDays} dias
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                        challenge.status === 'completed'
                          ? 'text-emerald-700'
                          : challenge.status === 'paused'
                            ? 'text-amber-700'
                            : 'text-[#171717]'
                      }`}
                    >
                      {CHALLENGE_STATUS_LABELS[challenge.status]}
                    </span>
                  </div>

                  {challenge.description && (
                    <p className="text-xs text-[#6B7280] leading-relaxed">
                      {challenge.description}
                    </p>
                  )}

                  {/* Progress block */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <span className="text-[11px] text-[#6B7280] block">Economizado</span>
                        <span className="text-2xl font-bold text-[#171717] tabular-nums">
                          {formatBRL(challenge.savedAmountCents)}
                        </span>
                      </div>
                      <span className="text-sm font-bold text-[#171717] tabular-nums">
                        {pct.toFixed(1).replace('.', ',')}%
                      </span>
                    </div>
                    <AnimatedProgressBar
                      percent={pct}
                      tone={challenge.status === 'completed' ? 'emerald' : 'yellow'}
                      heightClass="h-2.5"
                    />
                  </div>

                  {/* Structured details */}
                  <dl className="grid grid-cols-3 gap-3 pt-3 border-t border-neutral-100 text-xs">
                    <div>
                      <dt className="text-[#6B7280]">Meta</dt>
                      <dd className="font-semibold text-[#171717] tabular-nums mt-0.5">
                        {formatBRL(challenge.targetAmountCents)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280]">Restante</dt>
                      <dd className="font-semibold text-[#171717] tabular-nums mt-0.5">
                        {formatBRL(remainingCents)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280]">Conclusão</dt>
                      <dd className="font-semibold text-[#171717] tabular-nums mt-0.5">
                        {formatDateBR(challenge.endDate)}
                      </dd>
                    </div>
                  </dl>

                  {challenge.recalculatedFromDate && (challenge.preservedSavedCents ?? 0) > 0 && (
                    <p className="text-[11px] text-[#6B7280] bg-[#F6F6F3] rounded-lg px-3 py-1.5">
                      Planejamento ajustado a partir de {formatDateBR(challenge.recalculatedFromDate)}{' '}
                      preservando {formatBRL(challenge.preservedSavedCents ?? 0)} já depositados.
                    </p>
                  )}

                  {/* Expandable Installment Schedule */}
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedScheduleId((prev) =>
                          prev === challenge.id ? null : challenge.id
                        )
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#171717] hover:underline"
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#6B7280]" />
                      <span>
                        {expandedScheduleId === challenge.id
                          ? 'Ocultar cronograma'
                          : 'Ver cronograma de depósitos'}
                      </span>
                      {expandedScheduleId === challenge.id ? (
                        <ChevronUp className="w-3.5 h-3.5 text-[#6B7280]" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-[#6B7280]" />
                      )}
                    </button>

                    {expandedScheduleId === challenge.id && (() => {
                      const chDeposits = deposits.filter((d) => d.challengeId === challenge.id);
                      const items = buildChallengeCalendarInstallments(challenge, chDeposits);
                      return (
                        <div className="mt-3 max-h-52 overflow-y-auto border border-neutral-200 rounded-xl">
                          <table className="w-full text-left border-collapse text-xs tabular-nums">
                            <thead className="sticky top-0 bg-[#F6F6F3] border-b border-neutral-200 text-[11px] text-[#6B7280]">
                              <tr>
                                <th className="py-2 px-3 font-medium">#</th>
                                <th className="py-2 px-3 font-medium">Data</th>
                                <th className="py-2 px-3 font-medium text-right">Valor</th>
                                <th className="py-2 px-3 font-medium text-right">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-100">
                              {items.slice(0, 80).map((inst) => (
                                <tr key={`${inst.index}_${inst.date}`}>
                                  <td className="py-1.5 px-3 text-[#6B7280]">{inst.index}</td>
                                  <td className="py-1.5 px-3 text-[#171717]">
                                    {formatDateBR(inst.date)}
                                  </td>
                                  <td className="py-1.5 px-3 text-right font-semibold text-[#171717]">
                                    {formatBRL(inst.plannedAmountCents)}
                                  </td>
                                  <td className="py-1.5 px-3 text-right">
                                    <span
                                      className={`font-medium ${
                                        inst.status === 'realizado'
                                          ? 'text-emerald-700'
                                          : inst.status === 'atrasado'
                                            ? 'text-red-600'
                                            : inst.status === 'pendente'
                                              ? 'text-amber-700'
                                              : 'text-[#6B7280]'
                                      }`}
                                    >
                                      {inst.status === 'realizado'
                                        ? 'Realizado'
                                        : inst.status === 'atrasado'
                                          ? 'Atrasado'
                                          : inst.status === 'pendente'
                                            ? 'Hoje'
                                            : 'Programado'}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {items.length > 80 && (
                            <p className="py-1.5 px-3 text-[11px] text-center text-[#6B7280] bg-[#F6F6F3] border-t border-neutral-200">
                              Exibindo 80 de {items.length} parcelas (veja todas no Calendário).
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-neutral-100">
                  <div className="flex flex-wrap items-center gap-2">
                    {challenge.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => onQuickDeposit({ challengeId: challenge.id })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F5C400] text-[#171717] text-xs font-semibold hover:bg-[#E0B200] active:scale-[0.98] transition-all whitespace-nowrap"
                      >
                        <Wallet className="w-3.5 h-3.5 shrink-0" />
                        <span>Depositar</span>
                      </button>
                    )}

                    {challenge.status !== 'completed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditingChallenge(challenge)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-medium text-[#171717] hover:bg-neutral-50 transition-colors whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5 shrink-0" />
                          <span>Editar</span>
                        </button>

                        {challenge.status === 'active' ? (
                          <button
                            type="button"
                            onClick={() => setConfirmState({ type: 'pause', challenge })}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-medium text-[#171717] hover:bg-neutral-50 transition-colors whitespace-nowrap"
                          >
                            <Pause className="w-3.5 h-3.5 shrink-0" />
                            <span>Pausar</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmState({ type: 'resume', challenge })}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-medium text-[#171717] hover:bg-neutral-50 transition-colors whitespace-nowrap"
                          >
                            <Play className="w-3.5 h-3.5 shrink-0" />
                            <span>Retomar</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setConfirmState({ type: 'complete', challenge })}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-medium text-emerald-700 hover:bg-emerald-50 transition-colors whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Concluir</span>
                        </button>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setConfirmState({ type: 'delete', challenge })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap"
                    aria-label={`Excluir desafio ${challenge.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Excluir</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {confirmCopy && (
        <ConfirmModal
          open={Boolean(confirmState)}
          title={confirmCopy.title}
          description={confirmCopy.description}
          confirmLabel={confirmCopy.confirmLabel}
          variant={confirmCopy.variant}
          busy={actionBusy}
          onConfirm={handleConfirmAction}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}
