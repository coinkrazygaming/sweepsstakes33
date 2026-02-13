import "./global.css";

import { Toaster } from "@/components/ui/toaster";
import { createRoot } from "react-dom/client";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { getAccessToken, getCurrentUser, User } from "@/lib/auth";

// Pages
import LoginPage from "./pages/Login";
import SignupPage from "./pages/Signup";
import DashboardPage from "./pages/Dashboard";
import PlayGamePage from "./pages/PlayGame";
import AdminPage from "./pages/Admin";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

// Protected Route Component
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const [isAuth, setIsAuth] = useState<boolean | null>(null);

  useEffect(() => {
    const checkAuth = async () => {
      const token = getAccessToken();
      if (!token) {
        setIsAuth(false);
        return;
      }

      const user = await getCurrentUser();
      setIsAuth(!!user);
    };

    checkAuth();
  }, []);

  if (isAuth === null) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-900 via-slate-900 to-purple-900 flex items-center justify-center">
        <div className="text-center">
          <div className="text-5xl mb-4 animate-bounce">🎰</div>
          <p className="text-amber-400 text-lg">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuth) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

// Home Page redirect
function HomePage() {
  useEffect(() => {
    const checkAuth = async () => {
      const token = getAccessToken();
      if (token) {
        window.location.href = "/dashboard";
      } else {
        window.location.href = "/login";
      }
    };
    checkAuth();
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-900 via-slate-900 to-purple-900 flex items-center justify-center">
      <div className="text-center">
        <div className="text-5xl mb-4 animate-bounce">🎰</div>
        <p className="text-amber-400 text-lg">SweepStakes Social Casino</p>
      </div>
    </div>
  );
}

// Placeholder Component for future pages
function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-900 via-slate-900 to-purple-900">
      <header className="bg-slate-900/80 border-b border-amber-500/30 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <h1 className="text-2xl font-bold text-amber-400">SweepStakes</h1>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="text-center py-12">
          <h2 className="text-3xl font-bold text-white mb-4">{title}</h2>
          <p className="text-gray-400 mb-8">
            This page is coming soon! Feel free to ask me to build it.
          </p>
          <a
            href="/dashboard"
            className="inline-block px-6 py-3 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold rounded-lg transition"
          >
            Back to Dashboard
          </a>
        </div>
      </main>
    </div>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />

          {/* Protected Routes */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/play/:gameType"
            element={
              <ProtectedRoute>
                <PlayGamePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <AdminPage />
              </ProtectedRoute>
            }
          />

          {/* Placeholder Routes */}
          <Route
            path="/shop"
            element={<PlaceholderPage title="Buy Gold Coins" />}
          />
          <Route
            path="/redeem"
            element={<PlaceholderPage title="Redeem Sweeps Coins" />}
          />
          <Route
            path="/history"
            element={<PlaceholderPage title="Game History" />}
          />
          <Route
            path="/bonuses"
            element={<PlaceholderPage title="Daily Bonus" />}
          />
          <Route
            path="/referral"
            element={<PlaceholderPage title="Refer Friends" />}
          />
          <Route
            path="/sweeps-rules"
            element={<PlaceholderPage title="Sweepstakes Rules" />}
          />
          <Route
            path="/responsible-gaming"
            element={<PlaceholderPage title="Responsible Gaming" />}
          />
          <Route
            path="/terms"
            element={<PlaceholderPage title="Terms of Service" />}
          />

          {/* Catch-all */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

const rootElement = document.getElementById("root");
if (rootElement) {
  const root = createRoot(rootElement);
  root.render(<App />);
}
