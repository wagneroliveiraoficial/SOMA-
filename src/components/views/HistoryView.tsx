import { useMemo, useState } from 'react';
import { Download, RotateCcw, Trash2 } from 'lucide-react';
import { useSomae } from '../../context/SomaeContext';
import { deleteDepositAtomic } from '../../services/firestoreService';
import type { Deposit, HistoryEntry } from '../../types/somae';
import { formatBRL, parseBRLInputToCents } from '../../utils/money';
import { DEPOSIT_TYPE_LABELS, formatDateBR } from '../../utils/schedule';
import { EmptyHistoryIllustration } from '../ui/EmptyIllustrations';
import { ConfirmModal, CurrencyInput, SectionHeader } from '../ui/SomaeUI';

const MOVEMENT_LABELS: Record<HistoryEntry['movementType'], string> = {
  scheduled: 'Depósito programado',
  partial: 'Depósito parcial',
  extra: 'Depósito extra',
  goal_contribution: 'Aporte em meta',
};

export function HistoryView() {
  const { user, challenges, deposits, history, showToast } = useSomae();

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [challengeFilter, setChallengeFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | HistoryEntry['movementType']>('all');
  const [minValInput, setMinValInput] = useState('');
  const [maxValInput, setMaxValInput] = useState('');

  const [deletingDeposit, setDeletingDeposit] = useState<Deposit | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const minCents = useMemo(() => parseBRLInputToCents(minValInput), [minValInput]);
  const maxCents = useMemo(() => parseBRLInputToCents(maxValInput), [maxValInput]);

  const filtered = useMemo(() => {
    return history.filter((item) => {
      if (dateFrom && item.date < dateFrom) return false;
      if (dateTo && item.date > dateTo) return false;
      if (challengeFilter !== 'all') {
        if (item.kind !== 'deposit' || item.referenceId !== challengeFilter) return false;
      }
      if (typeFilter !== 'all' && item.movementType !== typeFilter) return false;
      if (minCents > 0 && item.amountCents < minCents) return false;
      if (maxCents > 0 && item.amountCents > maxCents) return false;
      return true;
    });
  }, [history, dateFrom, dateTo, challengeFilter, typeFilter, minCents, maxCents]);

  const totalFilteredCents = useMemo(
    () => filtered.reduce((acc, item) => acc + item.amountCents, 0),
    [filtered]
  );

  const hasActiveFilters = Boolean(
    dateFrom || dateTo || challengeFilter !== 'all' || typeFilter !== 'all' || minValInput || maxValInput
  );

  const clearFilters = () => {
    setDateFrom('');
    setDateTo('');
    setChallengeFilter('all');
    setTypeFilter('all');
    setMinValInput('');
    setMaxValInput('');
  };

  const handleExportCSV = () => {
    if (filtered.length === 0) {
      showToast('info', 'Nada para exportar', 'Não há movimentações no filtro atual.');
      return;
    }
    const header = ['Data', 'Destino', 'Tipo', 'Valor (R$)', 'Observacao'];
    const rows = filtered.map((item) => [
      formatDateBR(item.date),
      `"${item.referenceName.replace(/"/g, '""')}"`,
      `"${MOVEMENT_LABELS[item.movementType]}"`,
      (item.amountCents / 100).toFixed(2).replace('.', ','),
      `"${(item.note || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `somae-historico-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('success', 'CSV exportado', 'Seu extrato filtrado foi baixado.');
  };

  const handleDeleteDeposit = async () => {
    if (!user || !deletingDeposit) return;
    setDeleteBusy(true);
    try {
      const parent = challenges.find((c) => c.id === deletingDeposit.challengeId);
      await deleteDepositAtomic(user.uid, deletingDeposit, parent);
      showToast('info', 'Depósito removido', 'A movimentação foi excluída do histórico.');
      setDeletingDeposit(null);
    } catch {
      showToast('error', 'Erro ao remover movimentação', 'Tente novamente em instantes.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Histórico financeiro"
        subtitle="Consulte e filtre todas as suas movimentações de depósitos e aportes em metas."
        action={
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-medium text-[#171717] hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
        }
      />

      {/* Filter Toolbar */}
      <section className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          <div>
            <label htmlFor="f-from" className="block text-[11px] font-medium text-[#6B7280] mb-1">
              Data inicial
            </label>
            <input
              id="f-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs text-[#171717] tabular-nums focus:border-[#171717] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="f-to" className="block text-[11px] font-medium text-[#6B7280] mb-1">
              Data final
            </label>
            <input
              id="f-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs text-[#171717] tabular-nums focus:border-[#171717] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="f-challenge" className="block text-[11px] font-medium text-[#6B7280] mb-1">
              Desafio
            </label>
            <select
              id="f-challenge"
              value={challengeFilter}
              onChange={(e) => setChallengeFilter(e.target.value)}
              className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-[#171717] focus:border-[#171717] focus:outline-none"
            >
              <option value="all">Todos</option>
              {challenges.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="f-type" className="block text-[11px] font-medium text-[#6B7280] mb-1">
              Tipo de movimentação
            </label>
            <select
              id="f-type"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as 'all' | HistoryEntry['movementType'])
              }
              className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-[#171717] focus:border-[#171717] focus:outline-none"
            >
              <option value="all">Todos os tipos</option>
              <option value="scheduled">{DEPOSIT_TYPE_LABELS.scheduled}</option>
              <option value="partial">{DEPOSIT_TYPE_LABELS.partial}</option>
              <option value="extra">{DEPOSIT_TYPE_LABELS.extra}</option>
              <option value="goal_contribution">Aporte em meta</option>
            </select>
          </div>

          <div>
            <label htmlFor="f-min" className="block text-[11px] font-medium text-[#6B7280] mb-1">
              Valor mínimo
            </label>
            <CurrencyInput
              id="f-min"
              value={minValInput}
              onChange={setMinValInput}
              placeholder="0,00"
            />
          </div>

          <div>
            <label htmlFor="f-max" className="block text-[11px] font-medium text-[#6B7280] mb-1">
              Valor máximo
            </label>
            <CurrencyInput
              id="f-max"
              value={maxValInput}
              onChange={setMaxValInput}
              placeholder="Sem limite"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-neutral-100 text-xs">
          <div className="text-[#6B7280] tabular-nums">
            Exibindo <strong className="text-[#171717]">{filtered.length}</strong> movimentações ·
            Total filtrado:{' '}
            <strong className="text-[#171717]">{formatBRL(totalFilteredCents)}</strong>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#171717] hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>
      </section>

      {/* Ledger Table */}
      <section className="bg-white border border-neutral-200/90 rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <div className="flex justify-center mb-4">
              <EmptyHistoryIllustration />
            </div>
            <p className="text-base font-semibold text-[#171717]">
              {history.length === 0
                ? 'Seu histórico financeiro está pronto para começar'
                : 'Nenhuma movimentação encontrada para estes filtros'}
            </p>
            <p className="text-xs text-[#6B7280] mt-1.5 max-w-md mx-auto leading-relaxed">
              {history.length === 0
                ? 'Todas as entradas de depósitos e aportes em metas aparecerão registradas aqui em ordem cronológica.'
                : 'Ajuste os critérios de data, desafio, valor ou tipo para ver outros lançamentos.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F8F6] border-b border-neutral-200 text-xs text-[#6B7280]">
                  <th className="py-3 px-5 font-medium whitespace-nowrap">Data</th>
                  <th className="py-3 px-5 font-medium whitespace-nowrap">Desafio / Meta</th>
                  <th className="py-3 px-5 font-medium whitespace-nowrap">Tipo</th>
                  <th className="py-3 px-5 font-medium">Observação</th>
                  <th className="py-3 px-5 font-medium text-right whitespace-nowrap">Valor</th>
                  <th className="py-3 px-4 font-medium text-right whitespace-nowrap">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-sm">
                {filtered.map((entry) => {
                  const canRemoveDeposit =
                    entry.kind === 'deposit' && entry.sourceChallengeStatus !== 'completed';
                  return (
                    <tr key={`${entry.kind}_${entry.id}`} className="hover:bg-neutral-50/70">
                      <td className="py-3 px-5 text-xs text-[#6B7280] tabular-nums whitespace-nowrap">
                        {formatDateBR(entry.date)}
                      </td>
                      <td className="py-3 px-5 font-medium text-[#171717] max-w-xs truncate">
                        {entry.referenceName}
                      </td>
                      <td className="py-3 px-5 text-xs text-[#6B7280] whitespace-nowrap">
                        {MOVEMENT_LABELS[entry.movementType]}
                      </td>
                      <td className="py-3 px-5 text-xs text-[#6B7280] max-w-xs truncate">
                        {entry.note || '—'}
                      </td>
                      <td className="py-3 px-5 text-right font-semibold text-[#171717] tabular-nums whitespace-nowrap">
                        + {formatBRL(entry.amountCents)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {canRemoveDeposit ? (
                          <button
                            type="button"
                            onClick={() => {
                              const rawDep = deposits.find((d) => d.id === entry.id) ?? null;
                              setDeletingDeposit(rawDep);
                            }}
                            className="p-1.5 rounded-lg text-[#6B7280] hover:text-red-600 hover:bg-red-50 transition-colors"
                            aria-label="Excluir depósito"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span className="text-xs text-neutral-300">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmModal
        open={Boolean(deletingDeposit)}
        title="Excluir depósito do histórico?"
        description={
          deletingDeposit
            ? `O valor de ${formatBRL(deletingDeposit.amountCents)} será deduzido do saldo do desafio "${deletingDeposit.challengeName}".`
            : ''
        }
        confirmLabel="Excluir depósito"
        variant="danger"
        busy={deleteBusy}
        onConfirm={handleDeleteDeposit}
        onCancel={() => setDeletingDeposit(null)}
      />
    </div>
  );
}
