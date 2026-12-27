import { test, expect, type Page } from "@playwright/test";

async function signInHost(page: Page, email: string) {
  await page.goto("/login");
  await page.fill("input#email", email);
  await page.getByRole("button", { name: "Send My Magic Link" }).click();
  const openLink = page.getByRole("link", { name: /Open One-Tap Sign-In Link/i });
  await expect(openLink).toBeVisible();
  await openLink.click();
  await page.waitForURL(
    (url) => !url.pathname.startsWith("/login") && !url.pathname.startsWith("/auth/complete")
  );
}

test("Unified Invite Flow, No QR/Street View, Mobile House Popup & Circle Admin Settings", async ({
  browser,
}) => {
  const stamp = Date.now();
  const hostEmail = `settings-host-${stamp}@family.test`;
  const dadEmail = `settings-dad-${stamp}@family.test`;
  const circleName = `Settings Family ${stamp}`;

  const hostCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const hostPage = await hostCtx.newPage();
  const dadCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const dadPage = await dadCtx.newPage();

  try {
    // 1. Host signs in and creates a Circle
    await signInHost(hostPage, hostEmail);
    await expect(hostPage.getByText("Welcome — Create Your First Family Circle")).toBeVisible();
    await hostPage.locator("input[placeholder]").first().fill("Alex Host");
    await hostPage.getByPlaceholder("e.g., The Miller Family").fill(circleName);
    await hostPage.getByPlaceholder("e.g., Columbus, OH").fill("Columbus, OH");
    await hostPage.getByRole("button", { name: "Create My Family Circle" }).click();

    const meRes = await (await hostCtx.request.get("/api/auth/me")).json();
    const circle = meRes.circles[0];
    const hostUserId: string = meRes.user.id;
    expect(circle).toBeTruthy();

    // 2. Verify Circles tab has unified invite flow (NO QR code, NO One-Tap form, NO Security Question)
    await hostPage.goto("/circles");
    await expect(hostPage.getByText(`Invite Family to ${circleName}`)).toBeVisible();
    await expect(hostPage.locator('img[alt*="QR"]')).toHaveCount(0);
    await expect(hostPage.getByText(/Create One-Tap Sign-In Link/i)).toHaveCount(0);
    await expect(hostPage.getByText(/Optional Family Security Question/i)).toHaveCount(0);
    await expect(hostPage.getByRole("link", { name: /Circle Settings/i })).toBeVisible();

    // 3. Dad opens personalized invite link with pre-filled relationship & name
    const inviteUrl = `/join/${encodeURIComponent(
      circle.inviteToken
    )}?rel=Dad&name=${encodeURIComponent("George Dad")}&by=${encodeURIComponent(hostUserId)}`;
    await dadPage.goto(inviteUrl);
    await expect(dadPage.locator("input#join-name")).toHaveValue("George Dad");
    await expect(dadPage.locator("select#join-rel")).toHaveValue("Dad");
    await expect(dadPage.getByText(/Pre-filled by your invite/i)).toBeVisible();
    await expect(dadPage.getByText(/Family Verification Question/i)).toHaveCount(0);

    await dadPage.fill("input#join-email", dadEmail);
    await dadPage.getByRole("button", { name: /Send Sign-In Link & Request Access/i }).click();
    const openLink = dadPage.getByRole("link", { name: /Open Sign-In Link/i });
    await expect(openLink).toBeVisible();
    await openLink.click();
    await dadPage.waitForURL(
      (url) => !url.pathname.startsWith("/join") && !url.pathname.startsWith("/auth/complete")
    );
    await expect(dadPage.getByText("Waiting for Host Approval")).toBeVisible();

    // 4. Host approves Dad on /circles and verifies relationship auto-populated as "Dad"
    await hostPage.reload();
    await expect(hostPage.getByText("George Dad")).toBeVisible();
    await hostPage.getByRole("button", { name: "Approve" }).click();
    await expect(hostPage.getByText(/Approved!/i)).toBeVisible();

    const circleDetail = await (
      await hostCtx.request.get(`/api/circles/${circle.id}`)
    ).json();
    const dadMember = circleDetail.members.find(
      (m: { email: string }) => m.email === dadEmail
    );
    expect(dadMember).toBeTruthy();
    expect(dadMember.myRelationship).toBe("Dad");

    // 5. Verify mobile House Popup uses a focused backdrop and has no Street View link
    await hostPage.goto("/");
    await hostPage.getByRole("button", { name: /Family \(/i }).click();
    await hostPage.getByRole("button", { name: /Alex Host/i }).first().click();
    await expect(hostPage.getByRole("button", { name: /Real 3D Drone View/i })).toBeVisible();
    await expect(hostPage.getByRole("link", { name: /Street View/i })).toHaveCount(0);
    // Top map HUD mode buttons are hidden while House Popup is open
    await expect(hostPage.getByRole("button", { name: "Radar" })).toHaveCount(0);

    // 6. Verify Home Customizer modal has no Auto Street View / Open Street View buttons
    await hostPage.getByRole("button", { name: /Customize/i }).click();
    await expect(hostPage.getByText(/Auto-Build 3D House from a Photo/i)).toBeVisible();
    await expect(hostPage.getByRole("button", { name: /Auto Street View/i })).toHaveCount(0);
    await expect(hostPage.getByRole("link", { name: /Open Street View/i })).toHaveCount(0);
    await hostPage.getByRole("button", { name: "Close home customizer" }).click();

    // 7. Verify Circle Admin Settings (/settings) defaults, persistence, UI effects & reset
    await hostPage.goto("/settings");
    await expect(hostPage.getByRole("heading", { name: /Circle Admin Settings/i })).toBeVisible();
    const sideDaysInput = hostPage
      .locator("label", { hasText: "Side Quest Active Duration (days)" })
      .locator("..")
      .locator("input[type='number']");
    await expect(sideDaysInput).toHaveValue("7");

    await sideDaysInput.fill("14");
    const geoRadarToggle = hostPage
      .locator("label", { hasText: "US Geo-Radar Scavenger Hunt" })
      .locator("input[type='checkbox']");
    await geoRadarToggle.uncheck();

    const lateToggle = hostPage
      .locator("label", { hasText: "Allow Late Entries on Completed Quests" })
      .locator("input[type='checkbox']");
    await lateToggle.uncheck();

    await hostPage.getByRole("button", { name: "Save Settings" }).click();
    await expect(hostPage.getByText("Circle settings saved!")).toBeVisible();

    await hostPage.reload();
    await expect(sideDaysInput).toHaveValue("14");
    await expect(geoRadarToggle).not.toBeChecked();
    await expect(lateToggle).not.toBeChecked();

    // Reflects on /quests banner
    await hostPage.goto("/quests");
    await expect(hostPage.getByText(/Side Quests stay active for 14d/i)).toBeVisible();

    // Reflects on / map HUD (Radar hidden)
    await hostPage.goto("/");
    await expect(hostPage.getByRole("button", { name: "Radar" })).toHaveCount(0);
  } finally {
    await hostCtx.close().catch(() => {});
    await dadCtx.close().catch(() => {});
  }
});
