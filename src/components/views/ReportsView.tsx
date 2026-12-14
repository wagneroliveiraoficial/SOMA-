import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus } from 'lucide-react';
import { useSomae } from '../../context/SomaeContext';
import type { NavSection } from '../../types/somae';
import { calculatePercent, formatBRL, formatBRLCompact } from '../../utils/money';
import { formatShortDateBR } from '../../utils/schedule';
import { EmptyReportIllustration } from '../ui/EmptyIllustrations';
import { AnimatedProgressBar, SectionHeader } from '../ui/SomaeUI';

const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const DARK_TOOLTIP_STYLE = {
  backgroundColor: '#171717',
  border: 'none',
  borderRadius: '12px',
  color: '#FFFFFF',
  fontSize: '12px',
  padding: '10px 14px',
};

export function ReportsView({ onNavigate }: { onNavigate: (section: NavSection) => void }) {
  const { challenges, goals, history } = useSomae();

  const summary = useMemo(() => {
    const completedChallenges = challenges.filter((c) => c.status === 'completed').length;
    const challengeCompletionPct =
      challenges.length > 0 ? Math.round((completedChallenges / challenges.length) * 100) : 0;

    const completedGoals = goals.filter((g) => g.status === 'completed').length;
    const goalsReachedPct =
      goals.length > 0 ? Math.round((completedGoals / goals.length) * 100) : 0;

    const totalPlannedChallenges = challenges.reduce((s, c) => s + c.targetAmountCents, 0);
    const totalSavedChallenges = challenges.reduce((s, c) => s + c.savedAmountCents, 0);
    const realizedVsPlannedPct = calculatePercent(totalSavedChallenges, totalPlannedChallenges);

    return {
      completedChallenges,
      challengeCompletionPct,
      completedGoals,
      goalsReachedPct,
      totalPlannedChallenges,
      totalSavedChallenges,
      realizedVsPlannedPct,
    };
  }, [challenges, goals]);

  const cumulativeData = useMemo(() => {
    if (history.length === 0) return [];
    const byDate = new Map<string, number>();
    for (const item of history) {
      byDate.set(item.date, (byDate.get(item.date) ?? 0) + item.amountCents);
    }
    const dates = Array.from(byDate.keys()).sort();
    let running = 0;
    return dates.map((date) => {
      running += byDate.get(date) ?? 0;
      return {
        label: formatShortDateBR(date),
        acumulado: running / 100,
      };
    });
  }, [history]);

  const plannedVsRealizedData = useMemo(() => {
    return challenges.slice(0, 8).map((c) => ({
      name: c.name.length > 16 ? `${c.name.slice(0, 15)}…` : c.name,
      Planejado: c.targetAmountCents / 100,
      Realizado: c.savedAmountCents / 100,
    }));
  }, [challenges]);

  const monthlyData = useMemo(() => {
    if (history.length === 0) return [];
    const byMonth = new Map<string, number>();
    for (const item of history) {
      const key = item.date.slice(0, 7);
      byMonth.set(key, (byMonth.get(key) ?? 0) + item.amountCents);
    }
    return Array.from(byMonth.keys())
      .sort()
      .map((ym) => {
        const [y, m] = ym.split('-').map(Number);
        return {
          mes: `${MONTH_SHORT_PT[(m || 1) - 1]}/${String(y).slice(2)}`,
          total: (byMonth.get(ym) ?? 0) / 100,
        };
      });
  }, [history]);

  const hasAnyData = challenges.length > 0 || goals.length > 0 || history.length > 0;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Relatórios financeiros"
        subtitle="Análises reais das suas economias, comparação entre planejado e realizado e evolução mensal."
      />

      {!hasAnyData ? (
        <div className="bg-white border border-neutral-200/90 rounded-2xl px-6 py-16 text-center">
          <div className="flex justify-center mb-5">
            <EmptyReportIllustration />
          </div>
          <h2 className="text-lg sm:text-xl font-semibold text-[#171717]">
            Seus indicadores começam com o primeiro passo
          </h2>
          <p className="text-sm text-[#6B7280] mt-2 max-w-md mx-auto leading-relaxed">
            Crie desafios ou metas e registre seus depósitos para acompanhar gráficos reais
            de desempenho, evolução mensal e taxa de conclusão.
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
        <>
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white border border-neutral-200/90 rounded-2xl p-5">
              <p className="text-xs text-[#6B7280]">Desafios concluídos</p>
              <p className="text-2xl font-bold text-[#171717] tabular-nums mt-1.5">
                {summary.completedChallenges}{' '}
                <span className="text-sm font-normal text-[#6B7280]">
                  / {challenges.length}
                </span>
              </p>
              <p className="text-xs text-[#6B7280] mt-1 tabular-nums">
                {summary.challengeCompletionPct}% concluídos
              </p>
            </div>

            <div className="bg-white border border-neutral-200/90 rounded-2xl p-5">
              <p className="text-xs text-[#6B7280]">Metas alcançadas</p>
              <p className="text-2xl font-bold text-[#171717] tabular-nums mt-1.5">
                {summary.goalsReachedPct}%
              </p>
              <p className="text-xs text-[#6B7280] mt-1 tabular-nums">
                {summary.completedGoals} de {goals.length} metas
              </p>
            </div>

            <div className="bg-white border border-neutral-200/90 rounded-2xl p-5">
              <p className="text-xs text-[#6B7280]">Realizado vs. Planejado</p>
              <p className="text-2xl font-bold text-[#171717] tabular-nums mt-1.5">
                {summary.realizedVsPlannedPct.toFixed(1).replace('.', ',')}%
              </p>
              <p className="text-xs text-[#6B7280] mt-1 tabular-nums">
                {formatBRL(summary.totalSavedChallenges)} de{' '}
                {formatBRL(summary.totalPlannedChallenges)}
              </p>
            </div>

            <div className="bg-white border border-neutral-200/90 rounded-2xl p-5">
              <p className="text-xs text-[#6B7280]">Total de movimentações</p>
              <p className="text-2xl font-bold text-[#171717] tabular-nums mt-1.5">
                {history.length}
              </p>
              <p className="text-xs text-[#6B7280] mt-1 tabular-nums">
                Média:{' '}
                {history.length > 0
                  ? formatBRL(
                      Math.round(
                        history.reduce((s, h) => s + h.amountCents, 0) / history.length
                      )
                    )
                  : 'R$ 0,00'}
              </p>
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-neutral-200/90 rounded-2xl p-6">
              <h2 className="text-base font-semibold text-[#171717]">
                Evolução das economias
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5 mb-5">
                Saldo acumulado ao longo do tempo
              </p>
              {cumulativeData.length === 0 ? (
                <div className="h-64 flex items-center justify-center rounded-xl bg-[#F6F6F3] text-xs text-[#6B7280]">
                  Registre depósitos ou aportes para visualizar a curva acumulada.
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={cumulativeData}>
                      <defs>
                        <linearGradient id="reportAreaFill" x1="0" y1="0" x2="0" y2="1">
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
                      />
                      <YAxis
                        tickFormatter={(v: number) => formatBRLCompact(Math.round(v * 100))}
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                        width={76}
                      />
                      <Tooltip
                        formatter={(v: unknown) => [
                          formatBRL(Math.round(Number(v) * 100)),
                          'Acumulado',
                        ]}
                        contentStyle={DARK_TOOLTIP_STYLE}
                        itemStyle={{ color: '#F5C400', fontWeight: 600 }}
                        labelStyle={{ color: '#A3A3A3' }}
                      />
                      <Area
                        type="monotone"
                        dataKey="acumulado"
                        stroke="#171717"
                        strokeWidth={2.2}
                        fill="url(#reportAreaFill)"
                        activeDot={{ r: 5, fill: '#F5C400', stroke: '#171717', strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white border border-neutral-200/90 rounded-2xl p-6">
              <h2 className="text-base font-semibold text-[#171717]">
                Planejado vs. Realizado
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5 mb-5">
                Comparação por desafio cadastrado
              </p>
              {plannedVsRealizedData.length === 0 ? (
                <div className="h-64 flex items-center justify-center rounded-xl bg-[#F6F6F3] text-xs text-[#6B7280]">
                  Crie desafios para comparar o valor planejado com o realizado.
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={plannedVsRealizedData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFEFED" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={(v: number) => formatBRLCompact(Math.round(v * 100))}
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                        width={76}
                      />
                      <Tooltip
                        formatter={(v: unknown, name: unknown) => [
                          formatBRL(Math.round(Number(v) * 100)),
                          String(name),
                        ]}
                        contentStyle={DARK_TOOLTIP_STYLE}
                        labelStyle={{ color: '#A3A3A3' }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="Planejado" fill="#E5E5E0" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Realizado" fill="#F5C400" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white border border-neutral-200/90 rounded-2xl p-6">
              <h2 className="text-base font-semibold text-[#171717]">Evolução mensal</h2>
              <p className="text-xs text-[#6B7280] mt-0.5 mb-5">
                Total economizado em cada mês
              </p>
              {monthlyData.length === 0 ? (
                <div className="h-64 flex items-center justify-center rounded-xl bg-[#F6F6F3] text-xs text-[#6B7280]">
                  Os totais mensais aparecerão conforme seus depósitos forem registrados.
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFEFED" vertical={false} />
                      <XAxis
                        dataKey="mes"
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={(v: number) => formatBRLCompact(Math.round(v * 100))}
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                        width={76}
                      />
                      <Tooltip
                        formatter={(v: unknown) => [
                          formatBRL(Math.round(Number(v) * 100)),
                          'Economizado no mês',
                        ]}
                        contentStyle={DARK_TOOLTIP_STYLE}
                        itemStyle={{ color: '#F5C400', fontWeight: 600 }}
                        labelStyle={{ color: '#A3A3A3' }}
                      />
                      <Bar dataKey="total" fill="#171717" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white border border-neutral-200/90 rounded-2xl p-6">
              <h2 className="text-base font-semibold text-[#171717]">
                Progresso das metas pessoais
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5 mb-5">
                Percentual alcançado em cada meta cadastrada
              </p>
              {goals.length === 0 ? (
                <div className="h-64 flex items-center justify-center rounded-xl bg-[#F6F6F3] text-xs text-[#6B7280]">
                  Nenhuma meta cadastrada ainda.
                </div>
              ) : (
                <div className="space-y-4 max-h-64 overflow-y-auto pr-1">
                  {goals.map((g) => {
                    const pct = calculatePercent(g.currentAmountCents, g.targetAmountCents);
                    return (
                      <div key={g.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-semibold text-[#171717] truncate">{g.title}</span>
                          <span className="text-[#6B7280] tabular-nums whitespace-nowrap">
                            {formatBRL(g.currentAmountCents)} / {formatBRL(g.targetAmountCents)} (
                            {pct.toFixed(0)}%)
                          </span>
                        </div>
                        <AnimatedProgressBar
                          percent={pct}
                          tone={g.status === 'completed' ? 'emerald' : 'yellow'}
                          heightClass="h-2"
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
