import { Router, Request, Response } from "express";
import { PrismaClient, CurrencyType, PaymentStatus } from "@prisma/client";
import { authMiddleware } from "./auth";
import { addFunds } from "../utils/wallet";
import { z } from "zod";
import crypto from "crypto";

const prisma = new PrismaClient();
const router = Router();

const CreatePaymentSchema = z.object({
  amount: z.string(), // In cents
  idempotencyKey: z.string(),
  sourceId: z.string().optional(), // Card token from Square
});

/**
 * POST /api/payments/create
 * Create a payment with Square
 */
export const handleCreatePayment = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const data = CreatePaymentSchema.parse(req.body);
    const { amount, idempotencyKey, sourceId } = data;

    const amountCents = BigInt(amount);

    // Check if payment with same idempotencyKey already exists
    const existingPayment = await prisma.payment.findUnique({
      where: { idempotencyKey },
    });

    if (existingPayment) {
      // Return existing payment if already processed
      return res.status(200).json({
        message: "Payment already processed",
        payment: existingPayment,
      });
    }

    // Create pending payment record
    const payment = await prisma.payment.create({
      data: {
        userId,
        amount: amountCents,
        goldCoinsAwarded: 0n,
        promotionalSweepsCoins: 0n,
        squarePaymentId: "pending", // Will be updated with actual ID
        idempotencyKey,
        status: PaymentStatus.PENDING,
        paymentMethod: sourceId ? "card" : "unknown",
      },
    });

    // TODO: Call Square API to process payment
    // const squareClient = new Client({
    //   accessToken: process.env.SQUARE_API_KEY,
    //   environment: process.env.SQUARE_ENV || 'production',
    // });
    //
    // const paymentsApi = squareClient.getPaymentsApi();
    // const result = await paymentsApi.createPayment({
    //   sourceId: sourceId || nonce,
    //   amountMoney: {
    //     amount: amountCents,
    //     currency: 'USD',
    //   },
    //   idempotencyKey,
    // });

    // For now, return pending payment
    // In production, integrate with Square SDK
    res.status(201).json({
      message: "Payment initiated. Awaiting processing.",
      payment: {
        id: payment.id,
        status: payment.status,
        amount: payment.amount.toString(),
        createdAt: payment.createdAt,
      },
      warning: "Square integration requires configuration. See docs for setup.",
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error("Create payment error:", error);
    res.status(500).json({ error: "Payment creation failed" });
  }
};

/**
 * GET /api/payments/status/:paymentId
 * Get payment status
 */
