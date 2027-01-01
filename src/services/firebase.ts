import { getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';
import {
  getAlternateNicCandidates,
  isSyntheticNicEmail,
  nicToAuthEmail,
} from '../utils/sriLankaUtils';

const app = initializeApp(firebaseConfig);
function createDb() {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
        experimentalAutoDetectLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          experimentalAutoDetectLongPolling: true,
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      return getFirestore(app, firebaseConfig.firestoreDatabaseId);
    }
  }
}
export const db = createDb();
export const auth = getAuth(app);

const basicGoogleProvider = new GoogleAuthProvider();
basicGoogleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Access token kept strictly in memory (never localStorage/sessionStorage)
let inMemorySheetsToken: string | null = null;
let isSigningIn = false;

export const getSheetsAccessToken = (): string | null => inMemorySheetsToken;

export const setSheetsAccessToken = (token: string | null) => {
  inMemorySheetsToken = token;
};

export const signInBasicGoogle = async (): Promise<{
  user: User;
  sheetsToken: string | null;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, basicGoogleProvider);
    inMemorySheetsToken = null;
    return {
      user: result.user,
      sheetsToken: null,
    };
  } finally {
    isSigningIn = false;
  }
};

export const signInWithEmail = async (
  email: string,
  password: string
): Promise<{ user: User }> => {
  try {
    isSigningIn = true;
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    inMemorySheetsToken = null;
    return { user: result.user };
  } finally {
    isSigningIn = false;
  }
};

export const signInWithNic = async (
  nic: string,
  password: string
): Promise<{ user: User }> => {
  try {
    isSigningIn = true;
    const primaryEmail = nicToAuthEmail(nic);
    try {
      const result = await signInWithEmailAndPassword(auth, primaryEmail, password);
      inMemorySheetsToken = null;
      return { user: result.user };
    } catch (primaryErr) {
      const code = String((primaryErr as { code?: string })?.code || '');
      const isCredErr =
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found' ||
        code === 'auth/invalid-login-credentials';
      if (isCredErr) {
        for (const altNic of getAlternateNicCandidates(nic)) {
          const altEmail = nicToAuthEmail(altNic);
          if (altEmail === primaryEmail) continue;
          try {
            const altRes = await signInWithEmailAndPassword(auth, altEmail, password);
            inMemorySheetsToken = null;
            return { user: altRes.user };
          } catch (altErr) {
            const altCode = String((altErr as { code?: string })?.code || '');
            if (altCode === 'auth/too-many-requests' || altCode === 'auth/network-request-failed') {
              throw altErr;
            }
          }
        }
      }
      throw primaryErr;
    }
  } finally {
    isSigningIn = false;
  }
};

export const sendResetPasswordEmail = async (email: string): Promise<void> => {
  await sendPasswordResetEmail(auth, email.trim());
};

export const sendVerificationToCurrentUser = async (): Promise<void> => {
  if (!auth.currentUser) throw new Error('No signed-in user.');
  if (isSyntheticNicEmail(auth.currentUser.email)) return;
  await sendEmailVerification(auth.currentUser);
};

export const reloadCurrentUser = async (): Promise<User | null> => {
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  return auth.currentUser;
};

export const changeCurrentUserPassword = async (
  currentPassword: string,
  newPassword: string
): Promise<'updated' | 'linked'> => {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('No authenticated user account found.');
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');

  if (hasPasswordProvider) {
    if (!currentPassword) {
      throw new Error('Current password is required to update password.');
    }
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
    return 'updated';
  }

  try {
    const cred = EmailAuthProvider.credential(user.email, newPassword);
    await linkWithCredential(user, cred);
    return 'linked';
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/requires-recent-login') {
      await reauthenticateWithPopup(user, basicGoogleProvider);
      const cred = EmailAuthProvider.credential(user.email, newPassword);
      await linkWithCredential(user, cred);
      return 'linked';
    }
    throw err;
  }
};

