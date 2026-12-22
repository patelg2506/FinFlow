-- Execute inside the same schema as Steps 12–14.
-- References link the two successful ledger entries without altering either old table.
CREATE TABLE IF NOT EXISTS wallet_transfers (
  reference CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  sender_user_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  recipient_user_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  beneficiary_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  recipient_nickname VARCHAR(60) NOT NULL,
  recipient_email VARCHAR(254) COLLATE utf8mb4_bin NOT NULL,
  idempotency_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  debit_reference CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  credit_reference CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  amount_paise BIGINT UNSIGNED NOT NULL,
  sender_balance_after_paise BIGINT UNSIGNED NOT NULL,
  recipient_balance_after_paise BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_transfer_sender_key (sender_user_id, idempotency_key),
  UNIQUE KEY uq_transfer_debit_ref (debit_reference),
  UNIQUE KEY uq_transfer_credit_ref (credit_reference),
  KEY ix_transfer_sender_date (sender_user_id, created_at, reference),
  KEY ix_transfer_recipient_date (recipient_user_id, created_at, reference),
  CONSTRAINT fk_transfer_debit FOREIGN KEY (debit_reference)
    REFERENCES wallet_transactions(reference) ON DELETE RESTRICT,
  CONSTRAINT fk_transfer_credit FOREIGN KEY (credit_reference)
    REFERENCES wallet_transactions(reference) ON DELETE RESTRICT,
  CONSTRAINT chk_transfer_nonself CHECK (sender_user_id <> recipient_user_id),
  CONSTRAINT chk_transfer_amount CHECK (amount_paise BETWEEN 100 AND 5000000),
  CONSTRAINT chk_transfer_balances CHECK (
    sender_balance_after_paise <= 100000000 AND recipient_balance_after_paise <= 100000000),
  CONSTRAINT chk_transfer_refs CHECK (debit_reference <> credit_reference)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
