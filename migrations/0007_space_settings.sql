-- Migration 0007: Per-space calendar visibility setting

ALTER TABLE spaces ADD COLUMN show_calendar INTEGER NOT NULL DEFAULT 1;
