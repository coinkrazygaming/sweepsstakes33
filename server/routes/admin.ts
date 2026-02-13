import { Router, Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { authMiddleware, adminMiddleware } from "./auth";
import { CurrencyType, TransactionType, AdminAction } from "@prisma/client";
import { addFunds, deductFunds } from "../utils/wallet";
import { z } from "zod";

const prisma = new PrismaClient();
const router = Router();

const ManualTransactionSchema = z.object({
  userId: z.string(),
  currencyType: z.enum(["GOLD_COINS", "SWEEPS_COINS"]),
  amount: z.string(),
  reason: z.string(),
});

const RTPAdjustmentSchema = z.object({
  gameType: z.enum(["CLASSIC_SLOTS", "LUCKY_SPINS", "DIAMOND_RUSH"]),
  rtp: z.number().min(0.85).max(0.98),
});

/**
 * GET /api/admin/dashboard/metrics
 * Get dashboard metrics
 */
export const handleDashboardMetrics = async (
  _req: Request,
  res: Response
) => {
  try {
    // Total users
    const totalUsers = await prisma.user.count();

    // Active users (logged in last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const activeUsers = await prisma.gameResult.findMany({
      where: {
        createdAt: {
          gte: thirtyDaysAgo,
        },
      },
      distinct: ["userId"],
    }).then((results) => results.length);

    // Total revenue
    const payments = await prisma.payment.findMany({
      where: { status: "COMPLETED" },
    });
    const totalRevenue = payments.reduce(
      (sum, p) => sum + BigInt(p.amount),
      0n
    );

    // Calculate coin liabilities
    const goldCoinWallets = await prisma.wallet.findMany({
      where: { currencyType: CurrencyType.GOLD_COINS },
    });
    const goldCoinLiability = goldCoinWallets.reduce(
      (sum, w) => sum + w.balance,
      0n
    );

    const sweepsCoinWallets = await prisma.wallet.findMany({
      where: { currencyType: CurrencyType.SWEEPS_COINS },
    });
    const sweepsCoinLiability = sweepsCoinWallets.reduce(
      (sum, w) => sum + w.balance,
      0n
    );

    // Redemption liability (pending + approved redemptions)
    const pendingRedemptions = await prisma.redemption.findMany({
      where: {
        status: {
          in: ["PENDING", "APPROVED"],
        },
      },
    });
    const redemptionLiability = pendingRedemptions.reduce(
      (sum, r) => sum + r.sweepsCoinsRequested,
      0n
    );

    res.json({
      metrics: {
        totalUsers,
        activeUsers,
        totalRevenue: totalRevenue.toString(),
        coinLiabilities: {
          goldCoins: goldCoinLiability.toString(),
          sweepsCoins: sweepsCoinLiability.toString(),
        },
        redemptionLiability: redemptionLiability.toString(),
      },
    });
  } catch (error) {
    console.error("Dashboard metrics error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * GET /api/admin/users
 * List all users with pagination
 */
export const handleListUsers = async (req: Request, res: Response) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const users = await prisma.user.findMany({
      skip: offset,
      take: limit,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        emailVerified: true,
        kycStatus: true,
        restrictedState: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const total = await prisma.user.count();

    res.json({ users, pagination: { total, limit, offset } });
  } catch (error) {
    console.error("List users error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * POST /api/admin/users/:userId/restrict
 * Restrict a user account
 */
export const handleRestrictUser = async (req: Request, res: Response) => {
  try {
    const adminId = (req as any).user?.userId;
    const { userId } = req.params;
    const { reason } = req.body;

    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        restrictedState: true,
        restrictedReason: reason || "Account restricted",
      },
    });

    await prisma.adminLog.create({
      data: {
        adminId,
        action: AdminAction.USER_RESTRICTED,
        description: `Restricted user: ${user.email}`,
        targetUser: userId,
        metadata: JSON.stringify({ reason }),
      },
    });

    res.json({ message: "User restricted", user });
  } catch (error) {
    console.error("Restrict user error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * POST /api/admin/transactions/manual
 * Manual credit or debit for user account
 */
export const handleManualTransaction = async (req: Request, res: Response) => {
  try {
    const adminId = (req as any).user?.userId;
    const data = ManualTransactionSchema.parse(req.body);

    const amount = BigInt(data.amount);
    const isCredit = amount > 0;

    const transactionType = isCredit ? "MANUAL_CREDIT" : "MANUAL_DEBIT";

    const result = isCredit
      ? await addFunds({
          userId: data.userId,
          currencyType: data.currencyType as CurrencyType,
          amount,
          transactionType: transactionType as TransactionType,
          description: data.reason,
          createdBy: adminId,
        })
      : await deductFunds({
          userId: data.userId,
          currencyType: data.currencyType as CurrencyType,
          amount, // amount is already negative for deduction
          transactionType: transactionType as TransactionType,
          description: data.reason,
          createdBy: adminId,
        });

    await prisma.adminLog.create({
      data: {
        adminId,
        action: isCredit ? AdminAction.MANUAL_CREDIT : AdminAction.MANUAL_DEBIT,
        description: `${isCredit ? "Credited" : "Debited"} ${amount} ${data.currencyType} - ${data.reason}`,
        targetUser: data.userId,
        metadata: JSON.stringify({ amount, currencyType: data.currencyType }),
      },
    });

    res.json({ message: "Transaction completed", transaction: result });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error("Manual transaction error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * GET /api/admin/payments
 * Get payment logs
 */
export const handlePaymentLogs = async (req: Request, res: Response) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const payments = await prisma.payment.findMany({
      skip: offset,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: { id: true, email: true },
        },
      },
    });

    const total = await prisma.payment.count();

    res.json({
      payments: payments.map((p) => ({
        id: p.id,
        userId: p.userId,
        userEmail: p.user.email,
        amount: p.amount.toString(),
        status: p.status,
        squarePaymentId: p.squarePaymentId,
        createdAt: p.createdAt,
      })),
      pagination: { total, limit, offset },
    });
  } catch (error) {
    console.error("Payment logs error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * POST /api/admin/rtp/adjust
 * Adjust RTP for games
 */
export const handleRTPAdjustment = async (req: Request, res: Response) => {
  try {
    const adminId = (req as any).user?.userId;
    const data = RTPAdjustmentSchema.parse(req.body);

    const config = await prisma.rTPConfiguration.upsert({
      where: { gameType: data.gameType },
      update: {
        currentRTP: data.rtp,
        lastAdjustedAt: new Date(),
        adjustedBy: adminId,
      },
      create: {
        gameType: data.gameType,
        baseRTP: data.rtp,
        currentRTP: data.rtp,
        lastAdjustedAt: new Date(),
        adjustedBy: adminId,
      },
    });

    await prisma.adminLog.create({
      data: {
        adminId,
        action: AdminAction.RTP_CHANGED,
        description: `Changed ${data.gameType} RTP to ${data.rtp}`,
        metadata: JSON.stringify({ gameType: data.gameType, rtp: data.rtp }),
      },
    });

    res.json({ message: "RTP adjusted", config });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error("RTP adjustment error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * GET /api/admin/logs
 * Get admin logs
 */
export const handleAdminLogs = async (req: Request, res: Response) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const logs = await prisma.adminLog.findMany({
      skip: offset,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        admin: {
          select: { id: true, email: true },
        },
      },
    });

    const total = await prisma.adminLog.count();

    res.json({
      logs: logs.map((l) => ({
        id: l.id,
        adminEmail: l.admin.email,
        action: l.action,
        description: l.description,
        targetUser: l.targetUser,
        createdAt: l.createdAt,
      })),
      pagination: { total, limit, offset },
    });
  } catch (error) {
    console.error("Admin logs error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * Attach authentication middleware
 */
router.use(authMiddleware);
router.use(adminMiddleware);

/**
 * Register admin routes
 */
router.get("/dashboard/metrics", handleDashboardMetrics);
router.get("/users", handleListUsers);
router.post("/users/:userId/restrict", handleRestrictUser);
router.post("/transactions/manual", handleManualTransaction);
router.get("/payments", handlePaymentLogs);
router.post("/rtp/adjust", handleRTPAdjustment);
router.get("/logs", handleAdminLogs);

export default router;
