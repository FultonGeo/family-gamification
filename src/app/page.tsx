"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Star,
  Plus,
  X,
  Volume2,
  Home,
  MapPin,
  Crosshair,
  Bell,
  Send,
  Trophy,
  Users,
  ChevronDown,
  Radar,
  Lightbulb,
  UserCog,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { ImageUploader } from "@/components/ImageUploader";
import { ProtectedPhoto } from "@/components/ProtectedPhoto";
import { UserAvatar } from "@/components/UserAvatar";
import { House3DScene } from "@/components/House3DScene";
import { HomeCustomizerModal } from "@/components/HomeCustomizerModal";
import { PorchMusicPlayer } from "@/components/PorchMusicPlayer";
import { RealHouse3DViewer } from "@/components/RealHouse3DViewer";
import { MemorialModal } from "@/components/MemorialModal";
import { AudiencePicker, type AudienceSelection } from "@/components/AudiencePicker";
import { InfoTip } from "@/components/InfoTip";
import { QuestGameModal } from "@/components/QuestGameCard";
import {
  getGtaQuestBlipStyle,
  type MapQuestMarker,
} from "@/lib/map-quests";
import { CARD_THEMES, normalizeHomeCustomization, normalizeHouseBlueprint } from "@/lib/home-customizer";
import { normalizeCircleSettings } from "@/lib/circle-settings";
import { groupMembersIntoHouseholds } from "@/lib/households";
import { RELATIONSHIP_GROUPS } from "@/lib/relationships";
import {
  DROP_CATEGORIES,
  RADAR_PACKS,
  type RadarPackId,
} from "@/lib/world-games";
import type {
  CareSpotItem,
  CareWishItem,
  CircleGroupItem,
  CircleMember,
  LandmarkPin,
  MemorialItem,
} from "@/lib/types";
import type { RadarPingMarker, WorldDropMarker } from "@/components/WorldMapCanvas";

const WorldMapCanvas = dynamic(() => import("@/components/WorldMapCanvas"), { ssr: false });

type WorldMode = "explore" | "drops" | "georadar";

interface DropItem extends WorldDropMarker {
  source?: string;
  category?: string;
  cityLabel?: string;
  funFact?: string;
  relicName: string;
  question: string;
  options: string[];
  correctAnswer?: string;
  xpReward: number;
  claimedByNames: string[];
}

interface RadarTargetItem {
  id: string;
  clue: string;
  category: string;
  difficulty: string;
  isCustom?: boolean;
}

interface RadarLeaderboardRow {
  userId: string;
  displayName: string;
  totalScore: number;
  rounds: number;
}

interface GuestbookEntry {
  id: string;
  entryKind: string;
  emoji: string;
  message: string | null;
  visitorName: string;
  visitorAvatarUrl: string | null;
  visitorAvatarConfig: CircleMember["avatarConfig"];
  createdAt: string;
}

