import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(9000);
  await page.addInitScript(() => {
    let sub = null;
    Object.defineProperty(Notification, "requestPermission", {
      value: async () => "granted",
    });
    Object.defineProperty(PushManager.prototype, "getSubscription", {
      value: async () => sub,
    });
    Object.defineProperty(PushManager.prototype, "subscribe", {
      value: async () =>
        (sub = {
          endpoint: "https://fcm.googleapis.com/fcm/send/demo",
          options: {},
          keys: { p256dh: "A".repeat(87), auth: "B".repeat(22) },
          unsubscribe: async () => {
            sub = null;
          },
        }),
    });
  });
  await page.goto("http://127.0.0.1:3000/#demo");
  await page.getByText("Wicket alerts · Sign in").click();
  await page.route(
    "**/api/matches/demo/alerts",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await page.getByText("Create account").click();
  await page.getByLabel("Name").fill("QA");
  await page.getByLabel("Email").fill(crypto.randomUUID() + "@example.com");
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await page.getByText("Continue").click();
  await page.getByText(/Could not load alerts/).waitFor();
  await page.getByText("Wicket alerts · Retry").click();
  for (const [action, from, to] of [
    ["POST", "Off", "On"],
    ["DELETE", "On", "Off"],
  ]) {
    const pending = page.waitForResponse(
      (r) => r.url().endsWith("/alerts") && r.request().method() === action,
    );
    await page.getByText("Wicket alerts · " + from).click();
    assert.equal((await pending).status(), 204);
    await page.getByText("Wicket alerts · " + to).waitFor();
  }
  console.log("Simulated browser push opt-in and removal passed");
} finally {
  await browser.close();
}
