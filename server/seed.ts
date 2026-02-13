import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "./utils/auth";

const prisma = new (PrismaClient as any)();

async function main() {
  console.log("🌱 Seeding database...");

  try {
    // Create or update platform settings
    const settings = await prisma.platformSettings.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        goldCoinPrice: 100n, // $1.00 per 100 coins (1 cent per coin)
        promotionalSweesCoinPercentage: 0.1, // 10% bonus sweeps coins
        dailyBonusGoldCoins: 100n,
        dailyBonusSweepsCoins: 50n,
        welcomeBonusGoldCoins: 1000n,
        welcomeBonusSweepsCoins: 500n,
        minimumRedemptionAmount: 5000n, // 50 sweeps coins
        redemptionPendingDays: 7,
        maxFailedLoginAttempts: 5,
        lockoutDurationMinutes: 15,
        sessionTimeoutMinutes: 30,
      },
    });

    console.log("✅ Platform settings created/updated");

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

    console.log("✅ RTP configurations created");

    // Create admin user
    const adminEmail = process.env.ADMIN_EMAIL || "admin@sweepstakes.com";
    const adminPassword = process.env.ADMIN_PASSWORD || "admin123456789";

    const existingAdmin = await prisma.user.findUnique({
      where: { email: adminEmail },
    });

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

      console.log("✅ Admin user created");
      console.log(`   Email: ${adminEmail}`);
      console.log(`   Password: ${adminPassword}`);
      console.log("   ⚠️  Change this password immediately in production!");
    } else {
      console.log("✅ Admin user already exists");
    }

    // Create some example promo codes
    const existingPromo = await prisma.promoCode.findUnique({
      where: { code: "WELCOME100" },
    });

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

      console.log("✅ Example promo codes created");
    }

    console.log("\n✨ Seeding complete!");
    console.log("\n📊 Database initialized with:");
    console.log("   - Platform settings");
    console.log("   - Game RTP configurations");
    console.log("   - Admin user account");
    console.log("   - Example promo codes");
  } catch (error) {
    console.error("❌ Seeding failed:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main();
