-- =====================================================================
-- Migration: 000002_auth_roles_and_seed.up.sql
-- Desc:      Поддержка роли 'user' по умолчанию (ЛР9) и начальная
--            учетная запись администратора для проверки RBAC.
-- =====================================================================

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE users
    ADD CONSTRAINT users_role_check
    CHECK (role IN ('user', 'athlete', 'coach', 'admin'));

ALTER TABLE users
    ALTER COLUMN role SET DEFAULT 'user';

-- Начальный администратор (пароль: AdminPass123!)
INSERT INTO users (email, password_hash, name, role, experience)
VALUES (
    'admin@strengthplanner.local',
    '$2b$10$nYGc.FxO.35u0tvXDGD3POIt/Af6mR4Au4lwMWHtcFh5f/FeMcaoa',
    'System Admin',
    'admin',
    'advanced'
)
ON CONFLICT (email) DO NOTHING;
