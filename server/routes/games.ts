import { Router, Request, Response } from "express";
import { PrismaClient, GameType, GameResultType } from "@prisma/client";
import { authMiddleware } from "./auth";
import { deductFunds, addFunds, getWalletBalance } from "../utils/wallet";
import { CurrencyType, TransactionType } from "@prisma/client";
import { z } from "zod";
import crypto from "crypto";

const prisma = new PrismaClient();
const router = Router();

// Game configurations
const GAME_CONFIGS = {
  CLASSIC_SLOTS: {
    minBet: 10n,
    maxBet: 1000n,
    rtp: 0.96,
    paylines: 9,
  },
  LUCKY_SPINS: {
    minBet: 5n,
    maxBet: 500n,
    rtp: 0.95,
    paylines: 5,
  },
  DIAMOND_RUSH: {
    minBet: 20n,
    maxBet: 2000n,
    rtp: 0.97,
    paylines: 25,
  },
};

interface Reel {
  symbols: string[];
}

interface GameResultData {
  reels: Reel[];
  multiplier: number;
  payout: bigint;
  resultType: GameResultType;
}

/**
 * Generate provably fair RNG
 */
function generateRNG(seed: string): number {
  // Use SHA256 hash of seed to generate deterministic "random" number
  const hash = crypto.createHash("sha256").update(seed).digest("hex");
  // Convert hex to number between 0 and 1
  return parseInt(hash.substring(0, 8), 16) / 0xffffffff;
}

/**
 * Get RTP adjustment for a game
 */
async function getRTPAdjustment(gameType: GameType): Promise<number> {
  const config = await prisma.rTPConfiguration.findUnique({
    where: { gameType },
  });
  return config?.currentRTP ?? (GAME_CONFIGS[gameType as keyof typeof GAME_CONFIGS]?.rtp || 0.96);
}

/**
 * Simulate classic slots game result
 */
function simulateClassicSlots(rng: number, rtp: number): GameResultData {
  // Simple slot logic - 3 reels with symbols
  const symbols = ["🍒", "🍊", "🍋", "🍌", "⭐", "💎"];
  const reels: Reel[] = [];

  // Generate 3 reels
  for (let i = 0; i < 3; i++) {
    reels.push({
      symbols: symbols,
    });
  }

  // Determine result based on RNG and RTP
  const resultChance = rng;
  let resultType: GameResultType = "LOSS";
  let multiplier = 0;

  if (resultChance < rtp * 0.7) {
    resultType = "SMALL_WIN";
    multiplier = 1.5 + Math.random() * 1.5;
  } else if (resultChance < rtp * 0.95) {
    resultType = "BIG_WIN";
    multiplier = 3 + Math.random() * 4;
  } else if (resultChance < rtp * 0.98) {
    resultType = "JACKPOT";
    multiplier = 10 + Math.random() * 10;
  }

  const payout = multiplier > 0 ? BigInt(Math.floor(multiplier * 100)) : 0n;

  return { reels, multiplier, payout, resultType };
}

/**
 * Simulate lucky spins game result
 */
function simulateLuckySpins(rng: number, rtp: number): GameResultData {
  const reels: Reel[] = [{ symbols: ["1", "2", "3", "4", "5"] }];

  let resultType: GameResultType = "LOSS";
  let multiplier = 0;

  if (rng < rtp * 0.75) {
    resultType = "SMALL_WIN";
    multiplier = 1 + Math.random() * 2;
  } else if (rng < rtp * 0.97) {
    resultType = "BIG_WIN";
    multiplier = 2.5 + Math.random() * 3.5;
  } else {
    resultType = "BONUS_TRIGGERED";
    multiplier = 5;
  }

  const payout = multiplier > 0 ? BigInt(Math.floor(multiplier * 50)) : 0n;

  return { reels, multiplier, payout, resultType };
}

/**
 * Simulate diamond rush game result
 */
function simulateDiamondRush(rng: number, rtp: number): GameResultData {
  const reels: Reel[] = [
    { symbols: ["💎", "💎", "💎", "💎", "💎"] },
    { symbols: ["👑", "👑", "👑", "👑", "👑"] },
  ];

  let resultType: GameResultType = "LOSS";
  let multiplier = 0;

  if (rng < rtp * 0.65) {
    resultType = "SMALL_WIN";
    multiplier = 0.8 + Math.random();
  } else if (rng < rtp * 0.92) {
    resultType = "BIG_WIN";
    multiplier = 2 + Math.random() * 5;
  } else if (rng < rtp * 0.99) {
    resultType = "JACKPOT";
    multiplier = 15 + Math.random() * 10;
  } else {
    resultType = "BONUS_TRIGGERED";
    multiplier = 25;
  }

  const payout = multiplier > 0 ? BigInt(Math.floor(multiplier * 100)) : 0n;

  return { reels, multiplier, payout, resultType };
}

/**
 * POST /api/games/spin
 * Play a game spin
 */
