-- Family Quest Hub — PostgreSQL + PostGIS Schema (Idempotent)

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL,
  email text NOT NULL UNIQUE,
  phone text,
  avatar_url text,
  city_label text,
  home_point geometry(Point, 4326),
  xp int4 NOT NULL DEFAULT 0,
  active_title text NOT NULL DEFAULT 'Family Explorer',
  unlocked_titles text[] NOT NULL DEFAULT ARRAY['Family Explorer']::text[],
  is_senior_vip boolean NOT NULL DEFAULT false,
  accessibility_prefs jsonb NOT NULL DEFAULT '{"largeText": false, "audioHints": false, "highContrast": false}'::jsonb,
  last_active_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auth_magic_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  invite_token text,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_token_hash text NOT NULL UNIQUE,
  refresh_token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS circles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  circle_type text NOT NULL DEFAULT 'primary_household',
  invite_token text NOT NULL UNIQUE,
  streak_weeks int4 NOT NULL DEFAULT 1,
  streak_shields int4 NOT NULL DEFAULT 2,
  last_shield_grant_month text,
  last_active_week text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS circle_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  relationship_label text NOT NULL DEFAULT 'Family Member',
  role text NOT NULL DEFAULT 'member',
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (circle_id, user_id)
);

CREATE TABLE IF NOT EXISTS quest_templates (
  id text PRIMARY KEY,
  quest_type text NOT NULL,
  game_type text NOT NULL,
  title text NOT NULL,
  prompt_text text NOT NULL,
  xp_reward int4 NOT NULL DEFAULT 50,
  duration_hours int4 NOT NULL DEFAULT 168,
  target_role text
);

CREATE TABLE IF NOT EXISTS quests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  template_id text REFERENCES quest_templates(id) ON DELETE SET NULL,
  quest_type text NOT NULL,
  game_type text NOT NULL,
  title text NOT NULL,
  prompt_text text NOT NULL,
  xp_reward int4 NOT NULL DEFAULT 50,
  target_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  expires_at timestamptz,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS quest_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_id uuid NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submission_kind text NOT NULL DEFAULT 'entry',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_revealed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quest_id, user_id, submission_kind)
);

CREATE TABLE IF NOT EXISTS posts_and_stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quest_id uuid REFERENCES quests(id) ON DELETE SET NULL,
  title text,
  content_text text,
  media_urls text[] NOT NULL DEFAULT ARRAY[]::text[],
  audio_url text,
  location_point geometry(Point, 4326),
  location_label text,
  is_pinned_landmark boolean NOT NULL DEFAULT false,
  landmark_year text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES posts_and_stories(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reaction_type text NOT NULL,
  comment_text text,
  audio_reply_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS xp_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  circle_id uuid REFERENCES circles(id) ON DELETE SET NULL,
  amount int4 NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for spatial lookups & fast chronological circle feeds
CREATE INDEX IF NOT EXISTS idx_users_home_point ON users USING GIST (home_point);
CREATE INDEX IF NOT EXISTS idx_posts_location_point ON posts_and_stories USING GIST (location_point);
CREATE INDEX IF NOT EXISTS idx_posts_circle_created ON posts_and_stories (circle_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quests_circle_status ON quests (circle_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reactions_post_created ON reactions (post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_circle_memberships_user ON circle_memberships (user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions (user_id);
