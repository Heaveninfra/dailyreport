import { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Building2, CheckCircle2, Lock, LogOut } from 'lucide-react';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDays, formatDisplayDate, formatINR, makeSafeId } from '../lib/constants';
import { Contractor, LabourEntry, Site } from '../lib/types';
import { EntryForm, EntryFormValues } from './EntryForm';
import { PWAInstallButton } from './PWAInstallButton';

interface EngineerMobileViewProps {
  user: User;
  assignedSites: Site[];
  contractors: Contractor[];
  entries: LabourEntry[];
  loading: boolean;
  onLogout: () => Promise<void>;
}

export function EngineerMobileView({
  user,
  assignedSites,
  contractors,
  entries,
  loading,
  onLogout,
}: EngineerMobileViewProps) {
  const [selectedSiteId, setSelectedSiteId] = useState<string>(assignedSites[0]?.id || '');
  const [toast, setToast] = useState<string | null>(null);

  const activeSiteId = assignedSites.some((s) => s.id === selectedSiteId)
    ? selectedSiteId
    : assignedSites[0]?.id || '';
  const activeSite = assignedSites.find((s) => s.id === activeSiteId);

  const siteEntries = entries
    .filter((e) => e.siteId === activeSiteId)
    .sort((a, b) => b.date.localeCompare(a.date));

  const handleSubmitEntry = async (values: EntryFormValues) => {
    const site = assignedSites.find((s) => s.id === values.siteId);
    const contractor = contractors.find((c) => c.id === values.contractorId);
    if (!site || !contractor) {
      throw new Error('Selected site or contractor is no longer available.');
    }

    const entryId = makeSafeId('eng');
    const path = `sites/${site.id}/entries/${entryId}`;

    try {
      await setDoc(doc(db, 'sites', site.id, 'entries', entryId), {
        siteId: site.id,
        siteName: site.name,
        date: values.date,
        monthKey: values.date.slice(0, 7),
        contractorId: contractor.id,
        contractorName: contractor.name,
        duty: values.duty,
        skilledCount: values.skilledCount,
        helperCount: values.helperCount,
        block: values.block,
        floor: values.floor,
        workType: values.workType,
        debitTo: values.debitTo || 'HI',
        tiffinCount: values.tiffinCount,
        paymentAmount: values.paymentAmount,
        remark: values.remark,
        entryLocked: true,
        editedByAdmin: false,
        createdBy: user.uid,
        createdByEmail: (user.email || '').toLowerCase(),
        createdByName: (user.displayName || user.email || 'Site Engineer').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setToast(`Saved ${contractor.name} (${values.duty}) report for ${site.name}. Entry is locked.`);
      window.setTimeout(() => setToast(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9]">
      {/* Compact Sticky Mobile Header (well under 15% viewport height) */}
      <header className="sticky top-0 z-20 bg-[#0F172A] text-white px-4 h-14 flex items-center justify-between gap-4">
        <div className="font-bold text-base tracking-tight whitespace-nowrap shrink-0">
          SiteLedger
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs text-slate-300 truncate hidden sm:inline mr-1">
            {user.displayName || user.email}
          </span>
          <PWAInstallButton variant="compact" />
          <button
            onClick={() => void onLogout()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 hover:text-white px-2.5 py-1.5 rounded-md bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 sm:p-6 space-y-6">
        {toast && (
          <div className="flex items-center gap-2.5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{toast}</span>
          </div>
        )}

        {/* Assigned Site Selector */}
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            Loading your assigned sites...
          </div>
        ) : !activeSite ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <Building2 className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <h2 className="text-base font-bold text-slate-900 mb-1">No site assigned yet</h2>
            <p className="text-sm text-slate-600">
              Ask the billing admin to assign <span className="font-mono text-slate-900">{user.email}</span> to a construction site.
            </p>
          </div>
        ) : (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-slate-500">Assigned Site</div>
                  <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                    {activeSite.name}
                  </h1>
                </div>
                {assignedSites.length > 1 && (
                  <select
                    value={activeSiteId}
                    onChange={(e) => setSelectedSiteId(e.target.value)}
                    className="h-10 px-3 bg-slate-50 border border-slate-300 rounded-lg text-sm font-medium text-slate-900"
                  >
                    {assignedSites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Entry Form Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
              <h2 className="text-base font-bold text-slate-900 mb-4">Submit Daily Labour Entry</h2>
              <EntryForm
                sites={assignedSites}
                contractors={contractors}
                lockedSiteId={activeSite.id}
                compactMobile
                onSubmit={handleSubmitEntry}
              />
            </div>

            {/* Locked Submitted Entries (Read-Only) */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Recent Submissions — {activeSite.name}
                </h3>
                <span className="text-xs text-slate-500 tabular-nums">
                  {siteEntries.length} locked
                </span>
              </div>

              {siteEntries.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No entries submitted for {activeSite.name} yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {siteEntries.map((e) => (
                    <div key={e.id} className="px-4 sm:px-5 py-3.5">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="font-semibold text-sm text-slate-900">
                          {e.contractorName}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 whitespace-nowrap">
                          <Lock className="w-3 h-3 text-slate-400" />
                          <span>{formatDisplayDate(e.date)}</span>
                        </div>
                      </div>
                      <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>{e.duty}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Skill {formatDays(e.skilledCount) || '0'} / Helper {formatDays(e.helperCount) || '0'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Blk {e.block}, {e.floor}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{e.workType}</span>
                        {e.debitTo && e.debitTo !== 'HI' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-amber-800">
                              In Account: {e.debitTo}
                            </span>
                          </>
                        )}
                        {e.tiffinCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Tiffin {e.tiffinCount}</span>
                          </>
                        )}
                        {e.paymentAmount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold text-emerald-700">
                              Adv ₹{formatINR(e.paymentAmount)}
                            </span>
                          </>
                        )}
                      </div>
                      {e.remark && (
                        <p className="text-xs text-slate-500 mt-1">Remark: {e.remark}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
