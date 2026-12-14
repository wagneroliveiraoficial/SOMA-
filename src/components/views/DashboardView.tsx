import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flag,
  Plus,
  Target,
  Wallet,
} from 'lucide-react';
import { useSomae } from '../../context/SomaeContext';
import type { NavSection } from '../../types/somae';
import { calculatePercent, formatBRL, formatBRLCompact } from '../../utils/money';
import {
  DEPOSIT_TYPE_LABELS,
  findNextScheduledDeposit,
  formatDateBR,
  formatShortDateBR,
  getTodayISO,
} from '../../utils/schedule';
import {
  EmptyHistoryIllustration,
  EmptyReportIllustration,
  EmptySavingsIllustration,
} from '../ui/EmptyIllustrations';
import { AnimatedProgressBar, SomaeLogoImage } from '../ui/SomaeUI';

interface DashboardViewProps {
  onNavigate: (section: NavSection) => void;
  onQuickDeposit: (params: {
    challengeId: string;
    amountCents?: number;
    date?: string;
    scheduledDate?: string;
  }) => void;
}

export function DashboardView({ onNavigate, onQuickDeposit }: DashboardViewProps) {
  const { profile, challenges, deposits, goals, history, dataLoading } = useSomae();

  const stats = useMemo(() => {
    const savedInChallenges = challenges.reduce((sum, c) => sum + c.savedAmountCents, 0);
    const savedInGoals = goals.reduce((sum, g) => sum + g.currentAmountCents, 0);
    const totalSavedCents = savedInChallenges + savedInGoals;

    const targetInChallenges = challenges.reduce((sum, c) => sum + c.targetAmountCents, 0);
    const targetInGoals = goals.reduce((sum, g) => sum + g.targetAmountCents, 0);
    const totalTargetCents = targetInChallenges + targetInGoals;

    const activeChallengesList = challenges.filter((c) => c.status === 'active');
    const overallPercent = calculatePercent(totalSavedCents, totalTargetCents);

    return {
      totalSavedCents,
      totalTargetCents,
      activeChallengesCount: activeChallengesList.length,
      activeChallengesList,
      goalsCount: goals.length,
      depositsCount: deposits.length,
      overallPercent,
    };
  }, [challenges, deposits, goals]);

  const nextScheduled = useMemo(
    () => findNextScheduledDeposit(challenges, deposits, getTodayISO()),
    [challenges, deposits]
  );

  const evolutionData = useMemo(() => {
    if (history.length === 0) return [];
    const byDate = new Map<string, number>();
    for (const item of history) {
      byDate.set(item.date, (byDate.get(item.date) ?? 0) + item.amountCents);
    }
    const sortedDates = Array.from(byDate.keys()).sort();
    let cumulative = 0;
    return sortedDates.map((date) => {
      const dayAdded = byDate.get(date) ?? 0;
      cumulative += dayAdded;
      return {
        date,
        label: formatShortDateBR(date),
        acumuladoReais: cumulative / 100,
        acumuladoCents: cumulative,
        diaCents: dayAdded,
      };
    });
  }, [history]);

  const recentActivities = useMemo(() => history.slice(0, 6), [history]);
  const greetingName = profile?.displayName?.split(' ')[0] || 'você';
  const isCompletelyEmpty = challenges.length === 0;

  return (
    <div className="space-y-7">
      {/* Greeting header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-[#6B7280]">Painel financeiro</p>
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#171717] mt-0.5 [text-wrap:balance]">
            Olá, {greetingName}
          </h1>
        </div>
        <p className="text-xs text-[#6B7280]">Economize hoje, conquiste amanhã.</p>
      </div>

      {/* Focal Anchor: Obsidian Saved Balance Hero + Primary CTA */}
      <section
        className="rounded-2xl bg-[#171717] text-white p-6 sm:p-8 relative overflow-hidden"
        aria-label="Saldo principal"
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-7">
          <div className="space-y-4 flex-1 min-w-0">
            <div className="flex items-center gap-4 sm:gap-5">
              <SomaeLogoImage className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl shadow-md" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-neutral-400">Saldo total economizado</p>
                {dataLoading ? (
                  <div className="h-12 w-52 bg-white/10 rounded-xl animate-pulse mt-2" />
                ) : (
                  <p className="text-3xl sm:text-5xl font-bold tracking-tight text-white tabular-nums mt-1">
                    {formatBRL(stats.totalSavedCents)}
                  </p>
                )}
              </div>
            </div>

            <div className="max-w-lg space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-neutral-300">
                  {stats.totalTargetCents > 0
                    ? `Meta consolidada: ${formatBRL(stats.totalTargetCents)}`
                    : 'Comece criando seu primeiro desafio financeiro'}
                </span>
                <span className="font-semibold text-[#F5C400]">
                  {stats.overallPercent.toFixed(1).replace('.', ',')}%
                </span>
              </div>
              <AnimatedProgressBar
                percent={stats.overallPercent}
                tone="yellow"
                trackTone="dark"
                heightClass="h-2"
              />
              {stats.totalTargetCents > 0 && (
                <p className="text-[11px] text-neutral-400 tabular-nums">
                  Faltam{' '}
                  {formatBRL(Math.max(0, stats.totalTargetCents - stats.totalSavedCents))}{' '}
                  para atingir 100% do planejado
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('criar-desafio')}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#E0B200] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
              <span>
                {isCompletelyEmpty ? 'CRIAR MEU PRIMEIRO DESAFIO' : 'Criar novo desafio'}
              </span>
            </button>

            {!isCompletelyEmpty && (
              <button
                type="button"
                onClick={() => onNavigate('depositos')}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-white/10 text-white text-sm font-medium hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
              >
                <Wallet className="w-4 h-4 text-[#F5C400] shrink-0" />
                <span>Registrar depósito</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 3 Secondary Financial Indicator Cards */}
      <section
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
        aria-label="Indicadores financeiros"
      >
        <div className="bg-white border border-neutral-200/90 rounded-2xl p-5 flex items-start justify-between gap-4 hover:border-neutral-300 transition-colors">
          <div>
            <p className="text-xs font-medium text-[#6B7280]">Desafios ativos</p>
            {dataLoading ? (
              <div className="h-8 w-14 bg-neutral-100 rounded-lg animate-pulse mt-2" />
            ) : (
              <p className="text-2xl font-bold text-[#171717] tabular-nums mt-1.5">
                {stats.activeChallengesCount}
              </p>
            )}
            <p className="text-xs text-[#6B7280] mt-1.5 tabular-nums">
              {challenges.length} cadastrados ·{' '}
              {challenges.filter((c) => c.status === 'completed').length} concluídos
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#F6F6F3] text-[#171717] flex items-center justify-center shrink-0">
            <Flag className="w-4.5 h-4.5" />
          </div>
        </div>

        <div className="bg-white border border-neutral-200/90 rounded-2xl p-5 flex items-start justify-between gap-4 hover:border-neutral-300 transition-colors">
          <div>
            <p className="text-xs font-medium text-[#6B7280]">Metas cadastradas</p>
            {dataLoading ? (
              <div className="h-8 w-14 bg-neutral-100 rounded-lg animate-pulse mt-2" />
            ) : (
              <p className="text-2xl font-bold text-[#171717] tabular-nums mt-1.5">
                {stats.goalsCount}
              </p>
            )}
            <p className="text-xs text-[#6B7280] mt-1.5 tabular-nums">
              {goals.filter((g) => g.status === 'completed').length} alcançadas
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#F6F6F3] text-[#171717] flex items-center justify-center shrink-0">
            <Target className="w-4.5 h-4.5" />
          </div>
        </div>

        <div className="bg-white border border-neutral-200/90 rounded-2xl p-5 flex items-start justify-between gap-4 hover:border-neutral-300 transition-colors">
          <div>
            <p className="text-xs font-medium text-[#6B7280]">Depósitos realizados</p>
            {dataLoading ? (
              <div className="h-8 w-14 bg-neutral-100 rounded-lg animate-pulse mt-2" />
            ) : (
              <p className="text-2xl font-bold text-[#171717] tabular-nums mt-1.5">
                {stats.depositsCount}
              </p>
            )}
            <p className="text-xs text-[#6B7280] mt-1.5">
              {stats.depositsCount === 0
                ? 'Histórico vazio'
                : `Último em ${formatDateBR(deposits[0]?.date ?? '')}`}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#F6F6F3] text-[#171717] flex items-center justify-center shrink-0">
            <Wallet className="w-4.5 h-4.5" />
          </div>
        </div>
      </section>

      {isCompletelyEmpty ? (
        <section className="bg-white border border-neutral-200/90 rounded-2xl px-6 py-14 sm:px-12 text-center">
          <div className="flex justify-center mb-6">
            <EmptySavingsIllustration />
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold text-[#171717] max-w-lg mx-auto [text-wrap:balance]">
            Você ainda não tem desafios. Que tal começar a economizar?
          </h2>
          <p className="mt-3 text-sm text-[#6B7280] max-w-md mx-auto leading-relaxed">
            Pequenos depósitos consistentes constroem grandes conquistas. Simule seu
            primeiro desafio com parcelas fixas, progressivas ou personalizadas.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('criar-desafio')}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#E0B200] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
              <span>CRIAR MEU PRIMEIRO DESAFIO</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('metas')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border border-neutral-200 text-[#171717] text-sm font-medium hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Cadastrar meta pessoal</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Next Scheduled Deposit & Active Challenges Progress */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-neutral-200/90 rounded-2xl p-6 flex flex-col justify-between gap-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#171717]">
                    Próximo depósito programado
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    {nextScheduled
                      ? nextScheduled.challengeName
                      : 'Sem parcelas pendentes nos desafios ativos'}
                  </p>
                </div>
                <div className="w-9 h-9 rounded-xl bg-[#F6F6F3] text-[#171717] flex items-center justify-center shrink-0">
                  <CalendarClock className="w-4 h-4" />
                </div>
              </div>

              {nextScheduled ? (
                <div className="space-y-4">
                  <div>
                    <p className="text-3xl font-bold text-[#171717] tabular-nums">
                      {formatBRL(
                        Math.max(0, nextScheduled.plannedAmountCents - nextScheduled.paidAmountCents)
                      )}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1.5 text-xs">
                      {nextScheduled.status === 'atrasado' && (
                        <>
                          <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          <span className="text-red-600 font-medium">
                            Atrasado · {formatDateBR(nextScheduled.date)}
                          </span>
                        </>
                      )}
                      {nextScheduled.status === 'pendente' && (
                        <>
                          <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span className="text-amber-700 font-medium">
                            Vence hoje · {formatDateBR(nextScheduled.date)}
                          </span>
                        </>
                      )}
                      {nextScheduled.status === 'programado' && (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                          <span className="text-[#6B7280]">
                            Programado · {formatDateBR(nextScheduled.date)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onQuickDeposit({
                        challengeId: nextScheduled.challengeId,
                        amountCents: Math.max(
                          100,
                          nextScheduled.plannedAmountCents - nextScheduled.paidAmountCents
                        ),
                        date: getTodayISO(),
                        scheduledDate: nextScheduled.date,
                      })
                    }
                    className="w-full py-2.5 px-4 rounded-xl bg-[#F5C400] text-[#171717] text-xs font-semibold hover:bg-[#E0B200] active:scale-[0.99] transition-all"
                  >
                    Depositar esta parcela
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 pt-2">
                  <p className="text-xs text-[#6B7280]">
                    Todas as parcelas previstas estão em dia.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('depositos')}
                    className="text-xs font-semibold text-[#171717] hover:underline whitespace-nowrap shrink-0"
                  >
                    Depósito extra
                  </button>
                </div>
              )}
            </div>

            {/* Active Challenges Progress Bars */}
            <div className="lg:col-span-7 bg-white border border-neutral-200/90 rounded-2xl p-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-[#171717]">
                    Progresso dos desafios
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Acompanhe a evolução de cada meta ativa
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('desafios')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#171717] hover:underline whitespace-nowrap shrink-0"
                >
                  <span>Ver todos</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {stats.activeChallengesList.length === 0 ? (
                <div className="py-6 text-center rounded-xl bg-[#F6F6F3] px-4">
                  <p className="text-xs font-medium text-[#171717]">
                    Nenhum desafio ativo no momento
                  </p>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">
                    Retome um desafio pausado ou crie um novo objetivo.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {stats.activeChallengesList.slice(0, 3).map((ch) => {
                    const pct = calculatePercent(ch.savedAmountCents, ch.targetAmountCents);
                    return (
                      <div key={ch.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="font-semibold text-[#171717] truncate">{ch.name}</span>
                          <span className="text-[#6B7280] tabular-nums whitespace-nowrap shrink-0">
                            <strong className="text-[#171717]">
                              {formatBRL(ch.savedAmountCents)}
                            </strong>{' '}
                            / {formatBRL(ch.targetAmountCents)} · {pct.toFixed(0)}%
                          </span>
                        </div>
                        <AnimatedProgressBar percent={pct} tone="yellow" heightClass="h-2" />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Financial Evolution Chart & Recent Activity */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-neutral-200/90 rounded-2xl p-6">
              <div className="flex items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-base font-semibold text-[#171717]">
                    Evolução financeira
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Crescimento acumulado dos seus depósitos e aportes
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('relatorios')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#171717] hover:underline whitespace-nowrap shrink-0"
                >
                  <span>Relatórios</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {evolutionData.length === 0 ? (
                <div className="py-8 flex flex-col items-center justify-center text-center px-4 rounded-xl bg-[#F6F6F3]">
                  <EmptyReportIllustration className="w-32 h-22 mb-3" />
                  <p className="text-sm font-semibold text-[#171717]">
                    Seu gráfico ganhará vida no primeiro depósito
                  </p>
                  <p className="text-xs text-[#6B7280] mt-1 max-w-xs">
                    Cada valor economizado aparece aqui para você acompanhar sua constância.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('depositos')}
                    className="mt-4 px-4 py-2 rounded-xl bg-[#F5C400] text-[#171717] text-xs font-semibold hover:bg-[#E0B200] transition-colors whitespace-nowrap"
                  >
                    Registrar primeiro depósito
                  </button>
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={evolutionData}
                      margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="somaeYellowGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#F5C400" stopOpacity={0.42} />
                          <stop offset="100%" stopColor="#F5C400" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFEFED" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                        dy={6}
                      />
                      <YAxis
                        tickFormatter={(val: number) => formatBRLCompact(Math.round(val * 100))}
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                        width={76}
                      />
                      <Tooltip
                        formatter={(value: unknown) => [
                          formatBRL(Math.round(Number(value) * 100)),
                          'Saldo acumulado',
                        ]}
                        labelFormatter={(label: unknown) => `Data: ${String(label)}`}
                        contentStyle={{
                          backgroundColor: '#171717',
                          border: 'none',
                          borderRadius: '12px',
                          color: '#FFFFFF',
                          fontSize: '12px',
                          padding: '10px 14px',
                        }}
                        itemStyle={{ color: '#F5C400', fontWeight: 600 }}
                        labelStyle={{ color: '#A3A3A3', marginBottom: '4px' }}
                      />
                      <Area
                        type="monotone"
                        dataKey="acumuladoReais"
                        stroke="#171717"
                        strokeWidth={2.2}
                        fill="url(#somaeYellowGrad)"
                        activeDot={{ r: 5, fill: '#F5C400', stroke: '#171717', strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white border border-neutral-200/90 rounded-2xl p-6 flex flex-col">
              <div className="flex items-center justify-between gap-4 mb-5">
                <div>
                  <h2 className="text-base font-semibold text-[#171717]">
                    Atividades recentes
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Últimas movimentações registradas
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('historico')}
                  className="text-xs font-medium text-[#171717] hover:underline whitespace-nowrap shrink-0"
                >
                  Ver histórico
                </button>
              </div>

              {recentActivities.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 rounded-xl bg-[#F6F6F3]">
                  <EmptyHistoryIllustration className="w-28 h-20 mb-2.5" />
                  <p className="text-sm font-medium text-[#171717]">Histórico vazio</p>
                  <p className="text-xs text-[#6B7280] mt-1">
                    Seus depósitos e aportes aparecerão aqui em ordem cronológica.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-neutral-100">
                  {recentActivities.map((item) => (
                    <li
                      key={`${item.kind}_${item.id}`}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#171717] truncate">
                          {item.referenceName}
                        </p>
                        <p className="text-xs text-[#6B7280] mt-0.5">
                          {formatDateBR(item.date)} ·{' '}
                          {item.movementType === 'goal_contribution'
                            ? 'Aporte em meta'
                            : DEPOSIT_TYPE_LABELS[item.movementType]}
                        </p>
                      </div>
                      <span className="text-sm font-semibold text-[#171717] tabular-nums whitespace-nowrap shrink-0">
                        + {formatBRL(item.amountCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
