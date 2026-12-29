import { endOfMonth, eachDayOfInterval, format, parseISO } from 'date-fns';
import { ContractorLedgerData, ContractorRate, LabourEntry, LedgerDayRow, OpeningBalance } from './types';
import { formatDisplayDate, formatMonthLabel } from './constants';

export function getRateForContractor(
  contractorId: string,
  ratesMap: Record<string, ContractorRate>
): { skilledDay: number; skilledNight: number; helperDay: number; helperNight: number } {
  const r = ratesMap[contractorId];
  return {
    skilledDay: r ? Number(r.skilledDayRate) || 0 : 0,
    skilledNight: r ? Number(r.skilledNightRate) || 0 : 0,
    helperDay: r ? Number(r.helperDayRate) || 0 : 0,
    helperNight: r ? Number(r.helperNightRate) || 0 : 0,
  };
}

export function calculateEntryWage(
  entry: LabourEntry,
  ratesMap: Record<string, ContractorRate>
): number {
  const r = getRateForContractor(entry.contractorId, ratesMap);
  const skilledRate = entry.duty === 'Night' ? r.skilledNight : r.skilledDay;
  const helperRate = entry.duty === 'Night' ? r.helperNight : r.helperDay;
  return (Number(entry.skilledCount) || 0) * skilledRate + (Number(entry.helperCount) || 0) * helperRate;
}

export function buildContractorLedger(params: {
  siteId: string; // 'all' or specific siteId
  siteName: string;
  contractorId: string;
  contractorName: string;
  monthKey: string; // YYYY-MM
  entries: LabourEntry[];
  ratesMap: Record<string, ContractorRate>;
  openingBalances: OpeningBalance[];
}): ContractorLedgerData {
  const { siteId, siteName, contractorId, contractorName, monthKey, entries, ratesMap, openingBalances } = params;

  const rates = getRateForContractor(contractorId, ratesMap);

  // Filter entries for this contractor and site scope
  const relevantEntries = entries.filter(
    (e) => e.contractorId === contractorId && (siteId === 'all' || e.siteId === siteId)
  );

  // Calculate opening balance:
  // Sum base opening balances that are effective on or before this monthKey,
  // plus net (wages - advances) from all months strictly BEFORE monthKey (and >= asOfMonth if set).
  const relevantOpeningRecords = openingBalances.filter(
    (ob) => ob.contractorId === contractorId && (siteId === 'all' || ob.siteId === siteId)
  );

  let openingBalance = 0;

  if (siteId !== 'all') {
    const ob = relevantOpeningRecords[0];
    if (ob && ob.asOfMonth <= monthKey) {
      openingBalance += Number(ob.amount) || 0;
    }
    for (const e of relevantEntries) {
      if (e.monthKey < monthKey && (!ob || e.monthKey >= ob.asOfMonth)) {
        openingBalance += calculateEntryWage(e, ratesMap) - (Number(e.paymentAmount) || 0);
      }
    }
  } else {
    // All sites: apply each site's own opening balance and carryover separately
    const obBySite: Record<string, OpeningBalance> = {};
    for (const ob of relevantOpeningRecords) {
      obBySite[ob.siteId] = ob;
      if (ob.asOfMonth <= monthKey) {
        openingBalance += Number(ob.amount) || 0;
      }
    }
    for (const e of relevantEntries) {
      const ob = obBySite[e.siteId];
      if (e.monthKey < monthKey && (!ob || e.monthKey >= ob.asOfMonth)) {
        openingBalance += calculateEntryWage(e, ratesMap) - (Number(e.paymentAmount) || 0);
      }
    }
  }

  // Generate every calendar day in the month (matching the attached PDF 01..31 layout)
  const monthStart = parseISO(`${monthKey}-01`);
  const monthEnd = endOfMonth(monthStart);
  const allDays = eachDayOfInterval({ start: monthStart, end: monthEnd });

  const monthEntries = relevantEntries.filter((e) => e.monthKey === monthKey);
  const byDate: Record<string, LabourEntry[]> = {};
  for (const e of monthEntries) {
    if (!byDate[e.date]) byDate[e.date] = [];
    byDate[e.date].push(e);
  }

  let sumSkilledDay = 0;
  let sumSkilledNight = 0;
  let sumHelperDay = 0;
  let sumHelperNight = 0;
  let sumAdvance = 0;

  const rows: LedgerDayRow[] = allDays.map((dayObj) => {
    const isoDate = format(dayObj, 'yyyy-MM-dd');
    const dayItems = byDate[isoDate] || [];

    let skilledDay = 0;
    let skilledNight = 0;
    let helperDay = 0;
    let helperNight = 0;
    let advance = 0;
    const remarks: string[] = [];

    for (const item of dayItems) {
      if (item.duty === 'Night') {
        skilledNight += Number(item.skilledCount) || 0;
        helperNight += Number(item.helperCount) || 0;
      } else {
        skilledDay += Number(item.skilledCount) || 0;
        helperDay += Number(item.helperCount) || 0;
      }
      advance += Number(item.paymentAmount) || 0;
      if (item.remark && item.remark.trim()) {
        remarks.push(item.remark.trim());
      }
    }

    sumSkilledDay += skilledDay;
    sumSkilledNight += skilledNight;
    sumHelperDay += helperDay;
    sumHelperNight += helperNight;
    sumAdvance += advance;

    return {
      isoDate,
      displayDate: formatDisplayDate(isoDate),
      skilledDay,
      skilledNight,
      helperDay,
      helperNight,
      advance,
      remarks,
    };
  });

  const totalAmounts = {
    skilledDay: sumSkilledDay * rates.skilledDay,
    skilledNight: sumSkilledNight * rates.skilledNight,
    helperDay: sumHelperDay * rates.helperDay,
    helperNight: sumHelperNight * rates.helperNight,
  };

  const monthBill =
    totalAmounts.skilledDay +
    totalAmounts.skilledNight +
    totalAmounts.helperDay +
    totalAmounts.helperNight;

  const closingBalance = openingBalance + monthBill - sumAdvance;

  return {
    siteName,
    contractorName,
    monthKey,
    monthLabel: formatMonthLabel(monthKey),
    rows,
    totalDays: {
      skilledDay: sumSkilledDay,
      skilledNight: sumSkilledNight,
      helperDay: sumHelperDay,
      helperNight: sumHelperNight,
      advance: sumAdvance,
    },
    rates,
    totalAmounts,
    openingBalance,
    monthBill,
    totalAdvance: sumAdvance,
    totalBill: closingBalance,
    closingBalance,
  };
}

