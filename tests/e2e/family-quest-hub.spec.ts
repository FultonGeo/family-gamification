import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import os from "node:os";
import path from "node:path";

const SCREENSHOT_DIR =
  process.env.E2E_SCREENSHOT_DIR ||
  path.join(os.tmpdir(), "fqh-e2e-screenshots");

interface TestPerson {
  key: string;
  email: string;
  displayName: string;
  relationship: string;
  cityLabel: string;
  lat: number;
  lng: number;
  isSeniorVip: boolean;
}

const MILLER_FAMILY: TestPerson[] = [
  {
    key: "brother",
    email: "brother@miller.test",
    displayName: "Sam Miller",
    relationship: "Brother • Circle Host",
    cityLabel: "Columbus, OH",
    lat: 39.9612,
    lng: -82.9988,
    isSeniorVip: false,
  },
  {
    key: "sister",
    email: "sister@miller.test",
    displayName: "Claire Miller",
    relationship: "Sister",
    cityLabel: "Austin, TX",
    lat: 30.2672,
    lng: -97.7431,
    isSeniorVip: false,
  },
  {
    key: "cousin",
    email: "cousin@miller.test",
    displayName: "Jordan Miller",
    relationship: "Cousin",
    cityLabel: "Seattle, WA",
    lat: 47.6062,
    lng: -122.3321,
    isSeniorVip: false,
  },
  {
    key: "dad",
    email: "dad@miller.test",
    displayName: "George Miller",
    relationship: "Dad",
    cityLabel: "Pittsburgh, PA",
    lat: 40.4406,
    lng: -79.9959,
    isSeniorVip: true,
  },
  {
    key: "grandpa",
    email: "grandpa@miller.test",
    displayName: "Arthur Miller",
    relationship: "Grandpa",
    cityLabel: "Erie, PA",
    lat: 42.1292,
    lng: -80.0851,
    isSeniorVip: true,
  },
  {
    key: "aunt",
    email: "aunt@miller.test",
    displayName: "Martha Miller",
    relationship: "Aunt",
    cityLabel: "Cleveland, OH",
    lat: 41.4993,
    lng: -81.6944,
    isSeniorVip: false,
  },
];

const RIVERA_FAMILY: TestPerson[] = [
  {
    key: "brother",
    email: "brother@rivera.test",
    displayName: "Mateo Rivera",
    relationship: "Brother • Circle Host",
    cityLabel: "San Diego, CA",
    lat: 32.7157,
    lng: -117.1611,
    isSeniorVip: false,
  },
  {
    key: "sister",
    email: "sister@rivera.test",
    displayName: "Sofia Rivera",
    relationship: "Sister",
    cityLabel: "Denver, CO",
    lat: 39.7392,
    lng: -104.9903,
    isSeniorVip: false,
  },
  {
    key: "cousin",
    email: "cousin@rivera.test",
    displayName: "Diego Rivera",
    relationship: "Cousin",
    cityLabel: "Phoenix, AZ",
    lat: 33.4484,
    lng: -112.074,
    isSeniorVip: false,
  },
  {
    key: "dad",
    email: "dad@rivera.test",
    displayName: "Carlos Rivera",
    relationship: "Dad",
    cityLabel: "Albuquerque, NM",
    lat: 35.0844,
    lng: -106.6504,
    isSeniorVip: true,
  },
  {
    key: "grandpa",
    email: "grandpa@rivera.test",
    displayName: "Hector Rivera",
    relationship: "Grandpa",
    cityLabel: "El Paso, TX",
    lat: 31.7619,
    lng: -106.485,
    isSeniorVip: true,
  },
  {
    key: "aunt",
    email: "aunt@rivera.test",
    displayName: "Elena Rivera",
    relationship: "Aunt",
    cityLabel: "Tucson, AZ",
    lat: 32.2226,
    lng: -110.9747,
    isSeniorVip: false,
  },
];

