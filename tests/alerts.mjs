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
    let first = true;
    window.notifications = [];
    ServiceWorkerRegistration.prototype.showNotification = async (
      title,
      options,
    ) => {
      window.notifications.push(options.tag);
    };
    Object.defineProperty(Notification, "requestPermission", {
      value: async () => "granted",
    });
    Object.defineProperty(PushManager.prototype, "getSubscription", {
      value: async () => (window.stalled ? new Promise(() => {}) : sub),
    });
    Object.defineProperty(PushManager.prototype, "subscribe", {
      value: async (options) => {
        if (first) {
          first = false;
          throw new DOMException("registration", "AbortError");
        }
        if (!(options.applicationServerKey instanceof Uint8Array))
          throw Error();
        return (sub = {
          endpoint: "https://fcm.googleapis.com/fcm/send/demo",
          options: {},
          keys: { p256dh: "A".repeat(87), auth: "B".repeat(22) },
          unsubscribe: async () => {
            sub = null;
          },
        });
      },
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
  await page.getByText("Wicket alerts · Off").click();
  await page.getByText(/Browser subscription failed/).waitFor();
  await page.getByRole("button", { name: "Use tab alerts" }).click();
  await page.getByText("Wicket alerts · Tab only").waitFor();
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("demo-wicket", { detail: { seq: 991, body: "test" } }),
    ),
  );
  await page.waitForFunction(() =>
    window.notifications.includes("demo-wicket-991"),
  );
  await page.getByText("Wicket alerts · Tab only").click();
  await page.route(
    "**/api/matches/demo/alerts",
    (route) => route.fulfill({ status: 400 }),
    { times: 1 },
  );
  await page.getByText("Wicket alerts · Off").click();
  await page.getByText(/Server rejected this browser/).waitFor();
  for (const [action, from, to] of [
    ["POST", "Off", "On"],
    ["DELETE", "On", "Off"],
  ]) {
    if (action === "DELETE") {
      await page.getByText("Test browser", { exact: true }).click();
      await page.getByText(/Browser accepted the local/).waitFor();
      await page.evaluate(() =>
        window.dispatchEvent(
          new CustomEvent("demo-wicket", {
            detail: { seq: 992, body: "test" },
          }),
        ),
      );
      await page.waitForFunction(
        () =>
          window.notifications.includes("krik-direct") &&
          window.notifications.includes("demo-wicket-992"),
      );

      await page.route("**/alerts/test", (route) =>
        route.fulfill({ status: 202 }),
      );
      await page.getByText("Test push").click();
      await page.getByText(/Push service accepted/).waitFor();
      await page.evaluate(() =>
        navigator.serviceWorker.dispatchEvent(
          new MessageEvent("message", {
            data: { type: "wicket-test-received" },
          }),
        ),
      );
      await page.getByText(/Browser received the test/).waitFor();
    }
    const pending = page.waitForResponse(
      (r) => r.url().endsWith("/alerts") && r.request().method() === action,
    );
    await page.getByText("Wicket alerts · " + from).click();
    assert.equal((await pending).status(), 204);
    await page.getByText("Wicket alerts · " + to).waitFor();
  }
  await page.addInitScript(() => {
    window.stalled = true;
  });
  await page.reload();
  await page
    .getByText(/Browser subscription lookup timed out/)
    .waitFor({ timeout: 12000 });
  await page.getByText("Test browser", { exact: true }).click();
  await page.getByText(/Browser accepted the local/).waitFor();
  await page.getByRole("button", { name: "Use tab alerts" }).click();
  await page.getByText("Wicket alerts · Tab only").click();
  console.log("Stalled subscription recovery passed");
  console.log("Simulated browser push opt-in and removal passed");
} finally {
  await browser.close();
}
