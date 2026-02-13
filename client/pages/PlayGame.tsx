import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getAuthHeader } from "@/lib/auth";
import { ChevronLeft } from "lucide-react";

interface GameResult {
  session: { id: string; gameType: string; bet: string; status: string };
  result: {
    type: string;
    multiplier: number;
    payout: string;
    reels: any[];
  };
  balance: { goldCoins: string; available: string };
}

export default function PlayGamePage() {
  const navigate = useNavigate();
  const { gameType } = useParams<{ gameType: string }>();
  const [balance, setBalance] = useState(0n);
  const [bet, setBet] = useState("100");
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastResult, setLastResult] = useState<GameResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadBalance();
  }, []);

  const loadBalance = async () => {
    try {
      const response = await fetch("/api/wallet/balance", {
        headers: getAuthHeader() as HeadersInit,
      });

      if (response.ok) {
        const data = await response.json();
        setBalance(BigInt(data.wallets.goldCoins.balance));
      }
    } catch (err) {
      setError("Failed to load balance");
    } finally {
      setLoading(false);
    }
  };

  const handleSpin = async () => {
    setError("");
    const betAmount = BigInt(bet);

    if (betAmount <= 0n) {
      setError("Bet amount must be greater than 0");
      return;
    }

    if (betAmount > balance) {
      setError("Insufficient balance");
      return;
    }

    setIsSpinning(true);

    try {
      const response = await fetch("/api/games/spin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(getAuthHeader() as HeadersInit),
        },
        body: JSON.stringify({
          gameType,
          bet: bet,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        setError(data.error || "Spin failed");
        return;
      }

      const result = await response.json();
      setLastResult(result);
      setBalance(BigInt(result.balance.goldCoins));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Spin failed");
    } finally {
      setIsSpinning(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-900 via-slate-900 to-purple-900 flex items-center justify-center">
        <p className="text-amber-400">Loading game...</p>
      </div>
    );
  }

  const gameNames: Record<string, string> = {
    CLASSIC_SLOTS: "Classic Slots 🍒",
    LUCKY_SPINS: "Lucky Spins ⭐",
    DIAMOND_RUSH: "Diamond Rush 💎",
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-900 via-slate-900 to-purple-900">
      {/* Header */}
      <header className="bg-slate-900/80 border-b border-amber-500/30 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <button
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2 text-gray-300 hover:text-amber-400 transition"
          >
            <ChevronLeft size={24} />
            Back
          </button>
          <h1 className="text-2xl font-bold text-amber-400">
            {gameNames[gameType || ""] || gameType}
          </h1>
          <div className="text-amber-400 font-bold">
            💰 {(balance / 100n).toString()}
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        {error && (
          <div className="mb-6 p-4 bg-red-900/30 border border-red-500/50 rounded-lg text-red-300">
            {error}
          </div>
        )}

        {/* Game Area */}
        <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-8 mb-8">
          {/* Game Display */}
          <div className="bg-gradient-to-b from-slate-800 to-slate-900 rounded-xl p-8 mb-6 min-h-64 flex items-center justify-center border border-slate-700">
            {lastResult ? (
              <div className="text-center">
                <p className="text-6xl mb-4 animate-bounce">
                  {lastResult.result.type === "LOSS"
                    ? "😢"
                    : lastResult.result.type === "SMALL_WIN"
                      ? "👍"
                      : lastResult.result.type === "BIG_WIN"
                        ? "🎉"
                        : "🤯"}
                </p>
                <h2 className="text-3xl font-bold text-amber-400 mb-2">
                  {lastResult.result.type === "LOSS"
                    ? "No Win"
                    : lastResult.result.type.replace("_", " ")}
                </h2>
                {BigInt(lastResult.result.payout) > 0n && (
                  <p className="text-2xl text-green-400 font-bold">
                    +💰 {(BigInt(lastResult.result.payout) / 100n).toString()}
                  </p>
                )}
              </div>
            ) : (
              <div className="text-center">
                <p className="text-6xl mb-4">🎰</p>
                <p className="text-gray-400">Click "Spin" to play</p>
              </div>
            )}
          </div>

          {/* Bet Controls */}
          <div className="space-y-4 mb-6">
            <div>
              <label className="block text-gray-300 font-medium mb-2">
                Bet Amount (in cents)
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={bet}
                  onChange={(e) => setBet(e.target.value)}
                  disabled={isSpinning}
                  className="flex-1 px-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 disabled:opacity-50"
                  min="1"
                  max={balance.toString()}
                />
                <button
                  onClick={() => setBet((balance / 10n).toString())}
                  disabled={isSpinning}
                  className="px-4 py-3 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-white transition disabled:opacity-50"
                >
                  Max
                </button>
              </div>
              <div className="flex gap-2 mt-2">
                {["10", "50", "100", "500"].map((amount) => (
                  <button
                    key={amount}
                    onClick={() => setBet(amount)}
                    disabled={isSpinning || BigInt(amount) > balance}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-sm text-gray-300 transition disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    {amount}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Spin Button */}
          <button
            onClick={handleSpin}
            disabled={isSpinning || BigInt(bet) > balance}
            className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-900 font-bold py-4 rounded-lg text-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSpinning ? "SPINNING..." : "SPIN NOW"}
          </button>
        </div>

        {/* Info Section */}
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div className="bg-slate-900/60 border border-slate-700 rounded-lg p-4">
            <p className="text-gray-400 mb-1">Current Balance</p>
            <p className="text-2xl font-bold text-amber-400">
              {(balance / 100n).toString()} 💰
            </p>
          </div>
          <div className="bg-slate-900/60 border border-slate-700 rounded-lg p-4">
            <p className="text-gray-400 mb-1">Current Bet</p>
            <p className="text-2xl font-bold text-purple-400">
              {(BigInt(bet) / 100n).toString()} 💰
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