async function signInViaMagicLinkUI(
  page: Page,
  email: string,
  inviteToken?: string,
  displayName?: string
) {
  const loginPath = inviteToken
    ? `/login?invite=${encodeURIComponent(inviteToken)}`
    : "/login";
  await page.goto(loginPath);
  if (inviteToken) {
    await page.fill("input#displayName", displayName || email.split("@")[0]);
  }
  await page.fill("input#email", email);
  await page.getByRole("button", { name: "Send My Magic Link" }).click();
  const openLink = page.getByRole("link", { name: /Open One-Tap Sign-In Link/i });
  await expect(openLink).toBeVisible();
  await openLink.click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login") && !url.pathname.startsWith("/auth/complete"));
}

async function updateProfile(context: BrowserContext, person: TestPerson) {
  const res = await context.request.patch("/api/profile", {
    data: {
      displayName: person.displayName,
      cityLabel: person.cityLabel,
      lat: person.lat,
      lng: person.lng,
      isSeniorVip: person.isSeniorVip,
      accessibilityPrefs: {
        largeText: person.isSeniorVip,
        audioHints: person.isSeniorVip,
      },
    },
  });
  expect(res.ok(), `profile patch failed for ${person.email}: ${res.status()}`).toBeTruthy();
}

async function onboardFamily(
  browser: Browser,
  circleName: string,
  family: TestPerson[]
): Promise<{
  circleId: string;
  inviteToken: string;
  contexts: Record<string, BrowserContext>;
  pages: Record<string, Page>;
}> {
  const contexts: Record<string, BrowserContext> = {};
  const pages: Record<string, Page> = {};

  // 1. Host (Brother) signs in via Magic Link UI & creates Circle via first-time onboarding
  const host = family[0];
  const hostCtx = await browser.newContext();
  const hostPage = await hostCtx.newPage();
  await signInViaMagicLinkUI(hostPage, host.email);

  // First-time user onboarding card should show if they have no circle yet
  const meRes = await hostCtx.request.get("/api/auth/me");
  const meJson = await meRes.json();
  let existingCircle = (meJson.circles || []).find(
    (c: { name: string }) => c.name === circleName
  );

  if (!existingCircle) {
    await expect(hostPage.getByText("Welcome — Create Your First Family Circle")).toBeVisible();
    await hostPage.locator('input[placeholder]').first().fill(host.displayName);
    await hostPage.getByPlaceholder("e.g., The Miller Family").fill(circleName);
    await hostPage.getByPlaceholder("e.g., Columbus, OH").fill(host.cityLabel);
    await hostPage.getByRole("button", { name: "Create My Family Circle" }).click();
    await expect(hostPage.getByText("Cities Lit Up")).toBeVisible();

    const afterMe = await (await hostCtx.request.get("/api/auth/me")).json();
    existingCircle = afterMe.circles.find((c: { name: string }) => c.name === circleName);
  }

  expect(existingCircle, `Circle ${circleName} should exist`).toBeTruthy();
  const circleId: string = existingCircle.id;
  const inviteToken: string = existingCircle.inviteToken;
  const hostUserId: string = (await (await hostCtx.request.get("/api/auth/me")).json()).user.id;
  await updateProfile(hostCtx, host);

  contexts[host.key] = hostCtx;
  pages[host.key] = hostPage;

  // Verify 3 starter quests were auto-seeded
  const qRes = await (await hostCtx.request.get(`/api/quests?circleId=${circleId}`)).json();
  expect(qRes.quests.length).toBeGreaterThanOrEqual(3);

  // 2. Verify Circles tab uses the single unified Invite Flow (no QR, no One-Tap form, no Security Question)
  await hostPage.goto("/circles");
  await expect(hostPage.getByText(`Invite Family to ${circleName}`)).toBeVisible();
  await expect(hostPage.getByRole("button", { name: "Share Invite Link" })).toBeVisible();
  await expect(hostPage.getByRole("button", { name: "Copy Invite Link" })).toBeVisible();
  await expect(hostPage.locator('img[alt*="QR"]')).toHaveCount(0);
  await expect(hostPage.getByText(/Create One-Tap Sign-In Link/i)).toHaveCount(0);
  await expect(hostPage.getByText(/Optional Family Security Question/i)).toHaveCount(0);

  // 3. Onboard all other family members via the unified /join/[token] link + Host Approval
  for (const member of family.filter((p) => p.key !== "brother")) {
    const ctx = await browser.newContext();
    const pg = await ctx.newPage();

    const joinUrl = `/join/${encodeURIComponent(inviteToken)}?rel=${encodeURIComponent(
      member.relationship
    )}&name=${encodeURIComponent(member.displayName)}&by=${encodeURIComponent(hostUserId)}`;
    await pg.goto(joinUrl);

    // Pre-filled fields & no security question on invite page
    await expect(pg.locator("input#join-name")).toHaveValue(member.displayName);
    await expect(pg.locator("select#join-rel")).toHaveValue(member.relationship);
    await expect(pg.getByText(/Family Verification Question/i)).toHaveCount(0);

    await pg.fill("input#join-email", member.email);
    await pg.getByRole("button", { name: /Send Sign-In Link/i }).click();
    const openLink = pg.getByRole("link", { name: /Open Sign-In Link/i });
    await expect(openLink).toBeVisible();
    await openLink.click();
    await pg.waitForURL((url) => !url.pathname.startsWith("/join") && !url.pathname.startsWith("/auth/complete"));

    // Confirm Waiting Room protects Circle data until Host approves
    await expect(pg.getByText("Waiting for Host Approval")).toBeVisible();
    const memberMe = await (await ctx.request.get("/api/auth/me")).json();
    const approveRes = await hostCtx.request.patch(`/api/circles/${circleId}/members`, {
      data: { userId: memberMe.user.id, action: "approve" },
    });
    expect(approveRes.ok(), `approve failed for ${member.email}`).toBeTruthy();

    await pg.reload();
    await updateProfile(ctx, member);
    if (member.isSeniorVip) {
      await pg.reload();
      await expect(pg.locator("html")).toHaveAttribute("data-large-text", "true");
      await expect(pg.getByRole("button", { name: /Read helpful tip aloud/i })).toBeVisible();
    }

    // Free idle SwiftShader WebGL context while keeping BrowserContext/session alive
    await pg.goto("about:blank");
    contexts[member.key] = ctx;
    pages[member.key] = pg;
  }

  // Verify all 6 members are inside the Circle
  const circleDetail = await (await hostCtx.request.get(`/api/circles/${circleId}`)).json();
  expect(circleDetail.members.length).toBeGreaterThanOrEqual(6);

  return { circleId, inviteToken, contexts, pages };
}

