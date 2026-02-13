import { Router, Request, Response } from "express";
import { PrismaClient, CurrencyType } from "@prisma/client";
import {
  hashPassword,
  comparePassword,
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  generateVerificationToken,
} from "../utils/auth";
import { getOrCreateWallet, addFunds } from "../utils/wallet";
import { z } from "zod";

const prisma = new PrismaClient();
const router = Router();

// Request validation schemas
const SignupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

const RefreshTokenSchema = z.object({
  refreshToken: z.string(),
});

/**
 * POST /api/auth/signup
 * Create a new user account
 */
export const handleSignup = async (req: Request, res: Response) => {
  try {
    const data = SignupSchema.parse(req.body);

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (existingUser) {
      return res.status(400).json({ error: "Email already registered" });
    }

    // Hash password
    const passwordHash = await hashPassword(data.password);

    // Create user
    const user = await prisma.user.create({
      data: {
        email: data.email,
        passwordHash,
        firstName: data.firstName,
        lastName: data.lastName,
        verificationToken: generateVerificationToken(),
      },
    });

    // Create wallets for both currency types
    await getOrCreateWallet(user.id, CurrencyType.GOLD_COINS);
    await getOrCreateWallet(user.id, CurrencyType.SWEEPS_COINS);

    // Award welcome bonus
    const settings = await prisma.platformSettings.findFirst();
    const welcomeBonusGold = settings?.welcomeBonusGoldCoins || 1000n;
    const welcomeBonusSweeps = settings?.welcomeBonusSweepsCoins || 500n;

    await addFunds({
      userId: user.id,
      currencyType: CurrencyType.GOLD_COINS,
      amount: BigInt(welcomeBonusGold),
      transactionType: "BONUS",
      description: "Welcome bonus",
      relatedType: "WELCOME_BONUS",
    });

    await addFunds({
      userId: user.id,
      currencyType: CurrencyType.SWEEPS_COINS,
      amount: BigInt(welcomeBonusSweeps),
      transactionType: "BONUS",
      description: "Welcome bonus",
      relatedType: "WELCOME_BONUS",
    });

    // Generate tokens
    const accessToken = generateAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });
    const refreshToken = generateRefreshToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    res.status(201).json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
      tokens: {
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error("Signup error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * POST /api/auth/login
 * Authenticate user with email and password
 */
export const handleLogin = async (req: Request, res: Response) => {
  try {
    const data = LoginSchema.parse(req.body);

    // Find user by email
    const user = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (!user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    // Check if restricted
    if (user.restrictedState) {
      return res.status(403).json({
        error: "Account restricted",
        reason: user.restrictedReason || "Your account has been restricted",
      });
    }

    // Verify password
    const passwordValid = await comparePassword(data.password, user.passwordHash);
    if (!passwordValid) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    // Generate tokens
    const accessToken = generateAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });
    const refreshToken = generateRefreshToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    res.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      },
      tokens: {
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error("Login error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * POST /api/auth/refresh
 * Refresh access token using refresh token
 */
export const handleRefreshToken = async (req: Request, res: Response) => {
  try {
    const data = RefreshTokenSchema.parse(req.body);

    // Verify refresh token
    const decoded = verifyRefreshToken(data.refreshToken);
    if (!decoded) {
      return res.status(401).json({ error: "Invalid refresh token" });
    }

    // Check if user still exists
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
    });

    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }

    // Generate new access token
    const accessToken = generateAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    res.json({
      accessToken,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error("Refresh token error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * GET /api/auth/me
 * Get current user info (requires auth header)
 */
export const handleGetMe = async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Missing authorization header" });
    }

    const token = authHeader.substring(7);
    const decoded = verifyAccessToken(token);

    if (!decoded) {
      return res.status(401).json({ error: "Invalid token" });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        emailVerified: user.emailVerified,
        kycStatus: user.kycStatus,
      },
    });
  } catch (error) {
    console.error("Get me error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * Middleware to authenticate requests
 */
export const authMiddleware = (req: Request, res: Response, next: any) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing authorization header" });
  }

  const token = authHeader.substring(7);
  const decoded = verifyAccessToken(token);

  if (!decoded) {
    return res.status(401).json({ error: "Invalid token" });
  }

  (req as any).user = decoded;
  next();
};

/**
 * Middleware to require admin role
 */
export const adminMiddleware = (req: Request, res: Response, next: any) => {
  if ((req as any).user?.role !== "ADMIN") {
    return res.status(403).json({ error: "Admin access required" });
  }
  next();
};

export default router;
