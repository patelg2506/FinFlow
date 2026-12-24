-- Run in the same MySQL schema as 001_wallets.sql and 003_wallet_transfers.sql.
-- New notifications begin with transfers committed after this migration/integration.
CREATE TABLE IF NOT EXISTS notifications (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  user_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  transfer_reference CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  type ENUM('TRANSFER_SENT', 'TRANSFER_RECEIVED') NOT NULL,
  amount_paise BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  read_at TIMESTAMP(3) NULL DEFAULT NULL,
  UNIQUE KEY uq_notification_transfer_user (transfer_reference, user_id),
  KEY ix_notification_user_date (user_id, created_at, id),
  KEY ix_notification_unread (user_id, read_at),
  CONSTRAINT fk_notification_transfer FOREIGN KEY (transfer_reference)
    REFERENCES wallet_transfers(reference) ON DELETE RESTRICT,
  CONSTRAINT chk_notification_amount CHECK (amount_paise BETWEEN 100 AND 5000000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