export const createStaffEmailAccount = async (
  emailOrEmpty: string,
  tempPassword: string,
  displayName: string,
  nic?: string
): Promise<{
  uid: string;
  email: string;
  authType: 'nic_password' | 'email';
  recovered?: boolean;
}> => {
  const secondaryName = 'staff-provisioner';
  const secondaryApp =
    getApps().find((a) => a.name === secondaryName) || initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);

  const useNicAuth = !emailOrEmpty.trim() && Boolean(nic?.trim());
  const targetAuthEmail = useNicAuth ? nicToAuthEmail(nic!) : emailOrEmpty.trim();
  const resolvedAuthType: 'nic_password' | 'email' =
    useNicAuth || isSyntheticNicEmail(targetAuthEmail) ? 'nic_password' : 'email';

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, targetAuthEmail, tempPassword);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim() });
    }
    if (!useNicAuth && !isSyntheticNicEmail(targetAuthEmail)) {
      await sendEmailVerification(cred.user).catch(() => undefined);
    }
    return {
      uid: cred.user.uid,
      email: cred.user.email || targetAuthEmail,
      authType: resolvedAuthType,
      recovered: false,
    };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/too-many-requests') {
      throw new Error(
        'Firebase Auth මගින් පැයකට / එක් IP ලිපිනයකින් නව ගිණුම් ~100ක් පමණක් සෑදීමට ඉඩ දෙන බැවින් තාවකාලිකව අවහිර වී ඇත. කරුණාකර පැය 1ක් පමණ රැඳී ඉතිරි නිලධාරීන් නැවත Upload කරන්න (නැතිනම් Mobile Hotspot වැනි වෙනත් අන්තර්ජාල සම්බන්ධතාවයකින් දැන්ම ඉතිරිය එක් කළ හැක). (Firebase: auth/too-many-requests)'
      );
    }
    if (code === 'auth/email-already-in-use') {
      const candidatePasswords = Array.from(
        new Set([tempPassword, 'Matara@2026'].filter((p) => Boolean(p && p.length >= 6)))
      );
      for (const pw of candidatePasswords) {
        try {
          const existingCred = await signInWithEmailAndPassword(secondaryAuth, targetAuthEmail, pw);
          if (displayName.trim() && existingCred.user.displayName !== displayName.trim()) {
            await updateProfile(existingCred.user, { displayName: displayName.trim() }).catch(
              () => undefined
            );
          }
          return {
            uid: existingCred.user.uid,
            email: existingCred.user.email || targetAuthEmail,
            authType: resolvedAuthType,
            recovered: true,
          };
        } catch (signInErr) {
          const siCode = (signInErr as { code?: string })?.code || '';
          if (siCode === 'auth/too-many-requests') {
            throw new Error(
              'Firebase Auth මගින් පැයකට / එක් IP ලිපිනයකින් නව ගිණුම් ~100ක් පමණක් සෑදීමට ඉඩ දෙන බැවින් තාවකාලිකව අවහිර වී ඇත. කරුණාකර පැය 1ක් පමණ රැඳී ඉතිරි නිලධාරීන් නැවත Upload කරන්න (නැතිනම් Mobile Hotspot වැනි වෙනත් අන්තර්ජාල සම්බන්ධතාවයකින් දැන්ම ඉතිරිය එක් කළ හැක). (Firebase: auth/too-many-requests)'
            );
          }
          if (
            siCode !== 'auth/wrong-password' &&
            siCode !== 'auth/invalid-credential' &&
            siCode !== 'auth/invalid-login-credentials'
          ) {
            throw signInErr;
          }
        }
      }
      throw new Error(
        `ගිණුම දැනටමත් පවතී (${nic || targetAuthEmail}) — නමුත් එම ගිණුමට වෙනත් මුරපදයක් (password) ඇත. කලින් භාවිතා කළ මුරපදය යොදා උත්සාහ කරන්න, නැතිනම් Firebase Console → Authentication වෙතින් එම ගිණුම Delete කර නැවත සාදන්න.`
      );
    }
    throw err;
  } finally {
    await signOut(secondaryAuth).catch(() => undefined);
  }
};

export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive',
] as const;

export const getGoogleDriveToken = (): string | null => inMemorySheetsToken;

export const clearGoogleDriveToken = (): void => {
  inMemorySheetsToken = null;
};

export const signInWithGoogleWorkspace = async (
  preferredEmail?: string
): Promise<{
  user: User;
  sheetsToken: string | null;
}> => {
  try {
    isSigningIn = true;
    const provider = new GoogleAuthProvider();
    for (const scope of GOOGLE_WORKSPACE_SCOPES) {
      provider.addScope(scope);
    }
    const hint = preferredEmail || auth.currentUser?.email || '';
    provider.setCustomParameters(
      hint
        ? { prompt: 'consent select_account', login_hint: hint }
        : { prompt: 'consent select_account' }
    );
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    inMemorySheetsToken = credential?.accessToken ?? null;
    return {
      user: result.user,
      sheetsToken: inMemorySheetsToken,
    };
  } finally {
    isSigningIn = false;
  }
};

export const connectGoogleDriveWithPopup = async (
  preferredEmail?: string
): Promise<string> => {
  const { sheetsToken } = await signInWithGoogleWorkspace(preferredEmail);
  if (!sheetsToken) {
    throw new Error('Failed to obtain Google Drive access token.');
  }
  return sheetsToken;
};

export const signOutUser = async () => {
  inMemorySheetsToken = null;
  await signOut(auth);
};

export const subscribeToAuth = (
  onChange: (user: User | null, isSigningInNow: boolean) => void
) => {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      inMemorySheetsToken = null;
    }
    onChange(user, isSigningIn);
  });
};

const quotaListeners = new Set<() => void>();
let quotaAlertNotified = false;

export function isFirestoreQuotaError(error: unknown): boolean {
  const code = String((error as { code?: string })?.code || '').toLowerCase();
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return (
    code === 'resource-exhausted' ||
    msg.includes('resource-exhausted') ||
    msg.includes('quota exceeded') ||
    msg.includes('exceeded your firestore quota')
  );
}

export function notifyQuotaExceeded(): void {
  quotaAlertNotified = true;
  quotaListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeQuotaExceeded(listener: () => void): () => void {
  quotaListeners.add(listener);
  if (quotaAlertNotified) {
    listener();
  }
  return () => {
    quotaListeners.delete(listener);
  };
}

// Startup Firestore connection check (deferred briefly so boot UI renders before probing)
async function testConnection() {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      notifyQuotaExceeded();
      return;
    }
    const msg = error instanceof Error ? error.message : String(error);
    if (
      msg.includes('the client is offline') ||
      msg.includes('Could not reach Cloud Firestore backend')
    ) {
      console.warn(
        'Firestore backend temporarily unreachable; client will reconnect automatically when network is healthy.'
      );
    }
  }
}
if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    void testConnection();
  }, 3000);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (isFirestoreQuotaError(error)) {
    notifyQuotaExceeded();
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
