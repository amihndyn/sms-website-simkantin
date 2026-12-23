import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as fbSignOut,
  updatePassword,
  sendEmailVerification,
  type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, testConnection } from '../lib/firebase';
import type { UserProfile, UserRole } from '../types/simkantin';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  authError: string | null;
  isOnline: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string, requestedRole: 'ORANG_TUA' | 'SISWA') => Promise<void>;
  signOut: () => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BOOTSTRAP_ADMIN_EMAIL = 'amihndyn@gmail.com';

function translateAuthError(code: string, message: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email atau kata sandi tidak cocok. Periksa kembali kredensial Anda.';
    case 'auth/email-already-in-use':
      return 'Email tersebut sudah terdaftar. Silakan masuk menggunakan email dan kata sandi.';
    case 'auth/weak-password':
      return 'Kata sandi minimal 6 karakter.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan masuk. Tunggu beberapa saat lalu coba lagi.';
    case 'auth/operation-not-allowed':
      return 'Login Email & Password belum diaktifkan di Firebase Console. Buka Authentication → Sign-in method → Email/Password lalu aktifkan.';
    case 'auth/network-request-failed':
      return 'Koneksi internet terputus. Periksa jaringan Anda.';
    default:
      return message || 'Terjadi kendala saat autentikasi.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const onOn = () => setIsOnline(true);
    const onOff = () => setIsOnline(false);
    window.addEventListener('online', onOn);
    window.addEventListener('offline', onOff);
    void testConnection();
    return () => {
      window.removeEventListener('online', onOn);
      window.removeEventListener('offline', onOff);
    };
  }, []);

  const loadOrCreateProfile = useCallback(async (fbUser: User): Promise<UserProfile | null> => {
    const isBootstrap =
      fbUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && fbUser.emailVerified;

    try {
      // Ensure Firestore rules receive the latest email_verified claim for bootstrap admin
      if (isBootstrap) {
        await fbUser.getIdToken(true);
      }

      const ref = doc(db, 'users', fbUser.uid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const existing = snap.data() as UserProfile;
        if (isBootstrap && (existing.role !== 'SUPER_ADMIN' || existing.status !== 'ACTIVE')) {
          await updateDoc(ref, {
            role: 'SUPER_ADMIN',
            status: 'ACTIVE',
            updatedAt: serverTimestamp(),
          });
          return { ...existing, role: 'SUPER_ADMIN', status: 'ACTIVE' };
        }
        return existing;
      }

      const defaultRole: UserRole = isBootstrap ? 'SUPER_ADMIN' : 'ORANG_TUA';
      const newProfile: UserProfile = {
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'Pengguna'),
        role: defaultRole,
        status: 'ACTIVE',
        mustChangePassword: false,
        linkedStudentIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, newProfile);
      return newProfile;
    } catch (err) {
      console.error('Gagal memuat profil pengguna:', err);
      // Graceful fallback object for UI display if rules/email verification pending
      return {
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'Pengguna'),
        role: isBootstrap ? 'SUPER_ADMIN' : 'ORANG_TUA',
        status: 'ACTIVE',
        linkedStudentIds: [],
      };
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        const p = await loadOrCreateProfile(fbUser);
        setProfile(p);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return unsub;
  }, [loadOrCreateProfile]);

  const signIn = async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      const msg = translateAuthError(e.code || '', e.message || '');
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const register = async (
    email: string,
    password: string,
    displayName: string,
    requestedRole: 'ORANG_TUA' | 'SISWA'
  ) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const isBootstrap =
        cred.user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && cred.user.emailVerified;
      const newProfile: UserProfile = {
        uid: cred.user.uid,
        email: cred.user.email || email.trim(),
        displayName: displayName.trim() || email.split('@')[0],
        role: isBootstrap ? 'SUPER_ADMIN' : requestedRole,
        status: 'ACTIVE',
        mustChangePassword: false,
        linkedStudentIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'users', cred.user.uid), newProfile);
      setProfile(newProfile);
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // non-blocking
      }
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      const msg = translateAuthError(e.code || '', e.message || '');
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const signOut = async () => {
    await fbSignOut(auth);
    setProfile(null);
  };

  const changePassword = async (newPassword: string) => {
    if (!auth.currentUser) throw new Error('Tidak ada sesi aktif.');
    await updatePassword(auth.currentUser, newPassword);
    await updateDoc(doc(db, 'users', auth.currentUser.uid), {
      mustChangePassword: false,
      updatedAt: serverTimestamp(),
    });
    setProfile((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
  };

  const resendVerification = async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const refreshProfile = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setUser(auth.currentUser);
    const p = await loadOrCreateProfile(auth.currentUser);
    setProfile(p);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        authError,
        isOnline,
        signIn,
        register,
        signOut,
        changePassword,
        resendVerification,
        refreshProfile,
        clearError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider');
  return ctx;
}
