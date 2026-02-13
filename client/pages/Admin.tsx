import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getAuthHeader, getCurrentUser, User, logout } from "@/lib/auth";
import { LogOut, Users, TrendingUp, CreditCard, Zap } from "lucide-react";

interface DashboardMetrics {
  totalUsers: number;
  activeUsers: number;
  totalRevenue: string;
  coinLiabilities: {
    goldCoins: string;
    sweepsCoins: string;
  };
  redemptionLiability: string;
}

export default function AdminPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadAdminData();
  }, []);

  const loadAdminData = async () => {
    try {
      const currentUser = await getCurrentUser();
      if (!currentUser) {
        navigate("/login");
        return;
      }

      if (currentUser.role !== "ADMIN") {
        navigate("/dashboard");
        return;
      }

      setUser(currentUser);

      const response = await fetch("/api/admin/dashboard/metrics", {
        headers: getAuthHeader() as HeadersInit,
      });

      if (response.ok) {
        const data = await response.json();
        setMetrics(data.metrics);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin data");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-900 via-slate-900 to-purple-900 flex items-center justify-center">
        <p className="text-amber-400 text-lg">Loading admin panel...</p>
      </div>
    );
  }

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-900 via-slate-900 to-purple-900 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-red-400 mb-4">Access Denied</h1>
          <p className="text-gray-400 mb-6">You do not have admin access</p>
          <button
            onClick={() => navigate("/dashboard")}
            className="px-6 py-2 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold rounded-lg transition"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-900 via-slate-900 to-purple-900">
      {/* Header */}
      <header className="bg-slate-900/80 border-b border-red-500/30 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <span className="text-3xl">⚙️</span>
              <div>
                <h1 className="text-2xl font-bold text-red-400">Admin Panel</h1>
                <p className="text-gray-400 text-sm">{user.email}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 bg-red-900/20 hover:bg-red-900/40 border border-red-500/30 rounded-lg text-red-400 transition"
            >
              <LogOut size={18} />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-6 p-4 bg-red-900/30 border border-red-500/50 rounded-lg text-red-300">
            {error}
          </div>
        )}

        {/* Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8">
          <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">👥</span>
              <Users size={20} className="text-blue-400" />
            </div>
            <p className="text-gray-400 text-sm">Total Users</p>
            <p className="text-3xl font-bold text-white">
              {metrics?.totalUsers || 0}
            </p>
          </div>

          <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">🎮</span>
              <TrendingUp size={20} className="text-green-400" />
            </div>
            <p className="text-gray-400 text-sm">Active Users (30d)</p>
            <p className="text-3xl font-bold text-white">
              {metrics?.activeUsers || 0}
            </p>
          </div>

          <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">💵</span>
              <CreditCard size={20} className="text-yellow-400" />
            </div>
            <p className="text-gray-400 text-sm">Total Revenue</p>
            <p className="text-3xl font-bold text-yellow-400">
              $
              {metrics
                ? (BigInt(metrics.totalRevenue) / 100n).toString()
                : "0"}
            </p>
          </div>

          <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">💰</span>
              <Zap size={20} className="text-purple-400" />
            </div>
            <p className="text-gray-400 text-sm">Gold Coin Liability</p>
            <p className="text-2xl font-bold text-amber-400">
              {metrics
                ? (BigInt(metrics.coinLiabilities.goldCoins) / 100n).toString()
                : "0"}
            </p>
          </div>

          <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">🎟️</span>
              <Zap size={20} className="text-purple-400" />
            </div>
            <p className="text-gray-400 text-sm">Sweeps Liability</p>
            <p className="text-2xl font-bold text-purple-400">
              {metrics
                ? (BigInt(metrics.coinLiabilities.sweepsCoins) / 100n).toString()
                : "0"}
            </p>
          </div>
        </div>

        {/* Admin Functions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-6">
            <h2 className="text-xl font-bold text-white mb-4">Management</h2>
            <div className="space-y-2">
              <button
                onClick={() => navigate("/admin/users")}
                className="w-full p-3 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-white transition text-left"
              >
                👥 Manage Users
              </button>
              <button
                onClick={() => navigate("/admin/payments")}
                className="w-full p-3 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-white transition text-left"
              >
                💳 Payment Logs
              </button>
              <button
                onClick={() => navigate("/admin/redemptions")}
                className="w-full p-3 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-white transition text-left"
              >
                🎟️ Redemptions
              </button>
              <button
                onClick={() => navigate("/admin/logs")}
                className="w-full p-3 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-white transition text-left"
              >
                📋 Admin Logs
              </button>
            </div>
          </div>

          <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-6">
            <h2 className="text-xl font-bold text-white mb-4">Configuration</h2>
            <div className="space-y-2">
              <button
                onClick={() => navigate("/admin/rtp")}
                className="w-full p-3 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-white transition text-left"
              >
                🎰 Game RTP Settings
              </button>
              <button
                onClick={() => navigate("/admin/bonuses")}
                className="w-full p-3 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-white transition text-left"
              >
                🎁 Bonus Config
              </button>
              <button
                onClick={() => navigate("/admin/promo-codes")}
                className="w-full p-3 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-white transition text-left"
              >
                🎟️ Promo Codes
              </button>
              <button
                onClick={() => navigate("/admin/transactions")}
                className="w-full p-3 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-white transition text-left"
              >
                💳 Manual Transactions
              </button>
            </div>
          </div>
        </div>

        {/* Stats Section */}
        {metrics && (
          <div className="mt-8 bg-slate-900/60 border border-slate-700 rounded-xl p-6">
            <h2 className="text-xl font-bold text-white mb-4">Liabilities Overview</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <p className="text-gray-400 mb-2">Redemption Liability (Pending)</p>
                <p className="text-4xl font-bold text-purple-400">
                  {metrics
                    ? (BigInt(metrics.redemptionLiability) / 100n).toString()
                    : "0"}{" "}
                  🎟️
                </p>
                <p className="text-sm text-gray-500 mt-2">
                  Sweeps coins awaiting redemption
                </p>
              </div>
              <div>
                <p className="text-gray-400 mb-2">Total Platform Liability</p>
                <p className="text-4xl font-bold text-amber-400">
                  {metrics
                    ? (
                        BigInt(metrics.coinLiabilities.goldCoins) +
                        BigInt(metrics.coinLiabilities.sweepsCoins)
                      )
                        .toString()
                    : "0"}{" "}
                  💰
                </p>
                <p className="text-sm text-gray-500 mt-2">
                  Total coins in player wallets
                </p>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