export const handleSpin = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { gameType, bet } = req.body;

    // Validate game type
    if (!Object.keys(GAME_CONFIGS).includes(gameType)) {
      return res.status(400).json({ error: "Invalid game type" });
    }

    const config = GAME_CONFIGS[gameType as keyof typeof GAME_CONFIGS];
    const betAmount = BigInt(bet);

    // Validate bet
    if (betAmount < config.minBet || betAmount > config.maxBet) {
      return res.status(400).json({
        error: `Bet must be between ${config.minBet} and ${config.maxBet}`,
      });
    }

    // Check balance
    const balance = await getWalletBalance(userId, CurrencyType.GOLD_COINS);
    if (balance.available < betAmount) {
      return res.status(400).json({ error: "Insufficient balance" });
    }

    // Create game session
    const session = await prisma.gameSession.create({
      data: {
        userId,
        gameType: gameType as GameType,
        betAmount,
        status: "ACTIVE",
      },
    });

    // Deduct bet from wallet
    const deductResult = await deductFunds({
      userId,
      currencyType: CurrencyType.GOLD_COINS,
      amount: -betAmount, // Negative for deduction
      transactionType: TransactionType.GAME_SPIN,
      description: `${gameType} spin (bet: ${betAmount})`,
      relatedId: session.id,
      relatedType: "GAME_SESSION",
    });

    // Generate seed from session ID and timestamp
    const seed = `${session.id}-${Date.now()}`;
    const rng = generateRNG(seed);

    // Get RTP adjustment
    const rtp = await getRTPAdjustment(gameType as GameType);

    // Simulate game
    let gameResult: GameResultData;
    switch (gameType) {
      case "CLASSIC_SLOTS":
        gameResult = simulateClassicSlots(rng, rtp);
        break;
      case "LUCKY_SPINS":
        gameResult = simulateLuckySpins(rng, rtp);
        break;
      case "DIAMOND_RUSH":
        gameResult = simulateDiamondRush(rng, rtp);
        break;
      default:
        return res.status(400).json({ error: "Invalid game type" });
    }

    // Handle payout
    let payout = 0n;
    if (gameResult.payout > 0n) {
      // Calculate actual payout
      payout = (betAmount * gameResult.payout) / 100n;

      // Add to wallet
      await addFunds({
        userId,
        currencyType: CurrencyType.GOLD_COINS,
        amount: payout,
        transactionType: TransactionType.GAME_WIN,
        description: `${gameType} win (${gameResult.resultType})`,
        relatedId: session.id,
        relatedType: "GAME_SESSION",
      });

      // Handle bonus coin awards
      if (
        gameResult.resultType === "JACKPOT" ||
        gameResult.resultType === "BONUS_TRIGGERED"
      ) {
        const bonusAmount = (payout / 10n) | 0n; // 10% bonus sweeps coins
        await addFunds({
          userId,
          currencyType: CurrencyType.SWEEPS_COINS,
          amount: bonusAmount,
          transactionType: TransactionType.BONUS,
          description: `Bonus coins from ${gameResult.resultType}`,
          relatedId: session.id,
          relatedType: "GAME_SESSION",
        });
      }
    }

    // Record game result
    const result = await prisma.gameResult.create({
      data: {
        userId,
        gameSessionId: session.id,
        gameType: gameType as GameType,
        rngSeed: seed,
        rngOutput: JSON.stringify(gameResult.reels),
        multiplier: gameResult.multiplier,
        payout,
        resultType: gameResult.resultType,
        rtpAdjustment: rtp,
      },
    });

    // Complete session
    await prisma.gameSession.update({
      where: { id: session.id },
      data: { status: "COMPLETED", completedAt: new Date() },
    });

    // Get updated balance
    const newBalance = await getWalletBalance(userId, CurrencyType.GOLD_COINS);

    res.json({
      session: {
        id: session.id,
        gameType,
        bet: betAmount.toString(),
        status: "COMPLETED",
      },
      result: {
        type: gameResult.resultType,
        multiplier: gameResult.multiplier,
        payout: payout.toString(),
        reels: gameResult.reels,
      },
      balance: {
        goldCoins: newBalance.balance.toString(),
        available: newBalance.available.toString(),
      },
    });
  } catch (error) {
    console.error("Spin error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * GET /api/games/history
 * Get game history for authenticated user
 */
export const handleGameHistory = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const results = await prisma.gameResult.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    });

    const total = await prisma.gameResult.count({ where: { userId } });

    res.json({
      results: results.map((r) => ({
        id: r.id,
        gameType: r.gameType,
        resultType: r.resultType,
        multiplier: r.multiplier,
        payout: r.payout.toString(),
        createdAt: r.createdAt,
      })),
      pagination: { total, limit, offset },
    });
  } catch (error) {
    console.error("Game history error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * GET /api/games/config
 * Get game configurations (public)
 */
export const handleGameConfig = async (_req: Request, res: Response) => {
  try {
    const configs = await Promise.all(
      Object.entries(GAME_CONFIGS).map(async ([gameType, config]) => {
        const rtp = await getRTPAdjustment(gameType as GameType);
        return {
          gameType,
          minBet: config.minBet.toString(),
          maxBet: config.maxBet.toString(),
          rtp,
        };
      })
    );

    res.json({ games: configs });
  } catch (error) {
    console.error("Game config error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * Attach authentication middleware
 */
router.use(authMiddleware);

/**
 * Register game routes
 */
router.post("/spin", handleSpin);
router.get("/history", handleGameHistory);

/**
 * Public routes (no auth required)
 */
router.get("/config", handleGameConfig);

export default router;
