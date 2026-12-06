import { useCallback, useState } from 'react';
import { User, signInWithPopup } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';

const errorMessage = (code: string | undefined) => {
  const base = 'Sign-in failed. ';
  switch (code) {
    case 'auth/popup-blocked':
      return base + 'Please allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return base + 'Sign-in was cancelled.';
    case 'auth/unauthorized-domain':
      return base + 'This domain is not authorized. Please contact support.';
    case 'auth/operation-not-allowed':
      return base + 'Google sign-in is not enabled. Please contact support.';
    case 'auth/invalid-api-key':
      return base + 'Invalid API configuration. Please contact support.';
    case 'auth/network-request-failed':
      return base + 'Network error. Please check your connection and try again.';
    default:
      return base + `Please try again. (Error: ${code})`;
  }
};

/** Google sign-in (also creates the account on first use). Shared by the sign-in screen, landing page and public cases. */
export function useGoogleSignIn() {
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [error, setError] = useState('');

  /** Resolves to the signed-in user, or null if sign-in failed or was cancelled. */
  const signIn = useCallback(async (): Promise<User | null> => {
    setIsSigningIn(true);
    setError('');
    try {
      const result = await signInWithPopup(auth, googleProvider);

      // Keep the user document fresh. createdAt is written only the first time, so returning
      // users aren't counted as new sign-ups in the admin dashboard.
      const userRef = doc(db, 'users', result.user.uid);
      const existing = await getDoc(userRef);
      await setDoc(
        userRef,
        {
          uid: result.user.uid,
          email: result.user.email,
          displayName: result.user.displayName,
          photoURL: result.user.photoURL,
          lastLogin: serverTimestamp(),
          ...(existing.exists() ? {} : { createdAt: serverTimestamp() }),
        },
        { merge: true }
      );
      return result.user;
    } catch (err: any) {
      console.error('Sign-in error:', err);
      setError(errorMessage(err?.code));
      return null;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  return { signIn, isSigningIn, error };
}
