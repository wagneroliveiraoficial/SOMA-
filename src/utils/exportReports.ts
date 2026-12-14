import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Challenge, Goal, HistoryEntry } from '../types/somae';
import { calculatePercent, formatBRL } from './money';
import {
  CHALLENGE_STATUS_LABELS,
  FREQUENCY_LABELS,
  formatDateBR,
  MODE_LABELS,
} from './schedule';

const MOVEMENT_TYPE_LABELS: Record<HistoryEntry['movementType'], string> = {
  scheduled: 'Depósito programado',
  partial: 'Depósito parcial',
  extra: 'Depósito extra',
  goal_contribution: 'Aporte em meta',
};

function escapeCSV(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

function centsToCSVDecimal(cents: number): string {
  return (Math.round(cents) / 100).toFixed(2).replace('.', ',');
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function todayFileStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function exportHistoryCSV(history: HistoryEntry[]): void {
  const header = ['Data', 'Destino', 'Tipo de movimentacao', 'Valor (R$)', 'Observacao'];
  const rows = history.map((item) => [
    formatDateBR(item.date),
    escapeCSV(item.referenceName),
    escapeCSV(MOVEMENT_TYPE_LABELS[item.movementType]),
    centsToCSVDecimal(item.amountCents),
    escapeCSV(item.note || ''),
  ]);

  const csv = [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `somae-historico-financeiro-${todayFileStamp()}.csv`);
}

export function exportChallengesProgressCSV(challenges: Challenge[]): void {
  const header = [
    'Desafio',
    'Situacao',
    'Modalidade',
    'Frequencia',
    'Prazo (dias)',
    'Data inicio',
    'Data final',
    'Valor da meta (R$)',
    'Economizado (R$)',
    'Restante (R$)',
    'Conclusao (%)',
    'Depositos realizados',
  ];

  const rows = challenges.map((ch) => {
    const remaining = Math.max(0, ch.targetAmountCents - ch.savedAmountCents);
    const pct = calculatePercent(ch.savedAmountCents, ch.targetAmountCents);
    return [
      escapeCSV(ch.name),
      escapeCSV(CHALLENGE_STATUS_LABELS[ch.status]),
      escapeCSV(MODE_LABELS[ch.mode]),
      escapeCSV(FREQUENCY_LABELS[ch.frequency]),
      String(ch.durationDays),
      formatDateBR(ch.startDate),
      formatDateBR(ch.endDate),
      centsToCSVDecimal(ch.targetAmountCents),
      centsToCSVDecimal(ch.savedAmountCents),
      centsToCSVDecimal(remaining),
      pct.toFixed(1).replace('.', ','),
      String(ch.depositCount),
    ];
  });

  const csv = [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `somae-progresso-desafios-${todayFileStamp()}.csv`);
}

export function exportCompleteCSVReport(params: {
  challenges: Challenge[];
  history: HistoryEntry[];
  goals: Goal[];
  includeChallenges: boolean;
  includeHistory: boolean;
  includeGoals: boolean;
}): void {
  const sections: string[] = [];

  if (params.includeChallenges) {
    sections.push('PROGRESSO NOS DESAFIOS');
    sections.push(
      [
        'Desafio',
        'Situacao',
        'Modalidade',
        'Frequencia',
        'Prazo (dias)',
        'Data inicio',
        'Data final',
        'Meta (R$)',
        'Economizado (R$)',
        'Restante (R$)',
        'Conclusao (%)',
        'Depositos',
      ].join(';')
    );
    if (params.challenges.length === 0) {
      sections.push('Nenhum desafio cadastrado');
    } else {
      for (const ch of params.challenges) {
        const remaining = Math.max(0, ch.targetAmountCents - ch.savedAmountCents);
        const pct = calculatePercent(ch.savedAmountCents, ch.targetAmountCents);
        sections.push(
          [
            escapeCSV(ch.name),
            escapeCSV(CHALLENGE_STATUS_LABELS[ch.status]),
            escapeCSV(MODE_LABELS[ch.mode]),
            escapeCSV(FREQUENCY_LABELS[ch.frequency]),
            String(ch.durationDays),
            formatDateBR(ch.startDate),
            formatDateBR(ch.endDate),
            centsToCSVDecimal(ch.targetAmountCents),
            centsToCSVDecimal(ch.savedAmountCents),
            centsToCSVDecimal(remaining),
            pct.toFixed(1).replace('.', ','),
            String(ch.depositCount),
          ].join(';')
        );
      }
    }
    sections.push('');
  }

  if (params.includeGoals) {
    sections.push('METAS FINANCEIRAS');
    sections.push(
      ['Meta', 'Categoria', 'Situacao', 'Prazo', 'Alvo (R$)', 'Acumulado (R$)', 'Conclusao (%)'].join(
        ';'
      )
    );
    if (params.goals.length === 0) {
      sections.push('Nenhuma meta cadastrada');
    } else {
      for (const g of params.goals) {
        const pct = calculatePercent(g.currentAmountCents, g.targetAmountCents);
        sections.push(
          [
            escapeCSV(g.title),
            escapeCSV(g.category),
            escapeCSV(g.status === 'completed' ? 'Alcancada' : 'Em andamento'),
            formatDateBR(g.deadline),
            centsToCSVDecimal(g.targetAmountCents),
            centsToCSVDecimal(g.currentAmountCents),
            pct.toFixed(1).replace('.', ','),
          ].join(';')
        );
      }
    }
    sections.push('');
  }

  if (params.includeHistory) {
    sections.push('HISTORICO FINANCEIRO COMPLETO');
    sections.push(['Data', 'Destino', 'Tipo de movimentacao', 'Valor (R$)', 'Observacao'].join(';'));
    if (params.history.length === 0) {
      sections.push('Nenhuma movimentacao registrada');
    } else {
      for (const item of params.history) {
        sections.push(
          [
            formatDateBR(item.date),
            escapeCSV(item.referenceName),
            escapeCSV(MOVEMENT_TYPE_LABELS[item.movementType]),
            centsToCSVDecimal(item.amountCents),
            escapeCSV(item.note || ''),
          ].join(';')
        );
      }
    }
  }

  const csv = sections.join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `somae-relatorio-completo-${todayFileStamp()}.csv`);
}

export interface PDFReportOptions {
  userName: string;
  userEmail: string;
  challenges: Challenge[];
  goals: Goal[];
  history: HistoryEntry[];
  includeChallenges: boolean;
  includeHistory: boolean;
  includeGoals: boolean;
}

export function exportPDFReport(options: PDFReportOptions): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;

  // Brand Header Band (#171717 with #F5C400 bottom accent rule)
  doc.setFillColor(23, 23, 23);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(245, 196, 0);
  doc.rect(0, 34, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('SOMAÊ', marginX, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(212, 212, 216);
  doc.text('Economize hoje, conquiste amanhã.', marginX, 22);
  doc.text(
    `Titular: ${options.userName}${options.userEmail ? ` (${options.userEmail})` : ''}`,
    marginX,
    28
  );

  const generatedAt = new Date().toLocaleDateString('pt-BR');
  doc.setTextColor(245, 196, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('RELATÓRIO FINANCEIRO', pageWidth - marginX, 15, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(212, 212, 216);
  doc.text(`Gerado em ${generatedAt}`, pageWidth - marginX, 22, { align: 'right' });

  // Executive KPI Summary
  const totalSavedChallenges = options.challenges.reduce((s, c) => s + c.savedAmountCents, 0);
  const totalSavedGoals = options.goals.reduce((s, g) => s + g.currentAmountCents, 0);
  const totalSavedAll = totalSavedChallenges + totalSavedGoals;
  const activeChallenges = options.challenges.filter((c) => c.status === 'active').length;
  const completedChallenges = options.challenges.filter((c) => c.status === 'completed').length;

  let cursorY = 44;

  const kpis = [
    { label: 'Saldo total economizado', value: formatBRL(totalSavedAll) },
    { label: 'Desafios (ativos / concl.)', value: `${activeChallenges} / ${completedChallenges}` },
    { label: 'Metas cadastradas', value: String(options.goals.length) },
    { label: 'Movimentações', value: String(options.history.length) },
  ];

  const cardGap = 4;
  const cardWidth = (pageWidth - marginX * 2 - cardGap * 3) / 4;

  kpis.forEach((kpi, index) => {
    const x = marginX + index * (cardWidth + cardGap);
    doc.setFillColor(248, 248, 246);
    doc.setDrawColor(229, 231, 235);
    doc.roundedRect(x, cursorY, cardWidth, 18, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text(kpi.label, x + 3, cursorY + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(23, 23, 23);
    doc.text(kpi.value, x + 3, cursorY + 13.5);
  });

  cursorY += 26;

  // Helper to get last table bottom Y safely
  const getLastY = (fallback: number): number => {
    const withAutoTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
    return withAutoTable.lastAutoTable?.finalY ?? fallback;
  };

  // Section 1: Challenges Progress
  if (options.includeChallenges) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(23, 23, 23);
    doc.text('Progresso nos Desafios', marginX, cursorY);
    cursorY += 3;

    if (options.challenges.length === 0) {
      cursorY += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(107, 114, 128);
      doc.text('Nenhum desafio cadastrado até o momento.', marginX, cursorY);
      cursorY += 10;
    } else {
      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['Desafio', 'Situação', 'Prazo final', 'Meta', 'Economizado', 'Restante', '%']],
        body: options.challenges.map((ch) => {
          const remaining = Math.max(0, ch.targetAmountCents - ch.savedAmountCents);
          const pct = calculatePercent(ch.savedAmountCents, ch.targetAmountCents);
          return [
            ch.name,
            CHALLENGE_STATUS_LABELS[ch.status],
            formatDateBR(ch.endDate),
            formatBRL(ch.targetAmountCents),
            formatBRL(ch.savedAmountCents),
            formatBRL(remaining),
            `${pct.toFixed(1).replace('.', ',')}%`,
          ];
        }),
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8,
          cellPadding: 2.5,
          textColor: [23, 23, 23],
          lineColor: [229, 231, 235],
          lineWidth: 0.2,
        },
        headStyles: {
          fillColor: [23, 23, 23],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
        alternateRowStyles: {
          fillColor: [250, 250, 249],
        },
        columnStyles: {
          3: { halign: 'right' },
          4: { halign: 'right', fontStyle: 'bold' },
          5: { halign: 'right' },
          6: { halign: 'right', fontStyle: 'bold' },
        },
      });
      cursorY = getLastY(cursorY) + 10;
    }
  }

  // Section 2: Personal Financial Goals
  if (options.includeGoals) {
    if (cursorY > pageHeight - 40) {
      doc.addPage();
      cursorY = 18;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(23, 23, 23);
    doc.text('Metas Financeiras Pessoais', marginX, cursorY);
    cursorY += 3;

    if (options.goals.length === 0) {
      cursorY += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(107, 114, 128);
      doc.text('Nenhuma meta pessoal cadastrada até o momento.', marginX, cursorY);
      cursorY += 10;
    } else {
      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['Meta', 'Categoria', 'Prazo', 'Situação', 'Alvo', 'Acumulado', '%']],
        body: options.goals.map((g) => {
          const pct = calculatePercent(g.currentAmountCents, g.targetAmountCents);
          return [
            g.title,
            g.category,
            formatDateBR(g.deadline),
            g.status === 'completed' ? 'Alcançada' : 'Em andamento',
            formatBRL(g.targetAmountCents),
            formatBRL(g.currentAmountCents),
            `${pct.toFixed(1).replace('.', ',')}%`,
          ];
        }),
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8,
          cellPadding: 2.5,
          textColor: [23, 23, 23],
          lineColor: [229, 231, 235],
          lineWidth: 0.2,
        },
        headStyles: {
          fillColor: [23, 23, 23],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
        alternateRowStyles: {
          fillColor: [250, 250, 249],
        },
        columnStyles: {
          4: { halign: 'right' },
          5: { halign: 'right', fontStyle: 'bold' },
          6: { halign: 'right', fontStyle: 'bold' },
        },
      });
      cursorY = getLastY(cursorY) + 10;
    }
  }

  // Section 3: Complete Financial History
  if (options.includeHistory) {
    if (cursorY > pageHeight - 40) {
      doc.addPage();
      cursorY = 18;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(23, 23, 23);
    doc.text('Histórico Financeiro Completo', marginX, cursorY);
    cursorY += 3;

    if (options.history.length === 0) {
      cursorY += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(107, 114, 128);
      doc.text('Nenhuma movimentação financeira registrada até o momento.', marginX, cursorY);
    } else {
      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['Data', 'Desafio / Meta', 'Tipo', 'Observação', 'Valor']],
        body: options.history.map((item) => [
          formatDateBR(item.date),
          item.referenceName,
          MOVEMENT_TYPE_LABELS[item.movementType],
          item.note || '—',
          formatBRL(item.amountCents),
        ]),
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8,
          cellPadding: 2.5,
          textColor: [23, 23, 23],
          lineColor: [229, 231, 235],
          lineWidth: 0.2,
        },
        headStyles: {
          fillColor: [23, 23, 23],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
        alternateRowStyles: {
          fillColor: [250, 250, 249],
        },
        columnStyles: {
          0: { cellWidth: 22 },
          4: { halign: 'right', fontStyle: 'bold', cellWidth: 28 },
        },
      });
    }
  }

  // Page numbers footer
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(229, 231, 235);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text('SOMAÊ — Economize hoje, conquiste amanhã.', marginX, pageHeight - 8);
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }

  doc.save(`somae-relatorio-${todayFileStamp()}.pdf`);
}
