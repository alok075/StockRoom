/**
 * BullMQ worker registry for background jobs (data load, transfer notifications,
 * scheduled hold expiry, and stock ageing list generation).
 */
export const WORKER_QUEUES = {
  DATA_LOAD: 'data-load',
  TRANSFER_NOTIFICATIONS: 'transfer-notifications',
  HOLD_EXPIRY: 'hold-expiry',
} as const;
