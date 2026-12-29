import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { BOOTSTRAPPED_ADMIN_EMAIL, emailToKey, loginIdToEmail } from '../lib/constants';
import { StaffAccount, UserRole } from '../lib/types';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  role: UserRole;
  isPrimaryAdmin: boolean;
  staffProfile: StaffAccount | null;
  authError: string | null;
  signingIn: boolean;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithIdPassword: (loginId: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshRole: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface ResolvedAccess {
  role: UserRole;
  isPrimary: boolean;
  staff: StaffAccount | null;
}

function mapPasswordAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'Incorrect User ID or password. Please check with the billing admin.';
    case 'auth/user-disabled':
      return 'This account has been disabled by the administrator.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a minute and try again.';
    case 'auth/operation-not-allowed':
      return 'ID & Password login is not enabled yet. Please enable Email/Password under Firebase Console → Authentication → Sign-in method.';
    case 'auth/network-request-failed':
      return 'Network error while signing in. Check your internet connection and retry.';
    default:
      return error instanceof Error ? error.message : 'Unable to sign in. Please try again.';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<UserRole>('unassigned');
  const [isPrimaryAdmin, setIsPrimaryAdmin] = useState(false);
  const [staffProfile, setStaffProfile] = useState<StaffAccount | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const resolveUserAccess = async (currentUser: User): Promise<ResolvedAccess> => {
    const email = (currentUser.email || '').trim().toLowerCase();

    // Verified email checks (Google Sign-In / primary admins)
    if (email && currentUser.emailVerified) {
      if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
        return { role: 'admin', isPrimary: true, staff: null };
      }

      const key = emailToKey(email);

      try {
        const inviteSnap = await getDoc(doc(db, 'managerInvites', key));
        if (inviteSnap.exists()) {
          return { role: 'admin', isPrimary: true, staff: null };
        }
      } catch {
        // Not an admin or not accessible
      }

      try {
        const engSnap = await getDoc(doc(db, 'authorizedEngineers', key));
        if (engSnap.exists()) {
          return { role: 'engineer', isPrimary: false, staff: null };
        }
      } catch {
        // Not a Google-assigned engineer
      }
    }

    // Admin-generated ID & password staff account keyed strictly by Auth UID
    try {
      const staffSnap = await getDoc(doc(db, 'staffAccounts', currentUser.uid));
      if (staffSnap.exists()) {
        const data = staffSnap.data() as StaffAccount;
        if (data.active) {
          return {
            role: data.role === 'manager' ? 'admin' : 'engineer',
            isPrimary: false,
            staff: data,
          };
        }
        return { role: 'unassigned', isPrimary: false, staff: data };
      }
    } catch {
      // No staff profile or not accessible
    }

    return { role: 'unassigned', isPrimary: false, staff: null };
  };

  const upsertUserProfile = async (currentUser: User) => {
    const email = (currentUser.email || '').trim().toLowerCase();
    if (!email || !currentUser.emailVerified) return;

    const userRef = doc(db, 'users', currentUser.uid);
    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: currentUser.uid,
          email,
          displayName: (currentUser.displayName || email.split('@')[0]).slice(0, 100),
          photoURL: (currentUser.photoURL || '').slice(0, 500),
          createdAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
        });
      } else {
        await updateDoc(userRef, {
          displayName: (currentUser.displayName || email.split('@')[0]).slice(0, 100),
          photoURL: (currentUser.photoURL || '').slice(0, 500),
          lastLoginAt: serverTimestamp(),
        });
      }
    } catch (error) {
      // Log without blocking login UI on harmless transient errors
      console.error('Failed to sync user profile:', error);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthError(null);
      if (firebaseUser) {
        await upsertUserProfile(firebaseUser);
        const access = await resolveUserAccess(firebaseUser);
        setRole(access.role);
        setIsPrimaryAdmin(access.isPrimary);
        setStaffProfile(access.staff);
      } else {
        setRole('unassigned');
        setIsPrimaryAdmin(false);
        setStaffProfile(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const clearAuthError = () => setAuthError(null);

  const signInWithGoogle = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const signInWithIdPassword = async (loginId: string, password: string) => {
    setAuthError(null);
    const mappedEmail = loginIdToEmail(loginId);
    if (!mappedEmail) {
      setAuthError('Please enter your User ID.');
      return;
    }
    if (!password) {
      setAuthError('Please enter your password.');
      return;
    }

    setSigningIn(true);
    try {
      await signInWithEmailAndPassword(auth, mappedEmail, password);
    } catch (error) {
      setAuthError(mapPasswordAuthError(error));
    } finally {
      setSigningIn(false);
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      setRole('unassigned');
      setIsPrimaryAdmin(false);
      setStaffProfile(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'auth/signOut');
    }
  };

  const refreshRole = async () => {
    if (!user) return;
    const access = await resolveUserAccess(user);
    setRole(access.role);
    setIsPrimaryAdmin(access.isPrimary);
    setStaffProfile(access.staff);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        role,
        isPrimaryAdmin,
        staffProfile,
        authError,
        signingIn,
        clearAuthError,
        signInWithGoogle,
        signInWithIdPassword,
        logout,
        refreshRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
