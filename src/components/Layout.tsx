import { ReactNode, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, db, googleProvider } from '../lib/firebase';
import { LogOut, Home, BookOpen, BarChart3, Shield } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import SignInScreen, { CaseBuddyLogo } from './SignInScreen';
import { isUserAdmin } from '../lib/adminConfig';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';

interface LayoutProps {
  children: ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [signInError, setSignInError] = useState<string>('');
  const [isSigningIn, setIsSigningIn] = useState(false);

  const signInWithGoogle = async () => {
    setIsSigningIn(true);
    setSignInError('');
    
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
    } catch (error: any) {
      console.error('Sign-in error:', error);

      let errorMessage = 'Sign-in failed. ';
      
      switch (error.code) {
        case 'auth/popup-blocked':
          errorMessage += 'Please allow popups for this site and try again.';
          break;
        case 'auth/popup-closed-by-user':
          errorMessage += 'Sign-in was cancelled.';
          break;
        case 'auth/unauthorized-domain':
          errorMessage += 'This domain is not authorized. Please contact support.';
          break;
        case 'auth/operation-not-allowed':
          errorMessage += 'Google sign-in is not enabled. Please contact support.';
          break;
        case 'auth/invalid-api-key':
          errorMessage += 'Invalid API configuration. Please contact support.';
          break;
        case 'auth/network-request-failed':
          errorMessage += 'Network error. Please check your connection and try again.';
          break;
        default:
          errorMessage += `Please try again. (Error: ${error.code})`;
      }
      
      setSignInError(errorMessage);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading CaseBuddy...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <SignInScreen onSignIn={signInWithGoogle} isSigningIn={isSigningIn} error={signInError} />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Navigation */}
      <nav className="bg-white shadow-sm border-b">
        <div className="max-w-6xl mx-auto px-4">
          <div className="flex justify-between items-center h-16">
            <div className="flex min-w-0 items-center gap-2 sm:gap-6">
              <Link href="/" className="flex flex-shrink-0 items-center gap-2 text-xl font-bold text-blue-600 hover:text-blue-700 transition duration-200">
                <CaseBuddyLogo className="h-7 w-7" />
                <span>CaseBuddy</span>
              </Link>
              {/* Main sections. Labels collapse to icons on phones. */}
              <div className="flex items-center gap-1">
                {[
                  { href: '/', label: 'Today', icon: Home, active: router.pathname === '/' },
                  {
                    href: '/past-questions',
                    label: 'Past cases',
                    icon: BookOpen,
                    active: router.pathname === '/past-questions' || router.pathname.startsWith('/case/'),
                  },
                  { href: '/profile', label: 'My progress', icon: BarChart3, active: router.pathname === '/profile' },
                  ...(isUserAdmin(user.email)
                    ? [{ href: '/admin', label: 'Admin', icon: Shield, active: router.pathname === '/admin' }]
                    : []),
                ].map(({ href, label, icon: Icon, active }) => (
                  <Link
                    key={href}
                    href={href}
                    title={label}
                    aria-label={label}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition duration-200 ${
                      active ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                    }`}
                  >
                    <Icon size={18} />
                    <span className="hidden sm:inline">{label}</span>
                  </Link>
                ))}
              </div>
            </div>
            <div className="flex flex-shrink-0 items-center gap-2">
              <span className="hidden text-sm text-gray-600 lg:inline">{user.displayName?.split(' ')[0]}</span>
              <button
                onClick={handleSignOut}
                className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition duration-200"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut size={20} />
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 py-8">
        {children}
      </main>
    </div>
  );
}