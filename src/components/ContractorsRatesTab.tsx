import { FormEvent, useState } from 'react';
import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { Check, Pencil, Plus, X } from 'lucide-react';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  TRADE_OPTIONS,
  currentMonthKey,
  formatMonthLabel,
  formatRupees,
  makeSafeId,
} from '../lib/constants';
import { Contractor, ContractorRate, OpeningBalance, Site } from '../lib/types';

interface ContractorsRatesTabProps {
  user: User;
  sites: Site[];
  contractors: Contractor[];
  ratesMap: Record<string, ContractorRate>;
  openingBalances: OpeningBalance[];
  onNotify: (msg: string) => void;
}

export function ContractorsRatesTab({
  user,
  sites,
  contractors,
  ratesMap,
  openingBalances,
  onNotify,
}: ContractorsRatesTabProps) {
  const [name, setName] = useState('');
  const [trade, setTrade] = useState('General Labour');
  const [phone, setPhone] = useState('');
  const [sdRate, setSdRate] = useState('450');
  const [snRate, setSnRate] = useState('450');
  const [hdRate, setHdRate] = useState('420');
  const [hnRate, setHnRate] = useState('420');
  const [saving, setSaving] = useState(false);

  // Inline edit state for contractor rates
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    trade: '',
    phone: '',
    sd: '',
    sn: '',
    hd: '',
    hn: '',
    status: 'active' as 'active' | 'inactive',
  });

  // Opening balance form state
  const [obSiteId, setObSiteId] = useState(sites[0]?.id || '');
  const [obContractorId, setObContractorId] = useState(contractors[0]?.id || '');
  const [obAmount, setObAmount] = useState('0');
  const [obMonth, setObMonth] = useState(currentMonthKey());
  const [obNote, setObNote] = useState('');
  const [savingOb, setSavingOb] = useState(false);

  const handleAddContractor = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    const id = makeSafeId('ctr');
    setSaving(true);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'contractors', id), {
        name: trimmed.slice(0, 100),
        trade: trade.slice(0, 60),
        status: 'active',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'contractorRates', id), {
        contractorId: id,
        contractorName: trimmed.slice(0, 100),
        phone: phone.trim().slice(0, 30),
        skilledDayRate: Math.max(0, Math.min(50000, Number(sdRate) || 0)),
        skilledNightRate: Math.max(0, Math.min(50000, Number(snRate) || 0)),
        helperDayRate: Math.max(0, Math.min(50000, Number(hdRate) || 0)),
        helperNightRate: Math.max(0, Math.min(50000, Number(hnRate) || 0)),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      setName('');
      setPhone('');
      onNotify(`Contractor "${trimmed}" and labour rates saved.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `contractors/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (c: Contractor) => {
    const r = ratesMap[c.id];
    setEditingId(c.id);
    setEditForm({
      name: c.name,
      trade: c.trade,
      phone: r?.phone || '',
      sd: String(r?.skilledDayRate ?? 0),
      sn: String(r?.skilledNightRate ?? 0),
      hd: String(r?.helperDayRate ?? 0),
      hn: String(r?.helperNightRate ?? 0),
      status: c.status,
    });
  };

  const saveEdit = async (cId: string) => {
    const trimmed = editForm.name.trim();
    if (!trimmed) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'contractors', cId), {
        name: trimmed.slice(0, 100),
        trade: editForm.trade.slice(0, 60),
        status: editForm.status,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'contractorRates', cId), {
        contractorId: cId,
        contractorName: trimmed.slice(0, 100),
        phone: editForm.phone.trim().slice(0, 30),
        skilledDayRate: Math.max(0, Math.min(50000, Number(editForm.sd) || 0)),
        skilledNightRate: Math.max(0, Math.min(50000, Number(editForm.sn) || 0)),
        helperDayRate: Math.max(0, Math.min(50000, Number(editForm.hd) || 0)),
        helperNightRate: Math.max(0, Math.min(50000, Number(editForm.hn) || 0)),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setEditingId(null);
      onNotify(`Updated rates for "${trimmed}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `contractors/${cId}`);
    }
  };

  const handleSaveOpeningBalance = async (e: FormEvent) => {
    e.preventDefault();
    const sId = obSiteId || sites[0]?.id;
    const cId = obContractorId || contractors[0]?.id;
    if (!sId || !cId || !/^\d{4}-\d{2}$/.test(obMonth)) return;

    const balanceId = `${sId}_${cId}`;
    setSavingOb(true);
    try {
      await setDoc(doc(db, 'openingBalances', balanceId), {
        siteId: sId,
        contractorId: cId,
        amount: Math.max(-10000000, Math.min(100000000, Number(obAmount) || 0)),
        asOfMonth: obMonth,
        note: obNote.trim().slice(0, 200),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      setObNote('');
      onNotify('Opening balance saved for ledger calculations.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `openingBalances/${balanceId}`);
    } finally {
      setSavingOb(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add New Contractor & Rates (Admin Only) */}
      <form
        onSubmit={(e) => void handleAddContractor(e)}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Add Contractor & Define Labour Rates (Admin Only)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Site engineers can only choose from these names. Labour rates and phone numbers stay strictly hidden from engineers.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={100}
            placeholder="Contractor Name"
            className="h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
          />
          <select
            value={trade}
            onChange={(e) => setTrade(e.target.value)}
            className="h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
          >
            {TRADE_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            maxLength={30}
            placeholder="Phone (optional, admin-only)"
            className="h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 bg-[#0F172A] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Adding...' : 'Add Contractor'}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Skilled Day (₹)</label>
            <input
              type="number"
              min="0"
              max="50000"
              value={sdRate}
              onChange={(e) => setSdRate(e.target.value)}
              className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:bg-white focus:outline-none focus:border-amber-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Skilled Night (₹)</label>
            <input
              type="number"
              min="0"
              max="50000"
              value={snRate}
              onChange={(e) => setSnRate(e.target.value)}
              className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:bg-white focus:outline-none focus:border-amber-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Helper Day (₹)</label>
            <input
              type="number"
              min="0"
              max="50000"
              value={hdRate}
              onChange={(e) => setHdRate(e.target.value)}
              className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:bg-white focus:outline-none focus:border-amber-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Helper Night (₹)</label>
            <input
              type="number"
              min="0"
              max="50000"
              value={hnRate}
              onChange={(e) => setHnRate(e.target.value)}
              className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums focus:bg-white focus:outline-none focus:border-amber-700"
            />
          </div>
        </div>
      </form>

      {/* Contractors & Rates Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Contractor Rate Card ({contractors.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Contractor Name</th>
                <th className="py-2.5 px-3">Trade</th>
                <th className="py-2.5 px-3">Phone</th>
                <th className="py-2.5 px-3 text-right">Skilled Day</th>
                <th className="py-2.5 px-3 text-right">Skilled Night</th>
                <th className="py-2.5 px-3 text-right">Helper Day</th>
                <th className="py-2.5 px-3 text-right">Helper Night</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {contractors.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-sm text-slate-500">
                    No contractors defined yet.
                  </td>
                </tr>
              ) : (
                contractors.map((c) => {
                  const r = ratesMap[c.id];
                  const isEditing = editingId === c.id;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        {isEditing ? (
                          <input
                            value={editForm.name}
                            onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                            className="h-8 px-2 border border-slate-300 rounded text-xs w-36"
                          />
                        ) : (
                          c.name
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {isEditing ? (
                          <select
                            value={editForm.trade}
                            onChange={(e) => setEditForm((p) => ({ ...p, trade: e.target.value }))}
                            className="h-8 px-2 border border-slate-300 rounded text-xs"
                          >
                            {TRADE_OPTIONS.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        ) : (
                          c.trade
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-600">
                        {isEditing ? (
                          <input
                            value={editForm.phone}
                            onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))}
                            className="h-8 px-2 border border-slate-300 rounded text-xs w-28"
                          />
                        ) : (
                          r?.phone || '—'
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editForm.sd}
                            onChange={(e) => setEditForm((p) => ({ ...p, sd: e.target.value }))}
                            className="h-8 px-1.5 border border-slate-300 rounded text-xs w-16 text-right"
                          />
                        ) : (
                          formatRupees(r?.skilledDayRate || 0)
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editForm.sn}
                            onChange={(e) => setEditForm((p) => ({ ...p, sn: e.target.value }))}
                            className="h-8 px-1.5 border border-slate-300 rounded text-xs w-16 text-right"
                          />
                        ) : (
                          formatRupees(r?.skilledNightRate || 0)
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editForm.hd}
                            onChange={(e) => setEditForm((p) => ({ ...p, hd: e.target.value }))}
                            className="h-8 px-1.5 border border-slate-300 rounded text-xs w-16 text-right"
                          />
                        ) : (
                          formatRupees(r?.helperDayRate || 0)
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editForm.hn}
                            onChange={(e) => setEditForm((p) => ({ ...p, hn: e.target.value }))}
                            className="h-8 px-1.5 border border-slate-300 rounded text-xs w-16 text-right"
                          />
                        ) : (
                          formatRupees(r?.helperNightRate || 0)
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        {isEditing ? (
                          <select
                            value={editForm.status}
                            onChange={(e) =>
                              setEditForm((p) => ({
                                ...p,
                                status: e.target.value as 'active' | 'inactive',
                              }))
                            }
                            className="h-8 px-2 border border-slate-300 rounded text-xs"
                          >
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                          </select>
                        ) : (
                          <span className={c.status === 'active' ? 'text-emerald-700' : 'text-slate-400'}>
                            {c.status === 'active' ? 'Active' : 'Inactive'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => void saveEdit(c.id)}
                              className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => startEdit(c)}
                            className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Opening Balance Manager */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Contractor Opening Balances (Ledger Carryover)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Set the starting balance carried over from previous Excel ledgers (for example, ₹36,015 for BN Square / Bharat Depart as of May-26).
          </p>
        </div>

        <form
          onSubmit={(e) => void handleSaveOpeningBalance(e)}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
        >
          <select
            value={obSiteId || sites[0]?.id || ''}
            onChange={(e) => setObSiteId(e.target.value)}
            className="h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs"
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={obContractorId || contractors[0]?.id || ''}
            onChange={(e) => setObContractorId(e.target.value)}
            className="h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs"
          >
            {contractors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <input
            type="month"
            value={obMonth}
            onChange={(e) => setObMonth(e.target.value)}
            className="h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
          />

          <input
            type="number"
            value={obAmount}
            onChange={(e) => setObAmount(e.target.value)}
            placeholder="Opening ₹"
            className="h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-mono tabular-nums"
          />

          <input
            type="text"
            value={obNote}
            onChange={(e) => setObNote(e.target.value)}
            maxLength={200}
            placeholder="Note (optional)"
            className="h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs"
          />

          <button
            type="submit"
            disabled={savingOb || sites.length === 0 || contractors.length === 0}
            className="h-9 px-3 bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            {savingOb ? 'Saving...' : 'Save Balance'}
          </button>
        </form>

        {openingBalances.length > 0 && (
          <div className="pt-2 border-t border-slate-100 divide-y divide-slate-100 text-xs">
            {openingBalances.map((ob) => {
              const sName = sites.find((s) => s.id === ob.siteId)?.name || ob.siteId;
              const cName = contractors.find((c) => c.id === ob.contractorId)?.name || ob.contractorId;
              return (
                <div key={ob.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-slate-800">
                    <span className="font-semibold">{sName}</span>
                    <span className="mx-1.5 text-slate-400">·</span>
                    <span>{cName}</span>
                    <span className="mx-1.5 text-slate-400">·</span>
                    <span className="text-slate-500">as of {formatMonthLabel(ob.asOfMonth)}</span>
                    {ob.note && <span className="ml-2 text-slate-400">({ob.note})</span>}
                  </div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatRupees(ob.amount)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
