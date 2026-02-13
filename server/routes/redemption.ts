import { Router, Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { authMiddleware, adminMiddleware } from "./auth";
import { getWalletBalance, deductFunds, addFunds } from "../utils/wallet";
import { CurrencyType, RedemptionStatus, TransactionType } from "@prisma/client";
import { z } from "zod";

const prisma = new PrismaClient();
const router = Router();

const RedemptionRequestSchema = z.object({
  sweepsCoinsRequested: z.string(),
  prizeType: z.string().optional(),
  prizeDetails: z.string().optional(),
});

const ApproveRedemptionSchema = z.object({
  redemptionId: z.string(),
  approved: z.boolean(),
  rejectionReason: z.string().optional(),
});

/**
 * POST /api/redemption/request
 * Create a redemption request for Sweeps Coins
 */
export const handleRedemptionRequest = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const data = RedemptionRequestSchema.parse(req.body);
    const sweepsCoinsRequested = BigInt(data.sweepsCoinsRequested);

    // Get platform settings
    const settings = await prisma.platformSettings.findFirst();
    const minimumRedemption = settings?.minimumRedemptionAmount || 5000n;

    // Validate minimum redemption
    if (sweepsCoinsRequested < minimumRedemption) {
      return res.status(400).json({
        error: `Minimum redemption is ${minimumRedemption} Sweeps Coins`,
      });
    }

    // Check balance
    const balance = await getWalletBalance(userId, CurrencyType.SWEEPS_COINS);
    if (balance.available < sweepsCoinsRequested) {
      return res.status(400).json({
        error: `Insufficient Sweeps Coins. Available: ${balance.available}`,
      });
    }

    // Freeze the coins (move to frozenBalance)
    const wallet = await prisma.wallet.update({
      where: {
        userId_currencyType: {
          userId,
          currencyType: CurrencyType.SWEEPS_COINS,
        },
      },
      data: {
        balance: {
          decrement: sweepsCoinsRequested,
        },
        frozenBalance: {
          increment: sweepsCoinsRequested,
        },
      },
    });

    // Create redemption request
    const redemption = await prisma.redemption.create({
      data: {
        userId,
        sweepsCoinsRequested,
        prizeType: data.prizeType || "cash",
        prizeDetails: data.prizeDetails,
        status: RedemptionStatus.PENDING,
      },
    });

    // Create ledger entry
    await prisma.ledgerEntry.create({
      data: {
        userId,
        currencyType: CurrencyType.SWEEPS_COINS,
        amount: -sweepsCoinsRequested,
        balanceBefore: wallet.balance + sweepsCoinsRequested,
        balanceAfter: wallet.balance,
        transactionType: TransactionType.REDEMPTION,
        description: "Sweeps Coins redemption request (pending approval)",
        relatedId: redemption.id,
        relatedType: "REDEMPTION",
      },
    });

    res.status(201).json({
      redemption: {
        id: redemption.id,
        sweepsCoinsRequested: sweepsCoinsRequested.toString(),
        status: redemption.status,
        prizeType: redemption.prizeType,
        createdAt: redemption.createdAt,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error("Redemption request error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * GET /api/redemption/status/:id
 * Get status of a redemption request
 */
export const handleGetRedemptionStatus = async (
  req: Request,
  res: Response
) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { id } = req.params;

    const redemption = await prisma.redemption.findUnique({
      where: { id },
    });

    if (!redemption) {
      return res.status(404).json({ error: "Redemption request not found" });
    }

    // User can only see their own redemptions
    if (redemption.userId !== userId && (req as any).user?.role !== "ADMIN") {
      return res.status(403).json({ error: "Forbidden" });
    }

    res.json({
      redemption: {
        id: redemption.id,
        sweepsCoinsRequested: redemption.sweepsCoinsRequested.toString(),
        status: redemption.status,
        prizeType: redemption.prizeType,
        approvedAt: redemption.approvedAt,
        processedAt: redemption.processedAt,
        createdAt: redemption.createdAt,
      },
    });
  } catch (error) {
    console.error("Get redemption status error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * GET /api/redemption/history
 * Get redemption history for authenticated user
 */
export const handleRedemptionHistory = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const redemptions = await prisma.redemption.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    });

    const total = await prisma.redemption.count({ where: { userId } });

    res.json({
      redemptions: redemptions.map((r) => ({
        id: r.id,
        sweepsCoinsRequested: r.sweepsCoinsRequested.toString(),
        status: r.status,
        prizeType: r.prizeType,
        createdAt: r.createdAt,
      })),
      pagination: { total, limit, offset },
    });
  } catch (error) {
    console.error("Redemption history error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * POST /api/redemption/admin/approve
 * Approve or reject redemption request (admin only)
 */
export const handleApproveRedemption = async (req: Request, res: Response) => {
  try {
    const adminId = (req as any).user?.userId;
    if (!adminId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const data = ApproveRedemptionSchema.parse(req.body);
    const { redemptionId, approved, rejectionReason } = data;

    const redemption = await prisma.redemption.findUnique({
      where: { id: redemptionId },
    });

    if (!redemption) {
      return res.status(404).json({ error: "Redemption request not found" });
    }

    if (redemption.status !== RedemptionStatus.PENDING) {
      return res
        .status(400)
        .json({ error: "Redemption request already processed" });
    }

    if (approved) {
      // Update redemption status
      const updated = await prisma.redemption.update({
        where: { id: redemptionId },
        data: {
          status: RedemptionStatus.APPROVED,
          approvedAt: new Date(),
          approvedBy: adminId,
        },
      });

      // Log admin action
      await prisma.adminLog.create({
        data: {
          adminId,
          action: "REDEMPTION_APPROVED",
          description: `Approved redemption of ${redemption.sweepsCoinsRequested} Sweeps Coins`,
          targetUser: redemption.userId,
          metadata: JSON.stringify({ redemptionId }),
        },
      });

      res.json({ message: "Redemption approved", redemption: updated });
    } else {
      // Reject and return coins to wallet
      const wallet = await prisma.wallet.update({
        where: {
          userId_currencyType: {
            userId: redemption.userId,
            currencyType: CurrencyType.SWEEPS_COINS,
          },
        },
        data: {
          frozenBalance: {
            decrement: redemption.sweepsCoinsRequested,
          },
          balance: {
            increment: redemption.sweepsCoinsRequested,
          },
        },
      });

      const updated = await prisma.redemption.update({
        where: { id: redemptionId },
        data: {
          status: RedemptionStatus.REJECTED,
          rejectedReason: rejectionReason || "Rejected by admin",
        },
      });

      // Log admin action
      await prisma.adminLog.create({
        data: {
          adminId,
          action: "REDEMPTION_REJECTED",
          description: `Rejected redemption of ${redemption.sweepsCoinsRequested} Sweeps Coins`,
          targetUser: redemption.userId,
          metadata: JSON.stringify({ reason: rejectionReason }),
        },
      });

      res.json({ message: "Redemption rejected", redemption: updated });
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error("Approve redemption error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * Attach authentication middleware
 */
router.use(authMiddleware);

/**
 * Register redemption routes
 */
router.post("/request", handleRedemptionRequest);
router.get("/status/:id", handleGetRedemptionStatus);
router.get("/history", handleRedemptionHistory);

/**
 * Admin routes
 */
router.post("/admin/approve", adminMiddleware, handleApproveRedemption);

export default router;
