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

// Pages
import LandingPage from './pages/LandingPage';
const ClientHome = lazy(() => import('./pages/ClientHome'));
const ClientForum = lazy(() => import('./pages/ClientForum'));
const ClientProfile = lazy(() => import('./pages/ClientProfile'));
const ProviderHome = lazy(() => import('./pages/ProviderHome'));
const ProviderProfile = lazy(() => import('./pages/ProviderProfile'));
const ProviderServices = lazy(() => import('./pages/ProviderServices'));
const ProviderMyServices = lazy(() => import('./pages/ProviderMyServices'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const PremiumPage = lazy(() => import('./pages/PremiumPage'));
const BlogPage = lazy(() => import('./pages/BlogPage'));
const ClientTasks = lazy(() => import('./pages/ClientTasks'));
const RequestServicePage = lazy(() => import('./pages/RequestServicePage'));

// Components
import Navbar from './components/Navbar';
import ClientLayout, { PostedRequests } from './components/ClientLayout';
import ProviderLayout from './components/ProviderLayout';
import { InstallPrompt } from './components/InstallPrompt';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { useNotifications } from './hooks/useNotifications';

function NavbarWrapper({ user, hideNavbar }: { user: UserProfile | null; hideNavbar: boolean }) {
  const location = useLocation();
  // The header only remains on the first landing page. Signed-in people get their own home
  // there instead, with its own header (AppFrame).
  if (location.pathname !== '/' || hideNavbar || user) {
    return null;
  }
  return <Navbar />;
}

const queryClient = new QueryClient();

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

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
          const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
          if (userDoc.exists()) {
            const profile = userDoc.data() as UserProfile;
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

  return (
    <QueryClientProvider client={queryClient}>
      <Toaster position="top-right" richColors />
      <InstallPrompt />
      <Router>
        <div className="min-h-[100dvh] bg-primary-bg no-scrollbar overflow-y-auto">
          <NavbarWrapper user={user} hideNavbar={hideNavbar} />
          <Suspense fallback={
            <div className="flex items-center justify-center min-h-[60vh]">
              <div className="w-10 h-10 border-3 border-accent-gold border-t-transparent rounded-full animate-spin"></div>
            </div>
          }>
            <Routes>
              {/* Everyone signed in has one home at "/", with the rest of their pages around it. */}
              {!user && <Route path="/" element={<LandingPage setHideNavbar={setHideNavbar} />} />}
              {!user && (
                <Route element={<Navigate to="/auth" />}>
                  <Route path="/tasks" />
                  <Route path="/profile" />
                  <Route path="/provider-services" />
                  <Route path="/provider-my-services" />
                  <Route path="/my-services" />
                </Route>
              )}
              {user && user.role !== 'tasker' && (
                <Route element={<ClientLayout user={user} />}>
                  <Route path="/" element={<ClientHome />} />
                  <Route path="/tasks" element={<ClientTasks />} />
                  <Route path="/forum" element={<ClientForum />} />
                  <Route path="/profile" element={<ClientProfile />} />
                </Route>
              )}
              {user?.role === 'tasker' && (
                <Route element={<ProviderLayout user={user} />}>
                  <Route path="/" element={<ProviderHome />} />
                  <Route path="/provider-services" element={<ProviderServices />} />
                  <Route path="/provider-my-services" element={<ProviderMyServices />} />
                  <Route path="/my-services" element={<Navigate to="/provider-my-services" replace />} />
                  <Route path="/forum" element={<ClientForum />} />
                  <Route path="/profile" element={<ProviderProfile />} />
                  {/* Requests a provider posted for themselves, as anyone else's client. */}
                  <Route element={<PostedRequests user={user} />}>
                    <Route path="/tasks" element={<ClientTasks />} />
                  </Route>
                </Route>
              )}
              <Route path="/request" element={<RequestServicePage />} />
              <Route 
                path="/auth" 
                element={user ? <Navigate to="/" /> : <AuthPage />} 
              />
              {/* The old separate dashboard pages. Sign-in and saved links still come here. */}
              <Route element={<Navigate to={user ? '/' : '/auth'} replace />}>
                <Route path="/dashboard" />
                <Route path="/provider-dashboard" />
              </Route>
              {/* task-molly premium: the concierge placard (opened from the pen icon) */}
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
