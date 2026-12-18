const { test, expect } = require("@playwright/test");

const email = process.env.ADMIN_UI_USER;
const password = process.env.ADMIN_UI_PASSWORD;

test.use({ channel: "chrome" });

test("email campaign navigation and layout stay inside the viewport", async ({ page, request }) => {
    test.skip(!email || !password, "Set ADMIN_UI_USER and ADMIN_UI_PASSWORD for the protected local route.");

    const loginResponse = await request.post("http://localhost:5000/premind/api/signin", {
        data: { email_address: email, password },
    });
    expect(loginResponse.ok()).toBe(true);
    const loginPayload = await loginResponse.json();
    expect(loginPayload.success).toBe(true);
    await page.addInitScript(({ user, Token, RefreshToken }) => {
        localStorage.setItem("user", `${user.first_name || ""} ${user.last_name || ""}`.trim());
        localStorage.setItem("token", Token);
        localStorage.setItem("refreshToken", RefreshToken);
        localStorage.setItem("role", user.role || "");
        localStorage.setItem("id", user._id || "");
    }, loginPayload.data);

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("http://localhost:3017/email");
    await expect(page.getByRole("heading", { name: "Email campaigns" })).toBeVisible({ timeout: 30_000 });

    const primaryNavigation = page.getByRole("navigation", { name: "Messaging sections" });
    await expect(primaryNavigation.getByRole("link", { name: "History" })).toHaveCount(0);
    await expect(primaryNavigation.getByRole("link", { name: "Email", exact: true })).toHaveAttribute("aria-current", "page");
    const campaignHistory = page.getByRole("tab", { name: "Campaign history" });
    await expect(campaignHistory).toHaveCount(1);
    await campaignHistory.click();
    await expect(page).toHaveURL(/\/email\?view=history$/);
    await expect(campaignHistory).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("Open saved drafts, reuse a previous campaign, or review delivery results.")).toBeVisible();

    for (const viewport of [
        { name: "desktop", width: 1440, height: 1000 },
        { name: "tablet", width: 768, height: 1024 },
        { name: "mobile", width: 375, height: 812 },
    ]) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
        await page.screenshot({ path: `test-results/email-history-${viewport.name}.png`, fullPage: false });
    }

    await page.getByRole("tab", { name: "Compose & Send" }).click();
    await expect(page).toHaveURL(/\/email$/);
    await expect(page.getByRole("tab", { name: "Compose & Send" })).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.screenshot({ path: "test-results/email-compose-mobile.png", fullPage: false });

    await page.setViewportSize({ width: 1440, height: 1000 });
    await primaryNavigation.getByRole("link", { name: "Notifications", exact: true }).click();
    await expect(page).toHaveURL(/\/notifications\?tab=history$/);
    const notificationHistory = page.getByRole("navigation", { name: "Notification views" }).getByRole("link", { name: "Sent notifications" });
    await expect(notificationHistory).toHaveCount(1);
    await expect(notificationHistory).toHaveAttribute("aria-current", "page");
});