export const handleGetPaymentStatus = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { paymentId } = req.params;

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment) {
      return res.status(404).json({ error: "Payment not found" });
    }

    // User can only see their own payments
    if (payment.userId !== userId) {
      return res.status(403).json({ error: "Forbidden" });
    }

    res.json({
      payment: {
        id: payment.id,
        status: payment.status,
        amount: payment.amount.toString(),
        goldCoinsAwarded: payment.goldCoinsAwarded.toString(),
        sweepsCoinsAwarded: payment.promotionalSweepsCoins.toString(),
        createdAt: payment.createdAt,
        failureReason: payment.failureReason,
      },
    });
  } catch (error) {
    console.error("Get payment status error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * POST /api/payments/webhook/square
 * Handle Square payment webhooks
 * Verify signature and process payment events
 */
export const handleSquareWebhook = async (req: Request, res: Response) => {
  try {
    const body = JSON.stringify(req.body);
    const signature = req.headers["x-square-hmac-sha256"];
    const webhookUrl = process.env.APP_URL + "/api/payments/webhook/square";

    // Verify webhook signature
    const signatureKey = process.env.SQUARE_WEBHOOK_SIGNATURE_KEY;
    if (!signatureKey) {
      console.warn("Square webhook signature key not configured");
      // In development, allow unsigned webhooks
      if (process.env.NODE_ENV !== "development") {
        return res.status(401).json({ error: "Webhook signature not configured" });
      }
    } else {
      const hash = crypto
        .createHmac("sha256", signatureKey)
        .update(webhookUrl + body)
        .digest("base64");

      if (hash !== signature) {
        return res.status(401).json({ error: "Invalid webhook signature" });
      }
    }

    const event = req.body;

    // Handle different event types
    switch (event.type) {
      case "payment.created":
      case "payment.updated":
        await handlePaymentEvent(event.data.object.payment);
        break;
      case "payment.failure":
        await handlePaymentFailure(event.data.object.payment);
        break;
      case "refund.created":
        await handleRefund(event.data.object.refund);
        break;
      default:
        console.log("Unhandled Square event type:", event.type);
    }

    res.json({ received: true });
  } catch (error) {
    console.error("Square webhook error:", error);
    // Always respond with 200 to prevent Square retries unless critical failure
    res.status(200).json({ error: "Webhook processing error" });
  }
};

/**
 * Process successful payment event
 */
async function handlePaymentEvent(squarePayment: any) {
  try {
    const squarePaymentId = squarePayment.id;

    // Find payment record by Square payment ID
    let payment = await prisma.payment.findUnique({
      where: { squarePaymentId },
    });

    if (!payment) {
      console.log("Payment not found for Square ID:", squarePaymentId);
      return;
    }

    // Check if already processed
    if (payment.webhookProcessed) {
      console.log("Payment already processed:", squarePaymentId);
      return;
    }

    // Payment successful
    if (squarePayment.status === "COMPLETED") {
      // Get platform settings for bonus calculation
      const settings = await prisma.platformSettings.findFirst();
      const promotionalPercentage =
        settings?.promotionalSweesCoinPercentage || 0.1;

      const goldCoins = payment.amount;
      const sweepsBonus = (BigInt(Math.floor(Number(goldCoins) * promotionalPercentage))) || 0n;

      // Award coins
      await addFunds({
        userId: payment.userId,
        currencyType: CurrencyType.GOLD_COINS,
        amount: goldCoins,
        transactionType: "PURCHASE",
        description: "Gold Coins purchase",
        relatedId: payment.id,
        relatedType: "PAYMENT",
        metadata: { squarePaymentId },
      });

      // Award promotional sweeps coins
      if (sweepsBonus > 0n) {
        await addFunds({
          userId: payment.userId,
          currencyType: CurrencyType.SWEEPS_COINS,
          amount: sweepsBonus,
          transactionType: "BONUS",
          description: "Purchase bonus - Sweeps Coins",
          relatedId: payment.id,
          relatedType: "PAYMENT",
        });
      }

      // Update payment record
      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.COMPLETED,
          goldCoinsAwarded: goldCoins,
          promotionalSweepsCoins: sweepsBonus,
          squarePaymentId,
          webhookProcessed: true,
          webhookProcessedAt: new Date(),
        },
      });

      console.log("Payment processed:", payment.id);
    }
  } catch (error) {
    console.error("Error processing payment event:", error);
  }
}

/**
 * Handle payment failure
 */
async function handlePaymentFailure(squarePayment: any) {
  try {
    const payment = await prisma.payment.findUnique({
      where: { squarePaymentId: squarePayment.id },
    });

    if (payment) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.FAILED,
          failureReason: squarePayment.receipt_url || "Payment declined",
          webhookProcessed: true,
          webhookProcessedAt: new Date(),
        },
      });

      console.log("Payment failed:", payment.id);
    }
  } catch (error) {
    console.error("Error handling payment failure:", error);
  }
}

/**
 * Handle refund event
 */
async function handleRefund(squareRefund: any) {
  try {
    const originalPaymentId = squareRefund.payment_id;

    const payment = await prisma.payment.findUnique({
      where: { squarePaymentId: originalPaymentId },
    });

    if (payment) {
      // Deduct the refunded coins from user balance
      const refundAmount = BigInt(squareRefund.amount_money.amount);

      await addFunds({
        userId: payment.userId,
        currencyType: CurrencyType.GOLD_COINS,
        amount: -refundAmount,
        transactionType: "REFUND",
        description: "Payment refund",
        relatedId: payment.id,
        relatedType: "PAYMENT",
      });

      // Update payment status
      await prisma.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.REFUNDED },
      });

      console.log("Refund processed:", payment.id);
    }
  } catch (error) {
    console.error("Error processing refund:", error);
  }
}

/**
 * Attach authentication middleware to protected routes
 */
router.use((req, res, next) => {
  // Allow webhook without auth
  if (req.path === "/webhook/square" && req.method === "POST") {
    return next();
  }
  authMiddleware(req, res, next);
});

/**
 * Register payment routes
 */
router.post("/create", handleCreatePayment);
router.get("/status/:paymentId", handleGetPaymentStatus);

/**
 * Webhook endpoint (no auth required)
 */
router.post("/webhook/square", handleSquareWebhook);

export default router;
