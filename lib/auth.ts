import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { app, isFirebaseConfigured } from './firebase';

let authReadyPromise: Promise<string | null> | null = null;

/**
 * Resolves once the initial Firebase auth state is known AND an authenticated
 * user is available (anonymous sign-in is performed when needed).
 *
 * This is the single entry point used before starting ANY Firestore/RTDB
 * operation so reads/writes always run as an authenticated user. No-op on the
 * server and when Firebase is not configured (resolves null).
 *
 * Returns the current user id, or null when authentication is unavailable
 * (e.g. Anonymous Sign-In is disabled). The app still proceeds best-effort in
 * that case — public-read rules will allow catalog reads without auth.
 */
export function ensureAuthReady(): Promise<string | null> {
  if (typeof window === 'undefined' || !isFirebaseConfigured || !app) {
    return Promise.resolve(null);
  }

  const firebaseApp = app;

  if (!authReadyPromise) {
    authReadyPromise = new Promise<string | null>((resolve) => {
      const auth = getAuth(firebaseApp);

      const unsubscribe = onAuthStateChanged(
        auth,
        async (user) => {
          unsubscribe();
          if (user) {
            resolve(user.uid);
            return;
          }
          // No signed-in user yet — sign in anonymously so Firestore/RTDB
          // reads and writes pass the auth-gated security rules.
          try {
            const cred = await signInAnonymously(auth);
            resolve(cred.user.uid);
          } catch (err) {
            console.warn('Anonymous sign-in failed:', err);
            resolve(null);
          }
        },
        () => {
          unsubscribe();
          resolve(null);
        }
      );
    }).finally(() => {
      authReadyPromise = null;
    });
  }

  return authReadyPromise;
}

/**
 * Legacy alias used by write paths (Firestore/RTDB). Waits for the same
 * ready state as reads so the whole app shares one anonymous session.
 */
export function ensureSignedIn(): Promise<string | null> {
  return ensureAuthReady();
}