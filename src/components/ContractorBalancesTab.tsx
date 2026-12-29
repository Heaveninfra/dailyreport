import { useMemo, useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { Contractor, ContractorRate, LabourEntry, OpeningBalance, Site } from '../lib/types';
import { computeContractorBalances, calculateEntryWage } from '../lib/ledger';
import { formatDisplayDate, formatRupees } from '../lib/constants';
import { exportContractorBalancesToExcel } from '../lib/excelExport';

interface ContractorBalancesTabProps {
  sites: Site[];
  contractors: Contractor[];
  entries: LabourEntry[];
  ratesMap: Record<string, ContractorRate>;
  openingBalances: OpeningBalance[];
  onOpenLedger: (siteId: string, contractorId: string, monthKey?: string) => void;
}

export function ContractorBalancesTab({
  sites,
  contractors,
  entries,
  ratesMap,
  openingBalances,
  onOpenLedger,
}: ContractorBalancesTabProps) {
  const [siteFilter, setSiteFilter] = useState('all');

  const summaries = useMemo(
    () =>
      computeContractorBalances({
        contractors,
        entries,
        ratesMap,
        openingBalances,
        siteId: siteFilter,
      }).sort((a, b) => b.pendingBalance - a.pendingBalance),
    [contractors, entries, ratesMap, openingBalances, siteFilter]
  );

  const totals = useMemo(() => {
    return summaries.reduce(
      (acc, s) => ({
        opening: acc.opening + s.openingBalance,
        bill: acc.bill + s.totalBill,
        paid: acc.paid + s.totalPaid,
        pending: acc.pending + s.pendingBalance,
      }),
      { opening: 0, bill: 0, paid: 0, pending: 0 }
    );
  }, [summaries]);

  const debitBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of entries) {
      if (siteFilter !== 'all' && e.siteId !== siteFilter) continue;
      const target = (e.debitTo || 'HI').trim();
      if (target === 'HI') continue;
      map[target] = (map[target] || 0) + calculateEntryWage(e, ratesMap);
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [entries, ratesMap, siteFilter]);

  const siteLabel =
    siteFilter === 'all' ? 'All_Sites' : sites.find((s) => s.id === siteFilter)?.name || 'Site';

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <label className="text-xs font-medium text-slate-600 whitespace-nowrap">Site Scope:</label>
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-amber-700"
          >
            <option value="all">All Sites Combined</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={() => exportContractorBalancesToExcel(summaries, siteLabel)}
          disabled={summaries.length === 0}
          className="inline-flex items-center gap-2 h-9 px-4 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-emerald-700" />
          Export Balances Excel
        </button>
      </div>

      {/* Totals KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1.5">Total Opening Balance</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatRupees(totals.opening)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1.5">Total Work Billed</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatRupees(totals.bill)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1.5">Total Paid / Advance</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {formatRupees(totals.paid)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1.5">Total Pending Payable</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-red-700">
            {formatRupees(totals.pending)}
          </div>
        </div>
      </div>

      {/* Balance Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Contractor Payable & Paid Summary</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4 whitespace-nowrap">Contractor</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Trade</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Skilled Days</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Helper Days</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Opening (₹)</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Work Bill (₹)</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Paid / Adv (₹)</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Debit Charged (₹)</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Pending (₹)</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Last Entry</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Ledger</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {summaries.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-sm text-slate-500">
                    No contractors defined yet.
                  </td>
                </tr>
              ) : (
                summaries.map((s) => (
                  <tr key={s.contractorId} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {s.contractorName}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{s.trade}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                      {s.skilledDays.toFixed(1)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                      {s.helperDays.toFixed(1)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatRupees(s.openingBalance)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatRupees(s.totalBill)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                      {formatRupees(s.totalPaid)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-800 whitespace-nowrap">
                      {s.debitCharged > 0 ? formatRupees(s.debitCharged) : '—'}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        s.pendingBalance > 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatRupees(s.pendingBalance)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                      {s.lastEntryDate ? formatDisplayDate(s.lastEntryDate) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() =>
                          onOpenLedger(
                            siteFilter,
                            s.contractorId,
                            s.lastEntryDate ? s.lastEntryDate.slice(0, 7) : undefined
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-md transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Open Ledger
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cross-Agency & Client Debit Summary */}
      {debitBreakdown.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">
            In Account Debits (Non-HI)
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Total labour cost executed for Client or other agencies (for example, another contractor’s scope of work).
          </p>
          <div className="divide-y divide-slate-100">
            {debitBreakdown.map(([account, amount]) => (
              <div key={account} className="py-2.5 flex items-center justify-between text-sm">
                <span className={account === 'Client' ? 'font-semibold text-blue-800' : 'font-semibold text-amber-800'}>
                  {account}
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatRupees(amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
