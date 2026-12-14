import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  PiggyBank,
  Target,
  User as UserIcon,
} from 'lucide-react';
import { useSomae } from '../context/SomaeContext';
import { SomaeBrandMark, SomaeLogoImage } from './ui/SomaeUI';

type AuthMode = 'login' | 'signup' | 'reset';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthScreen() {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail, sendPasswordReset, authLoading } =
    useSomae();

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrors({});
    setResetSentTo(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    if (mode === 'signup' && trimmedName.length < 2) {
      nextErrors.name = 'Informe seu nome com pelo menos 2 caracteres.';
    }
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = 'Informe um endereço de e-mail válido.';
    }
    if (mode !== 'reset') {
      if (password.length < 6) {
        nextErrors.password = 'A senha deve ter pelo menos 6 caracteres.';
      }
      if (mode === 'signup' && password !== confirmPassword) {
        nextErrors.confirmPassword = 'As senhas não coincidem.';
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (mode === 'login') {
      await signInWithEmail(trimmedEmail, password);
    } else if (mode === 'signup') {
      await signUpWithEmail(trimmedName, trimmedEmail, password);
    } else {
      const ok = await sendPasswordReset(trimmedEmail);
      if (ok) {
        setResetSentTo(trimmedEmail);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F6F3] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-6 flex items-center justify-between gap-6">
        <SomaeBrandMark size="lg" />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => switchMode(mode === 'signup' ? 'login' : 'signup')}
            disabled={authLoading}
            className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-[#171717] text-xs sm:text-sm font-medium hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {mode === 'signup' ? 'Já tenho conta' : 'Criar conta'}
          </button>
          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={authLoading}
            className="px-4 py-2 rounded-xl bg-[#171717] text-white text-xs sm:text-sm font-medium hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {authLoading ? 'Conectando...' : 'Entrar com Google'}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-6 lg:py-12 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Brand Value Proposition */}
        <section className="lg:col-span-7 space-y-8">
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <SomaeLogoImage className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl shadow-md" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                  SOMAÊ · Desafios Financeiros
                </p>
                <p className="text-sm font-medium text-[#171717] mt-0.5">
                  Organização Financeira Pessoal
                </p>
              </div>
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#171717] leading-[1.1] [text-wrap:balance]">
              Economize hoje, conquiste amanhã.
            </h1>
            <p className="text-base text-[#6B7280] leading-relaxed max-w-xl">
              Planeje desafios financeiros sob medida, acompanhe seus depósitos no calendário
              e construa suas metas reais — com persistência em nuvem e dados isolados para a sua conta.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-6 pt-6 border-t border-neutral-200/80">
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-xl bg-white border border-neutral-200 flex items-center justify-center text-[#171717]">
                <PiggyBank className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-[#171717]">Desafios sob medida</h2>
              <p className="text-xs text-[#6B7280] leading-relaxed">
                Depósitos fixos, progressivos ou personalizados com simulação exata em centavos.
              </p>
            </div>
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-xl bg-white border border-neutral-200 flex items-center justify-center text-[#171717]">
                <CalendarCheck2 className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-[#171717]">Calendário interativo</h2>
              <p className="text-xs text-[#6B7280] leading-relaxed">
                Parcelas programadas, valores de cada dia e registro rápido de depósitos.
              </p>
            </div>
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-xl bg-white border border-neutral-200 flex items-center justify-center text-[#171717]">
                <Target className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-[#171717]">Relatórios completos</h2>
              <p className="text-xs text-[#6B7280] leading-relaxed">
                Exportação do seu histórico e progresso em PDF, CSV e backup JSON.
              </p>
            </div>
          </div>

          <div className="bg-[#171717] text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <SomaeLogoImage className="w-11 h-11 rounded-xl shrink-0" />
              <div>
                <p className="text-[11px] text-neutral-400">Conta nova começa zerada</p>
                <p className="text-lg font-bold text-[#F5C400] tabular-nums">R$ 0,00</p>
              </div>
            </div>
            <p className="text-xs text-neutral-400 max-w-xs leading-relaxed">
              Sem desafios automáticos nem valores fictícios. Seus registros existentes são
              mantidos com segurança na nuvem.
            </p>
          </div>
        </section>

        {/* Authentication Card */}
        <aside className="lg:col-span-5">
          <div className="bg-white border border-neutral-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            {/* Mode Switcher */}
            {mode !== 'reset' ? (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F6F6F3] border border-neutral-200/80">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    mode === 'login'
                      ? 'bg-[#171717] text-white'
                      : 'text-[#6B7280] hover:text-[#171717]'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    mode === 'signup'
                      ? 'bg-[#171717] text-white'
                      : 'text-[#6B7280] hover:text-[#171717]'
                  }`}
                >
                  Criar conta
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] hover:text-[#171717] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar para o login</span>
              </button>
            )}

            <div>
              <h2 className="text-xl font-bold text-[#171717]">
                {mode === 'login' && 'Acesse sua conta'}
                {mode === 'signup' && 'Crie sua conta SOMAÊ'}
                {mode === 'reset' && 'Recuperar senha'}
              </h2>
              <p className="text-xs text-[#6B7280] mt-1 leading-relaxed">
                {mode === 'login' &&
                  'Entre com seu e-mail e senha ou conecte sua conta Google.'}
                {mode === 'signup' &&
                  'Cadastre-se gratuitamente para sincronizar desafios, metas e histórico na nuvem.'}
                {mode === 'reset' &&
                  'Informe seu e-mail cadastrado para receber o link de redefinição de senha.'}
              </p>
            </div>

            {mode === 'reset' && resetSentTo ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-emerald-900">
                      Link de recuperação enviado
                    </p>
                    <p className="text-xs text-emerald-800 leading-relaxed">
                      Enviamos as instruções para <strong>{resetSentTo}</strong>. Confira também a
                      caixa de spam caso não encontre em alguns minutos.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full py-2.5 rounded-xl bg-[#171717] text-white text-xs font-semibold hover:bg-neutral-800 transition-colors"
                >
                  Voltar ao login
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-medium text-[#171717] mb-1.5"
                    >
                      Nome completo
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-name"
                        type="text"
                        autoComplete="name"
                        maxLength={100}
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
                        }}
                        placeholder="Como devemos te chamar?"
                        className="w-full rounded-xl border border-neutral-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
                      />
                    </div>
                    {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-medium text-[#171717] mb-1.5"
                  >
                    E-mail
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      maxLength={200}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                      }}
                      placeholder="voce@exemplo.com"
                      className="w-full rounded-xl border border-neutral-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
                    />
                  </div>
                  {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="auth-password" className="text-xs font-medium text-[#171717]">
                        Senha
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="text-[11px] font-medium text-[#6B7280] hover:text-[#171717] hover:underline"
                        >
                          Esqueci minha senha
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
                        }}
                        placeholder="Mínimo de 6 caracteres"
                        className="w-full rounded-xl border border-neutral-200 bg-white pl-10 pr-10 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#171717]"
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    {errors.password && (
                      <p className="mt-1 text-xs text-red-600">{errors.password}</p>
                    )}
                  </div>
                )}

                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-confirm"
                      className="block text-xs font-medium text-[#171717] mb-1.5"
                    >
                      Confirmar senha
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-confirm"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (errors.confirmPassword) {
                            setErrors((prev) => ({ ...prev, confirmPassword: '' }));
                          }
                        }}
                        placeholder="Repita sua senha"
                        className="w-full rounded-xl border border-neutral-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
                      />
                    </div>
                    {errors.confirmPassword && (
                      <p className="mt-1 text-xs text-red-600">{errors.confirmPassword}</p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#F5C400] text-[#171717] text-sm font-semibold hover:bg-[#E0B200] active:scale-[0.99] transition-all disabled:opacity-60"
                >
                  <span>
                    {authLoading
                      ? 'Processando...'
                      : mode === 'login'
                        ? 'Entrar na conta'
                        : mode === 'signup'
                          ? 'Criar conta gratuita'
                          : 'Enviar link de recuperação'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </form>
            )}

            {mode !== 'reset' && (
              <>
                <div className="relative flex items-center justify-center">
                  <div className="w-full border-t border-neutral-200" />
                  <span className="px-3 bg-white text-[11px] font-medium text-[#6B7280] whitespace-nowrap">
                    ou continue com
                  </span>
                  <div className="w-full border-t border-neutral-200" />
                </div>

                <button
                  type="button"
                  onClick={signInWithGoogle}
                  disabled={authLoading}
                  className="w-full inline-flex items-center justify-center gap-3 px-5 py-2.5 rounded-xl border border-neutral-200 bg-white text-[#171717] text-sm font-semibold hover:bg-neutral-50 transition-colors disabled:opacity-60"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#171717"
                      d="M21.35 11.1H12v2.98h5.35c-.23 1.48-1.72 4.34-5.35 4.34-3.22 0-5.85-2.67-5.85-5.96S8.78 6.5 12 6.5c1.83 0 3.06.78 3.76 1.45l2.56-2.48C16.68 3.93 14.55 3 12 3 7.03 3 3 7.03 3 12s4.03 9 9 9c5.19 0 8.64-3.65 8.64-8.79 0-.59-.06-1.04-.14-1.11z"
                    />
                  </svg>
                  <span>{authLoading ? 'Autenticando...' : 'Continuar com Google'}</span>
                </button>
              </>
            )}

            <p className="text-[11px] text-[#6B7280] text-center leading-relaxed">
              Seus dados financeiros ficam protegidos e isolados exclusivamente para o seu usuário.
            </p>
          </div>
        </aside>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-6 py-6 text-xs text-[#6B7280] flex items-center justify-between border-t border-neutral-200/70">
        <span>SOMAÊ</span>
        <span>Economize hoje, conquiste amanhã.</span>
      </footer>
    </div>
  );
}
