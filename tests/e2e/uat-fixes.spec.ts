import { test, expect, type Page } from "@playwright/test";

// Tiny valid 1x1 PNG for photo upload verification
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

async function signInViaMagicLink(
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
  await page.waitForURL(
    (url) => !url.pathname.startsWith("/login") && !url.pathname.startsWith("/auth/complete")
  );
}

test("UAT Fixes: Map Pins, Once-and-Done Bounty, No Fake Trivia, Avatar, Auto-Quests, Async Games & Vault Photos", async ({
  browser,
}) => {
  const stamp = Date.now();
  const hostEmail = `uat-host-${stamp}@miller.test`;
  const sisterEmail = `uat-sis-${stamp}@miller.test`;
  const circleName = `UAT Miller ${stamp}`;

  const hostCtx = await browser.newContext();
  const hostPage = await hostCtx.newPage();
  const sisCtx = await browser.newContext();
  const sisPage = await sisCtx.newPage();

  try {
    // 1. Sign in host and create circle WITH Home City "Columbus, OH"
    await signInViaMagicLink(hostPage, hostEmail);
    await expect(hostPage.getByText("Welcome — Create Your First Family Circle")).toBeVisible();
    await hostPage.locator("input[placeholder]").first().fill("Sam UAT");
    await hostPage.getByPlaceholder("e.g., The Miller Family").fill(circleName);
    await hostPage.getByPlaceholder("e.g., Columbus, OH").fill("Columbus, OH");
    await hostPage.getByRole("button", { name: "Create My Family Circle" }).click();

    // Verify World Map shows "1 Cities Lit Up", "1 Family Pin", and actual rendered marker pin!
    await expect(hostPage.getByText("1 Cities Lit Up")).toBeVisible();
    await expect(hostPage.getByText(/1 Family Pin\b/)).toBeVisible();
    await hostPage.waitForSelector(".maplibregl-canvas", { state: "visible" });
    await expect(hostPage.getByRole("button", { name: /Sam UAT in Columbus, OH/i })).toBeVisible();

    const meRes = await hostCtx.request.get("/api/auth/me");
    const meJson = await meRes.json();
    const circle = meJson.circles[0];
    expect(circle).toBeTruthy();
    expect(meJson.user.lat).not.toBeNull();
    expect(meJson.user.lng).not.toBeNull();

    // 2. Header Profile Circle Button -> Customize & Save Avatar (persists on reload)
    await hostPage.getByRole("button", { name: "Open profile and settings" }).click();
    await expect(hostPage.getByRole("button", { name: "Customize Avatar" })).toBeVisible();
    await hostPage.getByRole("button", { name: "Customize Avatar" }).click();
    await hostPage.getByRole("button", { name: "Randomize" }).click();
    await hostPage.getByRole("button", { name: "Save Avatar" }).click();
    await expect(hostPage.getByText("Avatar saved!")).toBeVisible();
    await hostPage.getByRole("button", { name: "Close profile and settings" }).click();
    await hostPage.reload();
    const afterAvatarMe = await (await hostCtx.request.get("/api/auth/me")).json();
    expect(afterAvatarMe.user.avatarConfig).toBeTruthy();

    // 3. Auto-Scheduled Quests & Once-and-Done First Job Bounty UX
    await hostPage.goto("/quests");
    await expect(hostPage.getByText(/Auto-Scheduled:/i)).toBeVisible();
    await expect(hostPage.getByText("The First Job Bounty")).toBeVisible();
    await hostPage.getByText("The First Job Bounty").click();
    await hostPage
      .getByPlaceholder(/Type a short note/i)
      .fill("Worked at the corner hardware store for $3.35/hr!");
    await hostPage.getByRole("button", { name: /Submit & Share/i }).click();

    // Modal MUST close automatically after Submit & Share!
    await expect(hostPage.getByRole("button", { name: /Submit & Share/i })).toBeHidden();
    await expect(hostPage.getByText("Done ✓").first()).toBeVisible();

    // Reopening shows green completion banner and hides the open submit form by default
    await hostPage.getByText("The First Job Bounty").click();
    await expect(hostPage.getByText("You've completed this quest!")).toBeVisible();
    await expect(hostPage.getByRole("button", { name: /Submit & Share/i })).toBeHidden();
    await hostPage.getByRole("button", { name: "Done", exact: true }).click();

    // 4. Family Trivia has ZERO fake names (no Cousin Alex / Aunt Linda / Grandpa Joe)
    await hostPage.getByRole("button", { name: "Family Trivia" }).click();
    await expect(hostPage.getByText("Family Trivia Edition")).toBeVisible();
    const triviaText = (await hostPage.textContent("body")) || "";
    expect(triviaText).not.toMatch(/Cousin Alex|Aunt Linda|Grandpa Joe/i);
    await hostPage.getByRole("button", { name: "Family Trivia" }).isVisible().catch(() => {});
    // Close trivia modal via its X button
    await hostPage.locator("div.fixed button").first().click();

    // 5. Games & Trivia Arcade — Solo Trivia Pack awards XP + Practice Bot Connect Four
    await hostPage.goto("/games");
    await expect(hostPage.getByRole("heading", { name: "Games & Trivia" })).toBeVisible();

    // Play a Practice Bot Connect Four game
    await hostPage.getByRole("button", { name: /Connect Four/i }).click();
    await hostPage.locator("select").first().selectOption("bot");
    await hostPage.getByRole("button", { name: "Start Game" }).click();
    await expect(hostPage.getByRole("button", { name: "Drop in column 4" })).toBeVisible();
    await hostPage.getByRole("button", { name: "Drop in column 4" }).click();
    await hostPage.waitForTimeout(600);
    await hostPage.getByRole("button", { name: "Close game" }).click();

    // Play a Trivia Arcade pack (Throwbacks, 5 Qs)
    await hostPage.getByRole("button", { name: "Trivia Arcade" }).click();
    await hostPage.getByRole("button", { name: /70s, 80s & 90s Throwbacks/i }).click();
    await expect(hostPage.getByText(/Q1:/)).toBeVisible();
    // Answer all 5 questions by clicking the first option button inside each question card
    for (let i = 1; i <= 5; i++) {
      const card = hostPage.locator(".fqh-card").filter({ hasText: `Q${i}:` });
      await card.getByRole("button").first().click();
    }
    await expect(hostPage.getByText(/You scored \d+ \/ 5!/i)).toBeVisible();

    // 6. Invite sister, host approves her, & verify 2-player async Tic-Tac-Toe turn handoff
    await signInViaMagicLink(sisPage, sisterEmail, circle.inviteToken, "Claire UAT");
    const sisMe = await (await sisCtx.request.get("/api/auth/me")).json();
    const approveSis = await hostCtx.request.patch(`/api/circles/${circle.id}/members`, {
      data: { userId: sisMe.user.id, action: "approve" },
    });
    expect(approveSis.ok()).toBeTruthy();
    await sisPage.reload();

    await hostPage.goto("/games");
    await hostPage.getByRole("button", { name: /Tic-Tac-Toe/i }).click();
    await hostPage.locator("select").first().selectOption("open");
    await hostPage.getByRole("button", { name: "Start Game" }).click();
    await hostPage.getByRole("button", { name: "Square 1" }).click();
    await hostPage.waitForTimeout(500);
    await hostPage.getByRole("button", { name: "Close game" }).click();

    // Sister sees Open Family Challenge and takes her turn!
    await sisPage.goto("/games");
    await expect(sisPage.getByText(/Open Family Challenges|Your Turn/i).first()).toBeVisible();
    await sisPage.getByRole("button", { name: /Tic-Tac-Toe/i }).last().click();
    await sisPage.getByRole("button", { name: "Square 5" }).click();
    await sisPage.waitForTimeout(500);
    await expect(sisPage.getByText(/Waiting for your family member/i)).toBeVisible();
    await sisPage.getByRole("button", { name: "Close game" }).click();

    // 7. Vault Quick Share Photo Upload & Lightbox
    await hostPage.goto("/vault");
    await expect(hostPage.getByRole("button", { name: /Add Photos/i })).toBeVisible();
    await hostPage.getByRole("button", { name: /Add Photos/i }).click();
    const fileInput = hostPage.locator('input[type="file"][accept="image/*"]');
    await fileInput.setInputFiles({
      name: "uat-test.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });
    await expect(hostPage.getByText("Photo attached!")).toBeVisible();
    await hostPage.getByPlaceholder(/Title \(optional\)/i).fill("UAT Photo Memory");
    await hostPage.getByRole("button", { name: "Post to The Vault" }).click();
    await expect(hostPage.getByText("UAT Photo Memory")).toBeVisible();
    await hostPage.getByRole("button", { name: /View photo 1 full screen/i }).first().click();
    await expect(hostPage.getByRole("dialog", { name: /Full screen family photo/i })).toBeVisible();
    await hostPage.getByRole("button", { name: "Close photo" }).click();
  } finally {
    await hostCtx.close().catch(() => {});
    await sisCtx.close().catch(() => {});
  }
});
