import { Router, Request, Response } from "express";
import { PrismaClient, CurrencyType, TransactionType, BonusType } from "@prisma/client";
import { authMiddleware } from "./auth";
import { addFunds } from "../utils/wallet";
import { z } from "zod";

const prisma = new PrismaClient();
const router = Router();

const ClaimDailyBonusSchema = z.object({});

const RedeemPromoCodeSchema = z.object({
  code: z.string(),
});

const CreateReferralSchema = z.object({
  referralCode: z.string(),
});

/**
 * POST /api/bonuses/daily/claim
 * Claim daily bonus for authenticated user
 */
export const handleClaimDailyBonus = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Check if user already claimed today
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const alreadyClaimed = await prisma.bonusEvent.findFirst({
      where: {
        userId,
        bonusType: "DAILY_LOGIN",
        createdAt: {
          gte: today,
        },
      },
    });

    if (alreadyClaimed) {
      return res.status(400).json({
        error: "Daily bonus already claimed today",
        nextClaimTime: new Date(today.getTime() + 24 * 60 * 60 * 1000),
      });
    }

    // Get platform settings
    const settings = await prisma.platformSettings.findFirst();
    const goldCoinsBonus = settings?.dailyBonusGoldCoins || 100n;
    const sweepsCoinsBonus = settings?.dailyBonusSweepsCoins || 50n;

    // Award gold coins
    await addFunds({
      userId,
      currencyType: CurrencyType.GOLD_COINS,
      amount: BigInt(goldCoinsBonus),
      transactionType: TransactionType.BONUS,
      description: "Daily login bonus",
      relatedType: "DAILY_BONUS",
    });

    // Award sweeps coins
    await addFunds({
      userId,
      currencyType: CurrencyType.SWEEPS_COINS,
      amount: BigInt(sweepsCoinsBonus),
      transactionType: TransactionType.BONUS,
      description: "Daily login bonus",
      relatedType: "DAILY_BONUS",
    });

    // Record bonus event
    const bonusEvent = await prisma.bonusEvent.create({
      data: {
        userId,
        bonusType: BonusType.DAILY_LOGIN,
        goldCoinsAwarded: BigInt(goldCoinsBonus),
        sweepsCoinsAwarded: BigInt(sweepsCoinsBonus),
        description: "Daily login bonus",
      },
    });

    res.json({
      message: "Daily bonus claimed",
      bonus: {
        goldCoins: goldCoinsBonus.toString(),
        sweepsCoins: sweepsCoinsBonus.toString(),
      },
      nextClaimTime: new Date(today.getTime() + 24 * 60 * 60 * 1000),
    });
  } catch (error) {
    console.error("Claim daily bonus error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * POST /api/bonuses/promo-code/redeem
 * Redeem a promo code
 */
export const handleRedeemPromoCode = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const data = RedeemPromoCodeSchema.parse(req.body);
    const { code } = data;

    // Find promo code
    const promoCode = await prisma.promoCode.findUnique({
      where: { code },
    });

    if (!promoCode) {
      return res.status(404).json({ error: "Promo code not found" });
    }

    if (!promoCode.active) {
      return res.status(400).json({ error: "Promo code is inactive" });
    }

    // Check expiry
    if (promoCode.expiresAt && promoCode.expiresAt < new Date()) {
      return res.status(400).json({ error: "Promo code has expired" });
    }

    // Check max uses
    if (promoCode.maxUses && promoCode.currentUses >= promoCode.maxUses) {
      return res.status(400).json({ error: "Promo code usage limit reached" });
    }

    // Check user has not already used this code
    const userUsage = await prisma.promoCodeUsage.findFirst({
      where: { userId, promoCodeId: promoCode.id },
    });

    if (userUsage && promoCode.usagePerUser <= 1) {
      return res
        .status(400)
        .json({ error: "You have already used this promo code" });
    }

    // Award bonus
    if (promoCode.goldCoinsBonus > 0n) {
      await addFunds({
        userId,
        currencyType: CurrencyType.GOLD_COINS,
        amount: BigInt(promoCode.goldCoinsBonus),
        transactionType: TransactionType.PROMOTIONAL,
        description: `Promo code: ${code}`,
        relatedId: promoCode.id,
        relatedType: "PROMO_CODE",
      });
    }

    if (promoCode.sweepsCoinsBonus > 0n) {
      await addFunds({
        userId,
        currencyType: CurrencyType.SWEEPS_COINS,
        amount: BigInt(promoCode.sweepsCoinsBonus),
        transactionType: TransactionType.PROMOTIONAL,
        description: `Promo code: ${code}`,
        relatedId: promoCode.id,
        relatedType: "PROMO_CODE",
      });
    }

    // Record usage
    await prisma.promoCodeUsage.create({
      data: { userId, promoCodeId: promoCode.id },
    });

    // Update promo code usage count
    await prisma.promoCode.update({
      where: { id: promoCode.id },
      data: { currentUses: promoCode.currentUses + 1 },
    });

    res.json({
      message: "Promo code redeemed",
      rewards: {
        goldCoins: promoCode.goldCoinsBonus.toString(),
        sweepsCoins: promoCode.sweepsCoinsBonus.toString(),
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error("Redeem promo code error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * GET /api/bonuses/referral/link
 * Get user's referral link
 */
export const handleGetReferralLink = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const referralCode = Buffer.from(userId).toString("base64").substring(0, 8);
    const referralLink = `${process.env.APP_URL}/signup?ref=${referralCode}`;

    // Get referral stats
    const referrals = await prisma.referral.findMany({
      where: { referrerId: userId },
    });

    const completedReferrals = referrals.filter(
      (r) => r.status === "COMPLETED"
    ).length;

    const totalRewards = referrals.reduce((sum, r) => {
      return {
        goldCoins: sum.goldCoins + r.goldCoinsReward,
        sweepsCoins: sum.sweepsCoins + r.sweepsCoinsReward,
      };
    }, { goldCoins: 0n, sweepsCoins: 0n });

    res.json({
      referralLink,
      referralCode,
      stats: {
        totalReferrals: referrals.length,
        completedReferrals,
        totalRewards: {
          goldCoins: totalRewards.goldCoins.toString(),
          sweepsCoins: totalRewards.sweepsCoins.toString(),
        },
      },
    });
  } catch (error) {
    console.error("Get referral link error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * GET /api/bonuses/referral/history
 * Get referral history for authenticated user
 */
export const handleGetReferralHistory = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const referrals = await prisma.referral.findMany({
      where: { referrerId: userId },
      include: {
        referred: {
          select: { id: true, email: true, createdAt: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    });

    const total = await prisma.referral.count({ where: { referrerId: userId } });

    res.json({
      referrals: referrals.map((r) => ({
        id: r.id,
        referredEmail: r.referred.email,
        status: r.status,
        goldCoinsReward: r.goldCoinsReward.toString(),
        sweepsCoinsReward: r.sweepsCoinsReward.toString(),
        claimedAt: r.claimedAt,
        createdAt: r.createdAt,
      })),
      pagination: { total, limit, offset },
    });
  } catch (error) {
    console.error("Get referral history error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * POST /api/bonuses/referral/complete
 * Complete a referral (called when referred user makes first purchase)
 * This is typically called from the payment endpoint
 */
export const handleCompleteReferral = async (
  referredUserId: string,
  referrerUserId: string
) => {
  try {
    // Check if referral already exists
    const existingReferral = await prisma.referral.findUnique({
      where: {
        referrerId_referredId: {
          referrerId: referrerUserId,
          referredId: referredUserId,
        },
      },
    });

    if (!existingReferral) {
      // Create new referral
      await prisma.referral.create({
        data: {
          referrerId: referrerUserId,
          referredId: referredUserId,
          status: "COMPLETED",
          claimedAt: new Date(),
        },
      });

      // Get settings for referral bonuses
      const settings = await prisma.platformSettings.findFirst();
      // You can configure referral bonuses in platform settings
      const referralGoldCoins = 500n; // Example reward
      const referralSweepsCoins = 250n;

      // Award referrer
      await addFunds({
        userId: referrerUserId,
        currencyType: CurrencyType.GOLD_COINS,
        amount: referralGoldCoins,
        transactionType: TransactionType.REFERRAL,
        description: "Referral bonus",
        relatedId: existingReferral?.id || referredUserId,
        relatedType: "REFERRAL",
      });

      await addFunds({
        userId: referrerUserId,
        currencyType: CurrencyType.SWEEPS_COINS,
        amount: referralSweepsCoins,
        transactionType: TransactionType.REFERRAL,
        description: "Referral bonus",
        relatedId: existingReferral?.id || referredUserId,
        relatedType: "REFERRAL",
      });
    }
  } catch (error) {
    console.error("Complete referral error:", error);
  }
};

/**
 * Attach authentication middleware
 */
router.use(authMiddleware);

/**
 * Register bonus routes
 */
router.post("/daily/claim", handleClaimDailyBonus);
router.post("/promo-code/redeem", handleRedeemPromoCode);
router.get("/referral/link", handleGetReferralLink);
router.get("/referral/history", handleGetReferralHistory);

export default router;
