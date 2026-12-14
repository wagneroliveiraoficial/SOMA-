import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Edit3,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useSomae } from '../../context/SomaeContext';
import {
  addGoalContributionAtomic,
  completeGoal,
  createGoal,
  deleteGoalAndContributions,
  updateGoalDetails,
} from '../../services/firestoreService';
import { VALIDATION_LIMITS, type Goal } from '../../types/somae';
import {
  calculatePercent,
  centsToEditableString,
  formatBRL,
  parseBRLInputToCents,
} from '../../utils/money';
import {
  addDaysISO,
  diffDaysISO,
  formatDateBR,
  getTodayISO,
  isValidCalendarDateISO,
} from '../../utils/schedule';
import { EmptyGoalIllustration } from '../ui/EmptyIllustrations';
import { AnimatedProgressBar, ConfirmModal, CurrencyInput, SectionHeader } from '../ui/SomaeUI';

const GOAL_CATEGORIES = [
  'Reserva de emergência',
  'Viagem',
  'Imóvel',
  'Educação',
  'Investimento',
  'Compra planejada',
  'Saúde',
  'Outro',
];

export function GoalsView() {
  const { user, goals, goalContributions, showToast } = useSomae();

  const [formOpen, setFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(GOAL_CATEGORIES[0]);
  const [targetInput, setTargetInput] = useState('');
  const [deadline, setDeadline] = useState(addDaysISO(getTodayISO(), 180));
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [savingForm, setSavingForm] = useState(false);

  const [contribGoal, setContribGoal] = useState<Goal | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribDate, setContribDate] = useState(getTodayISO());
  const [contribNote, setContribNote] = useState('');
  const [autoComplete, setAutoComplete] = useState(true);
  const [savingContrib, setSavingContrib] = useState(false);

  const [confirmAction, setConfirmAction] = useState<{
    type: 'complete' | 'delete';
    goal: Goal;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const openCreateForm = () => {
    setEditingGoal(null);
    setTitle('');
    setDescription('');
    setCategory(GOAL_CATEGORIES[0]);
    setTargetInput('');
    setDeadline(addDaysISO(getTodayISO(), 180));
    setFormErrors({});
    setFormOpen(true);
  };

  const openEditForm = (goal: Goal) => {
    setEditingGoal(goal);
    setTitle(goal.title);
    setDescription(goal.description);
    setCategory(goal.category);
    setTargetInput(centsToEditableString(goal.targetAmountCents));
    setDeadline(goal.deadline);
    setFormErrors({});
    setFormOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const errs: Record<string, string> = {};
    const trimmedTitle = title.trim();
    const targetAmountCents = parseBRLInputToCents(targetInput);

    if (trimmedTitle.length < VALIDATION_LIMITS.MIN_NAME_LEN) {
      errs.title = 'Informe um título com pelo menos 2 caracteres.';
    }
    if (targetAmountCents < 100 || targetAmountCents > VALIDATION_LIMITS.MAX_CENTS) {
      errs.target = 'Informe um valor alvo válido de pelo menos R$ 1,00.';
    }
    if (!isValidCalendarDateISO(deadline)) {
      errs.deadline = 'Informe uma data limite válida no calendário.';
    }

    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingForm(true);
    try {
      const payload = {
        title: trimmedTitle,
        description: description.trim(),
        category,
        targetAmountCents,
        deadline,
      };
      if (editingGoal) {
        await updateGoalDetails(user.uid, editingGoal.id, payload);
        showToast('success', 'Meta atualizada', `"${payload.title}" foi salva.`);
      } else {
        await createGoal(user.uid, payload);
        showToast('success', 'Meta criada', `"${payload.title}" foi adicionada às suas metas.`);
      }
      setFormOpen(false);
    } catch {
      showToast('error', 'Erro ao salvar meta', 'Verifique os dados e tente novamente.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleAddContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !contribGoal) return;
    const amountCents = parseBRLInputToCents(contribAmount);
    if (amountCents < 1 || amountCents > VALIDATION_LIMITS.MAX_CENTS) {
      showToast('error', 'Valor inválido', 'Informe um aporte válido maior que R$ 0,00.');
      return;
    }
    if (!isValidCalendarDateISO(contribDate)) {
      showToast('error', 'Data inválida', 'Informe uma data válida para o aporte.');
      return;
    }

    setSavingContrib(true);
    try {
      await addGoalContributionAtomic(user.uid, contribGoal, {
        amountCents,
        date: contribDate,
        note: contribNote.trim(),
        completeIfReached: autoComplete,
      });
      showToast(
        'success',
        'Aporte registrado',
        `${formatBRL(amountCents)} adicionados na meta "${contribGoal.title}".`
      );
      setContribGoal(null);
      setContribAmount('');
      setContribNote('');
    } catch {
      showToast('error', 'Erro ao registrar aporte', 'Tente novamente em instantes.');
    } finally {
      setSavingContrib(false);
    }
  };

  const handleConfirmGoalAction = async () => {
    if (!user || !confirmAction) return;
    setConfirmBusy(true);
    try {
      if (confirmAction.type === 'complete') {
        await completeGoal(user.uid, confirmAction.goal.id);
        showToast(
          'success',
          'Meta concluída',
          `Parabéns por alcançar "${confirmAction.goal.title}"!`
        );
      } else {
        const related = goalContributions.filter((c) => c.goalId === confirmAction.goal.id);
        await deleteGoalAndContributions(user.uid, confirmAction.goal.id, related);
        showToast('info', 'Meta excluída', `"${confirmAction.goal.title}" foi removida.`);
      }
      setConfirmAction(null);
    } catch {
      showToast('error', 'Erro ao atualizar meta', 'Tente novamente em instantes.');
    } finally {
      setConfirmBusy(false);
    }
  };

  const todayISO = getTodayISO();

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Metas financeiras"
        subtitle="Estabeleça objetivos independentes com valores, prazos e aportes dedicados."
        action={
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#E0B200] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
            <span>Nova meta</span>
          </button>
        }
      />

      {formOpen && (
        <form
          onSubmit={handleSaveGoal}
          className="bg-white border border-neutral-200/90 rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-neutral-100 pb-4">
            <h2 className="text-base font-semibold text-[#171717]">
              {editingGoal ? 'Editar meta financeira' : 'Cadastrar nova meta financeira'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#171717] hover:bg-neutral-100"
              aria-label="Fechar formulário"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="goal-title" className="block text-xs font-medium text-[#171717] mb-1.5">
                Objetivo / título da meta
              </label>
              <input
                id="goal-title"
                type="text"
                maxLength={VALIDATION_LIMITS.MAX_NAME_LEN}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Entrada do apartamento, Fundo de reserva"
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
              />
              {formErrors.title && (
                <p className="mt-1.5 text-xs text-red-600">{formErrors.title}</p>
              )}
            </div>

            <div>
              <label htmlFor="goal-cat" className="block text-xs font-medium text-[#171717] mb-1.5">
                Categoria
              </label>
              <select
                id="goal-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
              >
                {GOAL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="goal-target" className="block text-xs font-medium text-[#171717] mb-1.5">
                Valor alvo
              </label>
              <CurrencyInput
                id="goal-target"
                value={targetInput}
                onChange={setTargetInput}
                error={formErrors.target}
              />
            </div>

            <div>
              <label htmlFor="goal-deadline" className="block text-xs font-medium text-[#171717] mb-1.5">
                Prazo limite
              </label>
              <input
                id="goal-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm text-[#171717] tabular-nums focus:border-[#171717] focus:outline-none"
              />
              {formErrors.deadline && (
                <p className="mt-1.5 text-xs text-red-600">{formErrors.deadline}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="goal-desc" className="block text-xs font-medium text-[#171717] mb-1.5">
              Descrição opcional
            </label>
            <textarea
              id="goal-desc"
              rows={2}
              maxLength={VALIDATION_LIMITS.MAX_DESC_LEN}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalhes do objetivo ou estratégia de economia..."
              className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-xl border border-neutral-200 text-sm font-medium text-[#171717] hover:bg-neutral-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingForm}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#E0B200] transition-colors disabled:opacity-60"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>{savingForm ? 'Salvando...' : editingGoal ? 'Salvar meta' : 'Criar meta'}</span>
            </button>
          </div>
        </form>
      )}

      {goals.length === 0 ? (
        <div className="bg-white border border-neutral-200/90 rounded-2xl px-6 py-16 text-center">
          <div className="flex justify-center mb-5">
            <EmptyGoalIllustration />
          </div>
          <h2 className="text-lg sm:text-xl font-semibold text-[#171717]">
            Transforme seus sonhos em metas claras
          </h2>
          <p className="text-sm text-[#6B7280] mt-2 max-w-md mx-auto leading-relaxed">
            Defina objetivos pessoais com valor e prazo, acompanhe o ritmo diário sugerido e
            registre aportes conforme avançar.
          </p>
          <button
            type="button"
            onClick={openCreateForm}
            className="mt-7 inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#E0B200] active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
            <span>Criar primeira meta</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {goals.map((goal) => {
            const pct = calculatePercent(goal.currentAmountCents, goal.targetAmountCents);
            const remaining = Math.max(0, goal.targetAmountCents - goal.currentAmountCents);
            const daysLeft = diffDaysISO(todayISO, goal.deadline);
            const dailyNeeded =
              daysLeft > 0 && remaining > 0 ? Math.ceil(remaining / daysLeft) : 0;

            return (
              <article
                key={goal.id}
                className="bg-white border border-neutral-200/90 hover:border-neutral-300 rounded-2xl p-6 flex flex-col justify-between gap-5 transition-colors"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-lg font-semibold text-[#171717] truncate">
                        {goal.title}
                      </h3>
                      <p className="text-xs text-[#6B7280] mt-0.5">
                        {goal.category} · Prazo: {formatDateBR(goal.deadline)}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                        goal.status === 'completed' ? 'text-emerald-700' : 'text-[#171717]'
                      }`}
                    >
                      {goal.status === 'completed' ? 'Alcançada' : 'Em andamento'}
                    </span>
                  </div>

                  {goal.description && (
                    <p className="text-xs text-[#6B7280] leading-relaxed">
                      {goal.description}
                    </p>
                  )}

                  <div className="space-y-2 pt-1">
                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="text-[11px] text-[#6B7280] block">Acumulado</span>
                        <span className="text-2xl font-bold text-[#171717] tabular-nums">
                          {formatBRL(goal.currentAmountCents)}
                        </span>
                      </div>
                      <span className="text-sm font-bold text-[#171717] tabular-nums">
                        {pct.toFixed(1).replace('.', ',')}%
                      </span>
                    </div>
                    <AnimatedProgressBar
                      percent={pct}
                      tone={goal.status === 'completed' ? 'emerald' : 'yellow'}
                      heightClass="h-2.5"
                    />
                  </div>

                  <dl className="grid grid-cols-3 gap-3 pt-3 border-t border-neutral-100 text-xs">
                    <div>
                      <dt className="text-[#6B7280]">Alvo</dt>
                      <dd className="font-semibold text-[#171717] tabular-nums mt-0.5">
                        {formatBRL(goal.targetAmountCents)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280]">Restante</dt>
                      <dd className="font-semibold text-[#171717] tabular-nums mt-0.5">
                        {formatBRL(remaining)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280]">Ritmo sugerido</dt>
                      <dd className="font-semibold text-[#171717] tabular-nums mt-0.5">
                        {goal.status === 'completed'
                          ? 'Concluída'
                          : daysLeft <= 0
                            ? 'Prazo vencido'
                            : `${formatBRL(dailyNeeded)}/dia`}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-neutral-100">
                  <div className="flex flex-wrap items-center gap-2">
                    {goal.status === 'active' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setContribGoal(goal);
                            setContribAmount('');
                            setContribDate(getTodayISO());
                            setContribNote('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F5C400] text-[#171717] text-xs font-semibold hover:bg-[#E0B200] transition-colors whitespace-nowrap"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>Registrar aporte</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditForm(goal)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-medium text-[#171717] hover:bg-neutral-50 transition-colors whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmAction({ type: 'complete', goal })}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-medium text-emerald-700 hover:bg-emerald-50 transition-colors whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Concluir</span>
                        </button>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setConfirmAction({ type: 'delete', goal })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Contribution Modal */}
      {contribGoal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddContribution}
            className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#171717]">Registrar aporte</h3>
                <p className="text-xs text-[#6B7280] mt-0.5">{contribGoal.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setContribGoal(null)}
                className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#171717]"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1.5">
                Valor do aporte
              </label>
              <CurrencyInput value={contribAmount} onChange={setContribAmount} />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1.5">Data</label>
              <input
                type="date"
                value={contribDate}
                onChange={(e) => setContribDate(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm text-[#171717] tabular-nums focus:border-[#171717] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1.5">
                Observação opcional
              </label>
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.MAX_NOTE_LEN}
                value={contribNote}
                onChange={(e) => setContribNote(e.target.value)}
                placeholder="Ex.: Aporte mensal"
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#6B7280]">
              <input
                type="checkbox"
                checked={autoComplete}
                onChange={(e) => setAutoComplete(e.target.checked)}
                className="rounded border-neutral-300 accent-[#171717]"
              />
              <span>Concluir meta automaticamente ao atingir 100%</span>
            </label>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setContribGoal(null)}
                className="px-4 py-2 rounded-xl border border-neutral-200 text-sm font-medium text-[#171717] hover:bg-neutral-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingContrib}
                className="px-4 py-2 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#E0B200] disabled:opacity-60"
              >
                {savingContrib ? 'Salvando...' : 'Confirmar aporte'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'complete'
            ? 'Concluir meta financeira?'
            : 'Excluir meta permanentemente?'
        }
        description={
          confirmAction?.type === 'complete'
            ? `A meta "${confirmAction.goal.title}" será marcada como concluída e não poderá mais ser editada.`
            : `Isso removerá a meta "${confirmAction?.goal.title}" e todos os seus aportes registrados.`
        }
        confirmLabel={confirmAction?.type === 'complete' ? 'Concluir meta' : 'Excluir meta'}
        variant={confirmAction?.type === 'delete' ? 'danger' : 'primary'}
        busy={confirmBusy}
        onConfirm={handleConfirmGoalAction}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
