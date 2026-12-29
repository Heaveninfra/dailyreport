import { FormEvent, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  reauthenticateWithPopup,
  signOut,
  updatePassword,
  User,
} from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { db, googleProvider, handleFirestoreError, OperationType, secondaryAuth } from '../lib/firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  emailToKey,
  generateStrongPassword,
  loginIdToEmail,
  normalizeLoginId,
} from '../lib/constants';
import { ManagerInvite, Site, StaffAccount, StaffRole } from '../lib/types';

interface ManagersAccessTabProps {
  user: User;
  invites: ManagerInvite[];
  staffAccounts: StaffAccount[];
  sites: Site[];
  isPrimaryAdmin: boolean;
  onNotify: (msg: string) => void;
}

interface CreatedCredentials {
  name: string;
  loginId: string;
  password: string;
  role: StaffRole;
  siteNames: string[];
}

function mapCreateStaffError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'That User ID already exists. Please choose a different User ID.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-email':
      return 'Invalid User ID format. Use letters, numbers, dots, underscores, or hyphens.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet. Enable it in Firebase Console → Authentication → Sign-in method → Email/Password.';
    default:
      return error instanceof Error ? error.message : 'Unable to create staff account.';
  }
}

export function ManagersAccessTab({
  user,
  invites,
  staffAccounts,
  sites,
  isPrimaryAdmin,
  onNotify,
}: ManagersAccessTabProps) {
  // Staff ID & Password generator state
  const [staffName, setStaffName] = useState('');
  const [staffLoginId, setStaffLoginId] = useState('');
  const [idManuallyEdited, setIdManuallyEdited] = useState(false);
  const [staffPassword, setStaffPassword] = useState(() => generateStrongPassword(10));
  const [showStaffPassword, setShowStaffPassword] = useState(true);
  const [staffRole, setStaffRole] = useState<StaffRole>('engineer');
  const [selectedSiteIds, setSelectedSiteIds] = useState<string[]>([]);
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [lastCreated, setLastCreated] = useState<CreatedCredentials | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Inline edit state for existing staff accounts
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<StaffRole>('engineer');
  const [editSiteIds, setEditSiteIds] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Google manager invite state
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [savingInvite, setSavingInvite] = useState(false);

  // Admin own-password setup state (links password to verified Google admin email)
  const initialHasPassword = user.providerData.some((p) => p.providerId === 'password');
  const [hasAdminPassword, setHasAdminPassword] = useState(initialHasPassword);
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [savingAdminPw, setSavingAdminPw] = useState(false);
  const [adminPwError, setAdminPwError] = useState<string | null>(null);
  const [adminPwSaved, setAdminPwSaved] = useState(false);

  const handleSetAdminPassword = async (e: FormEvent) => {
    e.preventDefault();
    setAdminPwError(null);
    setAdminPwSaved(false);
    if (!user.email) {
      setAdminPwError('No email found on this admin account.');
      return;
    }
    if (adminPassword.length < 6) {
      setAdminPwError('Password must be at least 6 characters.');
      return;
    }

    setSavingAdminPw(true);
    try {
      if (hasAdminPassword) {
        try {
          await updatePassword(user, adminPassword);
        } catch (err) {
          const code =
            typeof err === 'object' && err !== null && 'code' in err
              ? String((err as { code?: unknown }).code)
              : '';
          if (code === 'auth/requires-recent-login') {
            await reauthenticateWithPopup(user, googleProvider);
            await updatePassword(user, adminPassword);
          } else {
            throw err;
          }
        }
      } else {
        const cred = EmailAuthProvider.credential(user.email, adminPassword);
        try {
          await linkWithCredential(user, cred);
        } catch (err) {
          const code =
            typeof err === 'object' && err !== null && 'code' in err
              ? String((err as { code?: unknown }).code)
              : '';
          if (code === 'auth/requires-recent-login') {
            await reauthenticateWithPopup(user, googleProvider);
            await linkWithCredential(user, cred);
          } else if (code === 'auth/provider-already-linked') {
            await updatePassword(user, adminPassword);
          } else {
            throw err;
          }
        }
      }
      setHasAdminPassword(true);
      setAdminPassword('');
      setAdminPwSaved(true);
      onNotify(`Password saved! You can now sign in with ${user.email} and your password.`);
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'auth/operation-not-allowed') {
        setAdminPwError(
          'Enable Email/Password first in Firebase Console → Authentication → Sign-in method.'
        );
      } else if (code === 'auth/weak-password') {
        setAdminPwError('Choose a stronger password (at least 6 characters).');
      } else if (code === 'auth/popup-closed-by-user') {
        setAdminPwError('Verification cancelled. Please try again.');
      } else {
        setAdminPwError(error instanceof Error ? error.message : 'Unable to save password.');
      }
    } finally {
      setSavingAdminPw(false);
    }
  };

  const siteNameById = (id: string) => sites.find((s) => s.id === id)?.name || id;

  const copyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      onNotify('Copy blocked by browser. Select and copy manually.');
    }
  };

  const toggleSiteSelection = (siteId: string, list: string[], setter: (next: string[]) => void) => {
    if (list.includes(siteId)) {
      setter(list.filter((id) => id !== siteId));
    } else if (list.length < 20) {
      setter([...list, siteId]);
    }
  };

  const handleStaffNameChange = (val: string) => {
    setStaffName(val);
    if (!idManuallyEdited) {
      setStaffLoginId(normalizeLoginId(val));
    }
  };

  const handleCreateStaff = async (e: FormEvent) => {
    e.preventDefault();
    setStaffError(null);

    const cleanedName = staffName.trim();
    const cleanedId = normalizeLoginId(staffLoginId);
    const cleanedPassword = staffPassword;

    if (!cleanedName) {
      setStaffError('Please enter the staff member’s name.');
      return;
    }
    if (cleanedId.length < 3) {
      setStaffError('User ID must be at least 3 characters (letters, numbers, _ or -).');
      return;
    }
    if (cleanedPassword.length < 6) {
      setStaffError('Password must be at least 6 characters.');
      return;
    }
    if (staffAccounts.some((acc) => acc.loginId.toLowerCase() === cleanedId)) {
      setStaffError(`User ID "${cleanedId}" is already used. Choose a different ID.`);
      return;
    }

    const mappedEmail = loginIdToEmail(cleanedId);
    const assigned = staffRole === 'engineer' ? selectedSiteIds : [];

    setCreatingStaff(true);
    try {
      // Create Auth account using isolated secondary app so admin stays signed in
      const cred = await createUserWithEmailAndPassword(secondaryAuth, mappedEmail, cleanedPassword);
      const newUid = cred.user.uid;

      try {
        await setDoc(doc(db, 'staffAccounts', newUid), {
          uid: newUid,
          loginId: cleanedId,
          email: mappedEmail,
          name: cleanedName.slice(0, 100),
          role: staffRole,
          assignedSiteIds: assigned,
          active: true,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (dbError) {
        await signOut(secondaryAuth).catch(() => undefined);
        handleFirestoreError(dbError, OperationType.CREATE, `staffAccounts/${newUid}`);
      }

      // Immediately clear secondary session
      await signOut(secondaryAuth).catch(() => undefined);

      setLastCreated({
        name: cleanedName,
        loginId: cleanedId,
        password: cleanedPassword,
        role: staffRole,
        siteNames: assigned.map(siteNameById),
      });

      setStaffName('');
      setStaffLoginId('');
      setIdManuallyEdited(false);
      setStaffPassword(generateStrongPassword(10));
      setStaffRole('engineer');
      setSelectedSiteIds([]);
      onNotify(`Created login ID "${cleanedId}" for ${cleanedName}.`);
    } catch (error) {
      const msg = mapCreateStaffError(error);
      setStaffError(msg);
      await signOut(secondaryAuth).catch(() => undefined);
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleToggleActive = async (acc: StaffAccount) => {
    try {
      await updateDoc(doc(db, 'staffAccounts', acc.uid), {
        active: !acc.active,
        updatedAt: serverTimestamp(),
      });
      onNotify(
        acc.active
          ? `Revoked login access for ${acc.name} (${acc.loginId}).`
          : `Re-activated login access for ${acc.name} (${acc.loginId}).`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `staffAccounts/${acc.uid}`);
    }
  };

  const startEdit = (acc: StaffAccount) => {
    setEditingUid(acc.uid);
    setEditName(acc.name);
    setEditRole(acc.role);
    setEditSiteIds(acc.assignedSiteIds || []);
  };

  const handleSaveEdit = async (acc: StaffAccount) => {
    const cleanedName = editName.trim();
    if (!cleanedName) return;
    setSavingEdit(true);
    try {
      await updateDoc(doc(db, 'staffAccounts', acc.uid), {
        name: cleanedName.slice(0, 100),
        role: editRole,
        assignedSiteIds: editRole === 'engineer' ? editSiteIds : [],
        updatedAt: serverTimestamp(),
      });
      setEditingUid(null);
      onNotify(`Updated access settings for ${cleanedName}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `staffAccounts/${acc.uid}`);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddManager = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedEmail = email.trim().toLowerCase();
    const cleanedName = name.trim();
    if (!cleanedEmail || !cleanedEmail.includes('@') || !cleanedName) return;

    const key = emailToKey(cleanedEmail);
    setSavingInvite(true);
    try {
      await setDoc(doc(db, 'managerInvites', key), {
        email: cleanedEmail,
        name: cleanedName.slice(0, 100),
        addedBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setEmail('');
      setName('');
      onNotify(`Added ${cleanedName} as an authorized Google manager.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `managerInvites/${key}`);
    } finally {
      setSavingInvite(false);
    }
  };

  const handleRemoveManager = async (invite: ManagerInvite) => {
    try {
      await deleteDoc(doc(db, 'managerInvites', invite.id));
      onNotify(`Removed manager access for ${invite.email}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `managerInvites/${invite.id}`);
    }
  };

  const buildWhatsAppMessage = (cred: CreatedCredentials) => {
    const url = window.location.origin;
    const roleLabel = cred.role === 'manager' ? 'Manager' : 'Site Engineer';
    const siteLine =
      cred.role === 'engineer'
        ? cred.siteNames.length > 0
          ? `Assigned Sites: ${cred.siteNames.join(', ')}\n`
          : 'Assigned Sites: (To be assigned)\n'
        : '';
    return `SiteLedger Login (${roleLabel})\nName: ${cred.name}\n${siteLine}Open Link: ${url}\nUser ID: ${cred.loginId}\nPassword: ${cred.password}\n\nKeep your password private.`;
  };

  if (!isPrimaryAdmin) {
    return (
      <div className="max-w-2xl bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center gap-2.5 text-slate-900 mb-2">
          <Lock className="w-4 h-4 text-amber-700" />
          <h3 className="text-sm font-semibold">Managed by Primary Billing Admin</h3>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Only the primary billing administrator (<span className="font-mono text-slate-900">{BOOTSTRAPPED_ADMIN_EMAIL}</span> or verified Google managers) can generate login IDs, assign staff roles, or revoke accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Primary Admin Own Password Setup */}
      <form
        onSubmit={(e) => void handleSetAdminPassword(e)}
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div>
          <div className="flex items-center gap-2 text-slate-900">
            <ShieldCheck className="w-4 h-4 text-amber-700" />
            <h3 className="text-base font-semibold">
              {hasAdminPassword ? 'Your Admin Login Password' : 'Set Your Own Admin Password'}
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            Login Email:{' '}
            <span className="font-mono font-semibold text-slate-800">{user.email}</span>
            {' — '}
            {hasAdminPassword
              ? 'Password login is enabled. Sign in on the main login page using this email and your password with full Owner access.'
              : 'Set a password here once so you can sign in directly from the User ID & Password login page with full Owner access.'}
          </p>
        </div>

        {adminPwError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {adminPwError}
          </div>
        )}

        {adminPwSaved && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            Saved. You can now sign in with <span className="font-mono font-semibold">{user.email}</span> and your new password.
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <input
              type={showAdminPassword ? 'text' : 'password'}
              value={adminPassword}
              onChange={(e) => {
                setAdminPassword(e.target.value);
                setAdminPwSaved(false);
                if (adminPwError) setAdminPwError(null);
              }}
              minLength={6}
              required
              placeholder={hasAdminPassword ? 'Enter new admin password (min 6 chars)' : 'Create your admin password (min 6 chars)'}
              className="w-full h-10 pl-3.5 pr-10 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
            />
            <button
              type="button"
              onClick={() => setShowAdminPassword((p) => !p)}
              aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
              className="absolute right-0 top-0 h-10 w-10 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <button
            type="submit"
            disabled={savingAdminPw}
            className="inline-flex items-center justify-center gap-2 h-10 px-5 bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            {savingAdminPw
              ? 'Saving...'
              : hasAdminPassword
                ? 'Update Password'
                : 'Enable Password Login'}
          </button>
        </div>
      </form>

      {/* One-time credentials card shown right after creation */}
      {lastCreated && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-emerald-950">
                Credentials ready for {lastCreated.name}
              </h3>
              <p className="text-xs text-emerald-800 mt-0.5">
                Copy and send privately on WhatsApp. For security, this password is shown only once and is never saved in the database.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLastCreated(null)}
              aria-label="Dismiss credentials"
              className="p-1 text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <div className="bg-white border border-emerald-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  User ID
                </div>
                <div className="font-mono font-semibold text-slate-900 truncate">
                  {lastCreated.loginId}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void copyText(lastCreated.loginId, 'id')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950 shrink-0 cursor-pointer"
              >
                {copiedField === 'id' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedField === 'id' ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="bg-white border border-emerald-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Password
                </div>
                <div className="font-mono font-semibold text-slate-900 truncate">
                  {lastCreated.password}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void copyText(lastCreated.password, 'pw')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950 shrink-0 cursor-pointer"
              >
                {copiedField === 'pw' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedField === 'pw' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void copyText(buildWhatsAppMessage(lastCreated), 'wa')}
              className="inline-flex items-center gap-2 h-9 px-4 bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
            >
              {copiedField === 'wa' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedField === 'wa' ? 'Copied for WhatsApp' : 'Copy Full Message for WhatsApp'}
            </button>
            <span className="text-xs text-emerald-900">
              Role: <span className="font-semibold">{lastCreated.role === 'manager' ? 'Manager' : 'Site Engineer'}</span>
              {lastCreated.role === 'engineer' && lastCreated.siteNames.length > 0 && (
                <> · Sites: {lastCreated.siteNames.join(', ')}</>
              )}
            </span>
          </div>
        </div>
      )}

      {/* Generate Staff Login (ID & Password) */}
      <form
        onSubmit={(e) => void handleCreateStaff(e)}
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div>
          <div className="flex items-center gap-2 text-slate-900">
            <KeyRound className="w-4 h-4 text-amber-700" />
            <h3 className="text-base font-semibold">Generate Staff Login (ID & Password)</h3>
          </div>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            Create private login IDs and passwords for your site engineers or managers. Passwords are encrypted by Firebase Auth and never stored in plain text.
          </p>
        </div>

        {staffError && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
            {staffError}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              value={staffName}
              onChange={(e) => handleStaffNameChange(e.target.value)}
              required
              maxLength={100}
              placeholder="e.g. Ravi Patel"
              className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Login User ID
            </label>
            <input
              type="text"
              value={staffLoginId}
              onChange={(e) => {
                setIdManuallyEdited(true);
                setStaffLoginId(e.target.value.replace(/\s+/g, '_'));
              }}
              required
              maxLength={60}
              placeholder="e.g. ravi_aditya"
              className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm font-mono focus:outline-none focus:border-amber-700"
            />
            {staffLoginId && (
              <p className="text-[11px] text-slate-500 mt-1">
                Normalized ID: <span className="font-mono font-medium text-slate-700">{normalizeLoginId(staffLoginId) || '—'}</span>
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Password (min 6 characters)
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showStaffPassword ? 'text' : 'password'}
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full h-10 pl-3 pr-9 bg-white border border-slate-300 rounded-lg text-sm font-mono focus:outline-none focus:border-amber-700"
                />
                <button
                  type="button"
                  onClick={() => setShowStaffPassword((p) => !p)}
                  aria-label={showStaffPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-0 top-0 h-10 w-9 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showStaffPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStaffPassword(generateStrongPassword(10));
                  setShowStaffPassword(true);
                }}
                className="inline-flex items-center gap-1.5 h-10 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Generate
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Role
            </label>
            <select
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value as StaffRole)}
              className="w-full h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
            >
              <option value="engineer">Site Engineer (Assigned Sites Only · Locked Entry)</option>
              <option value="manager">Manager (Full Dashboard & Rates)</option>
            </select>
          </div>
        </div>

        {staffRole === 'engineer' && (
          <div className="pt-1">
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Assign Construction Sites
            </label>
            {sites.length === 0 ? (
              <p className="text-xs text-slate-500">
                No sites created yet. You can create sites in the Sites tab and assign them later.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {sites.map((site) => {
                  const checked = selectedSiteIds.includes(site.id);
                  return (
                    <label
                      key={site.id}
                      className={`flex items-center gap-2.5 px-3 py-2 border rounded-lg text-sm cursor-pointer transition-colors ${
                        checked
                          ? 'bg-amber-50 border-amber-300 text-slate-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          toggleSiteSelection(site.id, selectedSiteIds, setSelectedSiteIds)
                        }
                        className="accent-amber-700"
                      />
                      <span className="truncate font-medium">{site.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={creatingStaff}
            className="inline-flex items-center gap-2 h-10 px-5 bg-[#0F172A] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            {creatingStaff ? 'Creating ID...' : 'Generate Login ID'}
          </button>
        </div>
      </form>

      {/* Active Staff Accounts List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Staff ID & Password Accounts ({staffAccounts.length})
          </h3>
          <span className="text-xs text-slate-500">
            Revoking immediately blocks login access
          </span>
        </div>

        {staffAccounts.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No staff IDs generated yet. Use the form above to create a login for a site engineer or manager.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {staffAccounts.map((acc) => {
              const isEditing = editingUid === acc.uid;
              return (
                <div key={acc.uid} className="px-5 py-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900">{acc.name}</span>
                        <span className="text-xs font-mono text-slate-600">({acc.loginId})</span>
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-wide ${
                            acc.active ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {acc.active ? 'Active' : 'Revoked'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {acc.role === 'manager' ? (
                          'Manager · Full Dashboard Access'
                        ) : acc.assignedSiteIds.length > 0 ? (
                          <>
                            Site Engineer ·{' '}
                            <span className="text-slate-700 font-medium">
                              {acc.assignedSiteIds.map(siteNameById).join(', ')}
                            </span>
                          </>
                        ) : (
                          'Site Engineer · No sites assigned yet'
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingUid(null) : startEdit(acc))}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        {isEditing ? 'Cancel' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(acc)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                          acc.active
                            ? 'text-red-700 hover:bg-red-50 border border-red-200'
                            : 'text-emerald-800 hover:bg-emerald-50 border border-emerald-200'
                        }`}
                      >
                        {acc.active ? 'Revoke' : 'Activate'}
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Name
                          </label>
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            maxLength={100}
                            className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Role
                          </label>
                          <select
                            value={editRole}
                            onChange={(e) => setEditRole(e.target.value as StaffRole)}
                            className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm"
                          >
                            <option value="engineer">Site Engineer</option>
                            <option value="manager">Manager</option>
                          </select>
                        </div>
                      </div>

                      {editRole === 'engineer' && sites.length > 0 && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Assigned Sites
                          </label>
                          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {sites.map((site) => {
                              const checked = editSiteIds.includes(site.id);
                              return (
                                <label
                                  key={site.id}
                                  className={`flex items-center gap-2 px-2.5 py-1.5 border rounded-lg text-xs cursor-pointer ${
                                    checked
                                      ? 'bg-amber-50 border-amber-300 text-slate-900'
                                      : 'bg-white border-slate-200 text-slate-700'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      toggleSiteSelection(site.id, editSiteIds, setEditSiteIds)
                                    }
                                    className="accent-amber-700"
                                  />
                                  <span className="truncate font-medium">{site.name}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => void handleSaveEdit(acc)}
                          className="h-9 px-4 bg-[#0F172A] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          {savingEdit ? 'Saving...' : 'Save Changes'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-500">
          Forgot a staff member’s password? You can reset or delete the user directly inside Firebase Console → Authentication → Users.
        </div>
      </div>

      {/* Primary Admin Info */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center gap-2.5 text-slate-900 mb-1">
          <ShieldCheck className="w-4 h-4 text-amber-700" />
          <h3 className="text-sm font-semibold">Primary Billing Admin (Google Sign-In)</h3>
        </div>
        <p className="text-sm font-mono text-slate-700 mt-1">{BOOTSTRAPPED_ADMIN_EMAIL}</p>
        <p className="text-xs text-slate-500 mt-1.5">
          Full control over sites, contractors, labour rates, locked entry edits, ledgers, and generating/revoking staff logins.
        </p>
      </div>

      {/* Google Manager Allowlist */}
      <form
        onSubmit={(e) => void handleAddManager(e)}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Authorize Additional Google Manager
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Optional: grant full dashboard access to a manager’s verified Google account.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={100}
            placeholder="Manager Name"
            className="h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            maxLength={120}
            placeholder="manager@company.com"
            className="h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
          />
          <button
            type="submit"
            disabled={savingInvite}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 bg-[#0F172A] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            {savingInvite ? 'Adding...' : 'Grant Access'}
          </button>
        </div>

        {invites.length > 0 && (
          <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
            {invites.map((inv) => (
              <div key={inv.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{inv.name}</div>
                  <div className="text-xs font-mono text-slate-500">{inv.email}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveManager(inv)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
}
