import { Router, Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../utils/auth";

const prisma = new PrismaClient();
const router = Router();

/**
 * POST /api/init/setup
 * Initialize database with default data (run once after first deploy)
 */
export const handleInitSetup = async (req: Request, res: Response) => {
  try {
    const initKey = req.headers["x-init-key"];
    const expectedKey = process.env.INIT_KEY || "admin";

    // Simple authentication for this endpoint
    if (initKey !== expectedKey) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    console.log("🌱 Initializing database...");

    // Create or update platform settings
    const settings = await prisma.platformSettings.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        goldCoinPrice: 100n,
        promotionalSweesCoinPercentage: 0.1,
        dailyBonusGoldCoins: 100n,
        dailyBonusSweepsCoins: 50n,
        welcomeBonusGoldCoins: 1000n,
        welcomeBonusSweepsCoins: 500n,
        minimumRedemptionAmount: 5000n,
        redemptionPendingDays: 7,
        maxFailedLoginAttempts: 5,
        lockoutDurationMinutes: 15,
        sessionTimeoutMinutes: 30,
      },
    });

    // Create RTP configurations for each game
    const games = ["CLASSIC_SLOTS", "LUCKY_SPINS", "DIAMOND_RUSH"];

    for (const gameType of games) {
      await prisma.rTPConfiguration.upsert({
        where: { gameType: gameType as any },
        update: {},
        create: {
          gameType: gameType as any,
          baseRTP: 0.96,
          currentRTP: 0.96,
          minRTP: 0.85,
          maxRTP: 0.98,
        },
      });
    }

    // Create admin user
    const adminEmail = process.env.ADMIN_EMAIL || "admin@sweepstakes.com";
    const adminPassword = process.env.ADMIN_PASSWORD || "admin123456789";

    const existingAdmin = await prisma.user.findUnique({
      where: { email: adminEmail },
    });

    let adminCreated = false;

    if (!existingAdmin) {
      const passwordHash = await hashPassword(adminPassword);

      const admin = await prisma.user.create({
        data: {
          email: adminEmail,
          passwordHash,
          firstName: "Admin",
          lastName: "User",
          emailVerified: true,
          role: "ADMIN",
          kycStatus: "VERIFIED",
        },
      });

      // Create admin wallets
      await prisma.wallet.create({
        data: {
          userId: admin.id,
          currencyType: "GOLD_COINS",
          balance: 0n,
          frozenBalance: 0n,
        },
      });

      await prisma.wallet.create({
        data: {
          userId: admin.id,
          currencyType: "SWEEPS_COINS",
          balance: 0n,
          frozenBalance: 0n,
        },
      });

      adminCreated = true;
    }

    // Create example promo code
    const existingPromo = await prisma.promoCode.findUnique({
      where: { code: "WELCOME100" },
    });

    let promoCreated = false;

    if (!existingPromo) {
      await prisma.promoCode.create({
        data: {
          code: "WELCOME100",
          description: "Welcome bonus - 100 Gold Coins",
          discountType: "FIXED_AMOUNT",
          discountValue: 100,
          goldCoinsBonus: 100n,
          maxUses: 1000,
          usagePerUser: 1,
          active: true,
        },
      });

      promoCreated = true;
    }

    res.json({
      message: "Database initialized",
      initialized: {
        platformSettings: true,
        gameConfigs: true,
        adminUser: {
          created: adminCreated,
          email: adminEmail,
        },
        promoCode: promoCreated,
      },
    });
  } catch (error) {
    console.error("Init setup error:", error);
    res.status(500).json({ error: "Initialization failed", details: String(error) });
  }
};

/**
 * GET /api/init/status
 * Check database initialization status
 */
export const handleInitStatus = async (req: Request, res: Response) => {
  try {
    const settings = await prisma.platformSettings.findFirst();
    const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
    const gameConfigs = await prisma.rTPConfiguration.count();

    res.json({
      initialized: !!settings,
      hasAdmin: adminCount > 0,
      gameConfigs,
      details: settings ? "Database is initialized" : "Database needs initialization",
    });
  } catch (error) {
    res.status(500).json({ error: "Status check failed" });
  }
};

router.post("/setup", handleInitSetup);
router.get("/status", handleInitStatus);

export default router;
