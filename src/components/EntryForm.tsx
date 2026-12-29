import { FormEvent, useMemo, useState } from 'react';
import { Lock, Save, X } from 'lucide-react';
import {
  DEFAULT_BLOCK_OPTIONS,
  DEFAULT_FLOOR_OPTIONS,
  DEFAULT_WORK_TYPES,
  todayIsoDate,
} from '../lib/constants';
import { Contractor, DutyType, LabourEntry, Site } from '../lib/types';

export interface EntryFormValues {
  siteId: string;
  date: string;
  contractorId: string;
  duty: DutyType;
  skilledCount: number;
  helperCount: number;
  block: string;
  floor: string;
  workType: string;
  debitTo: string;
  tiffinCount: number;
  paymentAmount: number;
  remark: string;
}

interface EntryFormProps {
  sites: Site[];
  contractors: Contractor[];
  initialEntry?: LabourEntry | null;
  lockedSiteId?: string;
  submitLabel?: string;
  isAdminMode?: boolean;
  onSubmit: (values: EntryFormValues) => Promise<void>;
  onCancel?: () => void;
  compactMobile?: boolean;
}

export function EntryForm({
  sites,
  contractors,
  initialEntry,
  lockedSiteId,
  submitLabel,
  isAdminMode = false,
  onSubmit,
  onCancel,
  compactMobile = false,
}: EntryFormProps) {
  const defaultSiteId = initialEntry?.siteId || lockedSiteId || sites[0]?.id || '';
  const activeContractors = useMemo(
    () => contractors.filter((c) => c.status === 'active' || c.id === initialEntry?.contractorId),
    [contractors, initialEntry]
  );

  const [siteId, setSiteId] = useState(defaultSiteId);
  const [date, setDate] = useState(initialEntry?.date || todayIsoDate());
  const [contractorId, setContractorId] = useState(
    initialEntry?.contractorId || activeContractors[0]?.id || ''
  );
  const [duty, setDuty] = useState<DutyType>(initialEntry?.duty || 'Day');
  const [skilledInput, setSkilledInput] = useState(
    initialEntry ? String(initialEntry.skilledCount) : '0'
  );
  const [helperInput, setHelperInput] = useState(
    initialEntry ? String(initialEntry.helperCount) : '0'
  );
  const [block, setBlock] = useState(initialEntry?.block || 'A');
  const [customBlock, setCustomBlock] = useState('');
  const [floor, setFloor] = useState(initialEntry?.floor || 'Ground Floor');
  const [customFloor, setCustomFloor] = useState('');
  const [workType, setWorkType] = useState(initialEntry?.workType || 'Cleaning');
  const [customWork, setCustomWork] = useState('');
  const [debitTo, setDebitTo] = useState(initialEntry?.debitTo || 'HI');
  const [customDebitTo, setCustomDebitTo] = useState('');
  const [tiffinInput, setTiffinInput] = useState(
    initialEntry ? String(initialEntry.tiffinCount) : '0'
  );
  const [paymentInput, setPaymentInput] = useState(
    initialEntry ? String(initialEntry.paymentAmount) : '0'
  );
  const [remark, setRemark] = useState(initialEntry?.remark || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSite = sites.find((s) => s.id === siteId);
  const blockOptions = selectedSite?.blocks?.length ? selectedSite.blocks : DEFAULT_BLOCK_OPTIONS;

  const isCustomBlock = !blockOptions.includes(block) && block !== '__custom__';
  const isCustomFloor = !DEFAULT_FLOOR_OPTIONS.includes(floor) && floor !== '__custom__';
  const isCustomWork = !DEFAULT_WORK_TYPES.includes(workType) && workType !== '__custom__';
  const presetDebitOptions = useMemo(() => {
    const names = Array.from(new Set(contractors.map((c) => c.name).filter(Boolean))).sort();
    return ['HI', 'Client', ...names];
  }, [contractors]);
  const isCustomDebit = !presetDebitOptions.includes(debitTo) && debitTo !== '__custom__';

  const adjustCount = (current: string, setter: (v: string) => void, delta: number) => {
    const num = Math.max(0, Math.min(500, (parseFloat(current) || 0) + delta));
    const rounded = Math.round(num * 100) / 100;
    setter(String(rounded));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const finalSiteId = lockedSiteId || siteId;
    if (!finalSiteId) {
      setError('Please select a construction site.');
      return;
    }
    if (!contractorId) {
      setError('Please select a contractor.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Please select a valid date.');
      return;
    }

    const skilledCount = Math.max(0, Math.min(500, parseFloat(skilledInput) || 0));
    const helperCount = Math.max(0, Math.min(500, parseFloat(helperInput) || 0));
    const tiffinCount = Math.max(0, Math.min(500, parseFloat(tiffinInput) || 0));
    const paymentAmount = Math.max(0, Math.min(10000000, parseFloat(paymentInput) || 0));

    if (skilledCount === 0 && helperCount === 0 && paymentAmount === 0 && tiffinCount === 0) {
      setError('Enter at least one labour count, tiffin, or payment amount.');
      return;
    }

    const finalBlock = (block === '__custom__' ? customBlock : block).trim().slice(0, 40) || 'Common';
    const finalFloor = (floor === '__custom__' ? customFloor : floor).trim().slice(0, 40) || 'All / General';
    const finalWork = (workType === '__custom__' ? customWork : workType).trim().slice(0, 60) || 'Other';
    const finalDebitTo = (debitTo === '__custom__' ? customDebitTo : debitTo).trim().slice(0, 100) || 'HI';

    setSubmitting(true);
    try {
      await onSubmit({
        siteId: finalSiteId,
        date,
        contractorId,
        duty,
        skilledCount,
        helperCount,
        block: finalBlock,
        floor: finalFloor,
        workType: finalWork,
        debitTo: finalDebitTo,
        tiffinCount,
        paymentAmount,
        remark: remark.trim().slice(0, 300),
      });

      if (!initialEntry) {
        // Reset numeric values cleanly for rapid next entry on site
        setSkilledInput('0');
        setHelperInput('0');
        setTiffinInput('0');
        setPaymentInput('0');
        setDebitTo('HI');
        setCustomDebitTo('');
        setRemark('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save entry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      {!isAdminMode && (
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <p className="leading-relaxed">
            Double-check counts before saving. Once submitted, reports are locked and can only be edited by the billing admin.
          </p>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className={`grid gap-4 ${compactMobile ? 'grid-cols-1 sm:grid-cols-2' : 'sm:grid-cols-2'}`}>
        {!lockedSiteId && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Site</label>
            <select
              value={siteId}
              disabled={Boolean(initialEntry)}
              onChange={(e) => setSiteId(e.target.value)}
              className="w-full h-11 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 disabled:bg-slate-100 focus:outline-none focus:border-amber-700"
            >
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            className="w-full h-11 px-3 bg-white border border-slate-300 rounded-lg text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-amber-700"
          />
        </div>

        <div className={lockedSiteId ? '' : 'sm:col-span-2'}>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Contractor (Labour Name)
          </label>
          <select
            value={contractorId}
            onChange={(e) => setContractorId(e.target.value)}
            required
            className="w-full h-11 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-amber-700"
          >
            {activeContractors.length === 0 ? (
              <option value="">No contractors added by admin yet</option>
            ) : (
              activeContractors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.trade ? `(${c.trade})` : ''}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* Day / Night Duty Segmented Control */}
      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1.5">Duty Shift</label>
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
          {(['Day', 'Night'] as DutyType[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setDuty(option)}
              className={`h-10 rounded-md text-sm font-semibold transition-colors cursor-pointer ${
                duty === option
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {option} Shift
            </button>
          ))}
        </div>
      </div>

      {/* Skilled & Helper Counts with thumb-friendly half-day buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-slate-800">Skilled Labour</label>
            <button
              type="button"
              onClick={() => adjustCount(skilledInput, setSkilledInput, 0.5)}
              className="text-xs font-medium text-amber-800 hover:text-amber-900 px-2 py-0.5 rounded bg-amber-100 cursor-pointer"
            >
              +0.5
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => adjustCount(skilledInput, setSkilledInput, -1)}
              className="w-11 h-11 shrink-0 rounded-lg bg-white border border-slate-300 text-lg font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              −
            </button>
            <input
              type="number"
              step="0.5"
              min="0"
              max="500"
              inputMode="decimal"
              value={skilledInput}
              onChange={(e) => setSkilledInput(e.target.value)}
              className="flex-1 min-w-0 h-11 text-center bg-white border border-slate-300 rounded-lg text-base font-mono font-semibold tabular-nums text-slate-900 focus:outline-none focus:border-amber-700"
            />
            <button
              type="button"
              onClick={() => adjustCount(skilledInput, setSkilledInput, 1)}
              className="w-11 h-11 shrink-0 rounded-lg bg-[#0F172A] text-lg font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-slate-800">Helper (Unskilled)</label>
            <button
              type="button"
              onClick={() => adjustCount(helperInput, setHelperInput, 0.5)}
              className="text-xs font-medium text-amber-800 hover:text-amber-900 px-2 py-0.5 rounded bg-amber-100 cursor-pointer"
            >
              +0.5
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => adjustCount(helperInput, setHelperInput, -1)}
              className="w-11 h-11 shrink-0 rounded-lg bg-white border border-slate-300 text-lg font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              −
            </button>
            <input
              type="number"
              step="0.5"
              min="0"
              max="500"
              inputMode="decimal"
              value={helperInput}
              onChange={(e) => setHelperInput(e.target.value)}
              className="flex-1 min-w-0 h-11 text-center bg-white border border-slate-300 rounded-lg text-base font-mono font-semibold tabular-nums text-slate-900 focus:outline-none focus:border-amber-700"
            />
            <button
              type="button"
              onClick={() => adjustCount(helperInput, setHelperInput, 1)}
              className="w-11 h-11 shrink-0 rounded-lg bg-[#0F172A] text-lg font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* Block / Floor / Work */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Block</label>
          <select
            value={isCustomBlock ? '__custom__' : block}
            onChange={(e) => setBlock(e.target.value)}
            className="w-full h-11 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-amber-700"
          >
            {blockOptions.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
            <option value="__custom__">Custom Block...</option>
          </select>
          {(block === '__custom__' || isCustomBlock) && (
            <input
              type="text"
              value={isCustomBlock ? block : customBlock}
              onChange={(e) => {
                setBlock('__custom__');
                setCustomBlock(e.target.value);
              }}
              placeholder="Enter block"
              maxLength={40}
              className="mt-2 w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
            />
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Floor</label>
          <select
            value={isCustomFloor ? '__custom__' : floor}
            onChange={(e) => setFloor(e.target.value)}
            className="w-full h-11 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-amber-700"
          >
            {DEFAULT_FLOOR_OPTIONS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
            <option value="__custom__">Custom Floor...</option>
          </select>
          {(floor === '__custom__' || isCustomFloor) && (
            <input
              type="text"
              value={isCustomFloor ? floor : customFloor}
              onChange={(e) => {
                setFloor('__custom__');
                setCustomFloor(e.target.value);
              }}
              placeholder="e.g. 14th, Podium"
              maxLength={40}
              className="mt-2 w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
            />
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Work Type</label>
          <select
            value={isCustomWork ? '__custom__' : workType}
            onChange={(e) => setWorkType(e.target.value)}
            className="w-full h-11 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-amber-700"
          >
            {DEFAULT_WORK_TYPES.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
            <option value="__custom__">Custom Work...</option>
          </select>
          {(workType === '__custom__' || isCustomWork) && (
            <input
              type="text"
              value={isCustomWork ? workType : customWork}
              onChange={(e) => {
                setWorkType('__custom__');
                setCustomWork(e.target.value);
              }}
              placeholder="Specify work"
              maxLength={60}
              className="mt-2 w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
            />
          )}
        </div>
      </div>

      {/* In Account (Company HI, Client, or Another Agency) */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <label className="block text-xs font-semibold text-slate-800">
              In Account
            </label>
            <p className="text-[11px] text-slate-500">
              Keep <strong>HI</strong> for company work, or pick <strong>Client</strong> / another agency (e.g. Ramjan Steel, Semsing) to debit.
            </p>
          </div>
          <select
            value={isCustomDebit ? '__custom__' : debitTo}
            onChange={(e) => setDebitTo(e.target.value)}
            className="h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm font-medium text-slate-900 sm:w-56 focus:outline-none focus:border-amber-700"
          >
            <option value="HI">HI (Company)</option>
            <option value="Client">Client</option>
            <optgroup label="Agencies / Contractors">
              {presetDebitOptions
                .filter((opt) => opt !== 'HI' && opt !== 'Client')
                .map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
            </optgroup>
            <option value="__custom__">Other Account / Agency...</option>
          </select>
        </div>

        {(debitTo === '__custom__' || isCustomDebit) && (
          <input
            type="text"
            value={isCustomDebit ? debitTo : customDebitTo}
            onChange={(e) => {
              setDebitTo('__custom__');
              setCustomDebitTo(e.target.value);
            }}
            placeholder="e.g. Ramjan Steel, Semsing"
            maxLength={100}
            className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
          />
        )}
      </div>

      {/* Tiffin & Advance Payment */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Tiffin Count</label>
          <input
            type="number"
            min="0"
            max="500"
            inputMode="numeric"
            value={tiffinInput}
            onChange={(e) => setTiffinInput(e.target.value)}
            placeholder="0"
            className="w-full h-11 px-3 bg-white border border-slate-300 rounded-lg text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-amber-700"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Payment / Advance (₹)
          </label>
          <input
            type="number"
            min="0"
            max="10000000"
            inputMode="numeric"
            value={paymentInput}
            onChange={(e) => setPaymentInput(e.target.value)}
            placeholder="0"
            className="w-full h-11 px-3 bg-white border border-slate-300 rounded-lg text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-amber-700"
          />
        </div>
      </div>

      {/* Remark */}
      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1.5">Remark</label>
        <input
          type="text"
          value={remark}
          onChange={(e) => setRemark(e.target.value)}
          maxLength={300}
          placeholder="e.g. Bathroom chipping, slab cleaning, cash paid by Rajesh..."
          className="w-full h-11 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-amber-700"
        />
      </div>

      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 h-11 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting || activeContractors.length === 0}
          className={`inline-flex items-center justify-center gap-2 h-11 px-5 bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
            onCancel ? '' : 'w-full sm:w-auto min-w-[200px]'
          }`}
        >
          <Save className="w-4 h-4" />
          {submitting
            ? 'Saving...'
            : submitLabel || (initialEntry ? 'Update Entry' : 'Submit Locked Report')}
        </button>
      </div>
    </form>
  );
}