test("Family Quest Hub Full 12-Account E2E (Miller & Rivera Families)", async ({ browser }) => {
  const allContexts: BrowserContext[] = [];
  try {
    // 1. Verify Demo Mode is completely gone on /login and API
    const checkCtx = await browser.newContext();
    allContexts.push(checkCtx);
    const checkPage = await checkCtx.newPage();
    await checkPage.goto("/login");
    const loginText = await checkPage.textContent("body");
    expect(loginText || "").not.toMatch(/Try the Seeded|Demo/i);
    const demoApi = await checkCtx.request.post("/api/auth/demo", {
      data: { email: "sam@familyquest.demo" },
    });
    expect(demoApi.status()).toBe(404);

    // 2. Onboard all 6 accounts in Miller Family + all 6 in Rivera Family
    const miller = await onboardFamily(browser, "Miller Family", MILLER_FAMILY);
    allContexts.push(...Object.values(miller.contexts));

    const rivera = await onboardFamily(browser, "Rivera Family", RIVERA_FAMILY);
    allContexts.push(...Object.values(rivera.contexts));

    // 3. Pin Gold Star Landmarks & Grandpa memories in BOTH families
    const millerGrandpaPost = await miller.contexts.grandpa.request.post("/api/posts", {
      data: {
        circleId: miller.circleId,
        title: "Grandpa's Hardware Shop — 1964",
        contentText: "Swept sawdust on Liberty Ave every Saturday morning and earned a cherry soda afterward.",
        locationLabel: "Pittsburgh, PA",
        lat: 40.4608,
        lng: -79.9619,
        isPinnedLandmark: true,
        landmarkYear: "1964",
      },
    });
    expect(millerGrandpaPost.ok()).toBeTruthy();
    const millerGrandpaPostId = (await millerGrandpaPost.json()).postId as string;

    const riveraGrandpaPost = await rivera.contexts.grandpa.request.post("/api/posts", {
      data: {
        circleId: rivera.circleId,
        title: "Abuelo's Backyard Grill — 1978",
        contentText: "Every Sunday the whole neighborhood could smell mesquite smoke and fresh tortillas from two blocks away.",
        locationLabel: "El Paso, TX",
        lat: 31.7619,
        lng: -106.485,
        isPinnedLandmark: true,
        landmarkYear: "1978",
      },
    });
    expect(riveraGrandpaPost.ok()).toBeTruthy();

    // 4. Strict Cross-Family Circle Isolation Assertions
    const rSisterTryMillerPosts = await rivera.contexts.sister.request.get(
      `/api/posts?circleId=${miller.circleId}`
    );
    expect(rSisterTryMillerPosts.status()).toBe(403);

    const rSisterTryMillerMap = await rivera.contexts.sister.request.get(
      `/api/map?circleId=${miller.circleId}`
    );
    expect(rSisterTryMillerMap.status()).toBe(403);

    const mAuntTryRiveraQuests = await miller.contexts.aunt.request.get(
      `/api/quests?circleId=${rivera.circleId}`
    );
    expect(mAuntTryRiveraQuests.status()).toBe(403);

    // 5. Stylized World Map + Worker Loading + Theme Switching + Screenshots
    const mapPage = miller.pages.brother;
    let workerStatus = 0;
    const pageErrors: string[] = [];
    mapPage.on("pageerror", (err) => pageErrors.push(err.message));
    mapPage.on("response", (res) => {
      if (res.url().includes("maplibre-gl-worker.mjs")) {
        workerStatus = res.status();
      }
    });

    await mapPage.goto("/");
    await mapPage.waitForSelector(".maplibregl-canvas", { state: "visible" });
    await mapPage.waitForTimeout(4500);
    expect(workerStatus).toBe(200);
    expect(pageErrors).toEqual([]);

    const canvasBox = await mapPage.locator(".maplibregl-canvas").first().boundingBox();
    expect(canvasBox).toBeTruthy();
    expect(canvasBox!.width).toBeGreaterThanOrEqual(300);
    expect(canvasBox!.height).toBeGreaterThanOrEqual(350);

    // Arcade screenshot
    await mapPage.getByRole("button", { name: "Arcade" }).click();
    await mapPage.waitForTimeout(2000);
    await mapPage.screenshot({ path: path.join(SCREENSHOT_DIR, "e2e-map-arcade.png") });

    // Click Gold Star Landmark marker & confirm Memory Drawer opens (use .last() so topmost stacked duplicate is clicked)
    await mapPage.getByRole("button", { name: /Gold Star Landmark: Grandpa's Hardware Shop/i }).last().click();
    await expect(mapPage.getByText("Swept sawdust on Liberty Ave").first()).toBeVisible();
    await mapPage.getByRole("button", { name: "Close landmark" }).click();

    // Heirloom Parchment screenshot
    await mapPage.getByRole("button", { name: "Heirloom" }).click();
    await mapPage.waitForTimeout(2500);
    await mapPage.screenshot({ path: path.join(SCREENSHOT_DIR, "e2e-map-heirloom.png") });

    // Night theme switch check
    await mapPage.getByRole("button", { name: "Night" }).click();
    await mapPage.waitForTimeout(1000);

    // 6. Vault Reactions + 1.5x Cross-Generational Senior Spotlight Bonus
    const cousinBefore = (await (await miller.contexts.cousin.request.get("/api/auth/me")).json()).user.xp as number;
    const heartRes = await miller.contexts.cousin.request.post(
      `/api/posts/${millerGrandpaPostId}/reactions`,
      { data: { reactionType: "heart" } }
    );
    const heartData = await heartRes.json();
    expect(heartData.xp.multiplierApplied).toBe(true);
    expect(heartData.xp.awarded).toBe(Math.round(15 * 1.5));

    await miller.contexts.cousin.request.post(
      `/api/posts/${millerGrandpaPostId}/reactions`,
      { data: { reactionType: "hug" } }
    );
    await miller.contexts.cousin.request.post(
      `/api/posts/${millerGrandpaPostId}/reactions`,
      { data: { reactionType: "comment", commentText: "Best cherry soda story ever, Grandpa!" } }
    );
    const cousinAfter = (await (await miller.contexts.cousin.request.get("/api/auth/me")).json()).user.xp as number;
    expect(cousinAfter).toBeGreaterThan(cousinBefore);

    await miller.pages.cousin.goto("/vault");
    await expect(miller.pages.cousin.getByText(/Warmth from Jordan Miller/i).first()).toBeVisible();
    await expect(miller.pages.cousin.getByText("Best cherry soda story ever, Grandpa!").first()).toBeVisible();
    await miller.pages.cousin.screenshot({ path: path.join(SCREENSHOT_DIR, "e2e-vault.png") });

    // 7. Two Truths & A Tall Tale (Curiosity-Gap enforcement!)
    const ttCreate = await miller.contexts.dad.request.post("/api/quests", {
      data: { circleId: miller.circleId, templateId: "BQ-02" },
    });
    const ttId = (await ttCreate.json()).questId as string;
    await miller.contexts.dad.request.post(`/api/quests/${ttId}/submit`, {
      data: {
        submissionKind: "entry",
        payload: {
          statements: [
            "I once fixed a friend's muffler with a soup can in 1971.",
            "I drove from Pittsburgh to Chicago without a working heater.",
            "I won a state surfing trophy in Lake Erie.",
          ],
          lieIndex: 2,
        },
      },
    });

    const ttBeforeVote = await (
      await miller.contexts.sister.request.get(`/api/quests/${ttId}`)
    ).json();
    expect(ttBeforeVote.quest.metadata.lieIndex).toBeUndefined();

    await miller.contexts.sister.request.post(`/api/quests/${ttId}/submit`, {
      data: { submissionKind: "vote", payload: { guessIndex: 2 } },
    });
    const ttAfterVote = await (
      await miller.contexts.sister.request.get(`/api/quests/${ttId}`)
    ).json();
    expect(ttAfterVote.quest.metadata.lieIndex).toBe(2);

    // 8. Who Said It? (Blind Curiosity-Gap -> Reveal)
    const wsCreate = await miller.contexts.aunt.request.post("/api/quests", {
      data: { circleId: miller.circleId, templateId: "WS-01" },
    });
    const wsId = (await wsCreate.json()).questId as string;
    await miller.contexts.aunt.request.post(`/api/quests/${wsId}/submit`, {
      data: { submissionKind: "entry", payload: { answer: "My 1986 perm that looked like a dandelion!" } },
    });
    await miller.contexts.cousin.request.post(`/api/quests/${wsId}/submit`, {
      data: { submissionKind: "entry", payload: { answer: "Bowl cut with kitchen scissors." } },
    });
    const wsMasked = await (await miller.contexts.sister.request.get(`/api/quests/${wsId}`)).json();
    expect(wsMasked.myState.canRevealSecrets).toBe(false);
    expect(wsMasked.submissions.every((s: { masked: boolean }) => s.masked)).toBe(true);

    await miller.contexts.sister.request.post(`/api/quests/${wsId}/submit`, {
      data: { submissionKind: "entry", payload: { answer: "Cut my own bangs before prom." } },
    });
    const wsUnlocked = await (await miller.contexts.sister.request.get(`/api/quests/${wsId}`)).json();
    expect(wsUnlocked.myState.canRevealSecrets).toBe(true);

    // 9. Rivera Pass the Story + Memory Book Card published to Vault
    const vQuests = await (
      await rivera.contexts.brother.request.get(`/api/quests?circleId=${rivera.circleId}`)
    ).json();
    const vMain = vQuests.quests.find((q: { templateId: string }) => q.templateId === "MQ-01");
    expect(vMain).toBeTruthy();
    for (const [k, line] of [
      ["brother", "A beat-up green 1998 Civic with a cassette deck."],
      ["sister", "Dad's red pickup truck we learned stick shift in."],
      ["dad", "A 1974 Chevy Nova that cost me $450 cash."],
      ["grandpa", "My father's old Ford sedan cruising down Mesa Street."],
    ]) {
      await rivera.contexts[k].request.post(`/api/quests/${vMain.id}/submit`, {
        data: { submissionKind: "entry", payload: { text: line } },
      });
    }
    const pubRes = await rivera.contexts.brother.request.post(
      `/api/quests/${vMain.id}/publish-memory`
    );
    expect(pubRes.ok()).toBeTruthy();
    await rivera.pages.brother.goto("/vault");
    await expect(
      rivera.pages.brother.getByText(/Memory Book: The Family Time Capsule: Wheels & Rides/i).first()
    ).toBeVisible();

    // 10. Rivera Geo-Guess with PostGIS ST_Distance reveal
    const ggCreate = await rivera.contexts.aunt.request.post("/api/quests", {
      data: {
        circleId: rivera.circleId,
        templateId: "GG-03",
        metadata: {
          clueText: "Red rocks, mile-high air, and a surprise snowstorm in May!",
          secretLat: 39.6654,
          secretLng: -105.2057,
          secretLabel: "Red Rocks Amphitheatre, CO",
          revealStory: "We drove up from Denver with blankets in the trunk and watched the sunset over the plains.",
        },
      },
    });
    const ggId = (await ggCreate.json()).questId as string;
    const ggBefore = await (await rivera.contexts.cousin.request.get(`/api/quests/${ggId}`)).json();
    expect(ggBefore.quest.metadata.secretLat).toBeUndefined();

    const ggGuess = await (
      await rivera.contexts.cousin.request.post(`/api/quests/${ggId}/submit`, {
        data: { submissionKind: "guess", payload: { lat: 39.7392, lng: -104.9903 } },
      })
    ).json();
    expect(Number(ggGuess.payload.distanceMiles)).toBeGreaterThan(0);
    expect(Number(ggGuess.payload.distanceMiles)).toBeLessThan(30);

    const ggAfter = await (await rivera.contexts.cousin.request.get(`/api/quests/${ggId}`)).json();
    expect(ggAfter.quest.metadata.secretLabel).toBe("Red Rocks Amphitheatre, CO");

    // 11. Family Trivia Edition UI Check
    await miller.pages.brother.goto("/quests");
    await miller.pages.brother.getByRole("button", { name: "Family Trivia" }).click();
    await expect(miller.pages.brother.getByText("Family Trivia Edition")).toBeVisible();
    await expect(miller.pages.brother.getByText(/Q1:/)).toBeVisible();
  } finally {
    await Promise.all(allContexts.map((c) => c.close().catch(() => {})));
  }
});
