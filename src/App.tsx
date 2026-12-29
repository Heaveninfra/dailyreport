import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Building2,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  FileText,
  HardHat,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { EngineerMobileView } from './components/EngineerMobileView';
import { OverviewReportsTab } from './components/OverviewReportsTab';
import { ContractorBalancesTab } from './components/ContractorBalancesTab';
import { LedgerPrintView } from './components/LedgerPrintView';
import { SitesManagerTab } from './components/SitesManagerTab';
import { ContractorsRatesTab } from './components/ContractorsRatesTab';
import { ManagersAccessTab } from './components/ManagersAccessTab';
import { EntryForm, EntryFormValues } from './components/EntryForm';
import { PWAInstallButton } from './components/PWAInstallButton';
import { db, handleFirestoreError, OperationType } from './lib/firebase';
import { seedSampleData } from './lib/seedData';
import { makeSafeId } from './lib/constants';
import {
  Contractor,
  ContractorRate,
  LabourEntry,
  ManagerInvite,
  OpeningBalance,
  Site,
  StaffAccount,
} from './lib/types';

type AdminTab = 'reports' | 'balances' | 'ledger' | 'sites' | 'contractors' | 'access';

const TAB_META: Record<AdminTab, { label: string; title: string }> = {
  reports: { label: 'Daily Reports', title: 'Daily Labour Reports & Cost Filters' },
  balances: { label: 'Balances', title: 'Contractor Payment Balances' },
  ledger: { label: 'Ledger Print', title: 'Monthly Contractor Ledger' },
  sites: { label: 'Sites', title: 'Sites & Engineer Assignment' },
  contractors: { label: 'Contractors', title: 'Contractors, Rates & Opening Balances' },
  access: { label: 'Managers', title: 'Authorized Managers & Access' },
};

