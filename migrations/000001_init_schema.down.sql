-- =====================================================================
-- Migration: 000001_init_schema.down.sql
-- Project:   Strength Training Planner API
-- Desc:      Откат схемы БД — удаление всех таблиц в обратном порядке
--            (от зависимых к родительским, чтобы не нарушить FK)
-- =====================================================================

-- Удаляем таблицы в порядке, обратном созданию (зависимые → родительские)
DROP TABLE IF EXISTS workout_sets CASCADE;
DROP TABLE IF EXISTS workout_sessions CASCADE;
DROP TABLE IF EXISTS programs CASCADE;
DROP TABLE IF EXISTS user_one_rep_maxes CASCADE;
DROP TABLE IF EXISTS exercises CASCADE;
DROP TABLE IF EXISTS users CASCADE;
