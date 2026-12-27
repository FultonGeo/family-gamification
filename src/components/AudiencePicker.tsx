"use client";

import React from "react";
import { Globe, Users, UserCheck } from "lucide-react";
import type { CircleGroupItem } from "@/lib/types";

export interface AudienceSelection {
  scope: "circle" | "group" | "people";
  targetGroupId: string | null;
  targetUserIds: string[];
}

export function AudiencePicker({
  value,
  onChange,
  groups,
  members,
  currentUserId,
}: {
  value: AudienceSelection;
  onChange: (next: AudienceSelection) => void;
  groups: CircleGroupItem[];
  members: Array<{ userId: string; displayName: string }>;
  currentUserId?: string;
}) {
  const otherMembers = members.filter((m) => m.userId !== currentUserId);

  const togglePerson = (uid: string) => {
    const exists = value.targetUserIds.includes(uid);
    const nextIds = exists
      ? value.targetUserIds.filter((x) => x !== uid)
      : [...value.targetUserIds, uid];
    onChange({ ...value, targetUserIds: nextIds });
  };

  return (
    <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3 space-y-2">
      <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#5C5550]">
        Who Can See This?
      </p>
      <div className="grid grid-cols-3 gap-1 bg-white p-1 rounded-xl border border-[#E6DDD0]">
        <button
          type="button"
          onClick={() => onChange({ scope: "circle", targetGroupId: null, targetUserIds: [] })}
          className={`min-h-[34px] rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 ${
            value.scope === "circle" ? "bg-[#231F1D] text-white" : "text-[#5C5550]"
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          Everyone
        </button>
        <button
          type="button"
          onClick={() =>
            onChange({
              scope: "group",
              targetGroupId: groups[0]?.id || null,
              targetUserIds: [],
            })
          }
          className={`min-h-[34px] rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 ${
            value.scope === "group" ? "bg-[#1E6B52] text-white" : "text-[#5C5550]"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Group
        </button>
        <button
          type="button"
          onClick={() => onChange({ scope: "people", targetGroupId: null, targetUserIds: [] })}
          className={`min-h-[34px] rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 ${
            value.scope === "people" ? "bg-[#C2410C] text-white" : "text-[#5C5550]"
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          People
        </button>
      </div>

      {value.scope === "group" && (
        groups.length === 0 ? (
          <p className="text-[11px] text-[#5C5550]">
            No sub-groups yet — create one like &ldquo;Siblings Only&rdquo; or &ldquo;Baby Updates&rdquo; in the <strong>Circles</strong> tab!
          </p>
        ) : (
          <select
            value={value.targetGroupId || ""}
            onChange={(e) => onChange({ ...value, targetGroupId: e.target.value || null })}
            className="w-full rounded-xl border border-[#E6DDD0] bg-white px-3 py-2 text-xs min-h-[40px]"
          >
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.emoji} {g.name} ({g.memberIds.length})
              </option>
            ))}
          </select>
        )
      )}

      {value.scope === "people" && (
        <div className="flex flex-wrap gap-1.5">
          {otherMembers.map((m) => {
            const active = value.targetUserIds.includes(m.userId);
            return (
              <button
                key={m.userId}
                type="button"
                onClick={() => togglePerson(m.userId)}
                className={`min-h-[34px] px-3 rounded-full text-xs font-bold border ${
                  active
                    ? "bg-[#C2410C] text-white border-[#C2410C]"
                    : "bg-white border-[#E6DDD0] text-[#231F1D]"
                }`}
              >
                {m.displayName.split(" ")[0]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