export default function WorldMapPage() {
  const { user, activeCircle, showToast, refreshSession } = useApp();
  const circleSettings = normalizeCircleSettings(activeCircle?.settings);
  const isHost = activeCircle?.role === "owner" || activeCircle?.role === "admin";
  const [members, setMembers] = useState<CircleMember[]>([]);
  const [landmarks, setLandmarks] = useState<LandmarkPin[]>([]);
  const [litCitiesCount, setLitCitiesCount] = useState(0);
  const [viewMode, setViewMode] = useState<"3d" | "2d">(circleSettings.defaultMapView);
  const [worldMode, setWorldMode] = useState<WorldMode>("explore");
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number; zoom?: number; seq: number } | null>(null);
  const flySeqRef = useRef(0);

  // Collapsible Family Directory Dropdown
  const [familyMenuOpen, setFamilyMenuOpen] = useState(false);
  const [familySearch, setFamilySearch] = useState("");

  // Selected Pin / Home / Customizer / Real 3D Drone View / Live Placement
  const [selectedPin, setSelectedPin] = useState<LandmarkPin | null>(null);
  const [selectedMember, setSelectedMember] = useState<CircleMember | null>(null);
  const [droneViewMember, setDroneViewMember] = useState<CircleMember | null>(null);
  const [homeModalOpen, setHomeModalOpen] = useState(false);
  const [placingHouse, setPlacingHouse] = useState(false);
  const [placeLatLng, setPlaceLatLng] = useState<{ lat: number; lng: number } | null>(null);
  const [placeRotationDeg, setPlaceRotationDeg] = useState(180);
  const [savingPlacement, setSavingPlacement] = useState(false);

  // Quick Per-Viewer Relationship Editor inside Home Drawer
  const [editingRel, setEditingRel] = useState(false);
  const [relTypeDraft, setRelTypeDraft] = useState("Dad");
  const [relCustomDraft, setRelCustomDraft] = useState("");
  const [savingRel, setSavingRel] = useState(false);

  // Porch Guestbook
  const [guestbook, setGuestbook] = useState<GuestbookEntry[]>([]);
  const [guestNote, setGuestNote] = useState("");
  const [ringing, setRinging] = useState(false);

  // Landmark Drop Mode
  const [pickMode, setPickMode] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [title, setTitle] = useState("");
  const [year, setYear] = useState("");
  const [locLabel, setLocLabel] = useState("");
  const [story, setStory] = useState("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Real-Place & Community Drops State
  const [drops, setDrops] = useState<DropItem[]>([]);
  const [activeDrop, setActiveDrop] = useState<DropItem | null>(null);
  const [plantDropOpen, setPlantDropOpen] = useState(false);
  const [dpName, setDpName] = useState("");
  const [dpCategory, setDpCategory] = useState<string>("park");
  const [dpAddress, setDpAddress] = useState("");
  const [dpFact, setDpFact] = useState("");
  const [dpQuestion, setDpQuestion] = useState("");
  const [dpCorrect, setDpCorrect] = useState("");
  const [dpWrong1, setDpWrong1] = useState("");
  const [dpWrong2, setDpWrong2] = useState("");
  const [dpWrong3, setDpWrong3] = useState("");
  const [plantingDrop, setPlantingDrop] = useState(false);

  // Expanded Geo-Radar Scavenger Hunt State
  const [radarPack, setRadarPack] = useState<RadarPackId>("daily");
  const [radarTargets, setRadarTargets] = useState<RadarTargetItem[]>([]);
  const [radarLeaderboard, setRadarLeaderboard] = useState<RadarLeaderboardRow[]>([]);
  const [radarIdx, setRadarIdx] = useState(0);
  const [radarPings, setRadarPings] = useState<RadarPingMarker[]>([]);
  const [lastPingInfo, setLastPingInfo] = useState<{
    distanceMiles: number;
    direction: string;
    heat: { emoji: string; label: string; color: string };
  } | null>(null);
  const [regionHint, setRegionHint] = useState<string | null>(null);
  const [huntScores, setHuntScores] = useState<number[]>([]);
  const [huntFinished, setHuntFinished] = useState(false);
  const [radarBusy, setRadarBusy] = useState(false);
  const [radarResult, setRadarResult] = useState<{
    distanceMiles: number;
    score: number;
    target: { name: string; city: string; region?: string; lat: number; lng: number; funFact: string };
    xp?: { awarded: number };
  } | null>(null);
  const [laserLine, setLaserLine] = useState<{ from: [number, number]; to: [number, number] } | null>(null);

  // Create Custom Family Radar Clue Modal
  const [createClueOpen, setCreateClueOpen] = useState(false);
  const [clName, setClName] = useState("");
  const [clCity, setClCity] = useState("");
  const [clRegion, setClRegion] = useState("");
  const [clClue, setClClue] = useState("");
  const [clFact, setClFact] = useState("");
  const [savingClue, setSavingClue] = useState(false);

  const [missionBanner, setMissionBanner] = useState<{ title: string; subtitle: string } | null>(null);
  const [outgoingHouseInvites, setOutgoingHouseInvites] = useState<
    Array<{ id: string; toUserId: string; toName: string }>
  >([]);
  const [houseInviteBusy, setHouseInviteBusy] = useState(false);

  // GTA-Style Map Missions State
  const [mapQuests, setMapQuests] = useState<MapQuestMarker[]>([]);
  const [missionsMenuOpen, setMissionsMenuOpen] = useState(false);
  const [selectedMapQuest, setSelectedMapQuest] = useState<MapQuestMarker | null>(null);
  const [activeQuestModalId, setActiveQuestModalId] = useState<string | null>(null);
  const [dropQuestOpen, setDropQuestOpen] = useState(false);
  const [dqPreset, setDqPreset] = useState<"main" | "bounty" | "mystery" | "photo">("main");
  const [dqTitle, setDqTitle] = useState("");
  const [dqPrompt, setDqPrompt] = useState("");
  const [savingDropQuest, setSavingDropQuest] = useState(false);

  // Care Spots, Memorials & Sub-Groups State
  const [groups, setGroups] = useState<CircleGroupItem[]>([]);
  const [careSpots, setCareSpots] = useState<CareSpotItem[]>([]);
  const [selectedCareSpot, setSelectedCareSpot] = useState<CareSpotItem | null>(null);
  const [careWishes, setCareWishes] = useState<CareWishItem[]>([]);
  const [wishEmoji, setWishEmoji] = useState("💐");
  const [wishMessage, setWishMessage] = useState("");
  const [wishAudio, setWishAudio] = useState<string | null>(null);
  const [bedsidePlayingIdx, setBedsidePlayingIdx] = useState<number | null>(null);
  const [createCareOpen, setCreateCareOpen] = useState(false);
  const [careHonoree, setCareHonoree] = useState("");
  const [careKind, setCareKind] = useState<CareSpotItem["spotKind"]>("hospital");
  const [careTitle, setCareTitle] = useState("");
  const [careAddress, setCareAddress] = useState("");
  const [careNote, setCareNote] = useState("");
  const [careDays, setCareDays] = useState(circleSettings.defaultCareSpotDays);
  const [careAudience, setCareAudience] = useState<AudienceSelection>({
    scope: "circle",
    targetGroupId: null,
    targetUserIds: [],
  });

  const [memorials, setMemorials] = useState<MemorialItem[]>([]);
  const [memorialModalOpen, setMemorialModalOpen] = useState(false);
  const [memorialMode, setMemorialMode] = useState<"create" | "view">("view");
  const [activeMemorial, setActiveMemorial] = useState<MemorialItem | null>(null);

  useEffect(() => {
    try {
      const savedMode = window.localStorage.getItem("fqh_map_view");
      if (savedMode === "2d" || savedMode === "3d") {
        setViewMode(savedMode);
      } else {
        setViewMode(circleSettings.defaultMapView);
      }
    } catch {
      setViewMode(circleSettings.defaultMapView);
    }
  }, [circleSettings.defaultMapView]);

  useEffect(() => {
    setCareDays(circleSettings.defaultCareSpotDays);
  }, [circleSettings.defaultCareSpotDays]);

  useEffect(() => {
    if (worldMode === "drops" && !circleSettings.enableRealPlaceDrops) {
      setWorldMode("explore");
    } else if (worldMode === "georadar" && !circleSettings.enableGeoRadar) {
      setWorldMode("explore");
    }
  }, [worldMode, circleSettings.enableRealPlaceDrops, circleSettings.enableGeoRadar]);

  const toggleViewMode = (m: "3d" | "2d") => {
    setViewMode(m);
    try {
      window.localStorage.setItem("fqh_map_view", m);
    } catch {
      // ignore
    }
  };

  const flyToLocation = useCallback((lat: number, lng: number, zoom?: number) => {
    flySeqRef.current += 1;
    setFlyTarget({ lat, lng, zoom, seq: flySeqRef.current });
  }, []);

  const showMissionPassed = useCallback((titleTxt: string, subtitleTxt: string) => {
    setMissionBanner({ title: titleTxt, subtitle: subtitleTxt });
    window.setTimeout(() => setMissionBanner(null), 4200);
  }, []);

  const loadWorldGames = useCallback(
    async (pack: RadarPackId = radarPack) => {
      if (!activeCircle) return;
      const wgRes = await fetch(
        `/api/world-games?circleId=${encodeURIComponent(activeCircle.id)}&pack=${encodeURIComponent(pack)}`,
        { cache: "no-store" }
      );
      if (wgRes.ok) {
        const wg = await wgRes.json();
        setDrops(wg.drops || []);
        setRadarTargets(wg.radarTargets || []);
        setRadarLeaderboard(wg.radarLeaderboard || []);
      }
    },
    [activeCircle, radarPack]
  );

  const loadMap = useCallback(async () => {
    if (!activeCircle) return;
    const [mRes, csRes, memRes, grpRes] = await Promise.all([
      fetch(`/api/map?circleId=${encodeURIComponent(activeCircle.id)}`, { cache: "no-store" }),
      fetch(`/api/care-spots?circleId=${encodeURIComponent(activeCircle.id)}`, { cache: "no-store" }),
      fetch(`/api/memorials?circleId=${encodeURIComponent(activeCircle.id)}`, { cache: "no-store" }),
      fetch(`/api/circles/${encodeURIComponent(activeCircle.id)}/groups`, { cache: "no-store" }),
      loadWorldGames(radarPack),
    ]);
    if (mRes.ok) {
      const data = await mRes.json();
      const nextMembers: CircleMember[] = data.members || [];
      const nextQuests: MapQuestMarker[] = data.mapQuests || [];
      setMembers(nextMembers);
      setLandmarks(data.landmarks || []);
      setMapQuests(nextQuests);
      setLitCitiesCount(Number(data.litCitiesCount || 0));
      setSelectedMember((prev) =>
        prev ? nextMembers.find((x) => x.userId === prev.userId) || null : null
      );
      setSelectedMapQuest((prev) =>
        prev ? nextQuests.find((x) => x.id === prev.id) || null : null
      );
    }
    if (csRes.ok) setCareSpots((await csRes.json()).spots || []);
    if (memRes.ok) {
      const mems: MemorialItem[] = (await memRes.json()).memorials || [];
      setMemorials(mems);
      setActiveMemorial((prev) => (prev ? mems.find((x) => x.id === prev.id) || null : null));
    }
    if (grpRes.ok) setGroups((await grpRes.json()).groups || []);
  }, [activeCircle, loadWorldGames, radarPack]);

  const loadOutgoingInvites = useCallback(async () => {
    if (!activeCircle) return;
    try {
      const res = await fetch("/api/homes/share-invite", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setOutgoingHouseInvites(
        Array.isArray(data.outgoing) ? data.outgoing : []
      );
    } catch {
      // ignore
    }
  }, [activeCircle]);

  useEffect(() => {
    loadMap();
    loadOutgoingInvites();
    const onRefresh = () => {
      loadMap();
      loadOutgoingInvites();
    };
    window.addEventListener("fqh:map-refresh", onRefresh);
    window.addEventListener("fqh:house-invites-changed", onRefresh);
    return () => {
      window.removeEventListener("fqh:map-refresh", onRefresh);
      window.removeEventListener("fqh:house-invites-changed", onRefresh);
    };
  }, [loadMap, loadOutgoingInvites]);

  const sendHouseShareInvite = async (target: CircleMember) => {
    if (!activeCircle) return;
    setHouseInviteBusy(true);
    try {
      const res = await fetch("/api/homes/share-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleId: activeCircle.id,
          targetUserId: target.userId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send invite.");
      showToast(
        data.alreadyPending
          ? `Invite already waiting for ${target.displayName} to accept.`
          : `Sent a house-share invite to ${target.displayName}! Once they accept, you'll share one 3D house.`
      );
      await loadOutgoingInvites();
      window.dispatchEvent(new Event("fqh:house-invites-changed"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not send invite.");
    } finally {
      setHouseInviteBusy(false);
    }
  };

  const cancelHouseShareInvite = async (inviteId: string) => {
    setHouseInviteBusy(true);
    try {
      const res = await fetch("/api/homes/share-invite", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteId, action: "cancel" }),
      });
      if (!res.ok) throw new Error("Could not cancel invite.");
      showToast("Cancelled house-share invite.");
      await loadOutgoingInvites();
      window.dispatchEvent(new Event("fqh:house-invites-changed"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not cancel invite.");
    } finally {
      setHouseInviteBusy(false);
    }
  };

  useEffect(() => {
    if (!activeCircle || !selectedMember) {
      setGuestbook([]);
      setEditingRel(false);
      return;
    }
    setRelTypeDraft(selectedMember.myRelationship || selectedMember.relationshipLabel || "Family Member");
    setRelCustomDraft(selectedMember.myCustomName || "");
    fetch(
      `/api/homes/${encodeURIComponent(selectedMember.userId)}/guestbook?circleId=${encodeURIComponent(
        activeCircle.id
      )}`,
      { cache: "no-store" }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setGuestbook(d.entries || []))
      .catch(() => {});
  }, [activeCircle, selectedMember]);

  const pinnedMembers = members.filter((m) => m.lat !== null && m.lng !== null);
  const unpinnedMembers = members.filter((m) => m.lat === null || m.lng === null);
  const filteredDirectory = [...pinnedMembers, ...unpinnedMembers].filter((m) => {
    const q = familySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.displayName.toLowerCase().includes(q) ||
      (m.realDisplayName || "").toLowerCase().includes(q) ||
      m.relationshipLabel.toLowerCase().includes(q) ||
      (m.cityLabel || "").toLowerCase().includes(q)
    );
  });

  const openMemberHome = (m: CircleMember, openRelEditor = false) => {
    setFamilyMenuOpen(false);
    setSelectedPin(null);
    setActiveDrop(null);
    setSelectedCareSpot(null);
    setSelectedMember(m);
    setEditingRel(openRelEditor);
    if (m.lat !== null && m.lng !== null) {
      flyToLocation(m.lat, m.lng, viewMode === "3d" ? 17.5 : 15.6);
    }
  };

  const startHousePlacement = () => {
    if (!user) return;
    const myMember = members.find((m) => m.userId === user.id);
    const lat = myMember?.lat ?? user.lat;
    const lng = myMember?.lng ?? user.lng;
    const cust = normalizeHomeCustomization(myMember?.homeCustomization ?? user.homeCustomization);
    const bp = normalizeHouseBlueprint(cust.blueprint, cust.houseStyle);

    setFamilyMenuOpen(false);
    setSelectedMember(null);
    setSelectedPin(null);
    setActiveDrop(null);
    setPickMode(false);
    setWorldMode("explore");
    setViewMode("3d");
    setPlaceRotationDeg(bp.rotationDeg ?? 180);
    setPlaceLatLng(lat !== null && lng !== null ? { lat, lng } : null);
    setPlacingHouse(true);
    if (lat !== null && lng !== null) {
      flyToLocation(lat, lng, 18.2);
    }
  };

  const nudgeHouse = (dLat: number, dLng: number) => {
    setPlaceLatLng((prev) =>
      prev
        ? {
            lat: Number((prev.lat + dLat).toFixed(6)),
            lng: Number((prev.lng + dLng).toFixed(6)),
          }
        : prev
    );
  };

  const saveHousePlacement = async () => {
    if (!placeLatLng || savingPlacement) return;
    setSavingPlacement(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat: placeLatLng.lat,
          lng: placeLatLng.lng,
          useExactPin: true,
          homeCustomization: {
            blueprint: { rotationDeg: placeRotationDeg },
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save placement");
      showToast(`🏠 3D house locked at ${placeRotationDeg}°!`);
      setPlacingHouse(false);
      await refreshSession();
      await loadMap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save placement");
    } finally {
      setSavingPlacement(false);
    }
  };

  const saveMemberRelationship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || !selectedMember || savingRel) return;
    setSavingRel(true);
    try {
      const res = await fetch(`/api/circles/${activeCircle.id}/relationships`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: selectedMember.userId,
          relationshipType: relTypeDraft,
          customName: relCustomDraft.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save relationship");
      showToast("Saved how they appear just for you!");
      setEditingRel(false);
      await loadMap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save relationship");
    } finally {
      setSavingRel(false);
    }
  };

  const ringDoorbell = async (member: CircleMember) => {
    if (!activeCircle || ringing) return;
    setRinging(true);
    try {
      const res = await fetch(`/api/homes/${member.userId}/guestbook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ circleId: activeCircle.id, entryKind: "doorbell" }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(`🔔 Ding-dong at ${member.displayName}'s! +${data.xp?.awarded || 10} XP`);
        await refreshSession();
        const gbRes = await fetch(
          `/api/homes/${member.userId}/guestbook?circleId=${encodeURIComponent(activeCircle.id)}`
        );
        if (gbRes.ok) setGuestbook((await gbRes.json()).entries || []);
      }
    } finally {
      setRinging(false);
    }
  };

  const signGuestbook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || !selectedMember || !guestNote.trim()) return;
    const res = await fetch(`/api/homes/${selectedMember.userId}/guestbook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        circleId: activeCircle.id,
        entryKind: "note",
        message: guestNote.trim(),
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setGuestNote("");
      showToast(`Signed porch guestbook! +${data.xp?.awarded || 15} XP`);
      await refreshSession();
      const gbRes = await fetch(
        `/api/homes/${selectedMember.userId}/guestbook?circleId=${encodeURIComponent(activeCircle.id)}`
      );
      if (gbRes.ok) setGuestbook((await gbRes.json()).entries || []);
    }
  };

  const claimSupplyDrop = async (drop: DropItem, option: string) => {
    if (!activeCircle) return;
    const res = await fetch("/api/world-games", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "claim_drop",
        circleId: activeCircle.id,
        dropId: drop.id,
        answer: option,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Could not unlock drop");
      return;
    }
    if (!data.correct) {
      showToast(data.message || "Try again!");
      return;
    }
    showMissionPassed(
      "PLACE DISCOVERED!",
      `${data.relicEmoji} ${data.placeName || data.relicName} • +${data.xp?.awarded || 50} XP`
    );
    setActiveDrop(null);
    await loadWorldGames(radarPack);
    await refreshSession();
  };

  const handlePlantDrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || !dpName.trim() || !dpQuestion.trim() || !dpCorrect.trim()) return;
    setPlantingDrop(true);
    try {
      const options = [dpCorrect.trim(), dpWrong1.trim(), dpWrong2.trim(), dpWrong3.trim()].filter(
        Boolean
      );
      if (options.length < 2) {
        showToast("Add at least 1 wrong choice so it's a fun trivia question!");
        return;
      }
      const res = await fetch("/api/world-games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_community_drop",
          circleId: activeCircle.id,
          placeName: dpName.trim(),
          category: dpCategory,
          address: dpAddress.trim() || undefined,
          lat: pickedCoords?.lat,
          lng: pickedCoords?.lng,
          funFact: dpFact.trim() || undefined,
          question: dpQuestion.trim(),
          options,
          correctAnswer: dpCorrect.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not plant spot");
      showToast(`Planted real spot "${dpName.trim()}"! +${data.xp?.awarded || 35} XP`);
      setPlantDropOpen(false);
      setDpName("");
      setDpAddress("");
      setDpFact("");
      setDpQuestion("");
      setDpCorrect("");
      setDpWrong1("");
      setDpWrong2("");
      setDpWrong3("");
      setPickedCoords(null);
      await loadWorldGames(radarPack);
      await refreshSession();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not plant spot");
    } finally {
      setPlantingDrop(false);
    }
  };

  const resetRadarRound = () => {
    setRadarResult(null);
    setLaserLine(null);
    setPickedCoords(null);
    setRadarPings([]);
    setLastPingInfo(null);
    setRegionHint(null);
  };

  const switchRadarPack = async (pack: RadarPackId) => {
    setRadarPack(pack);
    setRadarIdx(0);
    setHuntScores([]);
    setHuntFinished(false);
    resetRadarRound();
    await loadWorldGames(pack);
  };

  const runRadarPing = async () => {
    const target = radarTargets[radarIdx];
    if (!activeCircle || !target || !pickedCoords || radarPings.length >= 2 || radarBusy) return;
    setRadarBusy(true);
    try {
      const res = await fetch("/api/world-games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "geo_radar_ping",
          circleId: activeCircle.id,
          targetId: target.id,
          guessLat: pickedCoords.lat,
          guessLng: pickedCoords.lng,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setLastPingInfo(data);
        setRadarPings((prev) => [
          ...prev,
          {
            lat: pickedCoords.lat,
            lng: pickedCoords.lng,
            emoji: data.heat.emoji,
            label: `${data.distanceMiles}mi ${data.direction}`,
            color: data.heat.color,
          },
        ]);
        showToast(`${data.heat.emoji} ${data.heat.label} Try going ${data.direction}!`);
      }
    } finally {
      setRadarBusy(false);
    }
  };

  const fetchRegionHint = async () => {
    const target = radarTargets[radarIdx];
    if (!activeCircle || !target || regionHint || radarBusy) return;
    setRadarBusy(true);
    try {
      const res = await fetch("/api/world-games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "geo_radar_hint",
          circleId: activeCircle.id,
          targetId: target.id,
        }),
      });
      const data = await res.json();
      if (res.ok) setRegionHint(data.region);
    } finally {
      setRadarBusy(false);
    }
  };

  const submitGeoRadarGuess = async () => {
    const target = radarTargets[radarIdx];
    if (!activeCircle || !target || !pickedCoords || radarBusy) return;
    setRadarBusy(true);
    try {
      const res = await fetch("/api/world-games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "geo_radar_guess",
          circleId: activeCircle.id,
          targetId: target.id,
          guessLat: pickedCoords.lat,
          guessLng: pickedCoords.lng,
          pingsUsed: radarPings.length,
          usedRegionHint: Boolean(regionHint),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setRadarResult(data);
        setHuntScores((prev) => [...prev, Number(data.score || 0)]);
        setLaserLine({
          from: [pickedCoords.lng, pickedCoords.lat],
          to: [data.target.lng, data.target.lat],
        });
        flyToLocation(data.target.lat, data.target.lng, 11);
        showMissionPassed(
          "TARGET LOCATED!",
          `${data.distanceMiles} mi off • ${data.score} pts • +${data.xp?.awarded || 35} XP`
        );
        await loadWorldGames(radarPack);
        await refreshSession();
      }
    } finally {
      setRadarBusy(false);
    }
  };

  const handleCreateClue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || !pickedCoords || !clName.trim() || !clClue.trim()) return;
    setSavingClue(true);
    try {
      const res = await fetch("/api/world-games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_radar_clue",
          circleId: activeCircle.id,
          name: clName.trim(),
          city: clCity.trim() || "Mystery City",
          region: clRegion.trim() || "Family Area",
          clue: clClue.trim(),
          funFact: clFact.trim() || undefined,
          lat: pickedCoords.lat,
          lng: pickedCoords.lng,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not hide clue");
      showToast(`Clue hidden for "${clName.trim()}"! +${data.xp?.awarded || 40} XP`);
      setCreateClueOpen(false);
      setClName("");
      setClCity("");
      setClRegion("");
      setClClue("");
      setClFact("");
      setPickedCoords(null);
      await switchRadarPack("family");
      await refreshSession();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not hide clue");
    } finally {
      setSavingClue(false);
    }
  };

  const saveLandmark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || !pickedCoords || !title.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleId: activeCircle.id,
          title: title.trim(),
          landmarkYear: year.trim() || undefined,
          locationLabel: locLabel.trim() || undefined,
          contentText: story.trim() || undefined,
          audioUrl: audioUrl || undefined,
          mediaUrls: photoUrl ? [photoUrl] : [],
          lat: pickedCoords.lat,
          lng: pickedCoords.lng,
          isPinnedLandmark: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not pin landmark");
      showToast(`Gold Star pinned! +${data.xp?.awarded || 80} XP`);
      setPickMode(false);
      setPickedCoords(null);
      setTitle("");
      setYear("");
      setLocLabel("");
      setStory("");
      setAudioUrl(null);
      setPhotoUrl(null);
      await loadMap();
      await refreshSession();
    } finally {
      setSaving(false);
    }
  };

  const households = groupMembersIntoHouseholds(members);
  const submitDropQuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || !dqTitle.trim() || !dqPrompt.trim()) return;
    setSavingDropQuest(true);
    try {
      const presetMap = {
        main: { questType: "main", gameType: "pass_the_story", xpReward: 100 },
        bounty: { questType: "bounty", gameType: "pass_the_story", xpReward: 150 },
        mystery: { questType: "side", gameType: "two_truths", xpReward: 90 },
        photo: { questType: "side", gameType: "then_vs_now", xpReward: 100 },
      } as const;
      const cfg = presetMap[dqPreset];
      const fallback = pickedCoords ||
        (pinnedMembers[0]
          ? { lat: pinnedMembers[0].lat!, lng: pinnedMembers[0].lng! }
          : { lat: 39.8, lng: -83.0 });

      const res = await fetch("/api/quests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleId: activeCircle.id,
          questType: cfg.questType,
          gameType: cfg.gameType,
          title: dqTitle.trim(),
          promptText: dqPrompt.trim(),
          xpReward: cfg.xpReward,
          durationHours: 168,
          metadata: {
            mapLat: fallback.lat,
            mapLng: fallback.lng,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not drop mission.");
      showMissionPassed("MISSION DROPPED!", `${dqTitle.trim()} • Live on the Family Map`);
      setDropQuestOpen(false);
      setPickedCoords(null);
      setDqTitle("");
      setDqPrompt("");
      await loadMap();
      flyToLocation(fallback.lat, fallback.lng, 14.2);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not drop mission.");
    } finally {
      setSavingDropQuest(false);
    }
  };

  const pendingMissionCount = mapQuests.filter((q) => !q.hasSubmitted).length;

  const selectedHousehold = selectedMember
    ? households.find((h) => h.residents.some((r) => r.userId === selectedMember.userId)) || null
    : null;
  const householdResidents = selectedHousehold ? selectedHousehold.residents : selectedMember ? [selectedMember] : [];
  const isMemberOfSelectedHouse = Boolean(
    user && householdResidents.some((r) => r.userId === user.id)
  );

  const selectedHomeCust = selectedMember
    ? normalizeHomeCustomization(selectedMember.homeCustomization)
    : null;
  const musicMember = droneViewMember || selectedMember;
  const musicCust = musicMember
    ? normalizeHomeCustomization(musicMember.homeCustomization)
    : null;
  const selectedCardTheme = selectedHomeCust
    ? CARD_THEMES.find((t) => t.id === selectedHomeCust.cardTheme) || CARD_THEMES[0]
    : CARD_THEMES[0];

  const totalHuntScore = huntScores.reduce((a, b) => a + b, 0);
  const maxHuntScore = Math.max(1, radarTargets.length * 1000);
  const medal =
    totalHuntScore >= maxHuntScore * 0.78
      ? { emoji: "🥇", label: "Gold Explorer" }
      : totalHuntScore >= maxHuntScore * 0.45
      ? { emoji: "🥈", label: "Silver Tracker" }
      : { emoji: "🥉", label: "Bronze Scout" };

  return (
    <AppShell
      fullBleed
      hintText="Zoom in on any family pin to see their personal 3D house on the Vice map! Tap Family to pick someone, or play Real-Place Drops and Geo-Radar."
    >
      <div className="relative w-full h-[calc(100dvh-132px)] min-h-[480px] bg-[#1A1430] overflow-hidden">
        <WorldMapCanvas
          members={members}
          landmarks={landmarks}
          theme="vice"
          viewMode={viewMode}
          flyTarget={flyTarget}
          worldDrops={worldMode === "drops" && circleSettings.enableRealPlaceDrops ? drops : []}
          onSelectDrop={(id) => {
            const d = drops.find((x) => x.id === id);
            if (d) {
              setSelectedMember(null);
              setSelectedPin(null);
              setSelectedCareSpot(null);
              setActiveDrop(d);
              flyToLocation(d.lat, d.lng, 15.2);
            }
          }}
          careSpots={
            circleSettings.enableCareSpots
              ? careSpots.map((c) => ({
                  id: c.id,
                  lat: c.lat,
                  lng: c.lng,
                  title: c.title,
                  spotKind: c.spotKind,
                }))
              : []
          }
          onSelectCareSpot={async (id) => {
            const cs = careSpots.find((x) => x.id === id);
            if (!cs) return;
            setSelectedMember(null);
            setSelectedPin(null);
            setActiveDrop(null);
            setSelectedCareSpot(cs);
            setBedsidePlayingIdx(null);
            flyToLocation(cs.lat, cs.lng, 16.2);
            const wRes = await fetch(`/api/care-spots/${cs.id}/wishes`, { cache: "no-store" });
            if (wRes.ok) setCareWishes((await wRes.json()).wishes || []);
          }}
          memorialPins={
            circleSettings.enableMemorials
              ? memorials
                  .filter((m) => m.lat !== null && m.lng !== null)
                  .map((m) => ({
                    id: m.id,
                    lat: m.lat!,
                    lng: m.lng!,
                    fullName: m.fullName,
                    isGlowing: m.remembranceGlow.isGlowing,
                  }))
              : []
          }
          onSelectMemorial={(id) => {
            const m = memorials.find((x) => x.id === id);
            if (m) {
              setActiveMemorial(m);
              setMemorialMode("view");
              setMemorialModalOpen(true);
            }
          }}
          mapQuests={worldMode === "explore" && circleSettings.enableMapMissions ? mapQuests : []}
          onSelectQuest={(id) => {
            const mq = mapQuests.find((x) => x.id === id);
            if (mq) {
              setSelectedMember(null);
              setSelectedPin(null);
              setSelectedCareSpot(null);
              setActiveDrop(null);
              setFamilyMenuOpen(false);
              setMissionsMenuOpen(false);
              setDropQuestOpen(false);
              setSelectedMapQuest(mq);
              flyToLocation(mq.lat, mq.lng, 14.2);
            }
          }}
          laserLine={worldMode === "georadar" ? laserLine : null}
          radarPings={worldMode === "georadar" ? radarPings : []}
          onSelectLandmark={(pin) => {
            setSelectedMember(null);
            setSelectedMapQuest(null);
            setActiveDrop(null);
            setSelectedPin(pin);
            flyToLocation(pin.lat, pin.lng, viewMode === "3d" ? 16.5 : 14);
          }}
          onSelectMember={(m) => {
            setSelectedMapQuest(null);
            setMissionsMenuOpen(false);
            openMemberHome(m);
          }}
          pickMode={pickMode || placingHouse || plantDropOpen || createClueOpen || dropQuestOpen || (worldMode === "georadar" && !huntFinished)}
          pickedCoords={placingHouse ? null : pickedCoords}
          onPickCoords={(c) => {
            if (placingHouse) setPlaceLatLng(c);
            else setPickedCoords(c);
          }}
          housePlacementPreview={
            placingHouse && user && placeLatLng
              ? {
                  userId: user.id,
                  lat: placeLatLng.lat,
                  lng: placeLatLng.lng,
                  rotationDeg: placeRotationDeg,
                }
              : null
          }
          revealCoords={
            worldMode === "georadar" && radarResult
              ? { lat: radarResult.target.lat, lng: radarResult.target.lng, label: radarResult.target.name }
              : null
          }
        />

        {/* Vice 3D Top Compact HUD (hidden while a House Popup takes focus) */}
        {!selectedMember && (
        <div className="absolute top-2.5 inset-x-2.5 z-20 flex flex-col gap-1.5 pointer-events-none">
          {/* Row 1: Mode Switcher + 3D/2D + Map Guide */}
          <div className="flex items-center justify-between gap-1.5 pointer-events-auto">
            <div className="flex items-center gap-1 bg-[#1A1430]/92 backdrop-blur-md p-1 rounded-2xl border border-[#F472B6]/45 shadow-lg overflow-x-auto">
              {(
                [
                  ["explore", "Map", Home, "Explore family homes, 3D houses & saved Gold Star landmarks", true],
                  ["drops", "Drops", MapPin, "Discover real local parks, museums & family-planted spots", circleSettings.enableRealPlaceDrops],
                  ["georadar", "Radar", Crosshair, "Play the US hot/cold scavenger hunt across famous American places", circleSettings.enableGeoRadar],
                ] as const
              ).filter((item) => item[4]).map(([id, label, Icon, tip]) => (
                <button
                  key={id}
                  type="button"
                  title={tip}
                  onClick={() => {
                    setWorldMode(id);
                    setFamilyMenuOpen(false);
                    setActiveDrop(null);
                    setPlantDropOpen(false);
                    setCreateClueOpen(false);
                    resetRadarRound();
                    setPickMode(false);
                    if (id === "georadar") {
                      flyToLocation(39.5, -98.35, 3.6);
                    }
                  }}
                  className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1 whitespace-nowrap transition ${
                    worldMode === id ? "bg-[#F59E0B] text-[#1A1430]" : "text-white/85 hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <div
                title="Switch between tilted 3D buildings and flat top-down 2D map"
                className="inline-flex bg-[#1A1430]/92 backdrop-blur-md p-1 rounded-2xl border border-[#F472B6]/45 shadow-lg"
              >
                {(["3d", "2d"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleViewMode(m)}
                    className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-extrabold uppercase transition ${
                      viewMode === m ? "bg-[#EC4899] text-white" : "text-white/75"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <InfoTip
                dark
                title="How the 3D Vice Family Map Works"
                summary="Zoom in close to any family pin to see their personal customized 3D house right on the map!"
                steps={[
                  { icon: "🏠", label: "Map & Rotatable 3D Houses", text: "Zoom in past street level to reveal everyone's true rotatable 3D WebGL house on the Vice map (roof shape, brick/siding, garage, car & glowing windows!)." },
                  { icon: "🎯", label: "GTA Map Missions", text: "Tap pulsing mission blips on the map (M Main Mission, ★ VIP Bounty, ? Mystery, 📷 Photo Op, S Side Quest) to play quests & earn XP right from the map!" },
                  { icon: "🚁", label: "Real 3D Drone View", text: "Tap 🚁 on any home to launch a live 360° Google Earth photorealistic drone orbit around their actual real house, yard & neighborhood!" },
                  { icon: "📍", label: "Drops (Real Places)", text: "Real local parks, museums, historic spots, and places your family plants! Answer a quick trivia fact about the place to collect it." },
                  { icon: "🎯", label: "Radar (US Scavenger Hunt)", text: "Read a clue, tap the US map to send a hot/cold Radar Ping for distance & compass hints, then lock in your final guess!" },
                  { icon: "🏥", label: "Care & 🕯️ Ofrendas", text: "Place temporary get-well pins with voice wishes, or light a permanent memorial candle altar." },
                ]}
              />
            </div>
          </div>

          {/* Row 2: Single Collapsible Family Button + Quick Actions */}
          <div className="flex items-center gap-1.5 flex-wrap pointer-events-auto relative">
            <button
              type="button"
              onClick={() => {
                setMissionsMenuOpen(false);
                setFamilyMenuOpen((o) => !o);
              }}
              title="Open the list of all family members & jump to their 3D homes"
              className="min-h-[36px] px-3 rounded-full bg-[#1A1430]/94 border border-[#FCD34D]/70 text-[#FEF3C7] text-[11px] font-extrabold flex items-center gap-1.5 shadow-lg hover:border-[#FCD34D] transition"
            >
              <Users className="w-3.5 h-3.5 text-[#FCD34D]" />
              Family ({members.length})
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${familyMenuOpen ? "rotate-180" : ""}`}
              />
            </button>

            {circleSettings.enableMapMissions && (
              <button
                type="button"
                onClick={() => {
                  setFamilyMenuOpen(false);
                  setWorldMode("explore");
                  setMissionsMenuOpen((o) => !o);
                }}
                title="View active GTA-style family missions on the map or drop a new one"
                className="min-h-[36px] px-3 rounded-full bg-[#1A1430]/94 border border-[#F59E0B] text-[#FCD34D] text-[11px] font-extrabold flex items-center gap-1.5 shadow-lg hover:bg-[#2A204A] transition"
              >
                <span className="inline-flex w-4 h-4 rounded-full bg-[#F59E0B] text-[#1A1430] items-center justify-center text-[10px] font-black">
                  M
                </span>
                Missions ({pendingMissionCount || mapQuests.length})
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${missionsMenuOpen ? "rotate-180" : ""}`}
                />
              </button>
            )}

            <button
              type="button"
              title="Set your street address and customize your own 3D house on the map"
              onClick={() => setHomeModalOpen(true)}
              className="min-h-[36px] px-3 rounded-full bg-[#C2410C] text-white text-[11px] font-extrabold flex items-center gap-1 shadow border border-white/60"
            >
              <Home className="w-3.5 h-3.5" />
              My Home
            </button>

            {circleSettings.enableCareSpots && (
              <button
                type="button"
                title="Add a temporary Care or Gathering pin (hospital, recovery, reunion)"
                onClick={() => {
                  setCreateCareOpen(true);
                  setFamilyMenuOpen(false);
                  setSelectedMember(null);
                  setSelectedPin(null);
                }}
                className="min-h-[36px] px-3 rounded-full bg-[#1E6B52] text-white text-[11px] font-extrabold flex items-center gap-1 shadow border border-[#A7F3D0]"
              >
                🏥 Care
              </button>
            )}

            {circleSettings.enableMemorials && (
              <button
                type="button"
                title="View or create a memorial Ofrenda candle altar for loved ones"
                onClick={() => {
                  setFamilyMenuOpen(false);
                  if (memorials.length > 0) {
                    setActiveMemorial(memorials[0]);
                    setMemorialMode("view");
                  } else {
                    setActiveMemorial(null);
                    setMemorialMode("create");
                  }
                  setMemorialModalOpen(true);
                }}
                className="min-h-[36px] px-3 rounded-full bg-[#451A2B] text-[#FCD34D] text-[11px] font-extrabold flex items-center gap-1 shadow border border-[#F59E0B]/60"
              >
                🕯️ Ofrendas {memorials.length > 0 ? `(${memorials.length})` : "+"}
              </button>
            )}

            {/* Collapsible Family Directory Dropdown Card */}
            {familyMenuOpen && (
              <div className="absolute top-[42px] left-0 z-40 w-[min(92vw,340px)] max-h-[58dvh] overflow-y-auto rounded-3xl bg-[#1A1430]/97 backdrop-blur-md border-2 border-[#FCD34D]/60 text-white shadow-2xl p-3 space-y-2">
                <div className="flex items-center justify-between px-1">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#FCD34D]">
                    Jump to a Family Home
                  </p>
                  <button
                    type="button"
                    onClick={() => setFamilyMenuOpen(false)}
                    className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center"
                    aria-label="Close family list"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {members.length > 5 && (
                  <input
                    type="text"
                    value={familySearch}
                    onChange={(e) => setFamilySearch(e.target.value)}
                    placeholder="Search family members..."
                    className="w-full rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs text-white placeholder:text-white/55"
                  />
                )}

                <div className="space-y-1.5">
                  {filteredDirectory.map((m) => {
                    const hasCoords = m.lat !== null && m.lng !== null;
                    return (
                      <div
                        key={m.userId}
                        className="flex items-center justify-between gap-2 rounded-2xl bg-white/8 hover:bg-white/15 border border-white/10 p-2 transition"
                      >
                        <button
                          type="button"
                          onClick={() => openMemberHome(m)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                        >
                          <UserAvatar
                            displayName={m.displayName}
                            avatarUrl={m.avatarUrl}
                            avatarConfig={m.avatarConfig}
                            size="sm"
                            isSeniorVip={m.isSeniorVip}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold truncate text-[#FEF3C7]">
                              {m.displayName}
                            </p>
                            <p className="text-[11px] text-white/70 truncate">
                              {m.relationshipLabel}
                              {m.sharedHomeHostId ? " • 🏠 Shared" : ""}
                              {m.cityLabel ? ` • ${m.cityLabel}` : ""}
                              {!hasCoords ? " • No pin yet" : ""}
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          {hasCoords && circleSettings.enableDrone3dView && (
                            <button
                              type="button"
                              title={`Launch 360° Real 3D Drone View of ${m.displayName}'s house`}
                              onClick={() => {
                                setFamilyMenuOpen(false);
                                setDroneViewMember(m);
                              }}
                              className="w-8 h-8 rounded-xl bg-[#EC4899]/25 hover:bg-[#EC4899] text-[#FEF3C7] flex items-center justify-center text-sm transition"
                              aria-label={`Launch Real 3D Drone View for ${m.displayName}`}
                            >
                              🚁
                            </button>
                          )}
                          {m.userId !== user?.id && (
                            <button
                              type="button"
                              title="Set who they are to you (e.g., Dad, Papaw, Grandpa Joe)"
                              onClick={() => openMemberHome(m, true)}
                              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-[#F59E0B] hover:text-[#1A1430] text-[#FCD34D] flex items-center justify-center shrink-0 transition"
                              aria-label={`Set who ${m.displayName} is to you`}
                            >
                              <UserCog className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {filteredDirectory.length === 0 && (
                    <p className="text-xs text-white/60 text-center py-3">
                      No matching family members.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Collapsible GTA Missions Radar Dropdown */}
            {missionsMenuOpen && (
              <div className="absolute top-[42px] left-0 z-40 w-[min(92vw,340px)] max-h-[58dvh] overflow-y-auto rounded-3xl bg-[#1A1430]/97 backdrop-blur-md border-2 border-[#F59E0B] text-white shadow-2xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 px-1">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#FCD34D]">
                    Active Map Missions
                  </p>
                  <div className="flex items-center gap-1">
                    {(circleSettings.allowMembersToCreateQuests || isHost) && (
                      <button
                        type="button"
                        onClick={() => {
                          setMissionsMenuOpen(false);
                          setSelectedMapQuest(null);
                          setSelectedMember(null);
                          setPickedCoords(null);
                          setDropQuestOpen(true);
                        }}
                        className="min-h-[28px] px-2.5 rounded-xl bg-[#F59E0B] text-[#1A1430] text-[10px] font-black"
                      >
                        + Drop Mission
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setMissionsMenuOpen(false)}
                      className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center"
                      aria-label="Close missions list"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {mapQuests.length === 0 ? (
                  <p className="text-xs text-white/70 text-center py-3">
                    No active missions yet — tap <strong>+ Drop Mission</strong> to place one on the map!
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {mapQuests.map((mq) => {
                      const blip = getGtaQuestBlipStyle(mq.questType, mq.gameType);
                      return (
                        <button
                          key={mq.id}
                          type="button"
                          onClick={() => {
                            setMissionsMenuOpen(false);
                            setSelectedMember(null);
                            setSelectedPin(null);
                            setSelectedMapQuest(mq);
                            flyToLocation(mq.lat, mq.lng, 14.2);
                          }}
                          className="w-full flex items-center gap-2.5 rounded-2xl bg-white/8 hover:bg-white/15 border border-white/10 p-2 text-left transition"
                        >
                          <span
                            className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-black shrink-0"
                            style={{
                              backgroundColor: blip.bg,
                              border: `2.5px solid ${blip.border}`,
                              color: blip.text,
                            }}
                          >
                            {blip.symbol}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-extrabold truncate text-white">
                              {mq.title}
                            </p>
                            <p className="text-[10px] text-white/70">
                              {blip.badgeLabel} • +{mq.xpReward} XP
                            </p>
                          </div>
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-full shrink-0 ${
                              mq.hasSubmitted
                                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/50"
                                : "bg-amber-400/20 text-amber-200 border border-amber-400/60"
                            }`}
                          >
                            {mq.hasSubmitted ? "✓ Done" : "NEW"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {user && !user.homeAddress && !user.sharedHomeHostId && worldMode === "explore" && !selectedMember && (
            <button
              type="button"
              onClick={() => setHomeModalOpen(true)}
              className="pointer-events-auto self-start bg-[#FEF3C7] border border-[#F59E0B] text-[#78350F] font-extrabold text-xs px-3 py-1.5 rounded-2xl shadow"
            >
              🏠 Add your street address to place your personal 3D house on the map! →
            </button>
          )}
        </div>
        )}

        {/* GTA "MISSION PASSED!" Celebration Banner */}
        {missionBanner && (
          <div className="fixed top-[28%] left-1/2 -translate-x-1/2 z-[140] px-7 py-4 rounded-3xl bg-[#1A1430]/96 border-2 border-[#FCD34D] text-center shadow-2xl">
            <p className="text-2xl font-black tracking-wider text-[#FCD34D] uppercase drop-shadow">
              {missionBanner.title}
            </p>
            <p className="text-xs font-bold text-white mt-1">{missionBanner.subtitle}</p>
          </div>
        )}

        {/* Explore Floating Pin Landmark Button */}
        {worldMode === "explore" && !pickMode && !selectedPin && !selectedMember && (
          <>
            <div className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+110px)] left-3 z-20 bg-[#1A1430]/88 text-[#FCD34D] text-[11px] font-bold px-3 py-1.5 rounded-xl border border-[#F472B6]/45">
              {litCitiesCount} lit • {landmarks.length} ★ • {pinnedMembers.length} homes
            </div>
            <button
              type="button"
              title="Drop a permanent Gold Star memory landmark anywhere on the map"
              onClick={() => setPickMode(true)}
              className="tap-target fixed bottom-[calc(env(safe-area-inset-bottom,0px)+102px)] right-3 z-30 rounded-full bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold px-4 py-3 shadow-2xl flex items-center gap-1.5 border-2 border-white text-sm"
            >
              <Plus className="w-5 h-5" />
              Pin ★
            </button>
          </>
        )}

        {/* ---------- GAME 2 PANEL: REAL-PLACE & COMMUNITY DROPS ---------- */}
        {worldMode === "drops" && !activeDrop && !plantDropOpen && (
          <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+82px)] z-30 max-w-lg mx-auto bg-white/96 backdrop-blur-md rounded-3xl border-2 border-[#F59E0B] p-4 space-y-2.5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <p className="text-xs font-extrabold uppercase text-[#92400E] flex items-center gap-1 truncate">
                  <MapPin className="w-4 h-4 shrink-0" /> Real-Place &amp; Family Drops
                </p>
                <InfoTip
                  title="What Are Real-Place Drops?"
                  summary="Instead of random crates, Drops highlight real parks, museums, historic spots near your family, and favorite places your family plants!"
                  steps={[
                    { icon: "🌳", label: "Real Local Spots", text: "Pulls real nearby parks, libraries, museums, and landmarks around your Circle's homes (or curated US icons when offline)." },
                    { icon: "⭐", label: "Family Landmarks", text: "Your pinned Gold Star memories automatically appear as family trivia drops!" },
                    { icon: "➕", label: "Plant a Spot", text: "Add a favorite diner, park, or road-trip memory with your own trivia question for the family (+35 XP)." },
                  ]}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setPickedCoords(null);
                  setPlantDropOpen(true);
                }}
                className="min-h-[32px] px-2.5 rounded-xl bg-[#231F1D] text-[#FCD34D] text-[11px] font-extrabold shrink-0"
              >
                + Plant Spot
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[150px] overflow-y-auto">
              {drops.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setActiveDrop(d);
                    flyToLocation(d.lat, d.lng, 15.2);
                  }}
                  className={`rounded-2xl border-2 p-2.5 text-left text-xs transition ${
                    d.claimedByMe
                      ? "bg-[#ECFDF5] border-[#1E6B52] text-[#14532D]"
                      : "bg-[#FFFBEB] border-[#F59E0B] text-[#78350F]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-lg">{d.relicEmoji || "📍"}</span>
                    {d.claimedByMe && <span className="text-[10px] font-black">✓</span>}
                  </div>
                  <p className="font-extrabold leading-tight line-clamp-1 mt-0.5">
                    {d.placeName || d.title}
                  </p>
                  <p className="text-[10px] opacity-80 truncate">
                    {d.source === "community"
                      ? "Family Pick"
                      : d.source === "family_landmark"
                      ? "Gold Star"
                      : d.cityLabel || "Real Place"}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeDrop && (
          <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+82px)] z-40 max-w-md mx-auto bg-white rounded-3xl border-2 border-[#F59E0B] p-5 space-y-3 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase text-[#92400E]">
                  {activeDrop.relicEmoji} {activeDrop.cityLabel || "Real Place"} • +{activeDrop.xpReward} XP
                </p>
                <h3 className="text-base font-extrabold text-[#231F1D]">{activeDrop.placeName || activeDrop.title}</h3>
                <p className="font-bold text-sm text-[#231F1D] mt-1">{activeDrop.question}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrop(null)}
                className="w-9 h-9 rounded-full bg-[#F3EDE2] flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {activeDrop.claimedByMe ? (
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3 space-y-1">
                <p className="text-xs font-extrabold text-[#1E6B52]">
                  ✓ Discovered {activeDrop.relicEmoji} {activeDrop.placeName || activeDrop.relicName}!
                </p>
                {activeDrop.funFact && (
                  <p className="text-xs text-[#14532D]">{activeDrop.funFact}</p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {activeDrop.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => claimSupplyDrop(activeDrop, opt)}
                    className="min-h-[42px] rounded-xl border-2 border-[#E6DDD0] bg-[#FBF9F5] hover:border-[#C2410C] text-xs font-bold px-2"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Plant a Real-Place Community Drop Sheet */}
        {plantDropOpen && (
          <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+74px)] z-40 px-3">
            <form
              onSubmit={handlePlantDrop}
              className="max-w-lg mx-auto bg-white text-[#231F1D] rounded-3xl border-2 border-[#F59E0B] shadow-2xl p-4 space-y-2.5 max-h-[64dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold">📍 Plant a Real Place Drop (+35 XP)</h3>
                <button
                  type="button"
                  onClick={() => {
                    setPlantDropOpen(false);
                    setPickedCoords(null);
                  }}
                  className="w-8 h-8 rounded-full bg-[#F3EDE2] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] font-semibold text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-2.5 py-1.5">
                {pickedCoords
                  ? `✓ Location pinned (${pickedCoords.lat.toFixed(3)}, ${pickedCoords.lng.toFixed(3)})`
                  : "Tap a spot on the map above OR enter an address below!"}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={dpName}
                  onChange={(e) => setDpName(e.target.value)}
                  placeholder="Place name (e.g., Dairy Queen)"
                  className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-xs"
                />
                <select
                  value={dpCategory}
                  onChange={(e) => setDpCategory(e.target.value)}
                  className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-xs"
                >
                  {DROP_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.emoji} {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={dpAddress}
                onChange={(e) => setDpAddress(e.target.value)}
                placeholder="Street address or city (optional if you tapped map)"
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-xs"
              />
              <input
                type="text"
                value={dpFact}
                onChange={(e) => setDpFact(e.target.value)}
                placeholder="Short fun fact about this real spot..."
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-xs"
              />
              <input
                type="text"
                required
                value={dpQuestion}
                onChange={(e) => setDpQuestion(e.target.value)}
                placeholder="Trivia question (e.g., What do we always order here?)"
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-xs"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  required
                  value={dpCorrect}
                  onChange={(e) => setDpCorrect(e.target.value)}
                  placeholder="Correct answer"
                  className="rounded-xl border border-[#1E6B52] bg-[#ECFDF5] p-2 text-xs"
                />
                <input
                  type="text"
                  required
                  value={dpWrong1}
                  onChange={(e) => setDpWrong1(e.target.value)}
                  placeholder="Wrong choice 1"
                  className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2 text-xs"
                />
                <input
                  type="text"
                  value={dpWrong2}
                  onChange={(e) => setDpWrong2(e.target.value)}
                  placeholder="Wrong choice 2 (opt)"
                  className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2 text-xs"
                />
                <input
                  type="text"
                  value={dpWrong3}
                  onChange={(e) => setDpWrong3(e.target.value)}
                  placeholder="Wrong choice 3 (opt)"
                  className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={plantingDrop || (!pickedCoords && !dpAddress.trim())}
                className="tap-target w-full rounded-2xl bg-[#C2410C] text-white font-extrabold text-sm py-2.5 disabled:opacity-50"
              >
                {plantingDrop ? "Planting Spot..." : "Plant Real Place on Family Map"}
              </button>
            </form>
          </div>
        )}

        {/* ---------- GAME 3 PANEL: EXPANDED GEO-RADAR SCAVENGER HUNT ---------- */}
        {worldMode === "georadar" && !createClueOpen && (
          <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+82px)] z-30 max-w-lg mx-auto bg-white/96 backdrop-blur-md rounded-3xl border-2 border-[#1E6B52] p-4 space-y-2.5 shadow-2xl max-h-[58dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-extrabold uppercase text-[#14532D] truncate">
                  🎯 US Geo-Radar Scavenger Hunt
                </span>
                <InfoTip
                  title="How US Geo-Radar Scavenger Hunt Works"
                  summary="A United States hot/cold scavenger hunt right on the 3D map!"
                  steps={[
                    { icon: "🗺️", label: "1. Pick a Pack", text: "Play Daily 5, US Icons, US Nature, Historic USA, Pop Culture, or your own Family Hunt — all across the United States!" },
                    { icon: "📡", label: "2. Send a Radar Ping", text: "Tap anywhere on the map and press Ping (2 per round) to get a hot/cold distance & compass hint." },
                    { icon: "💡", label: "3. Need a Region Hint?", text: "Tap Region Hint to reveal the state or region (-120 pts)." },
                    { icon: "🎯", label: "4. Lock In Your Answer", text: "Closer guesses earn up to 1,000 pts and Gold/Silver/Bronze medals!" },
                  ]}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setPickedCoords(null);
                  setCreateClueOpen(true);
                }}
                className="min-h-[30px] px-2.5 rounded-xl bg-[#231F1D] text-[#FCD34D] text-[10px] font-extrabold shrink-0"
              >
                + Hide Clue
              </button>
            </div>

            {/* Pack Switcher */}
            <div className="flex gap-1 overflow-x-auto pb-0.5">
              {RADAR_PACKS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  title={p.desc}
                  onClick={() => switchRadarPack(p.id)}
                  className={`min-h-[30px] px-2.5 rounded-full text-[10px] font-extrabold whitespace-nowrap border transition ${
                    radarPack === p.id
                      ? "bg-[#1E6B52] text-white border-[#1E6B52]"
                      : "bg-[#FBF9F5] text-[#231F1D] border-[#E6DDD0]"
                  }`}
                >
                  {p.emoji} {p.label}
                </button>
              ))}
            </div>

            {radarTargets.length === 0 ? (
              <div className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-3 text-xs text-[#78350F] space-y-2">
                <p className="font-bold">
                  No custom Family Hunt clues yet! Pin a Gold Star landmark or tap &ldquo;+ Hide Clue&rdquo; to stump your family.
                </p>
              </div>
            ) : huntFinished ? (
              <div className="space-y-2.5 text-center">
                <p className="text-3xl">{medal.emoji}</p>
                <p className="text-base font-extrabold text-[#14532D]">
                  Hunt Complete — {medal.label}!
                </p>
                <p className="text-sm font-black text-[#C2410C]">
                  {totalHuntScore.toLocaleString()} / {maxHuntScore.toLocaleString()} pts
                </p>
                {radarLeaderboard.length > 0 && (
                  <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-2.5 text-left space-y-1">
                    <p className="text-[10px] font-extrabold uppercase text-[#5C5550]">
                      Today&apos;s Family Leaderboard
                    </p>
                    {radarLeaderboard.slice(0, 4).map((row, idx) => (
                      <div key={row.userId} className="flex justify-between text-xs font-bold">
                        <span>
                          {idx + 1}. {row.displayName}
                        </span>
                        <span className="text-[#1E6B52]">{row.totalScore.toLocaleString()} pts</span>
                      </div>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => switchRadarPack(radarPack)}
                  className="tap-target w-full rounded-xl bg-[#231F1D] text-white font-extrabold text-xs py-2.5"
                >
                  Play Pack Again
                </button>
              </div>
            ) : radarTargets[radarIdx] ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-extrabold text-[#14532D]">
                  <span>
                    Round {radarIdx + 1} / {radarTargets.length}{" "}
                    <span className="uppercase text-[10px] opacity-75">
                      • {radarTargets[radarIdx].difficulty}
                    </span>
                  </span>
                  <span className="text-[#C2410C]">Hunt Score: {totalHuntScore}</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E6DDD0] overflow-hidden">
                  <div
                    className="h-full bg-[#1E6B52] transition-all"
                    style={{ width: `${((radarIdx + (radarResult ? 1 : 0)) / radarTargets.length) * 100}%` }}
                  />
                </div>

                <p className="text-sm font-bold text-[#231F1D] leading-snug">
                  {radarTargets[radarIdx].clue}
                </p>

                {regionHint && (
                  <p className="text-xs font-bold text-[#78350F] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-2.5 py-1.5">
                    💡 Region Hint: <strong>{regionHint}</strong>
                  </p>
                )}

                {lastPingInfo && !radarResult && (
                  <p
                    className="text-xs font-extrabold rounded-xl px-2.5 py-1.5 border"
                    style={{
                      backgroundColor: `${lastPingInfo.heat.color}18`,
                      borderColor: lastPingInfo.heat.color,
                      color: "#1C1917",
                    }}
                  >
                    {lastPingInfo.heat.emoji} {lastPingInfo.heat.label} —{" "}
                    {lastPingInfo.distanceMiles} mi away, head{" "}
                    <strong>{lastPingInfo.direction}</strong>!
                  </p>
                )}

                {radarResult ? (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#1E6B52]">
                      <Trophy className="inline w-4 h-4 mr-1" />
                      <strong>{radarResult.target.name}</strong> ({radarResult.target.city}) —{" "}
                      {radarResult.distanceMiles} mi away • <strong>{radarResult.score} pts</strong>!{" "}
                      {radarResult.target.funFact}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (radarIdx + 1 >= radarTargets.length) {
                          setHuntFinished(true);
                          resetRadarRound();
                        } else {
                          resetRadarRound();
                          setRadarIdx((i) => i + 1);
                        }
                      }}
                      className="tap-target w-full rounded-xl bg-[#231F1D] text-white font-extrabold text-xs py-2.5"
                    >
                      {radarIdx + 1 >= radarTargets.length ? "See Hunt Results →" : "Next Landmark →"}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={!pickedCoords || radarPings.length >= 2 || radarBusy}
                        onClick={runRadarPing}
                        className="min-h-[38px] rounded-xl bg-[#F3EDE2] border border-[#E6DDD0] text-[#231F1D] text-xs font-extrabold flex items-center justify-center gap-1 disabled:opacity-45"
                      >
                        <Radar className="w-3.5 h-3.5 text-[#C2410C]" />
                        Ping ({2 - radarPings.length} left)
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(regionHint) || radarBusy}
                        onClick={fetchRegionHint}
                        className="min-h-[38px] rounded-xl bg-[#FFFBEB] border border-[#FCD34D] text-[#78350F] text-xs font-extrabold flex items-center justify-center gap-1 disabled:opacity-45"
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        {regionHint ? "Hint Used" : "Region Hint"}
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={!pickedCoords || radarBusy}
                      onClick={submitGeoRadarGuess}
                      className="tap-target w-full rounded-xl bg-[#1E6B52] text-white font-extrabold text-sm py-2.5 disabled:opacity-50"
                    >
                      {pickedCoords ? "Lock In Final Answer!" : "Tap anywhere on the map above first"}
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* Hide a Custom Family Geo-Radar Clue */}
        {createClueOpen && (
          <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+74px)] z-40 px-3">
            <form
              onSubmit={handleCreateClue}
              className="max-w-lg mx-auto bg-white text-[#231F1D] rounded-3xl border-2 border-[#1E6B52] shadow-2xl p-4 space-y-2.5 max-h-[62dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold">🕵️ Hide a Family Hunt Clue (+40 XP)</h3>
                <button
                  type="button"
                  onClick={() => {
                    setCreateClueOpen(false);
                    setPickedCoords(null);
                  }}
                  className="w-8 h-8 rounded-full bg-[#F3EDE2] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] font-semibold text-[#14532D] bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl px-2.5 py-1.5">
                {pickedCoords
                  ? `✓ Secret spot pinned (${pickedCoords.lat.toFixed(3)}, ${pickedCoords.lng.toFixed(3)})`
                  : "Tap the secret location on the map above first!"}
              </p>
              <input
                type="text"
                required
                value={clName}
                onChange={(e) => setClName(e.target.value)}
                placeholder="Secret place name (e.g., Grandma's Lake House)"
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={clCity}
                  onChange={(e) => setClCity(e.target.value)}
                  placeholder="City / Area"
                  className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-xs"
                />
                <input
                  type="text"
                  required
                  value={clRegion}
                  onChange={(e) => setClRegion(e.target.value)}
                  placeholder="Region hint (e.g., Central OH)"
                  className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-xs"
                />
              </div>
              <textarea
                rows={2}
                required
                value={clClue}
                onChange={(e) => setClClue(e.target.value)}
                placeholder="Write a playful clue (don't give away the name!)..."
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-xs"
              />
              <input
                type="text"
                value={clFact}
                onChange={(e) => setClFact(e.target.value)}
                placeholder="Reveal fun fact when they find it (optional)"
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-xs"
              />
              <button
                type="submit"
                disabled={savingClue || !pickedCoords || !clName.trim() || !clClue.trim()}
                className="tap-target w-full rounded-2xl bg-[#1E6B52] text-white font-extrabold text-sm py-2.5 disabled:opacity-50"
              >
                {savingClue ? "Hiding Clue..." : "Hide Clue in Family Hunt"}
              </button>
            </form>
          </div>
        )}

        {/* ---------- GTA MISSION BRIEFING DRAWER ---------- */}
        {selectedMapQuest && !activeQuestModalId && !dropQuestOpen && (() => {
          const blip = getGtaQuestBlipStyle(
            selectedMapQuest.questType,
            selectedMapQuest.gameType
          );
          return (
            <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+74px)] z-40 px-3">
              <div
                className="max-w-lg mx-auto rounded-3xl bg-[#1A1430]/97 backdrop-blur-md text-white shadow-2xl p-4 space-y-3 border-2"
                style={{
                  borderColor: blip.border,
                  boxShadow: `0 0 32px ${blip.glow.replace(/0\.[0-9]+\)/, "0.4)")}, 0 12px 32px rgba(0,0,0,0.6)`,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl font-black shrink-0"
                      style={{
                        backgroundColor: blip.bg,
                        border: `3px solid ${blip.border}`,
                        color: blip.text,
                        boxShadow: `0 0 16px ${blip.glow}`,
                      }}
                    >
                      {blip.symbol}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: blip.bg,
                            color: blip.text,
                            border: `1px solid ${blip.border}`,
                          }}
                        >
                          {blip.badgeLabel}
                        </span>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#F59E0B] text-[#1A1430]">
                          +{selectedMapQuest.xpReward} XP
                        </span>
                      </div>
                      <h2 className="text-lg font-extrabold truncate mt-0.5">
                        {selectedMapQuest.title}
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedMapQuest(null)}
                    aria-label="Close mission briefing"
                    className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-sm text-white/90 leading-snug bg-white/8 border border-white/10 rounded-2xl p-3">
                  {selectedMapQuest.promptText}
                </p>

                <div className="flex items-center justify-between text-[11px] font-bold text-white/75 px-0.5">
                  <span>
                    {selectedMapQuest.targetUserName
                      ? `Spotlight: ${selectedMapQuest.targetUserName} • `
                      : ""}
                    {selectedMapQuest.submissionCount} family response
                    {selectedMapQuest.submissionCount === 1 ? "" : "s"}
                  </span>
                  <span
                    className={
                      selectedMapQuest.hasSubmitted
                        ? "text-emerald-300 font-extrabold"
                        : "text-amber-300 font-extrabold"
                    }
                  >
                    {selectedMapQuest.hasSubmitted ? "✓ Completed" : "● Active Objective"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveQuestModalId(selectedMapQuest.id)}
                  className="tap-target w-full rounded-2xl font-black text-sm py-3 shadow-lg transition"
                  style={{
                    backgroundColor: selectedMapQuest.hasSubmitted ? "#10B981" : "#F59E0B",
                    color: "#1A1430",
                  }}
                >
                  {selectedMapQuest.hasSubmitted
                    ? "👀 View Responses / Update Entry"
                    : `▶ Start Mission (+${selectedMapQuest.xpReward} XP)`}
                </button>
              </div>
            </div>
          );
        })()}

        {/* ---------- DROP CUSTOM GTA MAP MISSION FORM ---------- */}
        {dropQuestOpen && activeCircle && (
          <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+82px)] z-40 max-w-lg mx-auto bg-[#1A1430]/97 text-white rounded-3xl border-2 border-[#F59E0B] p-4 shadow-2xl max-h-[66dvh] overflow-y-auto">
            <form onSubmit={submitDropQuest} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black uppercase tracking-wider text-[#FCD34D]">
                  🎯 Drop a Mission Blip on the Map
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setDropQuestOpen(false);
                    setPickedCoords(null);
                  }}
                  className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] font-bold text-[#FBCFE8] bg-white/10 rounded-xl px-2.5 py-1.5">
                {pickedCoords
                  ? `📍 Pin set at ${pickedCoords.lat}, ${pickedCoords.lng}`
                  : "Tap anywhere on the map above to drop your mission pin (or it lands near home)!"}
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ["main", "M", "Main", "+100"],
                    ["bounty", "★", "Bounty", "+150"],
                    ["mystery", "?", "Mystery", "+90"],
                    ["photo", "📷", "Photo", "+100"],
                  ] as const
                ).map(([id, sym, lbl, xp]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDqPreset(id)}
                    className={`rounded-xl py-2 px-1 text-center border-2 transition ${
                      dqPreset === id
                        ? "bg-[#F59E0B] text-[#1A1430] border-white font-black"
                        : "bg-white/10 text-white border-white/15 font-bold"
                    }`}
                  >
                    <div className="text-base leading-none">{sym}</div>
                    <div className="text-[10px] mt-0.5">{lbl}</div>
                    <div className="text-[9px] opacity-80">{xp} XP</div>
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                value={dqTitle}
                onChange={(e) => setDqTitle(e.target.value)}
                placeholder="Mission title (e.g., Sunday Backyard Challenge)"
                className="w-full rounded-xl bg-white text-[#231F1D] px-3 py-2.5 text-xs"
              />
              <textarea
                rows={2}
                required
                value={dqPrompt}
                onChange={(e) => setDqPrompt(e.target.value)}
                placeholder="What should family members do or share?"
                className="w-full rounded-xl bg-white text-[#231F1D] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={savingDropQuest || !dqTitle.trim() || !dqPrompt.trim()}
                className="tap-target w-full rounded-2xl bg-[#F59E0B] text-[#1A1430] font-black text-sm py-2.5 disabled:opacity-50"
              >
                {savingDropQuest ? "Dropping Mission..." : "🎯 Drop Live Mission on Map"}
              </button>
            </form>
          </div>
        )}

        {/* ---------- MYSPACE-MEETS-GTA MEMBER HOME DRAWER (full backdrop, no map icons underneath) ---------- */}
        {selectedMember && selectedHomeCust && !droneViewMember && (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedMember(null);
            }}
            className={`fixed inset-0 z-[55] bg-[#1A1430]/88 backdrop-blur-md flex flex-col items-center justify-end sm:justify-center px-3 pb-[calc(env(safe-area-inset-bottom,0px)+14px)] ${
              circleSettings.enablePorchMusic && selectedHomeCust.anthemTrack && !homeModalOpen
                ? "pt-[calc(env(safe-area-inset-top,0px)+96px)]"
                : "pt-[calc(env(safe-area-inset-top,0px)+14px)]"
            }`}
          >
            <div
              className={`w-full max-w-lg max-h-full overflow-y-auto overscroll-contain rounded-3xl border-2 shadow-2xl p-4 space-y-3 ${selectedCardTheme.shellClass}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className={`text-[10px] font-extrabold uppercase tracking-wider ${selectedCardTheme.textMutedClass}`}>
                    {selectedMember.relationshipLabel} • {selectedMember.activeTitle}
                  </p>
                  <h2 className="text-xl font-extrabold truncate">
                    {selectedHomeCust.nickname || `${selectedMember.displayName}'s Home`}
                  </h2>
                  <p className={`text-xs truncate ${selectedCardTheme.textMutedClass}`}>
                    {selectedMember.realDisplayName &&
                    selectedMember.realDisplayName !== selectedMember.displayName
                      ? `${selectedMember.realDisplayName} • `
                      : ""}
                    {selectedMember.homeAddress || selectedMember.cityLabel || "Address not set yet"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMember(null)}
                  className="w-9 h-9 rounded-full bg-black/15 flex items-center justify-center shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Shared Household Residents Switcher */}
              {householdResidents.length > 1 && (
                <div className="rounded-2xl bg-black/10 p-2.5 space-y-1.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider opacity-80">
                    🏠 Shared Household ({householdResidents.length} living here)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {householdResidents.map((res) => (
                      <button
                        key={res.userId}
                        type="button"
                        onClick={() => setSelectedMember(res)}
                        className={`min-h-[34px] pl-1 pr-2.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 border transition ${
                          res.userId === selectedMember.userId
                            ? "bg-[#F59E0B] text-[#1A1430] border-white"
                            : "bg-white/15 border-white/25"
                        }`}
                      >
                        <UserAvatar
                          displayName={res.displayName}
                          avatarUrl={res.avatarUrl}
                          avatarConfig={res.avatarConfig}
                          size="xs"
                        />
                        {res.displayName}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Per-Viewer Relationship Selector */}
              {selectedMember.userId !== user?.id && (
                <div className="rounded-2xl bg-black/10 p-2.5 space-y-2">
                  <button
                    type="button"
                    onClick={() => setEditingRel((e) => !e)}
                    className="w-full flex items-center justify-between text-xs font-extrabold"
                  >
                    <span className="flex items-center gap-1.5">
                      <UserCog className="w-4 h-4" />
                      Who is {selectedMember.realDisplayName || selectedMember.displayName} to me?{" "}
                      <span className="underline opacity-90">
                        ({selectedMember.myCustomName || selectedMember.myRelationship || "Set"})
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform ${editingRel ? "rotate-180" : ""}`}
                    />
                  </button>
                  {editingRel && (
                    <form onSubmit={saveMemberRelationship} className="space-y-2 pt-1">
                      <select
                        value={relTypeDraft}
                        onChange={(e) => setRelTypeDraft(e.target.value)}
                        className="w-full rounded-xl bg-white text-[#231F1D] border border-[#E6DDD0] px-2.5 py-2 text-xs min-h-[40px]"
                      >
                        {RELATIONSHIP_GROUPS.map((grp) => (
                          <optgroup key={grp.group} label={grp.group}>
                            {grp.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={relCustomDraft}
                        onChange={(e) => setRelCustomDraft(e.target.value)}
                        placeholder="What I call them (e.g., Dad, Grandpa Joe, Papaw)"
                        className="w-full rounded-xl bg-white text-[#231F1D] border border-[#E6DDD0] px-3 py-2 text-xs"
                      />
                      <p className="text-[10px] opacity-85">
                        Only <strong>you</strong> see this — your wife or kids can pick their own!
                      </p>
                      <button
                        type="submit"
                        disabled={savingRel}
                        className="w-full min-h-[38px] rounded-xl bg-[#1E6B52] text-white text-xs font-extrabold"
                      >
                        {savingRel ? "Saving..." : "Save For My View"}
                      </button>
                    </form>
                  )}
                </div>
              )}

              <House3DScene
                customization={selectedHomeCust}
                displayName={selectedMember.displayName}
                compact
              />

              {!selectedHomeCust.anthemTrack && selectedHomeCust.anthem && (
                <PorchMusicPlayer
                  track={null}
                  fallbackAnthem={selectedHomeCust.anthem}
                  isOwnHouse={isMemberOfSelectedHouse}
                />
              )}

              {(selectedHomeCust.statusBanner || selectedHomeCust.bio) && (
                <div className="rounded-2xl bg-black/10 p-3 space-y-1 text-xs">
                  {selectedHomeCust.statusBanner && (
                    <p className="font-extrabold">💬 &ldquo;{selectedHomeCust.statusBanner}&rdquo;</p>
                  )}
                  {selectedHomeCust.bio && <p className="opacity-90">{selectedHomeCust.bio}</p>}
                </div>
              )}

              {selectedHomeCust.housePhotoUrl && (
                <ProtectedPhoto
                  src={selectedHomeCust.housePhotoUrl}
                  alt="Real family home"
                  wrapperClassName="w-full rounded-2xl max-h-40"
                  className="w-full object-cover max-h-40"
                  showWatermark
                  viewerName={user?.displayName}
                  circleName={activeCircle?.name}
                />
              )}

              <div className="flex flex-wrap gap-1.5">
                {circleSettings.enableDrone3dView && selectedMember.lat !== null && selectedMember.lng !== null && (
                  <button
                    type="button"
                    onClick={() => setDroneViewMember(selectedMember)}
                    className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#EC4899] to-[#F59E0B] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-lg border border-white/40"
                  >
                    🚁 Real 3D Drone View
                  </button>
                )}
                <button
                  type="button"
                  disabled={ringing}
                  onClick={() => ringDoorbell(selectedMember)}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-extrabold flex items-center gap-1.5 ${selectedCardTheme.accentClass}`}
                >
                  <Bell className="w-4 h-4" />
                  Ring Doorbell (+10)
                </button>
                {selectedMember.userId !== user?.id && !isMemberOfSelectedHouse && (() => {
                  const pendingInvite = outgoingHouseInvites.find(
                    (i) => i.toUserId === selectedMember.userId
                  );
                  return pendingInvite ? (
                    <button
                      type="button"
                      disabled={houseInviteBusy}
                      onClick={() => cancelHouseShareInvite(pendingInvite.id)}
                      className="min-h-[40px] px-3 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 text-xs font-extrabold disabled:opacity-60"
                    >
                      ⏳ Invite Sent (Cancel)
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={houseInviteBusy}
                      onClick={() => sendHouseShareInvite(selectedMember)}
                      className="min-h-[40px] px-3 rounded-xl bg-[#231F1D] text-[#FCD34D] text-xs font-extrabold disabled:opacity-60"
                    >
                      🏠 Invite to Share My House
                    </button>
                  );
                })()}
                {isMemberOfSelectedHouse && (
                  <>
                    <button
                      type="button"
                      onClick={startHousePlacement}
                      className="min-h-[40px] px-3 rounded-xl bg-[#231F1D] text-[#FCD34D] text-xs font-extrabold"
                    >
                      🧭 Move / Rotate
                    </button>
                    <button
                      type="button"
                      onClick={() => setHomeModalOpen(true)}
                      className="min-h-[40px] px-3 rounded-xl bg-white text-[#231F1D] text-xs font-extrabold"
                    >
                      🎨 Customize
                    </button>
                  </>
                )}
              </div>

              {/* Porch Guestbook */}
              <div className="space-y-2 pt-1 border-t border-current/15">
                <p className="text-[11px] font-extrabold uppercase opacity-80">
                  Porch Guestbook ({guestbook.length})
                </p>
                <form onSubmit={signGuestbook} className="flex gap-1.5">
                  <input
                    type="text"
                    value={guestNote}
                    onChange={(e) => setGuestNote(e.target.value)}
                    placeholder="Leave a porch note (+15 XP)..."
                    className="flex-1 rounded-xl bg-white text-[#231F1D] border border-[#E6DDD0] px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!guestNote.trim()}
                    className="min-h-[40px] px-3 rounded-xl bg-[#1E6B52] text-white text-xs font-bold disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
                {guestbook.slice(0, 4).map((g) => (
                  <div key={g.id} className="rounded-xl bg-black/10 px-3 py-2 text-xs">
                    <strong>
                      {g.emoji} {g.visitorName}:
                    </strong>{" "}
                    {g.message}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Gold Star Landmark Memory Drawer */}
        {selectedPin && (
          <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+74px)] z-40 px-3">
            <div className="max-w-lg mx-auto bg-white text-[#231F1D] rounded-3xl border-2 border-[#F59E0B] shadow-2xl p-5 space-y-3 max-h-[60dvh] overflow-y-auto">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase text-[#92400E] bg-[#FEF3C7] px-2.5 py-0.5 rounded-full mb-1">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
                    Gold Star {selectedPin.landmarkYear ? `• ${selectedPin.landmarkYear}` : ""}
                  </span>
                  <h2 className="text-xl font-extrabold">{selectedPin.title}</h2>
                  <p className="text-xs font-semibold text-[#5C5550]">
                    {selectedPin.locationLabel || "Saved Spot"} • By {selectedPin.authorName}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedPin(null)}
                  className="w-9 h-9 rounded-full bg-[#F3EDE2] flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {selectedPin.contentText && <p className="text-sm">{selectedPin.contentText}</p>}
              {selectedPin.mediaUrls.length > 0 && (
                <ProtectedPhoto
                  src={selectedPin.mediaUrls[0]}
                  alt={selectedPin.title}
                  wrapperClassName="w-full rounded-2xl max-h-48"
                  className="w-full object-cover max-h-48"
                  showWatermark
                  viewerName={user?.displayName}
                  circleName={activeCircle?.name}
                />
              )}
              {selectedPin.audioUrl && (
                <div className="flex items-center gap-2 bg-[#FBF9F5] p-2.5 rounded-2xl">
                  <Volume2 className="w-5 h-5 text-[#C2410C] shrink-0" />
                  <audio controls src={selectedPin.audioUrl} className="w-full" />
                </div>
              )}
            </div>
          </div>
        )}

        {/* New Landmark Sheet */}
        {pickMode && activeCircle && (
          <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+74px)] z-40 px-3">
            <form
              onSubmit={saveLandmark}
              className="max-w-lg mx-auto bg-white text-[#231F1D] rounded-3xl border-2 border-[#C2410C] shadow-2xl p-5 space-y-3 max-h-[60dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold flex items-center gap-2">
                  <Star className="w-5 h-5 fill-amber-500 text-amber-600" />
                  New Gold Star Landmark
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setPickMode(false);
                    setPickedCoords(null);
                  }}
                  className="w-9 h-9 rounded-full bg-[#F3EDE2] flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Landmark Title (e.g., Grandpa's First Shop)"
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={locLabel}
                  onChange={(e) => setLocLabel(e.target.value)}
                  placeholder="City, State"
                  className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
                />
                <input
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="Year"
                  className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
                />
              </div>
              <textarea
                rows={2}
                value={story}
                onChange={(e) => setStory(e.target.value)}
                placeholder="Share a quick memory from this spot..."
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
              />
              <VoiceRecorder circleId={activeCircle.id} onUploaded={setAudioUrl} label="Add Voice Memory" />
              <ImageUploader circleId={activeCircle.id} onUploaded={setPhotoUrl} />
              <button
                type="submit"
                disabled={saving || !pickedCoords || !title.trim()}
                className="tap-target w-full rounded-2xl bg-[#C2410C] text-white font-extrabold text-base py-3 disabled:opacity-50"
              >
                {saving
                  ? "Pinning..."
                  : pickedCoords
                  ? "Drop Permanent Gold Star"
                  : "Tap the map above first!"}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* LIVE 3D HOUSE POSITION & ROTATION PANEL */}
      {placingHouse && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+74px)] z-40 px-3">
          <div className="max-w-lg mx-auto bg-[#1A1430]/96 backdrop-blur-md text-white rounded-3xl border-2 border-[#FCD34D] shadow-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[#FCD34D]">
                  🧭 Position &amp; Rotate My 3D House
                </h2>
                <p className="text-[11px] text-white/80">
                  Tap right on your house footprint above to move it, then spin it to face your street!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlacingHouse(false)}
                className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0"
                aria-label="Cancel house placement"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Micro-nudge D-Pad + Compass Degree Slider */}
            <div className="flex items-center gap-3">
              <div className="grid grid-cols-3 gap-1 shrink-0">
                <span />
                <button
                  type="button"
                  onClick={() => nudgeHouse(0.00002, 0)}
                  className="w-9 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-extrabold"
                  title="Nudge North"
                >
                  ↑N
                </button>
                <span />
                <button
                  type="button"
                  onClick={() => nudgeHouse(0, -0.000025)}
                  className="w-9 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-extrabold"
                  title="Nudge West"
                >
                  ←W
                </button>
                <button
                  type="button"
                  onClick={() => nudgeHouse(-0.00002, 0)}
                  className="w-9 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-extrabold"
                  title="Nudge South"
                >
                  ↓S
                </button>
                <button
                  type="button"
                  onClick={() => nudgeHouse(0, 0.000025)}
                  className="w-9 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-extrabold"
                  title="Nudge East"
                >
                  →E
                </button>
              </div>

              <div className="flex-1 space-y-1.5 min-w-0">
                <div className="flex items-center justify-between text-[11px] font-extrabold">
                  <span>Facing Direction</span>
                  <span className="text-[#FCD34D]">{placeRotationDeg}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={placeRotationDeg}
                  onChange={(e) => setPlaceRotationDeg(Number(e.target.value))}
                  className="w-full accent-[#F59E0B]"
                />
                <div className="grid grid-cols-4 gap-1">
                  {([
                    ["N", 0],
                    ["NE", 45],
                    ["E", 90],
                    ["SE", 135],
                    ["S", 180],
                    ["SW", 225],
                    ["W", 270],
                    ["NW", 315],
                  ] as const).map(([lbl, deg]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setPlaceRotationDeg(deg)}
                      className={`min-h-[26px] rounded-lg text-[10px] font-extrabold border ${
                        placeRotationDeg === deg
                          ? "bg-[#F59E0B] text-[#1A1430] border-[#F59E0B]"
                          : "bg-white/10 text-white border-white/20"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={!placeLatLng || savingPlacement}
              onClick={saveHousePlacement}
              className="tap-target w-full rounded-2xl bg-[#1E6B52] hover:bg-[#16523e] text-white font-extrabold text-sm py-2.5 disabled:opacity-50"
            >
              {savingPlacement ? "Saving..." : "✓ Save Position & Facing Direction"}
            </button>
          </div>
        </div>
      )}

      <HomeCustomizerModal
        open={homeModalOpen}
        onClose={() => setHomeModalOpen(false)}
        circleMembers={members}
        onStartMapPlacement={startHousePlacement}
        onSaved={async (coords) => {
          await loadMap();
          if (coords) {
            flyToLocation(coords.lat, coords.lng, viewMode === "3d" ? 17.5 : 15.6);
          }
        }}
      />

      {/* CARE SPOT DRAWER */}
      {selectedCareSpot && activeCircle && (() => {
        const voiceWishes = careWishes.filter((w) => Boolean(w.audioUrl));
        const playingWish = bedsidePlayingIdx !== null ? voiceWishes[bedsidePlayingIdx] : null;
        return (
          <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+74px)] z-40 px-3">
            <div className="max-w-lg mx-auto bg-white text-[#231F1D] rounded-3xl border-2 border-[#1E6B52] shadow-2xl p-4 space-y-3 max-h-[68dvh] overflow-y-auto">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-block text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#14532D] border border-[#A7F3D0]">
                    Auto-expires {new Date(selectedCareSpot.expiresAt).toLocaleDateString()}
                  </span>
                  <h2 className="text-lg font-extrabold mt-0.5">{selectedCareSpot.title}</h2>
                  <p className="text-xs text-[#5C5550]">
                    For <strong>{selectedCareSpot.honoreeName}</strong>
                    {selectedCareSpot.placeLabel ? ` • ${selectedCareSpot.placeLabel}` : ""}
                  </p>
                  {selectedCareSpot.privateNote && (
                    <p className="text-xs bg-[#FBF9F5] border border-[#E6DDD0] rounded-xl p-2 mt-1.5">
                      {selectedCareSpot.privateNote}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCareSpot(null);
                    setBedsidePlayingIdx(null);
                  }}
                  className="w-9 h-9 rounded-full bg-[#F3EDE2] flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {voiceWishes.length > 0 && (
                <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3 space-y-2">
                  <button
                    type="button"
                    onClick={() => setBedsidePlayingIdx(bedsidePlayingIdx === null ? 0 : null)}
                    className="tap-target w-full rounded-xl bg-[#1E6B52] text-white font-extrabold text-sm py-2.5"
                  >
                    {bedsidePlayingIdx === null
                      ? `▶️ Bedside Mode: Play All ${voiceWishes.length} Voice Wishes`
                      : "⏹ Stop Bedside Player"}
                  </button>
                  {playingWish && (
                    <div className="space-y-1">
                      <p className="text-xs font-extrabold text-[#14532D]">
                        Now Playing ({(bedsidePlayingIdx ?? 0) + 1}/{voiceWishes.length}):{" "}
                        {playingWish.tokenEmoji} {playingWish.authorName}
                      </p>
                      <audio
                        key={playingWish.id}
                        controls
                        autoPlay
                        src={playingWish.audioUrl!}
                        onEnded={() => {
                          if ((bedsidePlayingIdx ?? 0) + 1 < voiceWishes.length) {
                            setBedsidePlayingIdx((i) => (i ?? 0) + 1);
                          } else {
                            setBedsidePlayingIdx(null);
                          }
                        }}
                        className="w-full"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2 border-t border-[#E6DDD0] pt-2.5">
                <div className="flex gap-1.5">
                  {["💐", "🕯️", "🎈", "🧸", "🍲", "🙏"].map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setWishEmoji(em)}
                      className={`w-10 h-10 rounded-xl border-2 text-xl ${
                        wishEmoji === em ? "border-[#1E6B52] bg-[#ECFDF5]" : "border-[#E6DDD0] bg-white"
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={wishMessage}
                  onChange={(e) => setWishMessage(e.target.value)}
                  placeholder="Write a get-well wish or warm note..."
                  className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2 text-sm"
                />
                <VoiceRecorder
                  circleId={activeCircle.id}
                  onUploaded={setWishAudio}
                  label="Record Voice Wish"
                />
                <button
                  type="button"
                  disabled={!wishMessage.trim() && !wishAudio}
                  onClick={async () => {
                    const res = await fetch(`/api/care-spots/${selectedCareSpot.id}/wishes`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        tokenEmoji: wishEmoji,
                        message: wishMessage.trim() || undefined,
                        audioUrl: wishAudio || undefined,
                      }),
                    });
                    if (res.ok) {
                      showToast(`${wishEmoji} Wish delivered! +${wishAudio ? 35 : 25} XP`);
                      setWishMessage("");
                      setWishAudio(null);
                      const wRes = await fetch(`/api/care-spots/${selectedCareSpot.id}/wishes`);
                      if (wRes.ok) setCareWishes((await wRes.json()).wishes || []);
                      await refreshSession();
                    }
                  }}
                  className="tap-target w-full rounded-xl bg-[#C2410C] text-white font-extrabold text-sm py-2.5 disabled:opacity-50"
                >
                  Send {wishEmoji} Care Wish
                </button>
              </div>

              {careWishes.length > 0 && (
                <div className="space-y-1.5">
                  {careWishes.map((w) => (
                    <div key={w.id} className="rounded-xl bg-[#FBF9F5] border border-[#E6DDD0] p-2.5 text-xs space-y-1">
                      <p className="font-bold">
                        {w.tokenEmoji} {w.authorName}
                      </p>
                      {w.message && <p>{w.message}</p>}
                      {w.audioUrl && <audio controls src={w.audioUrl} className="w-full" />}
                    </div>
                  ))}
                </div>
              )}

              {(selectedCareSpot.createdBy === user?.id || activeCircle.role === "owner") && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch("/api/care-spots", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ id: selectedCareSpot.id, isClosed: true }),
                    });
                    if (res.ok) {
                      showToast("Marked home & closed! Glad they're doing better.");
                      setSelectedCareSpot(null);
                      await loadMap();
                    }
                  }}
                  className="w-full text-xs font-extrabold text-[#1E6B52] underline py-1"
                >
                  ✓ Mark Home &amp; Remove Temporary Pin
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* CREATE TEMPORARY CARE SPOT MODAL */}
      {createCareOpen && activeCircle && (
        <div className="fixed inset-0 z-[140] bg-[#231F1D]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch("/api/care-spots", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  circleId: activeCircle.id,
                  honoreeName: careHonoree.trim(),
                  spotKind: careKind,
                  title: careTitle.trim(),
                  address: careAddress.trim() || undefined,
                  placeLabel: careAddress.trim() || undefined,
                  privateNote: careNote.trim() || undefined,
                  lat: pickedCoords?.lat,
                  lng: pickedCoords?.lng,
                  expiresInDays: careDays,
                  visibilityScope: careAudience.scope,
                  targetGroupId: careAudience.targetGroupId,
                  targetUserIds: careAudience.targetUserIds,
                }),
              });
              const data = await res.json();
              if (!res.ok) {
                showToast(data.error || "Could not create Care Spot");
                return;
              }
              showToast(`Care Spot placed! +${data.xp?.awarded || 40} XP`);
              setCreateCareOpen(false);
              setCareHonoree("");
              setCareTitle("");
              setCareAddress("");
              setCareNote("");
              await loadMap();
              await refreshSession();
            }}
            className="bg-white text-[#231F1D] w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 space-y-3 border-2 border-[#1E6B52] safe-pb"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold">🏥 Add Care or Gathering Spot</h2>
              <button
                type="button"
                onClick={() => setCreateCareOpen(false)}
                className="w-9 h-9 rounded-full bg-[#F3EDE2] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={careKind}
                onChange={(e) => setCareKind(e.target.value as CareSpotItem["spotKind"])}
                className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-sm min-h-[44px]"
              >
                <option value="hospital">🏥 Hospital</option>
                <option value="recovery">💐 Recovery at Home</option>
                <option value="vacation">🏖️ Vacation</option>
                <option value="milestone">🎓 Milestone</option>
                <option value="reunion">🎉 Reunion</option>
              </select>
              <select
                value={careDays}
                onChange={(e) => setCareDays(Number(e.target.value))}
                className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-sm min-h-[44px]"
              >
                <option value={3}>Auto-expire: 3 days</option>
                <option value={7}>Auto-expire: 7 days</option>
                <option value={14}>Auto-expire: 14 days</option>
                <option value={30}>Auto-expire: 30 days</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={careHonoree}
              onChange={(e) => setCareHonoree(e.target.value)}
              placeholder="Who is this for? (e.g., Grandpa)"
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 text-sm"
            />
            <input
              type="text"
              required
              value={careTitle}
              onChange={(e) => setCareTitle(e.target.value)}
              placeholder="Title (e.g., Sending Wishes to Grandpa)"
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 text-sm"
            />
            <input
              type="text"
              value={careAddress}
              onChange={(e) => setCareAddress(e.target.value)}
              placeholder="Hospital/Place Address (city ok for extra privacy!)"
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 text-sm"
            />
            <textarea
              rows={2}
              value={careNote}
              onChange={(e) => setCareNote(e.target.value)}
              placeholder="Optional private note (visiting hours, room, etc.)"
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-sm"
            />
            <AudiencePicker
              value={careAudience}
              onChange={setCareAudience}
              groups={groups}
              members={members}
              currentUserId={user?.id}
            />
            <button
              type="submit"
              className="tap-target w-full rounded-2xl bg-[#1E6B52] text-white font-extrabold py-3"
            >
              Place Temporary Care Spot
            </button>
          </form>
        </div>
      )}

      {circleSettings.enablePorchMusic && musicMember && musicCust?.anthemTrack && !homeModalOpen && (
        <div
          className={
            droneViewMember
              ? "fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+20px)] z-[190] max-w-md mx-auto pointer-events-auto"
              : "fixed inset-x-3 top-[calc(env(safe-area-inset-top,0px)+12px)] z-[65] max-w-lg mx-auto pointer-events-auto"
          }
        >
          <PorchMusicPlayer
            key={musicCust.anthemTrack.previewUrl}
            track={musicCust.anthemTrack}
            houseOwnerName={musicMember.displayName}
            floating
            pausedExternal={homeModalOpen}
          />
        </div>
      )}

      <RealHouse3DViewer
        open={Boolean(droneViewMember)}
        member={droneViewMember}
        onClose={() => setDroneViewMember(null)}
      />

      <MemorialModal
        open={memorialModalOpen}
        mode={memorialMode}
        memorial={activeMemorial}
        allMemorials={memorials}
        isHost={activeCircle?.role === "owner" || activeCircle?.role === "admin"}
        onClose={() => setMemorialModalOpen(false)}
        onUpdated={loadMap}
        onSelectExisting={(id) => {
          const found = memorials.find((m) => m.id === id);
          if (found) {
            setActiveMemorial(found);
            setMemorialMode("view");
          }
        }}
      />

      {activeQuestModalId && (
        <QuestGameModal
          questId={activeQuestModalId}
          onClose={() => setActiveQuestModalId(null)}
          onUpdated={loadMap}
          onCompleted={({ xpAwarded, title: qTitle, updated }) => {
            if (!updated && xpAwarded > 0) {
              showMissionPassed("MISSION PASSED!", `${qTitle} • +${xpAwarded} XP`);
            }
            loadMap();
          }}
        />
      )}
    </AppShell>
  );
}
