import { useCallback, useState } from 'react';
import { CheckCircle2, LogOut, MailCheck, RefreshCw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LayoutShell } from './components/LayoutShell';
import { SomaeBrandMark, SomaeLogoImage, ToastContainer } from './components/ui/SomaeUI';
import { AchievementsView } from './components/views/AchievementsView';
import { CalendarView } from './components/views/CalendarView';
import { ChallengesView } from './components/views/ChallengesView';
import { CreateChallengeView } from './components/views/CreateChallengeView';
import { DashboardView } from './components/views/DashboardView';
import { DepositsView, type DepositPrefill } from './components/views/DepositsView';
import { GoalsView } from './components/views/GoalsView';
import { HistoryView } from './components/views/HistoryView';
import { ReportsView } from './components/views/ReportsView';
import { SettingsView } from './components/views/SettingsView';
import { SomaeProvider, useSomae } from './context/SomaeContext';
import { ThemeProvider } from './context/ThemeContext';
import type { NavSection } from './types/somae';

function EmailVerificationGate() {
  const {
    user,
    authLoading,
    refreshEmailVerification,
    resendVerificationEmail,
    signOutUser,
  } = useSomae();

  return (
    <div className="min-h-screen bg-[#F6F6F3] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-neutral-200 rounded-2xl p-8 space-y-6 shadow-sm">
        <div className="flex items-center gap-3.5">
          <SomaeLogoImage className="w-12 h-12 rounded-xl shrink-0" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Verificação de segurança
            </p>
            <h1 className="text-lg font-bold text-[#171717]">Confirme seu e-mail</h1>
          </div>
        </div>

        <div className="rounded-xl bg-[#F6F6F3] border border-neutral-200/80 p-4 flex items-start gap-3">
          <MailCheck className="w-5 h-5 text-[#171717] shrink-0 mt-0.5" />
          <div className="text-xs text-[#6B7280] leading-relaxed space-y-1">
            <p>
              Enviamos um link de confirmação para{' '}
              <strong className="text-[#171717]">{user?.email}</strong>.
            </p>
            <p>
              Por segurança e isolamento dos seus dados financeiros, confirme seu e-mail para liberar
              o acesso ao painel.
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => void refreshEmailVerification()}
            disabled={authLoading}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#E0B200] transition-colors disabled:opacity-60"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{authLoading ? 'Verificando...' : 'Já confirmei meu e-mail'}</span>
          </button>

          <button
            type="button"
            onClick={() => void resendVerificationEmail()}
            disabled={authLoading}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-neutral-200 bg-white text-[#171717] text-xs font-semibold hover:bg-neutral-50 transition-colors disabled:opacity-60"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>Reenviar e-mail de verificação</span>
          </button>

          <button
            type="button"
            onClick={() => void signOutUser()}
            disabled={authLoading}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-medium text-[#6B7280] hover:text-[#171717] transition-colors disabled:opacity-60"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Sair ou trocar de conta</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function SomaeAppContent() {
  const { user, emailVerified, authReady, toasts, dismissToast } = useSomae();
  const [activeSection, setActiveSection] = useState<NavSection>('inicio');
  const [depositPrefill, setDepositPrefill] = useState<DepositPrefill | null>(null);

  const handleQuickDeposit = useCallback((params: DepositPrefill) => {
    setDepositPrefill(params);
    setActiveSection('depositos');
  }, []);

  const clearPrefill = useCallback(() => {
    setDepositPrefill(null);
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F6F3] flex flex-col items-center justify-center gap-4 p-6">
        <SomaeBrandMark size="lg" />
        <p className="text-xs text-[#6B7280]">Carregando sua conta com segurança...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (!emailVerified) {
    return (
      <>
        <EmailVerificationGate />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <LayoutShell activeSection={activeSection} onNavigate={setActiveSection}>
        <AnimatePresence mode="wait">
          <motion.div
            key={activeSection}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeSection === 'inicio' && (
              <DashboardView
                onNavigate={setActiveSection}
                onQuickDeposit={handleQuickDeposit}
              />
            )}
            {activeSection === 'desafios' && (
              <ChallengesView
                onNavigate={setActiveSection}
                onQuickDeposit={handleQuickDeposit}
              />
            )}
            {activeSection === 'criar-desafio' && (
              <CreateChallengeView onSuccess={() => setActiveSection('desafios')} />
            )}
            {activeSection === 'calendario' && (
              <CalendarView onNavigate={setActiveSection} />
            )}
            {activeSection === 'depositos' && (
              <DepositsView
                prefill={depositPrefill}
                onClearPrefill={clearPrefill}
                onNavigate={setActiveSection}
              />
            )}
            {activeSection === 'historico' && <HistoryView />}
            {activeSection === 'metas' && <GoalsView />}
            {activeSection === 'relatorios' && (
              <ReportsView onNavigate={setActiveSection} />
            )}
            {activeSection === 'conquistas' && <AchievementsView />}
            {activeSection === 'configuracoes' && <SettingsView />}
          </motion.div>
        </AnimatePresence>
      </LayoutShell>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <SomaeProvider>
          <SomaeAppContent />
        </SomaeProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
