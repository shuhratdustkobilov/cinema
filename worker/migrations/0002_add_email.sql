-- Add the required email address to existing SHUHART accounts.
-- Existing users (if any) retain NULL until they update their account details.
ALTER TABLE users ADD COLUMN email TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email COLLATE NOCASE);
