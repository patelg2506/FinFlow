-- Run inside the existing FinFlow database (MYSQL_DATABASE in backend/.env).
-- This migration does not drop or alter existing tables.
CREATE TABLE IF NOT EXISTS wallets (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  user_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  balance_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_wallet_user (user_id),
  CONSTRAINT chk_wallet_demo_max CHECK (balance_paise <= 100000000)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reference CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  wallet_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  direction ENUM('CREDIT', 'DEBIT') NOT NULL,
  source VARCHAR(32) NOT NULL,
  amount_paise BIGINT UNSIGNED NOT NULL,
  balance_after_paise BIGINT UNSIGNED NOT NULL,
  idempotency_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_wallet_reference (reference),
  UNIQUE KEY uq_wallet_idempotency (wallet_id, idempotency_key),
  KEY ix_wallet_history (wallet_id, id),
  CONSTRAINT fk_transaction_wallet FOREIGN KEY (wallet_id)
    REFERENCES wallets(id) ON DELETE RESTRICT,
  CONSTRAINT chk_positive_amount CHECK (amount_paise > 0),
  CONSTRAINT chk_transaction_demo_max CHECK (balance_after_paise <= 100000000)
) ENGINE=InnoDB;
