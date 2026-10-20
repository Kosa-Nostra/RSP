-- =====================================================================
-- Migration: 000001_init_schema.up.sql
-- Project:   Strength Training Planner API (Аналог Boostcamp)
-- Desc:      Создание базовой схемы БД: атлеты, упражнения, программы,
--            тренировочные сессии и подходы
-- =====================================================================

-- Расширение для генерации UUID на стороне СУБД (доступно в PostgreSQL 13+)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------
-- 1. Таблица пользователей (атлетов)
-- -----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    email         VARCHAR(255) NOT NULL,
    password_hash TEXT         NOT NULL,
    name          VARCHAR(255) NOT NULL,
    role          VARCHAR(50)  NOT NULL DEFAULT 'athlete'
                    CHECK (role IN ('athlete', 'coach', 'admin')),
    bodyweight_kg NUMERIC(5,2) CHECK (bodyweight_kg > 0),
    experience    VARCHAR(50)  NOT NULL DEFAULT 'beginner'
                    CHECK (experience IN ('beginner', 'intermediate', 'advanced', 'elite')),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_users_email UNIQUE (email)
);

-- Индекс по email для быстрого поиска при авторизации
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- -----------------------------------------------------------------------
-- 2. Каталог упражнений
-- -----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS exercises (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(255) NOT NULL,
    muscle_group    VARCHAR(100) NOT NULL,
    movement_pattern VARCHAR(50) NOT NULL
                      CHECK (movement_pattern IN ('squat','bench','deadlift','ohp','row','pull','accessory')),
    equipment       VARCHAR(100) NOT NULL DEFAULT 'barbell',
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_exercises_name UNIQUE (name)
);

CREATE INDEX IF NOT EXISTS idx_exercises_muscle_group ON exercises(muscle_group);

-- -----------------------------------------------------------------------
-- 3. Одноповторные максимумы атлета (1RM)
-- -----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_one_rep_maxes (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    exercise_id UUID        NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
    weight_kg   NUMERIC(6,2) NOT NULL CHECK (weight_kg > 0),
    formula     VARCHAR(50)  NOT NULL DEFAULT 'epley'
                  CHECK (formula IN ('epley', 'brzycki', 'direct')),
    recorded_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_1rm_user_id ON user_one_rep_maxes(user_id);
CREATE INDEX IF NOT EXISTS idx_user_1rm_exercise_id ON user_one_rep_maxes(exercise_id);

-- -----------------------------------------------------------------------
-- 4. Тренировочные программы
-- -----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS programs (
    id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    title            VARCHAR(255) NOT NULL,
    author_id        UUID         REFERENCES users(id) ON DELETE SET NULL,
    duration_weeks   SMALLINT     NOT NULL CHECK (duration_weeks > 0 AND duration_weeks <= 52),
    days_per_week    SMALLINT     NOT NULL CHECK (days_per_week >= 1 AND days_per_week <= 7),
    progression_type VARCHAR(50)  NOT NULL DEFAULT 'linear'
                       CHECK (progression_type IN ('linear','undulating','block','conjugate')),
    is_public        BOOLEAN      NOT NULL DEFAULT false,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_programs_author_id ON programs(author_id);

-- -----------------------------------------------------------------------
-- 5. Тренировочные сессии (конкретный день тренировки)
-- -----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workout_sessions (
    id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    program_id   UUID        REFERENCES programs(id) ON DELETE SET NULL,
    week_num     SMALLINT    CHECK (week_num > 0),
    day_num      SMALLINT    CHECK (day_num >= 1 AND day_num <= 7),
    status       VARCHAR(20)  NOT NULL DEFAULT 'planned'
                   CHECK (status IN ('planned','in_progress','completed','skipped')),
    notes        TEXT,
    completed_at TIMESTAMPTZ,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON workout_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_program_id ON workout_sessions(program_id);

-- -----------------------------------------------------------------------
-- 6. Подходы (сеты) в тренировке
-- -----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workout_sets (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id     UUID        NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
    exercise_id    UUID        NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
    set_num        SMALLINT    NOT NULL CHECK (set_num > 0),
    target_weight  NUMERIC(6,2) CHECK (target_weight >= 0),
    target_reps    SMALLINT    CHECK (target_reps > 0),
    target_rpe     NUMERIC(3,1) CHECK (target_rpe >= 6 AND target_rpe <= 10),
    actual_weight  NUMERIC(6,2) CHECK (actual_weight >= 0),
    actual_reps    SMALLINT    CHECK (actual_reps >= 0),
    actual_rpe     NUMERIC(3,1) CHECK (actual_rpe >= 6 AND actual_rpe <= 10),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sets_session_id ON workout_sets(session_id);
CREATE INDEX IF NOT EXISTS idx_sets_exercise_id ON workout_sets(exercise_id);
