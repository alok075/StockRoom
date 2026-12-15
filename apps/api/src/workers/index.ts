/**
 * BullMQ worker registry for background jobs (e.g., transfer notifications,
 * scheduled hold expiry, and stock ageing list generation).
 */
export const WORKER_QUEUES = {
  TRANSFER_NOTIFICATIONS: 'transfer-notifications',
  HOLD_EXPIRY: 'hold-expiry',
} as const;
