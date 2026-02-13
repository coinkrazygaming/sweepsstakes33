import "dotenv/config";
import express from "express";
import cors from "cors";
import authRouter from "./routes/auth";
import walletRouter from "./routes/wallet";
import gamesRouter from "./routes/games";
import redemptionRouter from "./routes/redemption";
import adminRouter from "./routes/admin";

export function createServer() {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  // Health check endpoint
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Init routes (for database setup)
  app.post("/api/init/setup", (req, res) => {
    const { handleInitSetup } = require("./routes/init");
    handleInitSetup(req, res);
  });

  app.get("/api/init/status", (req, res) => {
    const { handleInitStatus } = require("./routes/init");
    handleInitStatus(req, res);
  });

  // Authentication routes
  app.post("/api/auth/signup", (req, res) => {
    const { handleSignup } = require("./routes/auth");
    handleSignup(req, res);
  });

  app.post("/api/auth/login", (req, res) => {
    const { handleLogin } = require("./routes/auth");
    handleLogin(req, res);
  });

  app.post("/api/auth/refresh", (req, res) => {
    const { handleRefreshToken } = require("./routes/auth");
    handleRefreshToken(req, res);
  });

  app.get("/api/auth/me", (req, res) => {
    const { handleGetMe } = require("./routes/auth");
    handleGetMe(req, res);
  });

  // Wallet routes (protected)
  app.get("/api/wallet/balance", (req, res) => {
    const { authMiddleware, handleGetBalance } = require("./routes/auth");
    authMiddleware(req, res, () => {
      const { handleGetBalance: getBalance } = require("./routes/wallet");
      getBalance(req, res);
    });
  });

  app.get("/api/wallet/history", (req, res) => {
    const { authMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      const { handleGetHistory } = require("./routes/wallet");
      handleGetHistory(req, res);
    });
  });

  // Games routes
  app.get("/api/games/config", (req, res) => {
    const { handleGameConfig } = require("./routes/games");
    handleGameConfig(req, res);
  });

  app.post("/api/games/spin", (req, res) => {
    const { authMiddleware, handleSpin } = require("./routes/auth");
    authMiddleware(req, res, () => {
      const { handleSpin: spin } = require("./routes/games");
      spin(req, res);
    });
  });

  app.get("/api/games/history", (req, res) => {
    const { authMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      const { handleGameHistory } = require("./routes/games");
      handleGameHistory(req, res);
    });
  });

  // Redemption routes (protected)
  app.post("/api/redemption/request", (req, res) => {
    const { authMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      const { handleRedemptionRequest } = require("./routes/redemption");
      handleRedemptionRequest(req, res);
    });
  });

  app.get("/api/redemption/status/:id", (req, res) => {
    const { authMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      const { handleGetRedemptionStatus } = require("./routes/redemption");
      handleGetRedemptionStatus(req, res);
    });
  });

  app.get("/api/redemption/history", (req, res) => {
    const { authMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      const { handleRedemptionHistory } = require("./routes/redemption");
      handleRedemptionHistory(req, res);
    });
  });

  // Admin routes (protected + admin only)
  app.post("/api/redemption/admin/approve", (req, res) => {
    const { authMiddleware, adminMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      adminMiddleware(req, res, () => {
        const { handleApproveRedemption } = require("./routes/redemption");
        handleApproveRedemption(req, res);
      });
    });
  });

  app.get("/api/admin/dashboard/metrics", (req, res) => {
    const { authMiddleware, adminMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      adminMiddleware(req, res, () => {
        const { handleDashboardMetrics } = require("./routes/admin");
        handleDashboardMetrics(req, res);
      });
    });
  });

  app.get("/api/admin/users", (req, res) => {
    const { authMiddleware, adminMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      adminMiddleware(req, res, () => {
        const { handleListUsers } = require("./routes/admin");
        handleListUsers(req, res);
      });
    });
  });

  app.post("/api/admin/users/:userId/restrict", (req, res) => {
    const { authMiddleware, adminMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      adminMiddleware(req, res, () => {
        const { handleRestrictUser } = require("./routes/admin");
        handleRestrictUser(req, res);
      });
    });
  });

  app.post("/api/admin/transactions/manual", (req, res) => {
    const { authMiddleware, adminMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      adminMiddleware(req, res, () => {
        const { handleManualTransaction } = require("./routes/admin");
        handleManualTransaction(req, res);
      });
    });
  });

  app.get("/api/admin/payments", (req, res) => {
    const { authMiddleware, adminMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      adminMiddleware(req, res, () => {
        const { handlePaymentLogs } = require("./routes/admin");
        handlePaymentLogs(req, res);
      });
    });
  });

  app.post("/api/admin/rtp/adjust", (req, res) => {
    const { authMiddleware, adminMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      adminMiddleware(req, res, () => {
        const { handleRTPAdjustment } = require("./routes/admin");
        handleRTPAdjustment(req, res);
      });
    });
  });

  app.get("/api/admin/logs", (req, res) => {
    const { authMiddleware, adminMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      adminMiddleware(req, res, () => {
        const { handleAdminLogs } = require("./routes/admin");
        handleAdminLogs(req, res);
      });
    });
  });

  // Bonus routes (protected)
  app.post("/api/bonuses/daily/claim", (req, res) => {
    const { authMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      const { handleClaimDailyBonus } = require("./routes/bonuses");
      handleClaimDailyBonus(req, res);
    });
  });

  app.post("/api/bonuses/promo-code/redeem", (req, res) => {
    const { authMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      const { handleRedeemPromoCode } = require("./routes/bonuses");
      handleRedeemPromoCode(req, res);
    });
  });

  app.get("/api/bonuses/referral/link", (req, res) => {
    const { authMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      const { handleGetReferralLink } = require("./routes/bonuses");
      handleGetReferralLink(req, res);
    });
  });

  app.get("/api/bonuses/referral/history", (req, res) => {
    const { authMiddleware } = require("./routes/auth");
    authMiddleware(req, res, () => {
      const { handleGetReferralHistory } = require("./routes/bonuses");
      handleGetReferralHistory(req, res);
    });
  });

  return app;
}
