import { PrismaClient, CurrencyType, TransactionType } from "@prisma/client";

const prisma = new PrismaClient();

export interface TransactionData {
  userId: string;
  currencyType: CurrencyType;
  amount: bigint;
  transactionType: TransactionType;
  description: string;
  relatedId?: string;
  relatedType?: string;
  metadata?: Record<string, unknown>;
  createdBy?: string;
}

/**
 * Get or create a wallet for a user
 */
export async function getOrCreateWallet(
  userId: string,
  currencyType: CurrencyType
) {
  return prisma.wallet.upsert({
    where: {
      userId_currencyType: {
        userId,
        currencyType,
      },
    },
    update: {},
    create: {
      userId,
      currencyType,
      balance: 0n,
      frozenBalance: 0n,
    },
  });
}

/**
 * Get wallet balance for a user
 */
export async function getWalletBalance(
  userId: string,
  currencyType: CurrencyType
) {
  const wallet = await getOrCreateWallet(userId, currencyType);
  return {
    balance: wallet.balance,
    frozenBalance: wallet.frozenBalance,
    available: wallet.balance - wallet.frozenBalance,
  };
}

/**
 * Add funds to wallet with transaction recording (atomic operation)
 */
export async function addFunds(data: TransactionData) {
  return prisma.$transaction(async (tx) => {
    // Get current balance
    const wallet = await tx.wallet.findUnique({
      where: {
        userId_currencyType: {
          userId: data.userId,
          currencyType: data.currencyType,
        },
      },
    });

    if (!wallet) {
      throw new Error(`Wallet not found for user ${data.userId}`);
    }

    const balanceBefore = wallet.balance;
    const balanceAfter = balanceBefore + data.amount;

    // Update wallet balance
    await tx.wallet.update({
      where: {
        userId_currencyType: {
          userId: data.userId,
          currencyType: data.currencyType,
        },
      },
      data: {
        balance: balanceAfter,
      },
    });

    // Create ledger entry
    const ledgerEntry = await tx.ledgerEntry.create({
      data: {
        userId: data.userId,
        currencyType: data.currencyType,
        amount: data.amount,
        balanceBefore,
        balanceAfter,
        transactionType: data.transactionType,
        description: data.description,
        relatedId: data.relatedId,
        relatedType: data.relatedType,
        metadata: data.metadata ? JSON.stringify(data.metadata) : null,
        createdBy: data.createdBy,
      },
    });

    return {
      wallet: { balance: balanceAfter, frozenBalance: wallet.frozenBalance },
      ledgerEntry,
    };
  });
}

/**
 * Deduct funds from wallet (atomic operation)
 */
export async function deductFunds(data: TransactionData) {
  return prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.findUnique({
      where: {
        userId_currencyType: {
          userId: data.userId,
          currencyType: data.currencyType,
        },
      },
    });

    if (!wallet) {
      throw new Error(`Wallet not found for user ${data.userId}`);
    }

    const availableBalance = wallet.balance - wallet.frozenBalance;
    const absAmount = data.amount < 0n ? -data.amount : data.amount;
    if (availableBalance < absAmount) {
      throw new Error(
        `Insufficient ${data.currencyType} balance. Available: ${availableBalance}, Required: ${absAmount}`
      );
    }

    const balanceBefore = wallet.balance;
    const balanceAfter = balanceBefore + data.amount; // amount should be negative for deduction

    // Update wallet balance
    await tx.wallet.update({
      where: {
        userId_currencyType: {
          userId: data.userId,
          currencyType: data.currencyType,
        },
      },
      data: {
        balance: balanceAfter,
      },
    });

    // Create ledger entry
    const ledgerEntry = await tx.ledgerEntry.create({
      data: {
        userId: data.userId,
        currencyType: data.currencyType,
        amount: data.amount,
        balanceBefore,
        balanceAfter,
        transactionType: data.transactionType,
        description: data.description,
        relatedId: data.relatedId,
        relatedType: data.relatedType,
        metadata: data.metadata ? JSON.stringify(data.metadata) : null,
        createdBy: data.createdBy,
      },
    });

    return {
      wallet: { balance: balanceAfter, frozenBalance: wallet.frozenBalance },
      ledgerEntry,
    };
  });
}

/**
 * Get transaction history for a user
 */
export async function getTransactionHistory(
  userId: string,
  limit: number = 50,
  offset: number = 0
) {
  const entries = await prisma.ledgerEntry.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: limit,
    skip: offset,
  });

  const total = await prisma.ledgerEntry.count({ where: { userId } });

  return { entries, total };
}
