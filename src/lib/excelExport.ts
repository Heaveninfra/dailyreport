import * as XLSX from 'xlsx';
import { ContractorLedgerData, ContractorRate, LabourEntry } from './types';
import { calculateEntryWage, ContractorBalanceSummary } from './ledger';
import { formatDisplayDate } from './constants';

export function exportDailyEntriesToExcel(
  entries: LabourEntry[],
  ratesMap: Record<string, ContractorRate>,
  includeRates: boolean,
  filename = 'Daily_Labour_Report.xlsx'
): void {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));

  const rows = sorted.map((e) => {
    const base: Record<string, string | number> = {
      Date: formatDisplayDate(e.date),
      Site: e.siteName,
      'Labour name': e.contractorName,
      Duty: e.duty,
      Skill: e.skilledCount,
      UnSkill: e.helperCount,
      Block: e.block,
      Floor: e.floor,
      Work: e.workType,
      'In Account': e.debitTo || 'HI',
      Tiffin: e.tiffinCount || '',
      Payment: e.paymentAmount || 0,
      Remark: e.remark || '',
    };
    if (includeRates) {
      base['Labour Cost (Rs)'] = calculateEntryWage(e, ratesMap);
    }
    base['Submitted By'] = e.createdByName || e.createdByEmail;
    base['Edited'] = e.editedByAdmin ? 'Yes (Admin)' : 'No';
    return base;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const colWidths = [
    { wch: 12 },
    { wch: 18 },
    { wch: 18 },
    { wch: 8 },
    { wch: 7 },
    { wch: 8 },
    { wch: 8 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
    { wch: 8 },
    { wch: 12 },
    { wch: 24 },
  ];
  if (includeRates) colWidths.push({ wch: 16 });
  colWidths.push({ wch: 18 }, { wch: 12 });
  ws['!cols'] = colWidths;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Daily Labour');
  XLSX.writeFile(wb, filename);
}

export function exportLedgerToExcel(ledger: ContractorLedgerData, remark: string): void {
  const aoa: (string | number)[][] = [
    [`${ledger.siteName} : ${ledger.monthLabel}`, '', '', '', '', ''],
    [ledger.contractorName, '', '', '', '', ''],
    ['DATE', 'SKILLED', '', 'HELPER', '', 'ADVANCE'],
    ['', 'DAY', 'NIGHT', 'DAY', 'NIGHT', ''],
  ];

  for (const r of ledger.rows) {
    aoa.push([
      r.displayDate,
      r.skilledDay || '',
      r.skilledNight || '',
      r.helperDay || '',
      r.helperNight || '',
      r.advance || '',
    ]);
  }

  aoa.push([
    'Total Days',
    Number(ledger.totalDays.skilledDay.toFixed(2)),
    Number(ledger.totalDays.skilledNight.toFixed(2)),
    Number(ledger.totalDays.helperDay.toFixed(2)),
    Number(ledger.totalDays.helperNight.toFixed(2)),
    ledger.totalDays.advance,
  ]);
  aoa.push([
    'Rate',
    ledger.rates.skilledDay,
    ledger.rates.skilledNight,
    ledger.rates.helperDay,
    ledger.rates.helperNight,
    '',
  ]);
  aoa.push([
    'Total Amount',
    ledger.totalAmounts.skilledDay,
    ledger.totalAmounts.skilledNight,
    ledger.totalAmounts.helperDay,
    ledger.totalAmounts.helperNight,
    '',
  ]);
  aoa.push(['OPENING BALANCE', '', '', '', '', ledger.openingBalance]);
  aoa.push([`${ledger.monthLabel} Bill`, '', '', '', '', ledger.monthBill]);
  aoa.push(['ADVANCE', '', '', '', '', ledger.totalAdvance]);
  aoa.push(['TOTAL BILL', '', '', '', '', ledger.totalBill]);
  aoa.push(['CLOSING BALANCE', '', '', '', '', ledger.closingBalance]);
  aoa.push([]);
  aoa.push(['Eng. Sign.', '', 'Co-ordinator sign.', '', 'Director Sign.', '']);
  aoa.push([]);
  aoa.push([`Remark:- ${remark || ''}`, '', '', '', '', '']);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
    { s: { r: 2, c: 0 }, e: { r: 3, c: 0 } },
    { s: { r: 2, c: 1 }, e: { r: 2, c: 2 } },
    { s: { r: 2, c: 3 }, e: { r: 2, c: 4 } },
    { s: { r: 2, c: 5 }, e: { r: 3, c: 5 } },
  ];
  ws['!cols'] = [{ wch: 15 }, { wch: 11 }, { wch: 11 }, { wch: 11 }, { wch: 11 }, { wch: 15 }];

  const wb = XLSX.utils.book_new();
  const safeSheet = ledger.monthLabel.replace(/[^a-zA-Z0-9 -]/g, '').slice(0, 28) || 'Ledger';
  XLSX.utils.book_append_sheet(wb, ws, safeSheet);

  const safeSite = ledger.siteName.replace(/[^a-zA-Z0-9]+/g, '_');
  const safeContractor = ledger.contractorName.replace(/[^a-zA-Z0-9]+/g, '_');
  XLSX.writeFile(wb, `${safeSite}_${ledger.monthLabel}_${safeContractor}.xlsx`);
}

export function exportContractorBalancesToExcel(
  balances: ContractorBalanceSummary[],
  siteLabel: string
): void {
  const rows = balances.map((b) => ({
    Contractor: b.contractorName,
    Trade: b.trade,
    'Skilled Days': Number(b.skilledDays.toFixed(2)),
    'Helper Days': Number(b.helperDays.toFixed(2)),
    'Opening Balance (Rs)': b.openingBalance,
    'Total Work Bill (Rs)': b.totalBill,
    'Total Paid / Advance (Rs)': b.totalPaid,
    'Debit Charged (Rs)': b.debitCharged,
    'Closing / Pending Balance (Rs)': b.pendingBalance,
    'Last Entry Date': b.lastEntryDate ? formatDisplayDate(b.lastEntryDate) : '',
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Balances');
  XLSX.writeFile(wb, `Contractor_Balances_${siteLabel.replace(/[^a-zA-Z0-9]+/g, '_')}.xlsx`);
}