export interface ContractorBalanceSummary {
  contractorId: string;
  contractorName: string;
  trade: string;
  skilledDays: number;
  helperDays: number;
  openingBalance: number;
  totalBill: number;
  totalPaid: number;
  pendingBalance: number;
  debitCharged: number; // labour supplied by other agencies debited to this contractor
  lastEntryDate: string;
}

export function computeContractorBalances(params: {
  contractors: { id: string; name: string; trade: string }[];
  entries: LabourEntry[];
  ratesMap: Record<string, ContractorRate>;
  openingBalances: OpeningBalance[];
  siteId: string; // 'all' or specific site
}): ContractorBalanceSummary[] {
  const { contractors, entries, ratesMap, openingBalances, siteId } = params;

  const scopedEntries = entries.filter((e) => siteId === 'all' || e.siteId === siteId);

  return contractors.map((c) => {
    const cEntries = scopedEntries.filter((e) => e.contractorId === c.id);
    const cOpenings = openingBalances.filter(
      (ob) => ob.contractorId === c.id && (siteId === 'all' || ob.siteId === siteId)
    );

    const obBySite: Record<string, OpeningBalance> = {};
    let openingTotal = 0;
    for (const ob of cOpenings) {
      obBySite[ob.siteId] = ob;
      openingTotal += Number(ob.amount) || 0;
    }

    let skilledDays = 0;
    let helperDays = 0;
    let totalBill = 0;
    let totalPaid = 0;
    let lastEntryDate = '';

    for (const e of cEntries) {
      const ob = obBySite[e.siteId];
      if (!ob || e.monthKey >= ob.asOfMonth) {
        skilledDays += Number(e.skilledCount) || 0;
        helperDays += Number(e.helperCount) || 0;
        totalBill += calculateEntryWage(e, ratesMap);
        totalPaid += Number(e.paymentAmount) || 0;
      }
      if (!lastEntryDate || e.date > lastEntryDate) {
        lastEntryDate = e.date;
      }
    }

    // Sum cost of work done by any labour entry debited specifically to this contractor name
    const targetName = c.name.trim().toLowerCase();
    let debitCharged = 0;
    for (const e of scopedEntries) {
      const debit = (e.debitTo || 'HI').trim().toLowerCase();
      if (debit === targetName) {
        debitCharged += calculateEntryWage(e, ratesMap);
      }
    }

    return {
      contractorId: c.id,
      contractorName: c.name,
      trade: c.trade,
      skilledDays,
      helperDays,
      openingBalance: openingTotal,
      totalBill,
      totalPaid,
      pendingBalance: openingTotal + totalBill - totalPaid,
      debitCharged,
      lastEntryDate,
    };
  });
}
