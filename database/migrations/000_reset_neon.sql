-- ==============================================================================
-- CHRIST TESTAMENT GLOBAL MISSION — FRESH NEON DATABASE RESET
-- Run this in the Neon SQL Editor ONLY if you want to wipe all existing tables
-- and start 100% fresh. After running this, open your deployed Vercel site (or
-- run 001_neon_schema.sql) and all fresh tables will auto-initialize.
-- ==============================================================================

drop view if exists public.public_attendance_view cascade;

drop table if exists public.contact_messages cascade;
drop table if exists public.user_notes cascade;
drop table if exists public.comments cascade;
drop table if exists public.prayer_requests cascade;
drop table if exists public.updates cascade;
drop table if exists public.media_gallery cascade;
drop table if exists public.sermons cascade;
drop table if exists public.ministry_impact cascade;
drop table if exists public.mpesa_transactions cascade;
drop table if exists public.financial_expenditures cascade;
drop table if exists public.financial_collections cascade;
drop table if exists public.projects cascade;
drop table if exists public.attendance_records cascade;
drop table if exists public.events cascade;
drop table if exists public.praise_worship_songs cascade;
drop table if exists public.praise_worship_members cascade;
drop table if exists public.departments cascade;
drop table if exists public.leaders cascade;
drop table if exists public.scriptures cascade;
drop table if exists public.organization_settings cascade;
drop table if exists public.audit_logs cascade;
drop table if exists public.security_settings cascade;
drop table if exists public.role_permissions cascade;
drop table if exists public.user_profiles cascade;
