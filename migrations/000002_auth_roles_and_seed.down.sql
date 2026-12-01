-- =====================================================================
-- Migration: 000002_auth_roles_and_seed.down.sql
-- =====================================================================

DELETE FROM users WHERE email = 'admin@strengthplanner.local';

UPDATE users SET role = 'athlete' WHERE role = 'user';

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE users
    ADD CONSTRAINT users_role_check
    CHECK (role IN ('athlete', 'coach', 'admin'));

ALTER TABLE users
    ALTER COLUMN role SET DEFAULT 'athlete';
