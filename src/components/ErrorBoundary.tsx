import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { FirestoreErrorInfo } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  rawMessage: string;
  parsedInfo: FirestoreErrorInfo | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, rawMessage: '', parsedInfo: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let parsedInfo: FirestoreErrorInfo | null = null;
    try {
      const candidate = JSON.parse(error.message) as FirestoreErrorInfo;
      if (candidate && typeof candidate.error === 'string' && 'operationType' in candidate) {
        parsedInfo = candidate;
      }
    } catch {
      parsedInfo = null;
    }
    return {
      hasError: true,
      rawMessage: error.message || 'Ocorreu um erro inesperado.',
      parsedInfo,
    };
  }

  handleReload = () => {
    this.setState({ hasError: false, rawMessage: '', parsedInfo: null });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isQuota =
      this.state.rawMessage.toLowerCase().includes('quota exceeded') ||
      this.state.parsedInfo?.error.toLowerCase().includes('quota exceeded');

    return (
      <div className="min-h-screen bg-[#F8F8F6] flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white border border-neutral-200 rounded-2xl p-8">
          <div className="w-12 h-12 rounded-xl bg-[#F5C400]/20 text-[#171717] flex items-center justify-center mb-5">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-semibold text-[#171717] mb-2">
            {isQuota
              ? 'Limite diário de uso do banco atingido'
              : 'Algo impediu o carregamento do SOMAÊ'}
          </h1>
          <p className="text-sm text-[#6B7280] leading-relaxed mb-6">
            {isQuota
              ? 'A cota gratuita diária do Cloud Firestore foi atingida. A cota reinicia à meia-noite (horário do Pacífico).'
              : 'Não foi possível concluir a operação com segurança. Recarregue a página ou tente novamente em instantes.'}
          </p>
          {this.state.parsedInfo && (
            <div className="mb-6 p-4 rounded-xl bg-[#F8F8F6] border border-neutral-200 text-xs text-[#6B7280] space-y-1">
              <div>
                <span className="font-medium text-[#171717]">Operação:</span>{' '}
                {this.state.parsedInfo.operationType}
              </div>
              {this.state.parsedInfo.path && (
                <div>
                  <span className="font-medium text-[#171717]">Caminho:</span>{' '}
                  {this.state.parsedInfo.path}
                </div>
              )}
              <div className="break-words">
                <span className="font-medium text-[#171717]">Detalhe:</span>{' '}
                {this.state.parsedInfo.error}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={this.handleReload}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#171717] text-white text-sm font-medium hover:bg-neutral-800 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-4 h-4" />
            Recarregar aplicativo
          </button>
        </div>
      </div>
    );
  }
}
