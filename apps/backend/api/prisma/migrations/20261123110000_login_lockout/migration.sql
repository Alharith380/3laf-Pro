-- Sprint 9.3: five failed /auth/login attempts lock the account briefly.
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "loginLockedUntil" TIMESTAMP(3);