function UnassignedView() {
  const { user, staffProfile, logout, refreshRole } = useAuth();
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);

  const isDisabledStaff = Boolean(staffProfile && !staffProfile.active);
  const displayIdentifier = staffProfile ? staffProfile.loginId : user?.email || '';

  const handleCopy = async () => {
    if (!displayIdentifier) return;
    try {
      await navigator.clipboard.writeText(displayIdentifier);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback not needed
    }
  };

  const handleCheck = async () => {
    setChecking(true);
    await refreshRole();
    setChecking(false);
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
        <div
          className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-4 ${
            isDisabledStaff ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'
          }`}
        >
          <HardHat className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 mb-2">
          {isDisabledStaff ? 'Account access revoked' : 'Account pending site assignment'}
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed mb-5">
          {isDisabledStaff
            ? 'Your login access has been turned off by the billing administrator. Please contact your office manager if you need access restored.'
            : 'Your account is signed in, but it hasn’t been assigned to a construction site or manager role yet. Share this ID or email with the billing admin to get access.'}
        </p>

        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg mb-6">
          <span className="text-sm font-mono text-slate-900 truncate">{displayIdentifier}</span>
          <button
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:text-amber-900 shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            onClick={() => void handleCheck()}
            disabled={checking}
            className="flex-1 inline-flex items-center justify-center gap-2 h-10 px-4 bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            Check Again
          </button>
          <button
            onClick={() => void logout()}
            className="flex-1 inline-flex items-center justify-center gap-2 h-10 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium rounded-lg cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}

function EngineerShell() {
  const { user, authReady, staffProfile, logout } = useAuth();
  const [sites, setSites] = useState<Site[]>([]);
  const [contractors, setContractors] = useState<Contractor[]>([]);
  const [entriesBySite, setEntriesBySite] = useState<Record<string, LabourEntry[]>>({});
  const [loadingSites, setLoadingSites] = useState(true);

  const userEmail = (user?.email || '').trim().toLowerCase();
  const staffSiteIdsKey = (staffProfile?.assignedSiteIds || []).join(',');

  useEffect(() => {
    if (!authReady || !user) return;

    // Staff ID & password engineer: fetch each assigned site directly by ID
    if (staffProfile) {
      const assignedIds = staffProfile.assignedSiteIds || [];
      if (assignedIds.length === 0) {
        setSites([]);
        setLoadingSites(false);
        return;
      }

      const siteMap: Record<string, Site> = {};
      const resolvedIds = new Set<string>();
      setLoadingSites(true);

      const unsubs = assignedIds.map((siteId) =>
        onSnapshot(
          doc(db, 'sites', siteId),
          (snap) => {
            resolvedIds.add(siteId);
            if (snap.exists()) {
              siteMap[snap.id] = { id: snap.id, ...(snap.data() as Omit<Site, 'id'>) };
            } else {
              delete siteMap[siteId];
            }
            const nextList = Object.values(siteMap).sort((a, b) => a.name.localeCompare(b.name));
            setSites(nextList);
            if (resolvedIds.size >= assignedIds.length) {
              setLoadingSites(false);
            }
          },
          () => {
            resolvedIds.add(siteId);
            delete siteMap[siteId];
            setSites(Object.values(siteMap).sort((a, b) => a.name.localeCompare(b.name)));
            if (resolvedIds.size >= assignedIds.length) {
              setLoadingSites(false);
            }
          }
        )
      );

      return () => {
        unsubs.forEach((u) => u());
      };
    }

    // Verified Google engineer: query by assignedEmails
    if (!userEmail) return;
    const q = query(
      collection(db, 'sites'),
      where('assignedEmails', 'array-contains', userEmail),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Site, 'id'>) }));
        setSites(list.sort((a, b) => a.name.localeCompare(b.name)));
        setLoadingSites(false);
      },
      (err) => {
        setLoadingSites(false);
        handleFirestoreError(err, OperationType.LIST, 'sites');
      }
    );
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user, userEmail, staffProfile?.uid, staffSiteIdsKey]);

  useEffect(() => {
    if (!authReady || !user) return;
    const q = query(collection(db, 'contractors'), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Contractor, 'id'>) }));
        setContractors(list.sort((a, b) => a.name.localeCompare(b.name)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'contractors')
    );
    return unsub;
  }, [authReady, user]);

  // Real-time listeners per assigned site subcollection
  const siteIdsKey = sites.map((s) => s.id).join(',');
  useEffect(() => {
    if (!authReady || !user || sites.length === 0) {
      setEntriesBySite({});
      return;
    }

    const unsubs = sites.map((site) => {
      const q = query(collection(db, 'sites', site.id, 'entries'), limit(300));
      return onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<LabourEntry, 'id'>),
          }));
          setEntriesBySite((prev) => ({ ...prev, [site.id]: rows }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `sites/${site.id}/entries`)
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user, siteIdsKey]);

  const allEntries = useMemo(() => Object.values(entriesBySite).flat(), [entriesBySite]);

  if (!user) return null;

  return (
    <EngineerMobileView
      user={user}
      assignedSites={sites}
      contractors={contractors}
      entries={allEntries}
      loading={loadingSites}
      onLogout={logout}
    />
  );
}

function AdminShell() {
  const { user, authReady, isPrimaryAdmin, staffProfile, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('reports');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [sites, setSites] = useState<Site[]>([]);
  const [contractors, setContractors] = useState<Contractor[]>([]);
  const [rates, setRates] = useState<ContractorRate[]>([]);
  const [openingBalances, setOpeningBalances] = useState<OpeningBalance[]>([]);
  const [invites, setInvites] = useState<ManagerInvite[]>([]);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);
  const [entriesBySite, setEntriesBySite] = useState<Record<string, LabourEntry[]>>({});
  const [loadingSites, setLoadingSites] = useState(true);
  const [alreadySeeded, setAlreadySeeded] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LabourEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LabourEntry | null>(null);

  const [ledgerJump, setLedgerJump] = useState<{
    siteId?: string;
    contractorId?: string;
    monthKey?: string;
  }>({});

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  // Real-time admin listeners
  useEffect(() => {
    if (!authReady || !user) return;

    const unsubSites = onSnapshot(
      query(collection(db, 'sites'), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Site, 'id'>) }));
        setSites(list.sort((a, b) => a.name.localeCompare(b.name)));
        setLoadingSites(false);
      },
      (err) => {
        setLoadingSites(false);
        handleFirestoreError(err, OperationType.LIST, 'sites');
      }
    );

    const unsubContractors = onSnapshot(
      query(collection(db, 'contractors'), limit(200)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Contractor, 'id'>) }));
        setContractors(list.sort((a, b) => a.name.localeCompare(b.name)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'contractors')
    );

    const unsubRates = onSnapshot(
      query(collection(db, 'contractorRates'), limit(200)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ContractorRate);
        setRates(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'contractorRates')
    );

    const unsubOpenings = onSnapshot(
      query(collection(db, 'openingBalances'), limit(300)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OpeningBalance, 'id'>),
        }));
        setOpeningBalances(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'openingBalances')
    );

    let unsubInvites = () => {};
    let unsubStaff = () => {};

    if (isPrimaryAdmin) {
      unsubInvites = onSnapshot(
        query(collection(db, 'managerInvites'), limit(50)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ManagerInvite, 'id'>),
          }));
          setInvites(list.sort((a, b) => a.name.localeCompare(b.name)));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'managerInvites')
      );

      unsubStaff = onSnapshot(
        query(collection(db, 'staffAccounts'), limit(100)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as StaffAccount);
          setStaffAccounts(list.sort((a, b) => a.name.localeCompare(b.name)));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'staffAccounts')
      );
    } else {
      setInvites([]);
      setStaffAccounts([]);
    }

    void getDoc(doc(db, 'appMeta', 'seedStatus')).then((snap) => {
      if (snap.exists()) setAlreadySeeded(true);
    });

    return () => {
      unsubSites();
      unsubContractors();
      unsubRates();
      unsubOpenings();
      unsubInvites();
      unsubStaff();
    };
  }, [authReady, user, isPrimaryAdmin]);

  // Attach real-time listeners to every site's /entries subcollection
  const siteIdsKey = sites.map((s) => s.id).join(',');
  useEffect(() => {
    if (!authReady || !user || sites.length === 0) {
      setEntriesBySite({});
      return;
    }

    const activeIds = new Set(sites.map((s) => s.id));
    setEntriesBySite((prev) => {
      const next: Record<string, LabourEntry[]> = {};
      for (const k of Object.keys(prev)) {
        if (activeIds.has(k)) next[k] = prev[k];
      }
      return next;
    });

    const unsubs = sites.map((site) => {
      const q = query(collection(db, 'sites', site.id, 'entries'), limit(500));
      return onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<LabourEntry, 'id'>),
          }));
          setEntriesBySite((prev) => ({ ...prev, [site.id]: rows }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `sites/${site.id}/entries`)
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user, siteIdsKey]);

  const allEntries = useMemo(() => Object.values(entriesBySite).flat(), [entriesBySite]);

  const ratesMap = useMemo(() => {
    const map: Record<string, ContractorRate> = {};
    for (const r of rates) {
      map[r.contractorId] = r;
    }
    return map;
  }, [rates]);

  const handleSaveEntry = async (values: EntryFormValues) => {
    if (!user) return;
    const site = sites.find((s) => s.id === values.siteId);
    const contractor = contractors.find((c) => c.id === values.contractorId);
    if (!site || !contractor) {
      throw new Error('Selected site or contractor not found.');
    }

    if (editingEntry) {
      const path = `sites/${editingEntry.siteId}/entries/${editingEntry.id}`;
      try {
        await updateDoc(doc(db, 'sites', editingEntry.siteId, 'entries', editingEntry.id), {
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
          editedByAdmin: true,
          updatedAt: serverTimestamp(),
        });
        setEntryModalOpen(false);
        setEditingEntry(null);
        notify('Labour entry updated.');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    } else {
      const entryId = makeSafeId('adm');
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
          createdByName: (user.displayName || user.email || 'Admin').slice(0, 100),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setEntryModalOpen(false);
        notify(`Saved entry for ${contractor.name} at ${site.name}.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }
  };

  const confirmDeleteEntry = async () => {
    if (!deleteTarget) return;
    const path = `sites/${deleteTarget.siteId}/entries/${deleteTarget.id}`;
    try {
      await deleteDoc(doc(db, 'sites', deleteTarget.siteId, 'entries', deleteTarget.id));
      setDeleteTarget(null);
      notify('Entry deleted.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleSeedSample = async () => {
    if (!user || alreadySeeded) return;
    setSeeding(true);
    try {
      await seedSampleData(user);
      setAlreadySeeded(true);
      notify('Loaded sample sites, rates, and BN Square May-26 ledger data.');
    } finally {
      setSeeding(false);
    }
  };

  const handleOpenLedger = (siteId: string, contractorId: string, monthKey?: string) => {
    setLedgerJump({ siteId, contractorId, monthKey });
    setActiveTab('ledger');
  };

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'reports', label: 'Daily Reports', icon: LayoutDashboard },
    { id: 'balances', label: 'Balances', icon: Wallet },
    { id: 'ledger', label: 'Ledger Print', icon: FileText },
    { id: 'sites', label: 'Sites', icon: Building2 },
    { id: 'contractors', label: 'Contractors', icon: Users },
    { id: 'access', label: 'Managers', icon: ShieldCheck },
  ];

  if (!user) return null;

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-[#0F172A] text-slate-300 border-r border-slate-800">
        <div className="h-16 px-6 flex items-center border-b border-slate-800">
          <span className="text-lg font-bold tracking-tight text-white">SiteLedger</span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-amber-400' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2.5">
          <div className="min-w-0 mb-1">
            <div className="text-xs font-semibold text-white truncate">
              {staffProfile ? staffProfile.name : user.displayName || 'Billing Admin'}
            </div>
            <div className="text-[11px] font-mono text-slate-400 truncate">
              {staffProfile ? staffProfile.loginId : user.email}
            </div>
          </div>
          <PWAInstallButton variant="sidebar" />
          <button
            onClick={() => void logout()}
            className="w-full flex items-center justify-center gap-2 h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#0F172A] text-slate-300 flex flex-col h-full">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-800">
              <span className="text-base font-bold text-white">SiteLedger</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                      active ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-amber-400' : ''}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800 space-y-2.5">
              <PWAInstallButton variant="sidebar" />
              <button
                onClick={() => void logout()}
                className="w-full flex items-center justify-center gap-2 h-9 rounded-lg bg-slate-800 text-xs font-medium text-white"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 print:pl-0 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-slate-500 hidden sm:block">
                Billing Dashboard · {sites.length} {sites.length === 1 ? 'site' : 'sites'}
              </div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {TAB_META[activeTab].title}
              </h1>
            </div>
          </div>

          <button
            onClick={() => {
              setEditingEntry(null);
              setEntryModalOpen(true);
            }}
            disabled={sites.length === 0 || contractors.length === 0}
            className="inline-flex items-center gap-2 h-9 px-3.5 bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Log Entry
          </button>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {toast && (
            <div className="no-print mb-5 flex items-center gap-2.5 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
              <span>{toast}</span>
            </div>
          )}

          {activeTab === 'reports' && (
            <OverviewReportsTab
              sites={sites}
              contractors={contractors}
              entries={allEntries}
              ratesMap={ratesMap}
              loading={loadingSites}
              onAddEntry={() => {
                setEditingEntry(null);
                setEntryModalOpen(true);
              }}
              onEditEntry={(entry) => {
                setEditingEntry(entry);
                setEntryModalOpen(true);
              }}
              onDeleteEntry={(entry) => setDeleteTarget(entry)}
              onSeedSample={() => void handleSeedSample()}
              seeding={seeding}
              alreadySeeded={alreadySeeded}
            />
          )}

          {activeTab === 'balances' && (
            <ContractorBalancesTab
              sites={sites}
              contractors={contractors}
              entries={allEntries}
              ratesMap={ratesMap}
              openingBalances={openingBalances}
              onOpenLedger={handleOpenLedger}
            />
          )}

          {activeTab === 'ledger' && (
            <LedgerPrintView
              key={`${ledgerJump.siteId || 'default'}_${ledgerJump.contractorId || 'none'}_${ledgerJump.monthKey || 'm'}`}
              sites={sites}
              contractors={contractors}
              entries={allEntries}
              ratesMap={ratesMap}
              openingBalances={openingBalances}
              initialSiteId={ledgerJump.siteId}
              initialContractorId={ledgerJump.contractorId}
              initialMonthKey={ledgerJump.monthKey}
            />
          )}

          {activeTab === 'sites' && (
            <SitesManagerTab user={user} sites={sites} onNotify={notify} />
          )}

          {activeTab === 'contractors' && (
            <ContractorsRatesTab
              user={user}
              sites={sites}
              contractors={contractors}
              ratesMap={ratesMap}
              openingBalances={openingBalances}
              onNotify={notify}
            />
          )}

          {activeTab === 'access' && (
            <ManagersAccessTab
              user={user}
              invites={invites}
              staffAccounts={staffAccounts}
              sites={sites}
              isPrimaryAdmin={isPrimaryAdmin}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Add / Edit Entry Modal (Admin Only) */}
      {entryModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-slate-900">
                {editingEntry ? `Edit Entry — ${editingEntry.siteName}` : 'Add Daily Labour Entry'}
              </h2>
              <button
                onClick={() => {
                  setEntryModalOpen(false);
                  setEditingEntry(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <EntryForm
              sites={sites}
              contractors={contractors}
              initialEntry={editingEntry}
              isAdminMode
              submitLabel={editingEntry ? 'Save Admin Changes' : 'Save Entry'}
              onSubmit={handleSaveEntry}
              onCancel={() => {
                setEntryModalOpen(false);
                setEditingEntry(null);
              }}
            />
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <h2 className="text-base font-bold text-slate-900 mb-2">Delete Labour Entry?</h2>
            <p className="text-sm text-slate-600 mb-6">
              Remove <span className="font-semibold">{deleteTarget.contractorName}</span> ({deleteTarget.duty}) on{' '}
              <span className="font-mono">{deleteTarget.date}</span> at {deleteTarget.siteName}? This action updates contractor ledgers immediately.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                onClick={() => setDeleteTarget(null)}
                className="h-9 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void confirmDeleteEntry()}
                className="h-9 px-4 bg-red-700 hover:bg-red-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AppRouter() {
  const { user, authReady, role } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading SiteLedger...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  if (role === 'admin') {
    return <AdminShell />;
  }

  if (role === 'engineer') {
    return <EngineerShell />;
  }

  return <UnassignedView />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
