import { Router, Request, Response } from "express";
import { PrismaClient, CurrencyType } from "@prisma/client";
import { authMiddleware } from "./auth";
import {
  getWalletBalance,
  getTransactionHistory,
} from "../utils/wallet";

const prisma = new PrismaClient();
const router = Router();

/**
 * GET /api/wallet/balance
 * Get current wallet balance for authenticated user
 */
export const handleGetBalance = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Get both wallet balances
    const goldCoins = await getWalletBalance(userId, CurrencyType.GOLD_COINS);
    const sweepsCoins = await getWalletBalance(userId, CurrencyType.SWEEPS_COINS);

    res.json({
      wallets: {
        goldCoins,
        sweepsCoins,
      },
      totalGoldCoins: goldCoins.balance,
      totalSweepsCoins: sweepsCoins.balance,
    });
  } catch (error) {
    console.error("Get balance error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * GET /api/wallet/history
 * Get transaction history for authenticated user
 */
export const handleGetHistory = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const { entries, total } = await getTransactionHistory(userId, limit, offset);

    res.json({
      entries: entries.map((entry) => ({
        id: entry.id,
        transactionType: entry.transactionType,
        currencyType: entry.currencyType,
        amount: entry.amount.toString(),
        balanceBefore: entry.balanceBefore.toString(),
        balanceAfter: entry.balanceAfter.toString(),
        description: entry.description,
        createdAt: entry.createdAt,
      })),
      pagination: {
        total,
        limit,
        offset,
      },
    });
  } catch (error) {
    console.error("Get history error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * Attach authentication middleware to all routes
 */
router.use(authMiddleware);

/**
 * Register wallet routes
 */
router.get("/balance", handleGetBalance);
router.get("/history", handleGetHistory);

export default router;
