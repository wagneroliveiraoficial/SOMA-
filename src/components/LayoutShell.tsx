import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  BarChart3,
  Calendar,
  Flag,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  PlusCircle,
  Settings,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { useSomae } from '../context/SomaeContext';
import type { NavSection } from '../types/somae';
import { formatBRL } from '../utils/money';
import { findNextScheduledDeposit, formatDateBR, getTodayISO } from '../utils/schedule';
import { SomaeBrandMark } from './ui/SomaeUI';

interface NavGroup {
  label: string;
  items: Array<{
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Principal',
    items: [
      { id: 'inicio', label: 'Início', icon: LayoutDashboard },
      { id: 'desafios', label: 'Meus desafios', icon: Flag },
      { id: 'criar-desafio', label: 'Criar desafio', icon: PlusCircle },
      { id: 'calendario', label: 'Calendário', icon: Calendar },
    ],
  },
  {
    label: 'Movimentações',
    items: [
      { id: 'depositos', label: 'Depósitos', icon: Wallet },
      { id: 'historico', label: 'Histórico', icon: History },
      { id: 'metas', label: 'Metas', icon: Target },
    ],
  },
  {
    label: 'Análise e conta',
    items: [
      { id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
      { id: 'conquistas', label: 'Conquistas', icon: Award },
      { id: 'configuracoes', label: 'Configurações', icon: Settings },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

const MOBILE_TABS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'inicio', label: 'Início', icon: LayoutDashboard },
  { id: 'desafios', label: 'Desafios', icon: Flag },
  { id: 'depositos', label: 'Depositar', icon: Wallet },
  { id: 'calendario', label: 'Calendário', icon: Calendar },
];

interface LayoutShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  children: React.ReactNode;
}

export function LayoutShell({ activeSection, onNavigate, children }: LayoutShellProps) {
  const { user, profile, challenges, deposits, goals, signOutUser } = useSomae();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const totalSavedCents = useMemo(() => {
    const chSaved = challenges.reduce((s, c) => s + c.savedAmountCents, 0);
    const goalSaved = goals.reduce((s, g) => s + g.currentAmountCents, 0);
    return chSaved + goalSaved;
  }, [challenges, goals]);

  const urgentInstallment = useMemo(() => {
    if (!profile?.notificationsEnabled) return null;
    const next = findNextScheduledDeposit(challenges, deposits, getTodayISO());
    if (!next) return null;
    return next.status === 'atrasado' || next.status === 'pendente' ? next : null;
  }, [profile?.notificationsEnabled, challenges, deposits]);

  const activeNav = ALL_NAV_ITEMS.find((n) => n.id === activeSection) ?? ALL_NAV_ITEMS[0];
  const displayName = profile?.displayName || user?.displayName || 'Usuário';
  const email = profile?.email || user?.email || '';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const handleSelectNav = (id: NavSection) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  const renderGroupedNav = () => (
    <nav className="flex-1 px-3.5 py-4 space-y-5 overflow-y-auto" aria-label="Menu principal">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="space-y-1">
          <p className="px-3 text-[11px] font-medium text-[#6B7280] mb-1.5">
            {group.label}
          </p>
          {group.items.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeSection;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`group w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#171717] text-white'
                    : 'text-[#6B7280] hover:bg-[#F6F6F3] hover:text-[#171717]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive ? 'text-[#F5C400]' : 'text-[#6B7280] group-hover:text-[#171717]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F6F6F3] flex">
      {/* Desktop Elegant Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[268px] lg:fixed lg:inset-y-0 bg-white border-r border-neutral-200/90 z-30">
        <div className="px-6 py-5 border-b border-neutral-100">
          <button
            type="button"
            onClick={() => handleSelectNav('inicio')}
            className="text-left focus:outline-none block"
          >
            <SomaeBrandMark />
            <p className="text-[11px] text-[#6B7280] mt-1.5 leading-snug">
              Economize hoje, conquiste amanhã.
            </p>
          </button>
        </div>

        {renderGroupedNav()}

        {/* Live Balance Mini-Summary & Profile Footer */}
        <div className="p-4 border-t border-neutral-100 space-y-3">
          <div className="rounded-xl bg-[#F6F6F3] px-3.5 py-3">
            <p className="text-[11px] text-[#6B7280]">Saldo economizado</p>
            <p className="text-base font-bold text-[#171717] tabular-nums mt-0.5">
              {formatBRL(totalSavedCents)}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2.5 px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#171717] text-[#F5C400] text-xs font-semibold flex items-center justify-center shrink-0">
                {initials || 'S'}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#171717] truncate">{displayName}</p>
                <p className="text-[11px] text-[#6B7280] truncate">{email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={signOutUser}
              title="Sair da conta"
              aria-label="Sair da conta"
              className="p-2 rounded-lg text-[#6B7280] hover:text-[#171717] hover:bg-neutral-100 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Out Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-72 max-w-[84vw] bg-white h-full flex flex-col shadow-2xl"
            >
              <div className="h-14 px-5 flex items-center justify-between border-b border-neutral-100">
                <SomaeBrandMark size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-lg text-[#6B7280] hover:text-[#171717]"
                  aria-label="Fechar menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderGroupedNav()}
              <div className="p-4 border-t border-neutral-100 space-y-3">
                <div className="flex items-center gap-2.5 px-1">
                  <div className="w-8 h-8 rounded-full bg-[#171717] text-[#F5C400] text-xs font-semibold flex items-center justify-center shrink-0">
                    {initials || 'S'}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#171717] truncate">{displayName}</p>
                    <p className="text-[11px] text-[#6B7280] truncate">{email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#6B7280] hover:text-[#171717] hover:bg-neutral-100 transition-colors"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Sair da conta</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[268px] flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-white/90 backdrop-blur-md border-b border-neutral-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden">
              <SomaeBrandMark size="sm" />
            </div>
            <div className="hidden lg:flex items-center gap-2 text-sm text-[#6B7280] min-w-0">
              <span>SOMAÊ</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-[#171717] truncate">{activeNav.label}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleSelectNav('criar-desafio')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F5C400] text-[#171717] text-xs font-semibold hover:bg-[#E0B200] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
            <span>Criar desafio</span>
          </button>
        </header>

        {/* Contextual Reminder Banner for real due/overdue installments */}
        {urgentInstallment && activeSection !== 'depositos' && (
          <div className="bg-[#171717] text-white px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="leading-snug">
              {urgentInstallment.status === 'atrasado'
                ? `Parcela atrasada em "${urgentInstallment.challengeName}" (${formatDateBR(urgentInstallment.date)} · ${formatBRL(urgentInstallment.plannedAmountCents - urgentInstallment.paidAmountCents)}).`
                : `Você tem um depósito previsto para hoje em "${urgentInstallment.challengeName}" (${formatBRL(urgentInstallment.plannedAmountCents - urgentInstallment.paidAmountCents)}).`}
            </span>
            <button
              type="button"
              onClick={() => handleSelectNav('calendario')}
              className="font-semibold text-[#F5C400] hover:underline whitespace-nowrap shrink-0"
            >
              Ver no calendário
            </button>
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:py-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white/95 backdrop-blur-md border-t border-neutral-200 px-2 grid grid-cols-5 items-center"
        aria-label="Navegação móvel"
      >
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.id === activeSection;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectNav(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors ${
                isActive ? 'text-[#171717]' : 'text-[#6B7280]'
              }`}
            >
              <span
                className={`p-1 rounded-lg transition-colors ${
                  isActive ? 'bg-[#F5C400]/25 text-[#171717]' : ''
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span className="text-[10px] font-medium leading-none whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors ${
            mobileMenuOpen ? 'text-[#171717]' : 'text-[#6B7280]'
          }`}
          aria-label="Abrir menu completo"
        >
          <span className="p-1 rounded-lg">
            <Menu className="w-4 h-4" />
          </span>
          <span className="text-[10px] font-medium leading-none whitespace-nowrap">Menu</span>
        </button>
      </nav>
    </div>
  );
}
