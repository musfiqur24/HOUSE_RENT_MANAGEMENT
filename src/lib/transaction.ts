import mongoose, { type ClientSession } from "mongoose";

/**
 * Runs multiple Mongoose writes in a MongoDB transaction.
 * Requires a replica set (see docker-compose.yml).
 */
export async function withTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result as T;
  } finally {
    await session.endSession();
  }
}

/**
 * Transaction with a development-only fallback for standalone MongoDB.
 * Production deployments must use a replica set; on a standalone server the
 * callback runs without a session so local development is still usable.
 */
export async function runInTransaction<T>(work: (session: ClientSession | undefined) => Promise<T>): Promise<T> {
  try {
    return await withTransaction((session) => work(session));
  } catch (error) {
    const code = (error as { code?: number })?.code;
    const message = error instanceof Error ? error.message : String(error);
    const unsupported =
      code === 20 || /Transaction numbers are only allowed|replica set member or mongos|Transactions are not supported/i.test(message);
    if (unsupported && process.env.NODE_ENV !== "production") {
      console.warn("[transaction] MongoDB transactions unavailable; running without a session (development only).");
      return work(undefined);
    }
    throw error;
  }
}
