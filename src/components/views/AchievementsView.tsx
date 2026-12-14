import { useMemo, useState } from 'react';
import {
  Award,
  Coins,
  Crown,
  Flag,
  Flame,
  Lock,
  PlusCircle,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { useSomae } from '../../context/SomaeContext';
import type { AchievementItem } from '../../types/somae';
import { computeAchievements, computeDepositStreak } from '../../utils/schedule';
import { AnimatedProgressBar, SectionHeader } from '../ui/SomaeUI';

function MedalIcon({
  iconKey,
  unlocked,
}: {
  iconKey: AchievementItem['iconKey'];
  unlocked: boolean;
}) {
  const cls = `w-5 h-5 ${unlocked ? 'text-[#171717]' : 'text-[#6B7280]'}`;
  switch (iconKey) {
    case 'flag':
      return <Flag className={cls} />;
    case 'spark':
      return <Sparkles className={cls} />;
    case 'flame':
      return <Flame className={cls} />;
    case 'coins':
      return <Coins className={cls} />;
    case 'trophy':
      return <Trophy className={cls} />;
    case 'target':
      return <Target className={cls} />;
    case 'plus':
      return <PlusCircle className={cls} />;
    case 'crown':
      return <Crown className={cls} />;
    default:
      return <Award className={cls} />;
  }
}

export function AchievementsView() {
  const { challenges, deposits, goals, persistedAchievements } = useSomae();
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'locked'>('all');

  const achievements = useMemo(() => {
    const persistedMap = new Map(
      persistedAchievements.map((p) => [p.achievementId, p.unlockedAt?.toMillis?.() ?? null])
    );
    return computeAchievements(challenges, deposits, goals).map((item) => ({
      ...item,
      unlockedAtMs: persistedMap.get(item.id) ?? null,
    }));
  }, [challenges, deposits, goals, persistedAchievements]);

  const streak = useMemo(() => computeDepositStreak(deposits), [deposits]);

  const unlockedCount = useMemo(
    () => achievements.filter((a) => a.unlocked).length,
    [achievements]
  );

  const filtered = useMemo(() => {
    if (filter === 'unlocked') return achievements.filter((a) => a.unlocked);
    if (filter === 'locked') return achievements.filter((a) => !a.unlocked);
    return achievements;
  }, [achievements, filter]);

  const completionPct = Math.round((unlockedCount / achievements.length) * 100);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Conquistas"
        subtitle="Desbloqueie medalhas reais ao criar desafios, manter sequência de depósitos e atingir suas metas."
      />

      {/* Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-neutral-200 rounded-2xl p-5">
          <p className="text-xs text-[#6B7280]">Medalhas desbloqueadas</p>
          <p className="text-2xl font-bold text-[#171717] tabular-nums mt-1.5">
            {unlockedCount}{' '}
            <span className="text-sm font-normal text-[#6B7280]">
              / {achievements.length}
            </span>
          </p>
          <div className="mt-3">
            <AnimatedProgressBar percent={completionPct} tone="yellow" heightClass="h-2" />
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-2xl p-5">
          <p className="text-xs text-[#6B7280]">Sequência atual</p>
          <p className="text-2xl font-bold text-[#171717] tabular-nums mt-1.5">
            {streak.currentStreak}{' '}
            <span className="text-sm font-normal text-[#6B7280]">
              {streak.currentStreak === 1 ? 'dia' : 'dias'}
            </span>
          </p>
          <p className="text-xs text-[#6B7280] mt-2">
            Dias consecutivos com depósitos registrados
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-2xl p-5">
          <p className="text-xs text-[#6B7280]">Melhor sequência</p>
          <p className="text-2xl font-bold text-[#171717] tabular-nums mt-1.5">
            {streak.bestStreak}{' '}
            <span className="text-sm font-normal text-[#6B7280]">
              {streak.bestStreak === 1 ? 'dia' : 'dias'}
            </span>
          </p>
          <p className="text-xs text-[#6B7280] mt-2 tabular-nums">
            {streak.uniqueDepositDays}{' '}
            {streak.uniqueDepositDays === 1 ? 'dia único' : 'dias únicos'} economizando
          </p>
        </div>
      </section>

      {/* Filter Control */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-neutral-200">
        {(
          [
            { key: 'all', label: `Todas (${achievements.length})` },
            { key: 'unlocked', label: `Desbloqueadas (${unlockedCount})` },
            {
              key: 'locked',
              label: `Em progresso (${achievements.length - unlockedCount})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              filter === tab.key
                ? 'bg-[#171717] text-white'
                : 'text-[#6B7280] hover:text-[#171717]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Achievements Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded-2xl p-12 text-center">
          <p className="text-sm font-medium text-[#171717]">
            Nenhuma conquista nesta categoria ainda.
          </p>
          <p className="text-xs text-[#6B7280] mt-1">
            Crie desafios e registre depósitos para começar a desbloquear suas medalhas.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const pct =
              item.progressTarget > 0
                ? Math.min(100, Math.round((item.progressCurrent / item.progressTarget) * 100))
                : 0;

            return (
              <article
                key={item.id}
                className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                  item.unlocked
                    ? 'bg-white border-[#171717]/20'
                    : 'bg-white border-neutral-200'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                      item.unlocked
                        ? 'bg-[#F5C400] text-[#171717]'
                        : 'bg-[#F8F8F6] text-[#6B7280]'
                    }`}
                  >
                    <MedalIcon iconKey={item.iconKey} unlocked={item.unlocked} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#171717] truncate">
                        {item.title}
                      </h3>
                      {!item.unlocked && (
                        <Lock
                          className="w-3.5 h-3.5 text-[#6B7280] shrink-0"
                          aria-label="Bloqueada"
                        />
                      )}
                    </div>
                    <p className="text-xs text-[#6B7280] mt-1 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span
                      className={
                        item.unlocked ? 'font-semibold text-emerald-700' : 'text-[#6B7280]'
                      }
                    >
                      {item.unlocked
                        ? item.unlockedAtMs
                          ? `Conquistada em ${new Date(item.unlockedAtMs).toLocaleDateString('pt-BR')}`
                          : 'Conquistada'
                        : item.progressLabel}
                    </span>
                    <span className="font-medium text-[#171717]">{pct}%</span>
                  </div>
                  <AnimatedProgressBar
                    percent={pct}
                    tone={item.unlocked ? 'yellow' : 'dark'}
                    heightClass="h-1.5"
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
