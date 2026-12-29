import jsPDF from 'jspdf';
import autoTable, { RowInput } from 'jspdf-autotable';
import { ContractorLedgerData } from './types';
import { formatDays, formatDaysTotal, formatINR } from './constants';

export function buildLedgerPdfDoc(ledger: ContractorLedgerData, remark: string): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const head: RowInput[] = [
    [
      {
        content: `${ledger.siteName} : ${ledger.monthLabel}`,
        colSpan: 6,
        styles: { halign: 'center', fontStyle: 'bold', fontSize: 10.5, fillColor: [255, 255, 255], textColor: [0, 0, 0] },
      },
    ],
    [
      {
        content: ledger.contractorName,
        colSpan: 6,
        styles: { halign: 'center', fontStyle: 'bold', fontSize: 10, fillColor: [255, 255, 255], textColor: [0, 0, 0] },
      },
    ],
    [
      {
        content: 'DATE',
        rowSpan: 2,
        styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', fontSize: 8, fillColor: [255, 255, 255], textColor: [0, 0, 0] },
      },
      {
        content: 'SKILLED',
        colSpan: 2,
        styles: { halign: 'center', fontStyle: 'bold', fontSize: 8, fillColor: [255, 255, 255], textColor: [0, 0, 0] },
      },
      {
        content: 'HELPER',
        colSpan: 2,
        styles: { halign: 'center', fontStyle: 'bold', fontSize: 8, fillColor: [255, 255, 255], textColor: [0, 0, 0] },
      },
      {
        content: 'ADVANCE',
        rowSpan: 2,
        styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', fontSize: 8, fillColor: [255, 255, 255], textColor: [0, 0, 0] },
      },
    ],
    [
      { content: 'DAY', styles: { halign: 'center', fontStyle: 'bold', fontSize: 7.5, fillColor: [255, 255, 255], textColor: [0, 0, 0] } },
      { content: 'NIGHT', styles: { halign: 'center', fontStyle: 'bold', fontSize: 7.5, fillColor: [255, 255, 255], textColor: [0, 0, 0] } },
      { content: 'DAY', styles: { halign: 'center', fontStyle: 'bold', fontSize: 7.5, fillColor: [255, 255, 255], textColor: [0, 0, 0] } },
      { content: 'NIGHT', styles: { halign: 'center', fontStyle: 'bold', fontSize: 7.5, fillColor: [255, 255, 255], textColor: [0, 0, 0] } },
    ],
  ];

  const body: RowInput[] = ledger.rows.map((r) => [
    r.displayDate,
    r.skilledDay > 0 ? formatDays(r.skilledDay) : '',
    r.skilledNight > 0 ? formatDays(r.skilledNight) : '',
    r.helperDay > 0 ? formatDays(r.helperDay) : '',
    r.helperNight > 0 ? formatDays(r.helperNight) : '',
    r.advance > 0 ? String(r.advance) : '',
  ]);

  // Summary rows matching exact attached PDF layout
  body.push([
    { content: 'Total Days', styles: { fontStyle: 'bold', halign: 'center' } },
    { content: formatDaysTotal(ledger.totalDays.skilledDay), styles: { fontStyle: 'bold', halign: 'center' } },
    { content: formatDaysTotal(ledger.totalDays.skilledNight), styles: { fontStyle: 'bold', halign: 'center' } },
    { content: formatDaysTotal(ledger.totalDays.helperDay), styles: { fontStyle: 'bold', halign: 'center' } },
    { content: formatDaysTotal(ledger.totalDays.helperNight), styles: { fontStyle: 'bold', halign: 'center' } },
    {
      content: formatINR(ledger.totalDays.advance),
      rowSpan: 3,
      styles: { fontStyle: 'bold', halign: 'center', valign: 'middle', fontSize: 9.5 },
    },
  ]);

  body.push([
    { content: 'Rate', styles: { fontStyle: 'bold', halign: 'center' } },
    { content: String(ledger.rates.skilledDay), styles: { fontStyle: 'bold', halign: 'center' } },
    { content: String(ledger.rates.skilledNight), styles: { fontStyle: 'bold', halign: 'center' } },
    { content: String(ledger.rates.helperDay), styles: { fontStyle: 'bold', halign: 'center' } },
    { content: String(ledger.rates.helperNight), styles: { fontStyle: 'bold', halign: 'center' } },
  ]);

  body.push([
    { content: 'Total Amount', styles: { fontStyle: 'bold', halign: 'center' } },
    { content: formatINR(ledger.totalAmounts.skilledDay), styles: { fontStyle: 'bold', halign: 'center' } },
    { content: formatINR(ledger.totalAmounts.skilledNight), styles: { fontStyle: 'bold', halign: 'center' } },
    { content: formatINR(ledger.totalAmounts.helperDay), styles: { fontStyle: 'bold', halign: 'center' } },
    { content: formatINR(ledger.totalAmounts.helperNight), styles: { fontStyle: 'bold', halign: 'center' } },
  ]);

  // Balance reconciliation block
  const balanceRows: [string, number][] = [
    ['OPENING BALANCE', ledger.openingBalance],
    [`${ledger.monthLabel} Bill`, ledger.monthBill],
    ['ADVANCE', ledger.totalAdvance],
    ['TOTAL BILL', ledger.totalBill],
    ['CLOSING BALANCE', ledger.closingBalance],
  ];

  for (const [label, amount] of balanceRows) {
    body.push([
      { content: label, colSpan: 5, styles: { fontStyle: 'bold', halign: 'center', fontSize: 8.5 } },
      { content: formatINR(amount), styles: { fontStyle: 'bold', halign: 'center', fontSize: 8.5 } },
    ]);
  }

  // Signature Row (compact height so entire 31-day sheet fits cleanly on 1 A4 page)
  body.push([
    { content: 'Eng. Sign.', colSpan: 2, styles: { halign: 'center', valign: 'top', minCellHeight: 16, fontSize: 8.5 } },
    { content: 'Co-ordinator sign.', colSpan: 2, styles: { halign: 'center', valign: 'top', minCellHeight: 16, fontSize: 8.5 } },
    { content: 'Director Sign.', colSpan: 2, styles: { halign: 'center', valign: 'top', minCellHeight: 16, fontSize: 8.5 } },
  ]);

  // Remark Row
  body.push([
    {
      content: `Remark:- ${remark || ''}`,
      colSpan: 6,
      styles: { halign: 'left', valign: 'top', minCellHeight: 12, fontSize: 8.5 },
    },
  ]);

  autoTable(doc, {
    head,
    body,
    startY: 10,
    margin: { left: 18, right: 18, top: 8, bottom: 8 },
    theme: 'grid',
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
      cellPadding: { top: 0.85, right: 1.8, bottom: 0.85, left: 1.8 },
      halign: 'center',
      valign: 'middle',
      fillColor: [255, 255, 255],
    },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.35,
      cellPadding: { top: 1.1, right: 1.8, bottom: 1.1, left: 1.8 },
    },
    columnStyles: {
      0: { cellWidth: 34 },
      1: { cellWidth: 24 },
      2: { cellWidth: 24 },
      3: { cellWidth: 24 },
      4: { cellWidth: 24 },
      5: { cellWidth: 44 },
    },
  });

  return doc;
}

export function downloadLedgerPdf(ledger: ContractorLedgerData, remark: string): void {
  const doc = buildLedgerPdfDoc(ledger, remark);
  const safeSite = ledger.siteName.replace(/[^a-zA-Z0-9]+/g, '_');
  const safeContractor = ledger.contractorName.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`${safeSite}_${ledger.monthLabel}_${safeContractor}.pdf`);
}
