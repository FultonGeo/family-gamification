-- Family Quest Hub — PostgreSQL + PostGIS Schema (Idempotent)

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL,
  email text NOT NULL UNIQUE,
  phone text,
  avatar_url text,
  avatar_config jsonb,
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

-- Idempotent migrations for existing databases
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_config jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_streak int4 NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_daily_date text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS home_address text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS use_exact_pin boolean NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS home_customization jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Member Verification & Host Approval Waiting Room
ALTER TABLE circles ADD COLUMN IF NOT EXISTS require_approval boolean NOT NULL DEFAULT true;
ALTER TABLE circles ADD COLUMN IF NOT EXISTS security_question text;
ALTER TABLE circle_memberships ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'approved';
ALTER TABLE circle_memberships ADD COLUMN IF NOT EXISTS join_answer text;

-- Granular Audience Sharing on Posts
ALTER TABLE posts_and_stories ADD COLUMN IF NOT EXISTS visibility_scope text NOT NULL DEFAULT 'circle';
ALTER TABLE posts_and_stories ADD COLUMN IF NOT EXISTS target_group_id uuid;
ALTER TABLE posts_and_stories ADD COLUMN IF NOT EXISTS target_user_ids uuid[] NOT NULL DEFAULT ARRAY[]::uuid[];

ALTER TABLE posts_and_stories ADD COLUMN IF NOT EXISTS post_kind text NOT NULL DEFAULT 'memory';
ALTER TABLE posts_and_stories ADD COLUMN IF NOT EXISTS unlock_at timestamptz;
ALTER TABLE posts_and_stories ADD COLUMN IF NOT EXISTS extra_data jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS post_views (
  post_id uuid NOT NULL REFERENCES posts_and_stories(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS family_waves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  from_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  emoji text NOT NULL DEFAULT '👋',
  message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS daily_puzzle_plays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  puzzle_date text NOT NULL,
  puzzle_type text NOT NULL,
  solved boolean NOT NULL DEFAULT false,
  attempts int4 NOT NULL DEFAULT 0,
  score int4 NOT NULL DEFAULT 0,
  share_grid text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (circle_id, user_id, puzzle_date, puzzle_type)
);

CREATE TABLE IF NOT EXISTS family_quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  creator_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS family_quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES family_quizzes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score int4 NOT NULL,
  total int4 NOT NULL,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quiz_id, user_id)
);

CREATE TABLE IF NOT EXISTS user_badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_id text NOT NULL,
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, badge_id)
);

CREATE TABLE IF NOT EXISTS ai_usage_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  circle_id uuid REFERENCES circles(id) ON DELETE SET NULL,
  feature text NOT NULL,
  model text NOT NULL,
  mode text NOT NULL DEFAULT 'gemini',
  prompt_tokens int4 NOT NULL DEFAULT 0,
  output_tokens int4 NOT NULL DEFAULT 0,
  estimated_cost_usd numeric(10,6) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  artifact_type text NOT NULL,
  title text NOT NULL,
  summary text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS house_guestbook (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  host_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  visitor_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_kind text NOT NULL DEFAULT 'note',
  emoji text NOT NULL DEFAULT '🔔',
  message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS world_drop_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  drop_date text NOT NULL,
  drop_id text NOT NULL,
  relic_name text NOT NULL,
  xp_awarded int4 NOT NULL DEFAULT 50,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (circle_id, user_id, drop_date, drop_id)
);

CREATE TABLE IF NOT EXISTS world_game_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_mode text NOT NULL,
  score int4 NOT NULL,
  distance_miles int4,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS circle_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  name text NOT NULL,
  emoji text NOT NULL DEFAULT '👥',
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS circle_group_members (
  group_id uuid NOT NULL REFERENCES circle_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, user_id)
);

