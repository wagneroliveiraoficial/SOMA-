import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Sun,
  Trash2,
} from 'lucide-react';
import { useSomae } from '../../context/SomaeContext';
import { useTheme, type ThemePreference } from '../../context/ThemeContext';
import {
  resetAllUserFinancialData,
  updateUserProfileSettings,
  updateUserThemePreference,
} from '../../services/firestoreService';
import { VALIDATION_LIMITS } from '../../types/somae';
import {
  exportChallengesProgressCSV,
  exportCompleteCSVReport,
  exportHistoryCSV,
  exportPDFReport,
} from '../../utils/exportReports';
import { centsToEditableString, parseBRLInputToCents } from '../../utils/money';
import { ConfirmModal, CurrencyInput, SectionHeader } from '../ui/SomaeUI';

export function SettingsView() {
  const {
    user,
    profile,
    challenges,
    deposits,
    goals,
    goalContributions,
    persistedAchievements,
    history,
    authLoading,
    sendPasswordReset,
    signOutUser,
    showToast,
  } = useSomae();
  const { preference: themePreference, resolvedTheme, setPreference: setThemePreference } =
    useTheme();

  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [monthlyTargetInput, setMonthlyTargetInput] = useState(
    profile && profile.monthlyTargetCents > 0
      ? centsToEditableString(profile.monthlyTargetCents)
      : ''
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    profile?.notificationsEnabled ?? true
  );
  const [weekStartsOnMonday, setWeekStartsOnMonday] = useState(
    profile?.weekStartsOnMonday ?? false
  );
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState('');

  // Report export options
  const [includeChallenges, setIncludeChallenges] = useState(true);
  const [includeHistory, setIncludeHistory] = useState(true);
  const [includeGoals, setIncludeGoals] = useState(true);
  const [exportingPDF, setExportingPDF] = useState(false);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setMonthlyTargetInput(
        profile.monthlyTargetCents > 0
          ? centsToEditableString(profile.monthlyTargetCents)
          : ''
      );
      setNotificationsEnabled(profile.notificationsEnabled);
      setWeekStartsOnMonday(profile.weekStartsOnMonday);
    }
  }, [profile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmed = displayName.trim();
    if (trimmed.length < 1 || trimmed.length > VALIDATION_LIMITS.MAX_DISPLAY_NAME_LEN) {
      setNameError('Informe um nome válido entre 1 e 100 caracteres.');
      return;
    }
    setNameError('');
    setSaving(true);
    try {
      await updateUserProfileSettings(user.uid, {
        displayName: trimmed,
        monthlyTargetCents: parseBRLInputToCents(monthlyTargetInput),
        notificationsEnabled,
        weekStartsOnMonday,
        themePreference,
      });
      showToast('success', 'Configurações salvas', 'Suas preferências foram atualizadas na nuvem.');
    } catch {
      showToast('error', 'Erro ao salvar configurações', 'Tente novamente em instantes.');
    } finally {
      setSaving(false);
    }
  };

  const hasSelectedSection = includeChallenges || includeHistory || includeGoals;

  const handleExportPDF = () => {
    if (!hasSelectedSection) {
      showToast('info', 'Selecione ao menos uma seção', 'Escolha o que incluir no relatório PDF.');
      return;
    }
    setExportingPDF(true);
    try {
      exportPDFReport({
        userName: profile?.displayName || user?.displayName || 'Usuário',
        userEmail: profile?.email || user?.email || '',
        challenges,
        goals,
        history,
        includeChallenges,
        includeHistory,
        includeGoals,
      });
      showToast(
        'success',
        'Relatório PDF gerado',
        'O download do relatório financeiro completo foi iniciado.'
      );
    } catch {
      showToast('error', 'Erro ao gerar PDF', 'Não foi possível montar o arquivo PDF.');
    } finally {
      setExportingPDF(false);
    }
  };

  const handleExportCompleteCSV = () => {
    if (!hasSelectedSection) {
      showToast('info', 'Selecione ao menos uma seção', 'Escolha o que incluir no arquivo CSV.');
      return;
    }
    exportCompleteCSVReport({
      challenges,
      history,
      goals,
      includeChallenges,
      includeHistory,
      includeGoals,
    });
    showToast(
      'success',
      'Relatório CSV exportado',
      'Arquivo compatível com Excel e Google Planilhas baixado.'
    );
  };

  const handleExportChallengesCSV = () => {
    if (challenges.length === 0) {
      showToast('info', 'Sem desafios cadastrados', 'Crie um desafio antes de exportar este CSV.');
      return;
    }
    exportChallengesProgressCSV(challenges);
    showToast(
      'success',
      'Progresso dos desafios exportado',
      'Planilha CSV com metas, saldos e percentuais baixada.'
    );
  };

  const handleExportHistoryCSV = () => {
    if (history.length === 0) {
      showToast('info', 'Histórico vazio', 'Não há movimentações para exportar no momento.');
      return;
    }
    exportHistoryCSV(history);
    showToast(
      'success',
      'Histórico financeiro exportado',
      'Extrato completo em CSV pronto para análise.'
    );
  };

  const handleExportJSON = () => {
    const payload = {
      app: 'SOMAÊ',
      exportedAt: new Date().toISOString(),
      profile: {
        uid: profile?.uid ?? user?.uid ?? '',
        displayName: profile?.displayName ?? '',
        email: profile?.email ?? user?.email ?? '',
        currency: 'BRL',
        monthlyTargetCents: profile?.monthlyTargetCents ?? 0,
        notificationsEnabled: profile?.notificationsEnabled ?? true,
        weekStartsOnMonday: profile?.weekStartsOnMonday ?? false,
        themePreference: profile?.themePreference ?? themePreference,
      },
      challenges,
      deposits,
      goals,
      goalContributions,
      history,
      achievements: persistedAchievements,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `somae-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('success', 'Backup JSON baixado', 'Todos os seus dados foram exportados.');
  };

  const handleResetAllData = async () => {
    if (!user) return;
    setResetBusy(true);
    try {
      await resetAllUserFinancialData(user.uid);
      showToast(
        'info',
        'Dados financeiros zerados',
        'Sua conta retornou ao estado inicial com saldo R$ 0,00.'
      );
      setResetModalOpen(false);
    } catch {
      showToast('error', 'Erro ao zerar dados', 'Tente novamente em instantes.');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <SectionHeader
        title="Configurações"
        subtitle="Gerencie seu perfil, aparência, preferências do aplicativo, exportação de dados e conta."
      />

      {/* Appearance & Theme Selector */}
      <section className="bg-white border border-neutral-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-neutral-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#171717]">Aparência do aplicativo</h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Escolha entre modo claro, modo escuro ou acompanhar automaticamente o tema do sistema.
            </p>
          </div>
          <span className="text-xs font-medium text-[#6B7280] whitespace-nowrap">
            Tema ativo: {resolvedTheme === 'dark' ? 'Escuro' : 'Claro'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Tema do aplicativo">
          {(
            [
              {
                key: 'light' as ThemePreference,
                label: 'Modo Claro',
                description: 'Visual limpo e iluminado para uso diurno.',
                Icon: Sun,
              },
              {
                key: 'dark' as ThemePreference,
                label: 'Modo Escuro',
                description: 'Fundo escuro confortável com alto contraste.',
                Icon: Moon,
              },
              {
                key: 'system' as ThemePreference,
                label: 'Modo do Sistema',
                description: 'Segue automaticamente a preferência do dispositivo.',
                Icon: Monitor,
              },
            ]
          ).map(({ key, label, description, Icon }) => {
            const selected = themePreference === key;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={async () => {
                  setThemePreference(key);
                  if (user) {
                    try {
                      await updateUserThemePreference(user.uid, key);
                    } catch {
                      showToast(
                        'error',
                        'Não foi possível sincronizar o tema',
                        'A alteração foi aplicada localmente, tente novamente em instantes.'
                      );
                      return;
                    }
                  }
                  showToast(
                    'info',
                    `${label} ativado`,
                    key === 'system'
                      ? 'O SOMAÊ seguirá automaticamente o tema do seu dispositivo.'
                      : `A interface foi alterada para o ${label.toLowerCase()} e salva na sua conta.`
                  );
                }}
                className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                  selected
                    ? 'border-[#171717] bg-[#F5C400]/15'
                    : 'border-neutral-200 bg-white hover:border-neutral-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      selected
                        ? 'bg-[#F5C400] text-[#171717]'
                        : 'bg-[#F6F6F3] text-[#171717]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  {selected && (
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#F5C400] text-[#171717]">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#171717]">{label}</p>
                  <p className="text-xs text-[#6B7280] mt-1 leading-snug">{description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Profile & Preferences */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white border border-neutral-200 rounded-2xl p-6 space-y-6"
      >
        <div className="border-b border-neutral-100 pb-4">
          <h2 className="text-base font-semibold text-[#171717]">Perfil e preferências</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Personalize como o SOMAÊ exibe seus dados e calendário.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-name" className="block text-xs font-medium text-[#171717] mb-1.5">
              Nome de exibição
            </label>
            <input
              id="set-name"
              type="text"
              maxLength={VALIDATION_LIMITS.MAX_DISPLAY_NAME_LEN}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
            />
            {nameError && <p className="mt-1.5 text-xs text-red-600">{nameError}</p>}
          </div>

          <div>
            <label htmlFor="set-email" className="block text-xs font-medium text-[#171717] mb-1.5">
              E-mail da conta
            </label>
            <input
              id="set-email"
              type="email"
              disabled
              value={profile?.email || user?.email || ''}
              className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-sm text-[#6B7280]"
            />
          </div>

          <div>
            <label htmlFor="set-monthly" className="block text-xs font-medium text-[#171717] mb-1.5">
              Meta mensal de referência (opcional)
            </label>
            <CurrencyInput
              id="set-monthly"
              value={monthlyTargetInput}
              onChange={setMonthlyTargetInput}
              placeholder="0,00"
            />
          </div>

          <div>
            <label htmlFor="set-currency" className="block text-xs font-medium text-[#171717] mb-1.5">
              Moeda padrão
            </label>
            <input
              id="set-currency"
              type="text"
              disabled
              value="Real Brasileiro (BRL — R$)"
              className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-sm text-[#6B7280]"
            />
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-neutral-100">
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-[#171717]">
                Lembretes de parcelas no painel
              </p>
              <p className="text-xs text-[#6B7280]">
                Exibe aviso discreto quando houver depósito vencendo hoje ou atrasado.
              </p>
            </div>
            <input
              type="checkbox"
              checked={notificationsEnabled}
              onChange={(e) => setNotificationsEnabled(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#171717]"
            />
          </label>

          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-[#171717]">
                Iniciar calendário na segunda-feira
              </p>
              <p className="text-xs text-[#6B7280]">
                Altera a primeira coluna do calendário financeiro de domingo para segunda.
              </p>
            </div>
            <input
              type="checkbox"
              checked={weekStartsOnMonday}
              onChange={(e) => setWeekStartsOnMonday(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#171717]"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#DFB200] transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'Salvando...' : 'Salvar preferências'}</span>
          </button>
        </div>
      </form>

      {/* Data Export & Reports */}
      <section className="bg-white border border-neutral-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-neutral-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#171717]">
              Exportação de dados e relatórios
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Baixe seu histórico financeiro completo e o progresso nos desafios em PDF ou CSV.
            </p>
          </div>
          <p className="text-xs text-[#6B7280] tabular-nums whitespace-nowrap">
            {challenges.length} desafios · {history.length} movimentações · {goals.length} metas
          </p>
        </div>

        {/* Section Selector for Combined Reports */}
        <div className="space-y-3">
          <p className="text-xs font-medium text-[#171717]">
            Conteúdo do relatório consolidado
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-neutral-200 cursor-pointer hover:border-neutral-300 transition-colors">
              <input
                type="checkbox"
                checked={includeChallenges}
                onChange={(e) => setIncludeChallenges(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#171717] shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#171717]">Progresso nos desafios</p>
                <p className="text-[11px] text-[#6B7280] mt-0.5 tabular-nums">
                  {challenges.length} cadastrados
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-neutral-200 cursor-pointer hover:border-neutral-300 transition-colors">
              <input
                type="checkbox"
                checked={includeHistory}
                onChange={(e) => setIncludeHistory(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#171717] shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#171717]">Histórico financeiro</p>
                <p className="text-[11px] text-[#6B7280] mt-0.5 tabular-nums">
                  {history.length} lançamentos
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-neutral-200 cursor-pointer hover:border-neutral-300 transition-colors">
              <input
                type="checkbox"
                checked={includeGoals}
                onChange={(e) => setIncludeGoals(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#171717] shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#171717]">Metas pessoais</p>
                <p className="text-[11px] text-[#6B7280] mt-0.5 tabular-nums">
                  {goals.length} metas
                </p>
              </div>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={!hasSelectedSection || exportingPDF}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F5C400] text-[#171717] text-xs font-semibold hover:bg-[#DFB200] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>{exportingPDF ? 'Gerando PDF...' : 'Baixar relatório em PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCompleteCSV}
              disabled={!hasSelectedSection}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#171717] text-white text-xs font-medium hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Baixar relatório completo em CSV</span>
            </button>
          </div>
        </div>

        {/* Individual CSV & JSON Exports */}
        <div className="pt-4 border-t border-neutral-100 space-y-2.5">
          <p className="text-xs font-medium text-[#6B7280]">Exportações individuais</p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportChallengesCSV}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-[#171717] text-xs font-medium hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Progresso dos desafios (CSV)</span>
            </button>

            <button
              type="button"
              onClick={handleExportHistoryCSV}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-[#171717] text-xs font-medium hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Histórico financeiro (CSV)</span>
            </button>

            <button
              type="button"
              onClick={handleExportJSON}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-[#171717] text-xs font-medium hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Backup completo (JSON)</span>
            </button>
          </div>
        </div>
      </section>

      {/* Account Management */}
      <section className="bg-white border border-neutral-200 rounded-2xl p-6 space-y-5">
        <div className="border-b border-neutral-100 pb-4">
          <h2 className="text-base font-semibold text-[#171717]">Gerenciamento da conta</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Controle sua sessão ativa ou reinicie seus registros financeiros.
          </p>
        </div>

        {user?.providerData.some((p) => p.providerId === 'password') && user.email && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-100">
            <div>
              <p className="text-sm font-medium text-[#171717]">Segurança e senha</p>
              <p className="text-xs text-[#6B7280]">
                Envie um link para o seu e-mail para alterar a senha de acesso da conta.
              </p>
            </div>
            <button
              type="button"
              disabled={authLoading}
              onClick={() => {
                if (user.email) {
                  void sendPasswordReset(user.email);
                }
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-neutral-200 text-xs font-medium text-[#171717] hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4" />
              <span>Alterar senha por e-mail</span>
            </button>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#171717]">Encerrar sessão</p>
            <p className="text-xs text-[#6B7280]">
              Desconecta sua conta deste navegador preservando todos os dados com segurança na nuvem.
            </p>
          </div>
          <button
            type="button"
            onClick={signOutUser}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-neutral-200 text-xs font-medium text-[#171717] hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>Sair da conta</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-neutral-100">
          <div>
            <p className="text-sm font-medium text-red-700">Zerar dados financeiros</p>
            <p className="text-xs text-[#6B7280]">
              Apaga permanentemente todos os seus desafios, depósitos, metas, histórico e conquistas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            disabled={
              challenges.length === 0 &&
              deposits.length === 0 &&
              goals.length === 0 &&
              history.length === 0 &&
              persistedAchievements.length === 0
            }
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            <Trash2 className="w-4 h-4" />
            <span>Zerar todos os dados</span>
          </button>
        </div>
      </section>

      <ConfirmModal
        open={resetModalOpen}
        title="Zerar todos os dados financeiros?"
        description="Esta ação excluirá permanentemente todos os seus desafios, depósitos, metas e histórico. Seu saldo voltará para R$ 0,00 e não poderá ser recuperado."
        confirmLabel="Sim, zerar tudo"
        variant="danger"
        busy={resetBusy}
        onConfirm={handleResetAllData}
        onCancel={() => setResetModalOpen(false)}
      />
    </div>
  );
}
