-- Select the existing FinFlow schema before executing this migration.
-- MongoDB user IDs are stored as immutable 24-character hexadecimal strings.
CREATE TABLE IF NOT EXISTS beneficiaries (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  owner_user_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  recipient_user_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  nickname VARCHAR(60) NOT NULL,
  recipient_email VARCHAR(254) COLLATE utf8mb4_bin NOT NULL COMMENT 'Email snapshot supplied at creation',
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_beneficiary_recipient (owner_user_id, recipient_user_id),
  UNIQUE KEY uq_beneficiary_email (owner_user_id, recipient_email),
  KEY ix_beneficiary_owner_created (owner_user_id, created_at, id),
  CONSTRAINT chk_beneficiary_not_self CHECK (owner_user_id <> recipient_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
