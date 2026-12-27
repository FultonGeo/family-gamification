"use client";

import React, { useState } from "react";
import {
  Lock,
  ShieldCheck,
  Smartphone,
  HelpCircle,
  Sparkles,
  ChevronDown,
  Map as MapIcon,
  ScrollText,
  Gamepad2,
  BookHeart,
  Users,
  EyeOff,
  Server,
  ImageOff,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";

const FAQS = [
  {
    q: "Can strangers or Google see photos of our kids and babies?",
    a: "No! Your app blocks all search engines (robots.txt + noimageindex headers), requires an invite-only login to see anything, and never generates public image URLs. Every single photo is checked against your family Circle membership before our server streams it.",
  },
  {
    q: "Where are our photos actually stored?",
    a: "Photos and voice notes live inside YOUR OWN private Google Cloud Storage bucket (encrypted at rest by Google with AES-256 and sent strictly over HTTPS/TLS). Only authenticated members of that exact Circle can view them.",
  },
  {
    q: "Can people download or right-click save baby photos?",
    a: "No download buttons exist anywhere, right-click & drag-to-save are disabled, and a transparent touch shield blocks iOS Safari's long-press 'Save to Photos' menu. Posters can also turn on a subtle 'Private • View Only' watermark showing the viewer's name.",
  },
  {
    q: "What about taking a screenshot with a phone?",
    a: "Honest answer: no web app or phone app on earth (not even Snapchat or Instagram) can physically stop someone from taking a photo of their screen with another camera or a hardware screenshot. That's why your Circle is invite-only for trusted family — and you can remove anyone instantly if ever needed.",
  },
  {
    q: "Can I call him 'Dad', while my spouse sees 'Grandpa Joe' and my daughter sees 'Papaw'?",
    a: "Yes! Go to Circles → Members (or tap Family on the Map) and press 'Who to me?'. Pick their relationship from the full dropdown and type what YOU call them. That custom name is private to your account — everyone else sets their own!",
  },
  {
    q: "Why did a new family member show up as their email instead of their name?",
    a: "If someone joined before entering a name, we previously generated a fallback from their email. Now the invite & sign-in pages ask for their real name right away. For anyone already joined, they can tap the yellow banner (or Profile Settings), OR the Circle Host can tap the pencil icon beside their name in Circles → Members to fix it immediately.",
  },
  {
    q: "What if two or more of us live in the same house?",
    a: "Two easy ways! (1) Tap your spouse's or roommate's house on the map and press '🏠 Invite to Share My House' (or go to My Home → Address → Invite Someone to Share Your House) — they'll get a push alert and a banner to Accept with one tap! (2) Or they can pick your house directly inside My Home → Address → 'Live in the Same House as Someone Else?'. You'll share ONE 3D house and combined nameplate on the map (like 'Sam & Jordan'), and anyone living there can customize, move, or rotate it together!",
  },
  {
    q: "Can we play a real song when family visits our house on the map?",
    a: "Yes! Open My Home → ✨ Porch and search any song or artist under House Theme Song (powered by Apple iTunes previews — free, no login required!). Preview clips right inside the picker and pick your favorite. When family taps your house, the 30-second song clip plays with album art, Play/Pause, and a Mute Auto-Play button they can toggle anytime.",
  },
  {
    q: "How do I see our personal 3D house on the Vice 3D map — and the real Google 3D Drone View?",
    a: "On the Vice 3D Map, zoom in past street level to see everyone's true rotatable Three.js 3D house (matched from your uploaded house photo with real stories, roof shape, brick/siding, garage & glowing windows). For the full photorealistic view, tap '🚁 Real 3D Drone View' on anyone's home (or the 🚁 icon in Family) to launch a 360° Google Earth 3D drone orbit around their actual house, yard, and neighborhood!",
  },
  {
    q: "What are the pulsing M, ★, ?, 📷, and S icons on the map?",
    a: "Those are GTA-style Family Mission Blips! Every active quest appears right on the map — M for Main Mission, ★ diamond for VIP Bounty, ? for Mystery/Trivia/Two Truths, 📷 for Photo Ops, 🧭 for Explore, and S for Side Quests. Tap any blip to read the mission briefing and play it right from the map for XP (plus a Mission Passed celebration!). You can also drop custom missions anywhere via Missions → + Drop Mission.",
  },
  {
    q: "What are Drops and Geo-Radar on the 3D Map?",
    a: "Drops highlight REAL local parks, museums, libraries, historic spots, and places your family plants ('+ Plant Spot') with a quick trivia fact to collect them. Geo-Radar is a US-only hot/cold scavenger hunt across 48 famous American landmarks (plus custom clues your family hides!) with 2 Radar Pings per round and Region Hints.",
  },
  {
    q: "I've never played Wordle or Connections — where are the instructions?",
    a: "Every game and major section now has a friendly '?' info icon or 'How to Play' / 'Rules' button right in its header! Tap it anytime to see step-by-step instructions and color-coded example tiles.",
  },
  {
    q: "Does the app share our home address or photo GPS data?",
    a: "Never publicly! Every uploaded photo is automatically re-encoded in your browser before uploading, stripping hidden iPhone EXIF GPS data. On the Vice 3D Map, you control whether your home pin sits right on your house (strictly inside your private invite-only Circle) or shifts to approximate city level — toggle it anytime in My Home.",
  },
  {
    q: "Why don't I need a password to sign in?",
    a: "Passwords are hard to remember and easy to lose. We use one-tap Magic Links sent to your email so grandparents and parents can sign in effortlessly.",
  },
  {
    q: "How do I put this on my iPhone, iPad, or Android like a real app?",
    a: "Tap the 'Open App Install Walkthrough' button above! On iPhone/iPad Safari it's Share → Add to Home Screen. On Android Chrome it's Install App / Add to Home Screen. It opens full screen with no browser bar!",
  },
  {
    q: "How do Push Notifications work (and how do I mute, snooze, or test them)?",
    a: "Tap 'Enable Alerts' on the green banner at the top of the app — or anytime inside Profile Settings (top-right avatar) or Circles → Settings. You'll get instant alerts when someone waves, rings your doorbell, signs your guestbook, posts a memory, reacts/comments, starts a game, makes a move on your turn, finishes a quest, drops a map mission, or asks to join. On iPhone/iPad (iOS 16.4+), add the app to your Home Screen first so Apple allows push alerts. Inside Profile Settings or Circles you can also Snooze (1h / 8h / 24h), Mute All, Resume, Send Test Alert, or Turn Off anytime.",
  },
  {
    q: "What is the difference between 'For You' and 'Latest' in The Vault?",
    a: "'Latest' is strictly newest-first. 'For You' uses our transparent Family Pulse algorithm to surface unseen posts, active comment conversations, newly unlocked Time Capsules, voice notes, and posts with zero replies yet ('Needs Family Love') so every visit feels warm and lively.",
  },
  {
    q: "How do Time Capsule Letters work?",
    a: "Pick any future date (like a baby's 1st birthday or next New Year's!). Our server withholds the letter text, photo, and audio until that date arrives — nobody can peek early, not even through browser dev tools.",
  },
  {
    q: "What happens if our family goes on vacation and misses a week?",
    a: "Nothing bad! Every Circle receives 2 free Streak Shields each month that automatically protect your weekly streak. Personal Daily Sparks also include a forgiving 2-day grace window.",
  },
  {
    q: "How do I earn XP, Levels, Titles, and Trophy Badges?",
    a: "Share memories (+50 XP), voice notes (+90 XP), recipes (+85 XP), Time Capsules (+95 XP), play Daily Puzzles (+35–50 XP), send 1-tap Waves (+10 XP), and get a 1.5x Cross-Gen Bonus whenever you reply to or heart a Senior VIP member! Your first action each day also earns a +25 Daily Spark bonus.",
  },
  {
    q: "Can we have separate Circles for different sides of the family?",
    a: "Yes! Head to the Circles tab and tap 'Create a New Circle'. Each Circle has completely isolated feeds, photos, games, maps, and invite codes.",
  },
  {
    q: "How do family invites and Host Approval work?",
    a: "In the Circles tab, you can optionally pick who someone is to you (like Dad or Sister) and enter their name, then tap Share or Copy Invite Link. When they open it, those fields are pre-filled (they can still change them), they enter their email, and once they tap their sign-in link they wait in a private lobby until the host taps Approve in Circles.",
  },
  {
    q: "What is 'Show Completed Quests', and how do I customize quest timers or features?",
    a: "Quests stay active for 1 week (7 days) by default before moving into the Completed Quests archive, and late entries remain welcome by default so nobody misses out. Circle hosts can tap the Settings gear icon (or open /settings) to customize quest durations, late-entry rules, archive retention, XP goals, privacy options, and turn optional map features on or off.",
  },
  {
    q: "Does the app ever send our baby photos to AI?",
    a: "Never. Your private Vault & baby photos are strictly excluded from all AI features and AI Studio only processes text (or an optional voice note chosen by the host). The only photo AI feature is strictly opt-in inside 'My Home → Build 3D' if you explicitly upload an exterior photo of your house to match your 3D house model.",
  },
];

export default function HelpPrivacyPage() {
  const { setShowIosGuide } = useApp();
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <AppShell hintText="Everything you need to know about how Family Quest Hub works, how we protect baby photos, and how XP and Family Pulse work.">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold text-[#231F1D] flex items-center gap-2">
            <HelpCircle className="w-6 h-6 text-[#C2410C]" />
            Help, FAQ &amp; Privacy
          </h1>
          <p className="text-sm text-[#5C5550]">
            Plain-English guide for every family member — young parents to grandparents.
          </p>
        </div>

        {/* App Install Walkthrough CTA */}
        <section className="rounded-3xl bg-[#231F1D] text-white p-5 space-y-3 shadow-md">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#322C29] border border-[#F59E0B]/50 text-[#FCD34D] flex items-center justify-center shrink-0">
              <Smartphone className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold">Add It Like a Real App</h2>
              <p className="text-xs text-[#D6CEC8] leading-relaxed">
                Step-by-step instructions for iPhone, iPad, and Android — full screen, stays signed in, zero App Store clutter.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowIosGuide(true)}
            className="tap-target w-full rounded-2xl bg-white text-[#231F1D] font-extrabold text-sm py-3 hover:bg-[#FBF9F5] transition"
          >
            Open Phone &amp; Tablet Install Walkthrough
          </button>
        </section>

        {/* Baby-Safe Privacy & Security Section */}
        <section id="privacy" className="fqh-card p-5 space-y-4 border-[#A7F3D0] scroll-mt-24">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-[#1E6B52]" />
            <h2 className="text-xl font-extrabold text-[#14532D]">
              Baby-Safe Privacy &amp; Security
            </h2>
          </div>
          <p className="text-sm text-[#231F1D] leading-relaxed">
            New parents shouldn&apos;t have to post baby photos on public social media just to share them with Grandma and cousins. Here is exactly how Family Quest Hub protects every photo:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 space-y-1">
              <Server className="w-5 h-5 text-[#1E6B52]" />
              <p className="font-extrabold text-[#14532D]">Your Own Private Storage</p>
              <p className="text-[#166534] leading-snug">
                Saved to your family&apos;s private encrypted media storage (local server, AWS S3 / R2 / MinIO, Azure Blob, or Google Cloud Storage). No public links ever exist.
              </p>
            </div>
            <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 space-y-1">
              <Lock className="w-5 h-5 text-[#1E6B52]" />
              <p className="font-extrabold text-[#14532D]">Circle-Locked Access</p>
              <p className="text-[#166534] leading-snug">
                Every photo checks your login cookie AND Circle membership in Postgres before loading.
              </p>
            </div>
            <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 space-y-1">
              <ImageOff className="w-5 h-5 text-[#1E6B52]" />
              <p className="font-extrabold text-[#14532D]">View-Only + No Download</p>
              <p className="text-[#166534] leading-snug">
                No download button, right-click blocked, iOS long-press shield, and optional viewer watermark.
              </p>
            </div>
            <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 space-y-1">
              <EyeOff className="w-5 h-5 text-[#1E6B52]" />
              <p className="font-extrabold text-[#14532D]">GPS Stripped &amp; Zero Indexing</p>
              <p className="text-[#166534] leading-snug">
                Camera GPS metadata is stripped on upload. Google &amp; AI crawlers are blocked completely.
              </p>
            </div>
          </div>
          <p className="text-[11px] text-[#5C5550] bg-[#FBF9F5] border border-[#E6DDD0] rounded-xl p-3">
            <strong>Honest Promise:</strong> No app on earth can block someone from taking a picture of a screen with another camera. We keep your Circle strictly invite-only with instant access revocation so only trusted family enters.
          </p>
        </section>

        {/* How the 5 Tabs Work */}
        <section className="fqh-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-lg font-extrabold text-[#231F1D]">Quick Tour of the 5 Tabs</h2>
            <button
              type="button"
              onClick={() => {
                window.scrollTo({ top: 0 });
                window.dispatchEvent(new Event("fqh:start-tour"));
              }}
              className="rounded-xl bg-[#C2410C] text-white text-xs font-extrabold px-3 py-2 tap-target hover:bg-[#9A3412] transition"
            >
              ▶ Replay Walkthrough
            </button>
          </div>
          <div className="space-y-2.5 text-sm">
            {[
              { icon: MapIcon, label: "Map", desc: "Vice 3D Map with personal 3D houses, pulsing GTA-style mission blips (M, ★, ?, 📷), collapsible Family menu, Real-Place Drops & US Geo-Radar." },
              { icon: ScrollText, label: "Quests", desc: "Low-pressure weekly memory prompts, baby milestones, micro-hunts & 75+ starter ideas." },
              { icon: Gamepad2, label: "Games", desc: "Daily Wordle, Connections & Memory Match, 6 turn-based games & 200+ trivia questions." },
              { icon: BookHeart, label: "Vault", desc: "Private feed with photos, voice notes, Recipe Book, Quote Wall, Time Capsules & Gazette." },
              { icon: Users, label: "Circles", desc: "Your Level & Badges, personalized invite links with host approval, Circle Admin Settings, and Accessibility toggles." },
            ].map(({ icon: Icon, label, desc }) => (
              <div key={label} className="flex items-start gap-3 rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3">
                <div className="w-9 h-9 rounded-xl bg-white border border-[#E6DDD0] text-[#C2410C] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-extrabold text-[#231F1D]">{label}</p>
                  <p className="text-xs text-[#5C5550]">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Smart Feed Transparency */}
        <section id="feed" className="fqh-card p-5 space-y-2.5 scroll-mt-24">
          <h2 className="text-lg font-extrabold flex items-center gap-2 text-[#231F1D]">
            <Sparkles className="w-5 h-5 text-[#B45309]" />
            How &ldquo;For You&rdquo; (Family Pulse) Works
          </h2>
          <p className="text-sm text-[#5C5550] leading-relaxed">
            Big social media optimizes for outrage and endless scrolling. Our tiny family algorithm does the opposite — it optimizes for <strong>warmth and connection</strong>:
          </p>
          <ul className="text-xs text-[#231F1D] space-y-1.5 list-disc list-inside">
            <li><strong>Unseen First:</strong> Posts you haven&apos;t read yet float near the top.</li>
            <li><strong>Active Conversations:</strong> A new reply gently bumps an older photo back up so you catch the family banter.</li>
            <li><strong>Needs Family Love:</strong> Quiet posts with 0 reactions get a friendly boost so nobody feels overlooked.</li>
            <li><strong>Heartfelt Highlights:</strong> Voice memories, baby-safe photos, recipes, newly unlocked Time Capsules &amp; VIP posts get a gentle lift.</li>
            <li><strong>You&apos;re in Control:</strong> Toggle to <strong>Latest</strong> anytime for strict chronological order.</li>
          </ul>
        </section>

        {/* FAQ Accordion */}
        <section className="space-y-2.5">
          <h2 className="text-lg font-extrabold text-[#231F1D]">Frequently Asked Questions</h2>
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={idx} className="fqh-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="tap-target w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 font-extrabold text-sm text-[#231F1D]"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-5 h-5 text-[#C2410C] shrink-0 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="px-4 pb-4 text-xs text-[#5C5550] leading-relaxed border-t border-[#E6DDD0] pt-3">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </section>
      </div>
    </AppShell>
  );
}
