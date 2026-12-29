import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Database,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { Contractor, ContractorRate, LabourEntry, Site } from '../lib/types';
import { calculateEntryWage } from '../lib/ledger';
import { formatDays, formatDisplayDate, formatINR, formatRupees } from '../lib/constants';
import { exportDailyEntriesToExcel } from '../lib/excelExport';

interface OverviewReportsTabProps {
  sites: Site[];
  contractors: Contractor[];
  entries: LabourEntry[];
  ratesMap: Record<string, ContractorRate>;
  loading: boolean;
  onAddEntry: () => void;
  onEditEntry: (entry: LabourEntry) => void;
  onDeleteEntry: (entry: LabourEntry) => void;
  onSeedSample?: () => void;
  seeding?: boolean;
  alreadySeeded?: boolean;
}

export function OverviewReportsTab({
  sites,
  contractors,
  entries,
  ratesMap,
  loading,
  onAddEntry,
  onEditEntry,
  onDeleteEntry,
  onSeedSample,
  seeding = false,
  alreadySeeded = false,
}: OverviewReportsTabProps) {
  const [siteFilter, setSiteFilter] = useState('all');
  const [contractorFilter, setContractorFilter] = useState('all');
  const [workFilter, setWorkFilter] = useState('all');
  const [floorFilter, setFloorFilter] = useState('all');
  const [blockFilter, setBlockFilter] = useState('all');
  const [dutyFilter, setDutyFilter] = useState('all');
  const [debitFilter, setDebitFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Dynamic filter dropdown values extracted from live data
  const workOptions = useMemo(
    () => Array.from(new Set(entries.map((e) => e.workType).filter(Boolean))).sort(),
    [entries]
  );
  const floorOptions = useMemo(
    () => Array.from(new Set(entries.map((e) => e.floor).filter(Boolean))).sort(),
    [entries]
  );
  const blockOptions = useMemo(
    () => Array.from(new Set(entries.map((e) => e.block).filter(Boolean))).sort(),
    [entries]
  );
  const debitOptions = useMemo(() => {
    const set = new Set<string>(['HI', 'Client']);
    for (const e of entries) {
      if (e.debitTo && e.debitTo.trim()) set.add(e.debitTo.trim());
    }
    return Array.from(set).sort();
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries
      .filter((e) => {
        if (siteFilter !== 'all' && e.siteId !== siteFilter) return false;
        if (contractorFilter !== 'all' && e.contractorId !== contractorFilter) return false;
        if (workFilter !== 'all' && e.workType !== workFilter) return false;
        if (floorFilter !== 'all' && e.floor !== floorFilter) return false;
        if (blockFilter !== 'all' && e.block !== blockFilter) return false;
        if (dutyFilter !== 'all' && e.duty !== dutyFilter) return false;
        const entryDebit = (e.debitTo || 'HI').trim();
        if (debitFilter !== 'all' && entryDebit !== debitFilter) return false;
        if (dateFrom && e.date < dateFrom) return false;
        if (dateTo && e.date > dateTo) return false;
        if (q) {
          const hay = `${e.siteName} ${e.contractorName} ${e.workType} ${e.floor} ${e.block} ${entryDebit} ${e.remark} ${e.createdByName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmp = b.date.localeCompare(a.date);
        if (cmp !== 0) return cmp;
        return a.siteName.localeCompare(b.siteName);
      });
  }, [entries, siteFilter, contractorFilter, workFilter, floorFilter, blockFilter, dutyFilter, debitFilter, dateFrom, dateTo, searchQuery]);

  const totals = useMemo(() => {
    let skilled = 0;
    let helper = 0;
    let tiffin = 0;
    let labourCost = 0;
    let payments = 0;

    for (const e of filteredEntries) {
      skilled += Number(e.skilledCount) || 0;
      helper += Number(e.helperCount) || 0;
      tiffin += Number(e.tiffinCount) || 0;
      labourCost += calculateEntryWage(e, ratesMap);
      payments += Number(e.paymentAmount) || 0;
    }

    return { skilled, helper, tiffin, labourCost, payments, net: labourCost - payments };
  }, [filteredEntries, ratesMap]);

  const workCostData = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of filteredEntries) {
      const key = e.workType || 'Other';
      if (key === 'Advance / Payment Only') continue;
      map[key] = (map[key] || 0) + calculateEntryWage(e, ratesMap);
    }
    return Object.entries(map)
      .map(([name, cost]) => ({ name, cost }))
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 7);
  }, [filteredEntries, ratesMap]);

  const floorCostData = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of filteredEntries) {
      const key = e.floor || 'General';
      if (e.skilledCount === 0 && e.helperCount === 0) continue;
      map[key] = (map[key] || 0) + calculateEntryWage(e, ratesMap);
    }
    return Object.entries(map)
      .map(([name, cost]) => ({ name, cost }))
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 7);
  }, [filteredEntries, ratesMap]);

  const hasActiveFilter =
    siteFilter !== 'all' ||
    contractorFilter !== 'all' ||
    workFilter !== 'all' ||
    floorFilter !== 'all' ||
    blockFilter !== 'all' ||
    dutyFilter !== 'all' ||
    debitFilter !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    Boolean(searchQuery);

  const resetFilters = () => {
    setSiteFilter('all');
    setContractorFilter('all');
    setWorkFilter('all');
    setFloorFilter('all');
    setBlockFilter('all');
    setDutyFilter('all');
    setDebitFilter('all');
    setDateFrom('');
    setDateTo('');
    setSearchQuery('');
  };

  if (!loading && sites.length === 0 && entries.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-2xl mx-auto mt-8">
        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-4">
          <Database className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">Welcome to SiteLedger</h2>
        <p className="text-sm text-slate-600 leading-relaxed mb-8">
          No sites or labour reports are recorded yet. Load the sample dataset from your attached BN Square ledger PDF and daily Excel sheet to explore filters, costing, and printable ledgers immediately — or create your own sites from the Sites menu.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {onSeedSample && !alreadySeeded && (
            <button
              onClick={onSeedSample}
              disabled={seeding}
              className="inline-flex items-center gap-2 h-11 px-5 bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Loading Sample Data...' : 'Load Sample Site Data'}
            </button>
          )}
          <button
            onClick={onAddEntry}
            className="inline-flex items-center gap-2 h-11 px-5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add First Entry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Multi-Dimensional Smart Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search site, contractor, floor, remark..."
              className="w-full h-9 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-amber-700"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {hasActiveFilter && (
              <button
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Filters
              </button>
            )}
            <button
              onClick={() =>
                exportDailyEntriesToExcel(
                  filteredEntries,
                  ratesMap,
                  true,
                  `Daily_Labour_Report_${dateFrom || 'All'}.xlsx`
                )
              }
              disabled={filteredEntries.length === 0}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              Export Excel
            </button>
            <button
              onClick={onAddEntry}
              disabled={sites.length === 0 || contractors.length === 0}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#0F172A] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Entry
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            aria-label="Filter by Site"
            className="h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-amber-700"
          >
            <option value="all">All Sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={contractorFilter}
            onChange={(e) => setContractorFilter(e.target.value)}
            aria-label="Filter by Contractor"
            className="h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-amber-700"
          >
            <option value="all">All Contractors</option>
            {contractors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={workFilter}
            onChange={(e) => setWorkFilter(e.target.value)}
            aria-label="Filter by Work Type"
            className="h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-amber-700"
          >
            <option value="all">All Work</option>
            {workOptions.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>

          <select
            value={floorFilter}
            onChange={(e) => setFloorFilter(e.target.value)}
            aria-label="Filter by Floor"
            className="h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-amber-700"
          >
            <option value="all">All Floors</option>
            {floorOptions.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          <select
            value={blockFilter}
            onChange={(e) => setBlockFilter(e.target.value)}
            aria-label="Filter by Block"
            className="h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-amber-700"
          >
            <option value="all">All Blocks</option>
            {blockOptions.map((b) => (
              <option key={b} value={b}>
                Block {b}
              </option>
            ))}
          </select>

          <select
            value={dutyFilter}
            onChange={(e) => setDutyFilter(e.target.value)}
            aria-label="Filter by Duty Shift"
            className="h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-amber-700"
          >
            <option value="all">Day & Night</option>
            <option value="Day">Day Only</option>
            <option value="Night">Night Only</option>
          </select>

          <select
            value={debitFilter}
            onChange={(e) => setDebitFilter(e.target.value)}
            aria-label="Filter by In Account"
            className="h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-amber-700"
          >
            <option value="all">All Accounts</option>
            {debitOptions.map((d) => (
              <option key={d} value={d}>
                Account: {d}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From Date"
            className="h-9 px-2 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:border-amber-700"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To Date"
            className="h-9 px-2 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:border-amber-700"
          />
        </div>
      </div>

      {/* Filtered KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1.5">Filtered Labour Cost</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatRupees(totals.labourCost)}
          </div>
          <div className="text-xs text-slate-500 mt-1.5 tabular-nums">
            {filteredEntries.length} {filteredEntries.length === 1 ? 'entry' : 'entries'} matched
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1.5">Man-Days Logged</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {(totals.skilled + totals.helper).toFixed(1)}
          </div>
          <div className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
            {totals.skilled.toFixed(1)} skilled · {totals.helper.toFixed(1)} helper
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1.5">Payments / Advances</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {formatRupees(totals.payments)}
          </div>
          <div className="text-xs text-slate-500 mt-1.5 tabular-nums">
            {totals.tiffin > 0 ? `${totals.tiffin} tiffins recorded` : 'Cash / bank advances'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1.5">Net Period Balance</div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums ${
              totals.net > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {formatRupees(totals.net)}
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            {totals.net > 0 ? 'Payable for selection' : 'Settled / advance surplus'}
          </div>
        </div>
      </div>

      {/* Work & Floor Cost Breakdown Charts */}
      {(workCostData.length > 0 || floorCostData.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Cost by Work Type (₹)</h3>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={workCostData} layout="vertical" margin={{ left: 10, right: 20, top: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tickFormatter={(v) => `₹${formatINR(v)}`} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis type="category" dataKey="name" width={88} tick={{ fontSize: 11, fill: '#334155' }} />
                  <Tooltip
                    formatter={(val: unknown) => [formatRupees(Number(val) || 0), 'Cost']}
                    contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                  />
                  <Bar dataKey="cost" fill="#B45309" radius={[0, 4, 4, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Cost by Floor (₹)</h3>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={floorCostData} layout="vertical" margin={{ left: 10, right: 20, top: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tickFormatter={(v) => `₹${formatINR(v)}`} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis type="category" dataKey="name" width={88} tick={{ fontSize: 11, fill: '#334155' }} />
                  <Tooltip
                    formatter={(val: unknown) => [formatRupees(Number(val) || 0), 'Cost']}
                    contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                  />
                  <Bar dataKey="cost" fill="#0F172A" radius={[0, 4, 4, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* High-Density Daily Labour Report Table (Excel Columns) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Daily Labour Entries</h3>
          <span className="text-xs text-slate-500 tabular-nums">
            Showing {filteredEntries.length} rows
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3 whitespace-nowrap">Date</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Site</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Contractor</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Duty</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Skill</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Helper</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Block</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Floor</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Work</th>
                <th className="py-2.5 px-3 whitespace-nowrap">In Account</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Tiffin</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Payment</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Cost (₹)</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Remark</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={15} className="py-3.5 px-3">
                      <div className="h-4 bg-slate-100 rounded w-full" />
                    </td>
                  </tr>
                ))
              ) : filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={15} className="py-12 px-4 text-center text-sm text-slate-500">
                    No entries match the current filters.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => {
                  const cost = calculateEntryWage(entry, ratesMap);
                  return (
                    <tr key={`${entry.siteId}_${entry.id}`} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {formatDisplayDate(entry.date)}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                        {entry.siteName}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                        {entry.contractorName}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {entry.duty}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                        {formatDays(entry.skilledCount) || '0'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                        {formatDays(entry.helperCount) || '0'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {entry.block}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {entry.floor}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                        {entry.workType}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-xs">
                        {(() => {
                          const d = (entry.debitTo || 'HI').trim();
                          if (d === 'HI') return <span className="text-slate-500">HI</span>;
                          if (d === 'Client') return <span className="font-semibold text-blue-800">Client</span>;
                          return <span className="font-semibold text-amber-800">{d}</span>;
                        })()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                        {entry.tiffinCount > 0 ? entry.tiffinCount : ''}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                        {entry.paymentAmount > 0 ? formatINR(entry.paymentAmount) : '0'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatINR(cost)}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 max-w-[180px] truncate" title={entry.remark}>
                        {entry.remark}
                        {entry.editedByAdmin && (
                          <span className="ml-1 text-[11px] text-amber-700">· edited</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => onEditEntry(entry)}
                            title="Edit entry (Admin only)"
                            className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onDeleteEntry(entry)}
                            title="Delete entry"
                            className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
