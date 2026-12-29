import { FormEvent, useState } from 'react';
import {
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import { Plus, Trash2, UserPlus, X } from 'lucide-react';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { emailToKey, makeSafeId } from '../lib/constants';
import { Site } from '../lib/types';

interface SitesManagerTabProps {
  user: User;
  sites: Site[];
  onNotify: (msg: string) => void;
}

export function SitesManagerTab({ user, sites, onNotify }: SitesManagerTabProps) {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [code, setCode] = useState('');
  const [blocksText, setBlocksText] = useState('A, B, C');
  const [saving, setSaving] = useState(false);

  const [emailInputs, setEmailInputs] = useState<Record<string, string>>({});
  const [busySiteId, setBusySiteId] = useState<string | null>(null);

  const handleCreateSite = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) return;

    const blocks = blocksText
      .split(',')
      .map((b) => b.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 20);

    const id = makeSafeId('site');
    setSaving(true);
    try {
      await setDoc(doc(db, 'sites', id), {
        name: trimmed.slice(0, 100),
        location: location.trim().slice(0, 120),
        code: (code.trim() || trimmed.slice(0, 3)).toUpperCase().slice(0, 20),
        status: 'active',
        blocks: blocks.length ? blocks : ['A', 'B', 'Common'],
        assignedEmails: [],
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setName('');
      setLocation('');
      setCode('');
      setBlocksText('A, B, C');
      onNotify(`Site "${trimmed}" created.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `sites/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleAssignEngineer = async (site: Site) => {
    const rawEmail = (emailInputs[site.id] || '').trim().toLowerCase();
    if (!rawEmail || !rawEmail.includes('@') || !rawEmail.includes('.')) {
      onNotify('Enter a valid Google email address for the site engineer.');
      return;
    }
    if (site.assignedEmails.includes(rawEmail)) {
      onNotify('This engineer is already assigned to this site.');
      return;
    }
    if (site.assignedEmails.length >= 20) {
      onNotify('Maximum 20 engineers per site reached.');
      return;
    }

    setBusySiteId(site.id);
    try {
      const batch = writeBatch(db);
      const updated = [...site.assignedEmails, rawEmail];
      batch.update(doc(db, 'sites', site.id), {
        assignedEmails: updated,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'authorizedEngineers', emailToKey(rawEmail)), {
        email: rawEmail,
        name: rawEmail.split('@')[0].slice(0, 100),
        addedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setEmailInputs((prev) => ({ ...prev, [site.id]: '' }));
      onNotify(`Assigned ${rawEmail} to ${site.name}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sites/${site.id}`);
    } finally {
      setBusySiteId(null);
    }
  };

  const handleRemoveEngineer = async (site: Site, emailToRemove: string) => {
    setBusySiteId(site.id);
    try {
      const updated = site.assignedEmails.filter((em) => em !== emailToRemove);
      await updateDoc(doc(db, 'sites', site.id), {
        assignedEmails: updated,
        updatedAt: serverTimestamp(),
      });

      // Only remove from authorizedEngineers if not assigned to any OTHER site
      const stillAssignedElsewhere = sites.some(
        (s) => s.id !== site.id && s.assignedEmails.includes(emailToRemove)
      );
      if (!stillAssignedElsewhere) {
        await deleteDoc(doc(db, 'authorizedEngineers', emailToKey(emailToRemove)));
      }
      onNotify(`Removed ${emailToRemove} from ${site.name}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sites/${site.id}`);
    } finally {
      setBusySiteId(null);
    }
  };

  const handleToggleStatus = async (site: Site) => {
    try {
      const next = site.status === 'active' ? 'completed' : 'active';
      await updateDoc(doc(db, 'sites', site.id), {
        status: next,
        updatedAt: serverTimestamp(),
      });
      onNotify(`${site.name} marked ${next}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sites/${site.id}`);
    }
  };

  const handleDeleteSite = async (site: Site) => {
    try {
      await deleteDoc(doc(db, 'sites', site.id));
      onNotify(`Site "${site.name}" deleted.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `sites/${site.id}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Create New Site Form */}
      <form
        onSubmit={(e) => void handleCreateSite(e)}
        className="bg-white border border-slate-200 rounded-xl p-5"
      >
        <h3 className="text-sm font-semibold text-slate-900 mb-4">Create New Construction Site</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={2}
            maxLength={100}
            placeholder="Site Name (e.g. Aditya Heaven)"
            className="h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
          />
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            maxLength={120}
            placeholder="Location / Area"
            className="h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
          />
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            maxLength={20}
            placeholder="Short Code (e.g. ADH)"
            className="h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm uppercase focus:outline-none focus:border-amber-700"
          />
          <input
            type="text"
            value={blocksText}
            onChange={(e) => setBlocksText(e.target.value)}
            placeholder="Blocks (e.g. A, B, C)"
            className="h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-amber-700"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 bg-[#0F172A] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Creating...' : 'Create Site'}
          </button>
        </div>
      </form>

      {/* Sites Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {sites.length === 0 ? (
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            No sites created yet. Add your first construction site above.
          </div>
        ) : (
          sites.map((site) => (
            <div key={site.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <h4 className="text-base font-bold text-slate-900">{site.name}</h4>
                    <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                      <span>{site.code}</span>
                      {site.location && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{site.location}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>Blocks: {site.blocks.join(', ')}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => void handleToggleStatus(site)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        site.status === 'active'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {site.status === 'active' ? 'Active' : 'Completed'}
                    </button>
                    <button
                      onClick={() => void handleDeleteSite(site)}
                      title="Delete site"
                      className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Assigned Site Engineers */}
                <div className="mt-4 pt-4 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-700 mb-2.5">
                    Assigned Site Engineers ({site.assignedEmails.length})
                  </div>

                  {site.assignedEmails.length === 0 ? (
                    <p className="text-xs text-slate-500 mb-3">
                      No engineer assigned yet. Only engineers listed here can submit reports for {site.name}.
                    </p>
                  ) : (
                    <div className="space-y-1.5 mb-3">
                      {site.assignedEmails.map((em) => (
                        <div
                          key={em}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                        >
                          <span className="truncate font-mono">{em}</span>
                          <button
                            onClick={() => void handleRemoveEngineer(site, em)}
                            disabled={busySiteId === site.id}
                            title="Revoke access"
                            className="p-1 text-slate-400 hover:text-red-700 cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="email"
                      value={emailInputs[site.id] || ''}
                      onChange={(e) =>
                        setEmailInputs((prev) => ({ ...prev, [site.id]: e.target.value }))
                      }
                      placeholder="engineer@gmail.com"
                      className="flex-1 min-w-0 h-9 px-3 bg-white border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-amber-700"
                    />
                    <button
                      onClick={() => void handleAssignEngineer(site)}
                      disabled={busySiteId === site.id}
                      className="inline-flex items-center gap-1.5 h-9 px-3 bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Assign
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
