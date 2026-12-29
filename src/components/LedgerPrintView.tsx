import { useMemo, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Printer } from 'lucide-react';
import { Contractor, ContractorRate, LabourEntry, OpeningBalance, Site } from '../lib/types';
import { buildContractorLedger } from '../lib/ledger';
import { currentMonthKey, formatDays, formatDaysTotal, formatINR } from '../lib/constants';
import { exportLedgerToExcel } from '../lib/excelExport';
import { downloadLedgerPdf } from '../lib/pdfExport';

interface LedgerPrintViewProps {
  sites: Site[];
  contractors: Contractor[];
  entries: LabourEntry[];
  ratesMap: Record<string, ContractorRate>;
  openingBalances: OpeningBalance[];
  initialSiteId?: string;
  initialContractorId?: string;
  initialMonthKey?: string;
}

export function LedgerPrintView({
  sites,
  contractors,
  entries,
  ratesMap,
  openingBalances,
  initialSiteId,
  initialContractorId,
  initialMonthKey,
}: LedgerPrintViewProps) {
  const [siteId, setSiteId] = useState<string>(
    initialSiteId || sites[0]?.id || 'all'
  );
  const [contractorId, setContractorId] = useState<string>(
    initialContractorId || contractors[0]?.id || ''
  );
  const [monthKey, setMonthKey] = useState<string>(
    initialMonthKey || (() => {
      // Default smartly to latest entry month for selected pair
      const match = entries
        .filter((e) => (!initialContractorId || e.contractorId === initialContractorId))
        .sort((a, b) => b.monthKey.localeCompare(a.monthKey))[0];
      return match?.monthKey || currentMonthKey();
    })()
  );
  const [remark, setRemark] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const selectedSite = sites.find((s) => s.id === siteId);
  const selectedContractor = contractors.find((c) => c.id === contractorId);

  const ledger = useMemo(() => {
    if (!selectedContractor) return null;
    return buildContractorLedger({
      siteId,
      siteName: siteId === 'all' ? 'All Sites' : selectedSite?.name || 'Site',
      contractorId: selectedContractor.id,
      contractorName: selectedContractor.name,
      monthKey,
      entries,
      ratesMap,
      openingBalances,
    });
  }, [siteId, selectedSite, selectedContractor, monthKey, entries, ratesMap, openingBalances]);

  const showStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 4000);
  };

  const handleDownloadPdf = () => {
    if (!ledger) return;
    downloadLedgerPdf(ledger, remark);
    showStatus(`Downloaded PDF: ${ledger.siteName}_${ledger.monthLabel}_${ledger.contractorName}.pdf`);
  };

  const handlePrint = () => {
    if (!ledger) return;
    let inIframe = false;
    try {
      inIframe = window.self !== window.top;
    } catch {
      inIframe = true;
    }

    if (inIframe) {
      downloadLedgerPdf(ledger, remark);
      showStatus(
        'Print dialog is blocked in the preview window — PDF downloaded so you can open & print it, or open SiteLedger from your Desktop link to print directly.'
      );
      return;
    }

    try {
      window.print();
    } catch {
      downloadLedgerPdf(ledger, remark);
      showStatus('Direct printing unavailable — downloaded A4 PDF instead.');
    }
  };

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="no-print flex items-center gap-2.5 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Controls Bar (hidden when printing) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid sm:grid-cols-3 gap-4 flex-1">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Site</label>
            <select
              value={siteId}
              onChange={(e) => setSiteId(e.target.value)}
              className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-amber-700"
            >
              <option value="all">All Sites Combined</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Contractor</label>
            <select
              value={contractorId}
              onChange={(e) => setContractorId(e.target.value)}
              className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-amber-700"
            >
              <option value="">Select contractor</option>
              {contractors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Month</label>
            <input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 font-mono tabular-nums focus:outline-none focus:border-amber-700"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={() => ledger && exportLedgerToExcel(ledger, remark)}
            disabled={!ledger}
            className="inline-flex items-center gap-2 h-10 px-3.5 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            Export Excel
          </button>
          <button
            onClick={handlePrint}
            disabled={!ledger}
            className="inline-flex items-center gap-2 h-10 px-3.5 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
          <button
            onClick={handleDownloadPdf}
            disabled={!ledger}
            className="inline-flex items-center gap-2 h-10 px-4 bg-[#0F172A] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Save PDF
          </button>
        </div>
      </div>

      {/* Editable print remark */}
      {ledger && (
        <div className="no-print bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <label className="text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
            Ledger Remark (printed at bottom):
          </label>
          <input
            type="text"
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            maxLength={250}
            placeholder="Optional note to print on the contractor ledger sheet..."
            className="flex-1 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-amber-700"
          />
        </div>
      )}

      {/* Exact A4 Printable Contractor Ledger Sheet */}
      {!ledger ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-sm text-slate-600">Select a contractor to generate their monthly ledger sheet.</p>
        </div>
      ) : (
        <div className="ledger-print-sheet bg-white border border-slate-300 rounded-xl p-6 sm:p-8 max-w-[780px] mx-auto shadow-none overflow-x-auto">
          <table className="ledger-table text-[12px] text-black">
            <thead>
              <tr>
                <th colSpan={6} className="text-center font-bold text-[14px] py-1.5 bg-white">
                  {ledger.siteName} : {ledger.monthLabel}
                </th>
              </tr>
              <tr>
                <th colSpan={6} className="text-center font-bold text-[13px] py-1 bg-white">
                  {ledger.contractorName}
                </th>
              </tr>
              <tr>
                <th rowSpan={2} className="text-center font-bold w-[112px] bg-white">
                  DATE
                </th>
                <th colSpan={2} className="text-center font-bold bg-white">
                  SKILLED
                </th>
                <th colSpan={2} className="text-center font-bold bg-white">
                  HELPER
                </th>
                <th rowSpan={2} className="text-center font-bold w-[112px] bg-white">
                  ADVANCE
                </th>
              </tr>
              <tr>
                <th className="text-center font-bold w-[78px] bg-white">DAY</th>
                <th className="text-center font-bold w-[78px] bg-white">NIGHT</th>
                <th className="text-center font-bold w-[78px] bg-white">DAY</th>
                <th className="text-center font-bold w-[78px] bg-white">NIGHT</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {ledger.rows.map((r) => (
                <tr key={r.isoDate}>
                  <td className="text-center whitespace-nowrap">{r.displayDate}</td>
                  <td className="text-center">{r.skilledDay > 0 ? formatDays(r.skilledDay) : ''}</td>
                  <td className="text-center">{r.skilledNight > 0 ? formatDays(r.skilledNight) : ''}</td>
                  <td className="text-center">{r.helperDay > 0 ? formatDays(r.helperDay) : ''}</td>
                  <td className="text-center">{r.helperNight > 0 ? formatDays(r.helperNight) : ''}</td>
                  <td className="text-center">
                    {r.advance > 0 ? (r.advance) : ''}
                  </td>
                </tr>
              ))}

              {/* Summary Footer Rows */}
              <tr className="font-bold">
                <td className="text-center font-sans">Total Days</td>
                <td className="text-center">{formatDaysTotal(ledger.totalDays.skilledDay)}</td>
                <td className="text-center">{formatDaysTotal(ledger.totalDays.skilledNight)}</td>
                <td className="text-center">{formatDaysTotal(ledger.totalDays.helperDay)}</td>
                <td className="text-center">{formatDaysTotal(ledger.totalDays.helperNight)}</td>
                <td rowSpan={3} className="text-center align-middle text-[13px] font-bold">
                  {formatINR(ledger.totalDays.advance)}
                </td>
              </tr>
              <tr className="font-bold">
                <td className="text-center font-sans">Rate</td>
                <td className="text-center">{ledger.rates.skilledDay}</td>
                <td className="text-center">{ledger.rates.skilledNight}</td>
                <td className="text-center">{ledger.rates.helperDay}</td>
                <td className="text-center">{ledger.rates.helperNight}</td>
              </tr>
              <tr className="font-bold">
                <td className="text-center font-sans">Total Amount</td>
                <td className="text-center">{formatINR(ledger.totalAmounts.skilledDay)}</td>
                <td className="text-center">{formatINR(ledger.totalAmounts.skilledNight)}</td>
                <td className="text-center">{formatINR(ledger.totalAmounts.helperDay)}</td>
                <td className="text-center">{formatINR(ledger.totalAmounts.helperNight)}</td>
              </tr>

              {/* Balance Reconciliation Block */}
              <tr className="font-bold">
                <td colSpan={5} className="text-center font-sans">
                  OPENING BALANCE
                </td>
                <td className="text-center">{formatINR(ledger.openingBalance)}</td>
              </tr>
              <tr className="font-bold">
                <td colSpan={5} className="text-center font-sans">
                  {ledger.monthLabel} Bill
                </td>
                <td className="text-center">{formatINR(ledger.monthBill)}</td>
              </tr>
              <tr className="font-bold">
                <td colSpan={5} className="text-center font-sans">
                  ADVANCE
                </td>
                <td className="text-center">{formatINR(ledger.totalAdvance)}</td>
              </tr>
              <tr className="font-bold">
                <td colSpan={5} className="text-center font-sans">
                  TOTAL BILL
                </td>
                <td className="text-center">{formatINR(ledger.totalBill)}</td>
              </tr>
              <tr className="font-bold">
                <td colSpan={5} className="text-center font-sans">
                  CLOSING BALANCE
                </td>
                <td className="text-center">{formatINR(ledger.closingBalance)}</td>
              </tr>

              {/* Signature Row */}
              <tr className="font-sans">
                <td colSpan={2} className="ledger-sign-cell text-center align-top h-[64px] font-medium text-[11px]">
                  Eng. Sign.
                </td>
                <td colSpan={2} className="ledger-sign-cell text-center align-top h-[64px] font-medium text-[11px]">
                  Co-ordinator sign.
                </td>
                <td colSpan={2} className="ledger-sign-cell text-center align-top h-[64px] font-medium text-[11px]">
                  Director Sign.
                </td>
              </tr>

              {/* Remark Box */}
              <tr className="font-sans">
                <td colSpan={6} className="ledger-remark-cell align-top min-h-[38px] h-[40px] text-[11px]">
                  <span className="font-medium">Remark:-</span>{' '}
                  <span>{remark}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