CREATE TABLE IF NOT EXISTS care_spots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  honoree_name text NOT NULL,
  spot_kind text NOT NULL DEFAULT 'hospital',
  title text NOT NULL,
  place_label text,
  private_note text,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  visibility_scope text NOT NULL DEFAULT 'circle',
  target_group_id uuid REFERENCES circle_groups(id) ON DELETE SET NULL,
  target_user_ids uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
  expires_at timestamptz NOT NULL,
  is_closed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS care_wishes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  spot_id uuid NOT NULL REFERENCES care_spots(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_emoji text NOT NULL DEFAULT '💐',
  message text,
  audio_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS memorials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  maiden_name text,
  nicknames text[] NOT NULL DEFAULT ARRAY[]::text[],
  relationship_summary text,
  birth_date text,
  passing_date text,
  birth_year int4,
  passing_year int4,
  bio text,
  favorite_saying text,
  favorite_song text,
  favorite_dish text,
  portrait_url text,
  home_address text,
  lat double precision,
  lng double precision,
  home_customization jsonb NOT NULL DEFAULT '{}'::jsonb,
  co_keeper_ids uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ofrenda_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  memorial_id uuid NOT NULL REFERENCES memorials(id) ON DELETE CASCADE,
  placed_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tier int4 NOT NULL DEFAULT 2,
  slot_index int4 NOT NULL DEFAULT 0,
  object_type text NOT NULL,
  label text,
  note text,
  audio_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS async_games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  game_type text NOT NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'waiting',
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  opponent_id uuid REFERENCES users(id) ON DELETE SET NULL,
  is_bot boolean NOT NULL DEFAULT false,
  current_turn_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  winner_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  winner_label text,
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_move_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trivia_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category text NOT NULL,
  score int4 NOT NULL,
  total int4 NOT NULL,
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
CREATE INDEX IF NOT EXISTS idx_async_games_circle ON async_games (circle_id, status, last_move_at DESC);
CREATE INDEX IF NOT EXISTS idx_trivia_scores_circle ON trivia_scores (circle_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_family_waves_circle ON family_waves (circle_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_daily_puzzle_plays_lookup ON daily_puzzle_plays (circle_id, puzzle_date, puzzle_type);
CREATE INDEX IF NOT EXISTS idx_family_quizzes_circle ON family_quizzes (circle_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_badges_user ON user_badges (user_id);
CREATE INDEX IF NOT EXISTS idx_posts_kind ON posts_and_stories (circle_id, post_kind, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON ai_usage_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_user ON ai_usage_log (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_artifacts_circle ON ai_artifacts (circle_id, artifact_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_house_guestbook_host ON house_guestbook (circle_id, host_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_world_drop_claims_lookup ON world_drop_claims (circle_id, drop_date);
CREATE INDEX IF NOT EXISTS idx_world_game_scores_circle ON world_game_scores (circle_id, game_mode, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_circle_memberships_status ON circle_memberships (circle_id, status);
CREATE INDEX IF NOT EXISTS idx_circle_groups_circle ON circle_groups (circle_id);
CREATE INDEX IF NOT EXISTS idx_care_spots_active ON care_spots (circle_id, is_closed, expires_at);
CREATE INDEX IF NOT EXISTS idx_care_wishes_spot ON care_wishes (spot_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_memorials_circle ON memorials (circle_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ofrenda_items_memorial ON ofrenda_items (memorial_id, created_at ASC);

-- Per-viewer relationships, invite display name, real-place drops & custom Geo-Radar clues
ALTER TABLE auth_magic_links ADD COLUMN IF NOT EXISTS display_name text;

CREATE TABLE IF NOT EXISTS user_relationships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  viewer_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  relationship_type text NOT NULL,
  custom_name text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (circle_id, viewer_user_id, target_user_id)
);

CREATE TABLE IF NOT EXISTS community_map_drops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  place_name text NOT NULL,
  category text NOT NULL DEFAULT 'landmark',
  emoji text NOT NULL DEFAULT '📍',
  city_label text,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  fun_fact text,
  question text NOT NULL,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  correct_answer text NOT NULL,
  xp_reward int4 NOT NULL DEFAULT 50,
  is_daily_cache boolean NOT NULL DEFAULT false,
  cache_date text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS custom_radar_clues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  city text NOT NULL,
  region text NOT NULL,
  clue text NOT NULL,
  fun_fact text,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_relationships_viewer ON user_relationships (circle_id, viewer_user_id);
CREATE INDEX IF NOT EXISTS idx_community_map_drops_circle ON community_map_drops (circle_id, is_daily_cache, cache_date);
CREATE INDEX IF NOT EXISTS idx_custom_radar_clues_circle ON custom_radar_clues (circle_id, created_at DESC);

-- Shared household support (multiple residents sharing one 3D house & pin)
ALTER TABLE users ADD COLUMN IF NOT EXISTS shared_home_host_id uuid REFERENCES users(id) ON DELETE SET NULL;

-- Fast lookup for Web Push subscriptions by user
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions (user_id);

-- Consent-based Shared Household Invites
CREATE TABLE IF NOT EXISTS household_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  from_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_household_invites_to ON household_invites (to_user_id, status);
CREATE INDEX IF NOT EXISTS idx_household_invites_from ON household_invites (from_user_id, status);

-- Open-source Circle Admin Settings & Personalized Invite Pre-fill
ALTER TABLE circles ADD COLUMN IF NOT EXISTS settings jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE auth_magic_links ADD COLUMN IF NOT EXISTS relationship_label text;
ALTER TABLE auth_magic_links ADD COLUMN IF NOT EXISTS invited_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL;
