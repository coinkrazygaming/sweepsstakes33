import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getAuthHeader, getCurrentUser, logout, User } from "@/lib/auth";
import { Coins, Zap, History, LogOut } from "lucide-react";

interface WalletBalance {
  goldCoins: { balance: string; available: string; frozenBalance: string };
  sweepsCoins: { balance: string; available: string; frozenBalance: string };
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [balance, setBalance] = useState<WalletBalance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      const currentUser = await getCurrentUser();
      if (!currentUser) {
        navigate("/login");
        return;
      }
      setUser(currentUser);

      const response = await fetch("/api/wallet/balance", {
        headers: getAuthHeader() as HeadersInit,
      });

      if (response.ok) {
        const data = await response.json();
        setBalance(data.wallets);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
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
        <div className="text-center">
          <div className="text-5xl mb-4 animate-bounce">🎰</div>
          <p className="text-amber-400 text-lg">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-900 via-slate-900 to-purple-900">
      {/* Header */}
      <header className="bg-slate-900/80 border-b border-amber-500/30 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <span className="text-3xl">🎰</span>
              <div>
                <h1 className="text-2xl font-bold text-amber-400">SweepStakes</h1>
                <p className="text-gray-400 text-sm">
                  {user?.email || "Player"}
                </p>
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

        {/* Wallet Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {/* Gold Coins */}
          <div className="bg-gradient-to-br from-amber-600/20 via-amber-500/10 to-amber-400/5 border border-amber-500/30 rounded-2xl p-8 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="text-5xl">💰</div>
                <div>
                  <h2 className="text-gray-300 text-sm font-medium">
                    Gold Coins
                  </h2>
                  <p className="text-gray-500 text-xs">Play & Win</p>
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-4xl font-bold text-amber-400">
                {balance?.goldCoins
                  ? (BigInt(balance.goldCoins.balance) / 100n).toString()
                  : "0"}
              </p>
              <p className="text-gray-400 text-sm">
                Available:{" "}
                {balance?.goldCoins
                  ? (BigInt(balance.goldCoins.available) / 100n).toString()
                  : "0"}
              </p>
            </div>
            <button
              onClick={() => navigate("/shop")}
              className="mt-6 w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-900 font-bold py-2 rounded-lg transition"
            >
              Buy Coins
            </button>
          </div>

          {/* Sweeps Coins */}
          <div className="bg-gradient-to-br from-purple-600/20 via-purple-500/10 to-purple-400/5 border border-purple-500/30 rounded-2xl p-8 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="text-5xl">🎟️</div>
                <div>
                  <h2 className="text-gray-300 text-sm font-medium">
                    Sweeps Coins
                  </h2>
                  <p className="text-gray-500 text-xs">Redeem for Prizes</p>
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-4xl font-bold text-purple-400">
                {balance?.sweepsCoins
                  ? (BigInt(balance.sweepsCoins.balance) / 100n).toString()
                  : "0"}
              </p>
              <p className="text-gray-400 text-sm">
                Available:{" "}
                {balance?.sweepsCoins
                  ? (BigInt(balance.sweepsCoins.available) / 100n).toString()
                  : "0"}
              </p>
            </div>
            <button
              onClick={() => navigate("/redeem")}
              className="mt-6 w-full bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 text-white font-bold py-2 rounded-lg transition"
            >
              Redeem Now
            </button>
          </div>
        </div>

        {/* Games Section */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-6">Play Games</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Classic Slots */}
            <div
              onClick={() => navigate("/play/CLASSIC_SLOTS")}
              className="group cursor-pointer bg-slate-900/60 border border-slate-700 hover:border-amber-500/50 rounded-xl overflow-hidden transition-all duration-300 hover:shadow-xl hover:shadow-amber-500/20"
            >
              <div className="aspect-video bg-gradient-to-br from-red-600 to-red-800 flex items-center justify-center group-hover:scale-105 transition duration-300">
                <span className="text-6xl">🍒</span>
              </div>
              <div className="p-6">
                <h3 className="text-xl font-bold text-white mb-2">
                  Classic Slots
                </h3>
                <p className="text-gray-400 text-sm mb-4">
                  Traditional slot machine gameplay with big win potential
                </p>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-amber-400">Bet: 0.10 - 10.00 💰</span>
                  <span className="text-purple-400">RTP: 96%</span>
                </div>
              </div>
            </div>

            {/* Lucky Spins */}
            <div
              onClick={() => navigate("/play/LUCKY_SPINS")}
              className="group cursor-pointer bg-slate-900/60 border border-slate-700 hover:border-purple-500/50 rounded-xl overflow-hidden transition-all duration-300 hover:shadow-xl hover:shadow-purple-500/20"
            >
              <div className="aspect-video bg-gradient-to-br from-purple-600 to-purple-800 flex items-center justify-center group-hover:scale-105 transition duration-300">
                <span className="text-6xl">⭐</span>
              </div>
              <div className="p-6">
                <h3 className="text-xl font-bold text-white mb-2">
                  Lucky Spins
                </h3>
                <p className="text-gray-400 text-sm mb-4">
                  Fast-paced spinning action with frequent bonuses
                </p>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-amber-400">Bet: 0.05 - 5.00 💰</span>
                  <span className="text-purple-400">RTP: 95%</span>
                </div>
              </div>
            </div>

            {/* Diamond Rush */}
            <div
              onClick={() => navigate("/play/DIAMOND_RUSH")}
              className="group cursor-pointer bg-slate-900/60 border border-slate-700 hover:border-blue-500/50 rounded-xl overflow-hidden transition-all duration-300 hover:shadow-xl hover:shadow-blue-500/20"
            >
              <div className="aspect-video bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center group-hover:scale-105 transition duration-300">
                <span className="text-6xl">💎</span>
              </div>
              <div className="p-6">
                <h3 className="text-xl font-bold text-white mb-2">
                  Diamond Rush
                </h3>
                <p className="text-gray-400 text-sm mb-4">
                  Hunt for diamonds with 25 paylines and huge jackpots
                </p>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-amber-400">Bet: 0.20 - 20.00 💰</span>
                  <span className="text-purple-400">RTP: 97%</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <button
            onClick={() => navigate("/history")}
            className="flex items-center gap-3 p-6 bg-slate-900/60 border border-slate-700 hover:border-slate-600 rounded-xl transition group"
          >
            <History
              className="text-amber-400 group-hover:scale-110 transition"
              size={24}
            />
            <div className="text-left">
              <p className="text-white font-semibold">Game History</p>
              <p className="text-gray-400 text-sm">View your past games</p>
            </div>
          </button>

          <button
            onClick={() => navigate("/bonuses")}
            className="flex items-center gap-3 p-6 bg-slate-900/60 border border-slate-700 hover:border-slate-600 rounded-xl transition group"
          >
            <Zap
              className="text-purple-400 group-hover:scale-110 transition"
              size={24}
            />
            <div className="text-left">
              <p className="text-white font-semibold">Daily Bonus</p>
              <p className="text-gray-400 text-sm">Claim free coins</p>
            </div>
          </button>

          <button
            onClick={() => navigate("/referral")}
            className="flex items-center gap-3 p-6 bg-slate-900/60 border border-slate-700 hover:border-slate-600 rounded-xl transition group"
          >
            <Coins
              className="text-green-400 group-hover:scale-110 transition"
              size={24}
            />
            <div className="text-left">
              <p className="text-white font-semibold">Refer Friends</p>
              <p className="text-gray-400 text-sm">Earn rewards</p>
            </div>
          </button>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-12 py-6 border-t border-slate-700/50 text-center text-gray-400 text-sm">
        <div className="max-w-7xl mx-auto px-4">
          <p>© 2024 SweepStakes. All rights reserved. | <a href="#" className="text-amber-400 hover:text-amber-300">Terms</a> | <a href="#" className="text-amber-400 hover:text-amber-300">Privacy</a> | <a href="#" className="text-amber-400 hover:text-amber-300">Contact</a></p>
        </div>
      </footer>
    </div>
  );
}
