/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useState, useEffect, lazy, Suspense } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from './firebase';
import { syncProviderProfile } from './lib/providerProfile';
import { doc, getDoc, getDocFromServer } from 'firebase/firestore';
import { UserProfile } from './types';
import { isInstalledApp, homeRouteFor } from './lib/appMode';
import { isBlockedAccount, type AccountRecord } from './lib/accountStatus';
import AccountBlockedScreen from './components/AccountBlockedScreen';

// Pages
import LandingPage from './pages/LandingPage';
const Dashboard = lazy(() => import('./pages/Dashboard'));
const ProviderDashboard = lazy(() => import('./pages/ProviderDashboard'));
const ProviderServices = lazy(() => import('./pages/ProviderServices'));
const ProviderMyServices = lazy(() => import('./pages/ProviderMyServices'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const PremiumPage = lazy(() => import('./pages/PremiumPage'));
const BlogPage = lazy(() => import('./pages/BlogPage'));
const ClientTasks = lazy(() => import('./pages/ClientTasks'));
const RequestServicePage = lazy(() => import('./pages/RequestServicePage'));

// Components
import { rememberSignIn } from './lib/signedInBefore';
import Navbar from './components/Navbar';
import AddPhonePrompt from './components/AddPhonePrompt';
import ChargeGate from './components/ChargeGate';
import { InstallPrompt } from './components/InstallPrompt';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { useNotifications } from './hooks/useNotifications';

function NavbarWrapper({ user, hideNavbar }: { user: UserProfile | null; hideNavbar: boolean }) {
  const location = useLocation();
  // The header only remains on the first landing page
  if (location.pathname !== '/' || hideNavbar) {
    return null;
  }
  return <Navbar user={user} />;
}

const queryClient = new QueryClient();

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  // Suspended or closed by an admin (src/lib/accountStatus.ts): shown a notice instead of the app.
  const [blocked, setBlocked] = useState<AccountRecord | null>(null);

  const [hideNavbar, setHideNavbar] = useState(false);

  useNotifications(user);

  useEffect(() => {
    // Validate connection to Firestore
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'health-check', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration or network status.");
        }
      }
    };
    testConnection();

    // Only real Firebase sign-ins count. Clear any old pretend session left by the removed
    // "Sign in with Apple" shortcut so it can't stand in for a real account.
    try { localStorage.removeItem('taskmolly_mock_user'); } catch { /* storage unavailable */ }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser) {
          rememberSignIn();
          const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
          if (userDoc.exists()) {
            const profile = userDoc.data() as UserProfile;
            if (isBlockedAccount(profile as AccountRecord)) {
              setBlocked({ ...(profile as AccountRecord), uid: firebaseUser.uid });
              setUser(null);
              return;
            }
            setBlocked(null);
            setUser(profile);
            // Keep the public provider profile (what clients can see) in step.
            if (profile.role === 'tasker') {
              syncProviderProfile(firebaseUser.uid).catch(err => console.warn('Could not update public profile:', err));
            }
          } else {
            console.warn("Auth user found but no user document exists");
            setUser(null);
          }
        } else {
          setBlocked(null);
          setUser(null);
        }
      } catch (err) {
        console.error("Auth state processing error:", err);
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[100dvh] bg-primary-bg">
        <div className="w-12 h-12 border-4 border-accent-gold border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (blocked) return <AccountBlockedScreen account={blocked} />;

  return (
    <QueryClientProvider client={queryClient}>
      <Toaster position="top-right" richColors />
      <InstallPrompt />
      <Router>
        <div className="min-h-[100dvh] bg-primary-bg no-scrollbar overflow-y-auto">
          <NavbarWrapper user={user} hideNavbar={hideNavbar} />
          {user && <ChargeGate user={user} />}
          {user && <AddPhonePrompt user={user} onSaved={(changes) => setUser({ ...user, ...changes })} />}
          <Suspense fallback={
            <div className="flex items-center justify-center min-h-[60vh]">
              <div className="w-10 h-10 border-3 border-accent-gold border-t-transparent rounded-full animate-spin"></div>
            </div>
          }>
            <Routes>
              {/* Website: always the first landing page. Installed app: signed-in people go to their dashboard. */}
              <Route
                path="/"
                element={(() => {
                  const to = homeRouteFor(user, isInstalledApp());
                  return to ? <Navigate to={to} replace /> : <LandingPage setHideNavbar={setHideNavbar} />;
                })()}
              />
              <Route path="/request" element={<RequestServicePage />} />
              <Route 
                path="/auth" 
                element={user ? <Navigate to={user.role === 'tasker' ? '/provider-dashboard' : '/dashboard'} replace /> : <AuthPage />} 
              />
              <Route 
                path="/dashboard" 
                element={user ? <Dashboard user={user} /> : <Navigate to="/auth" replace />} 
              />
              <Route 
                path="/tasks" 
                element={user ? <ClientTasks user={user} /> : <Navigate to="/auth" replace />} 
              />
              <Route 
                path="/provider-dashboard" 
                element={user ? <ProviderDashboard user={user} /> : <Navigate to="/auth" replace />} 
              />
              <Route 
                path="/provider-services" 
                element={user ? <ProviderServices user={user} /> : <Navigate to="/auth" replace />} 
              />
              <Route 
                path="/provider-my-services" 
                element={user ? <ProviderMyServices user={user} /> : <Navigate to="/auth" replace />} 
              />
              <Route 
                path="/my-services" 
                element={user ? <ProviderMyServices user={user} /> : <Navigate to="/auth" replace />} 
              />
              {/* task-molly premium: the concierge placard (opened from "Premium" in the top bar) */}
              <Route path="/premium" element={<PremiumPage />} />
              <Route path="/providers" element={<Navigate to="/premium" replace />} />
              {/* The old Socket.IO chat page is gone; task chat lives on each task (src/lib/taskChat.ts). */}
              <Route path="/chat/:jobId" element={<Navigate to="/dashboard" replace />} />
              <Route 
                path="/blog" 
                element={<BlogPage />} 
              />
              {/* The admin screens live on the separate admin site (admin/), not in this app. */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </div>
      </Router>
    </QueryClientProvider>
  );
}
