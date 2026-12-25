import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const root = process.env.BASE_URL || "http://127.0.0.1:3000";
try {
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(6500);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e));
    await page.goto(root + "/#matches");
    await page.getByText(/Real match scores are unavailable/).waitFor();
    assert.equal(
      await page.getByRole("link", { name: /Open BCCI/ }).count(),
      3,
    );
    assert.equal(await page.locator(".score").count(), 0);
    await page.route("**/api/fixtures", (route) =>
      route.fulfill({
        json: {
          state: "ready",
          fetchedAt: Date.now(),
          matches: [
            {
              id: "2",
              teams: ["India", "Sri Lanka"],
              phase: "In play",
              time: Date.UTC(2026, 11, 22, 13, 30),
              score: [],
              scoreText: [{ team: "India", text: "74/1 (8.2)" }],
            },
            {
              id: "1",
              phase: "In play",
              teams: ["Test One", "Test Two"],
              time: Date.now(),
              format: "T20",
              venue: "Ground",
              score: [{ inning: "Test One", r: 177, w: 2, o: 18.3 }],
              status: "Batting",
            },
          ],
        },
      }),
    );
    await page.reload();
    await page.getByText("177/2 (18.3 ov)").waitFor();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.getByLabel("Search teams").fill("india");
    await page.getByText("74/1 (8.2)").waitFor();
    assert.equal(await page.locator(".games article").count(), 1);
    await page.route("**/api/fixtures/2/scorecard", (route) =>
      route.fulfill({
        json: {
          state: "ready",
          card: {
            scorecard: [
              {
                inning: "Sri Lanka Inning 1",
                batting: [{ batsman: "Test batter", r: 10 }],
                bowling: [{ bowler: "Test bowler", w: 1 }],
              },
              {
                inning: "India Inning 1",
                batting: [{ batsman: "Second batter", r: 0 }],
              },
            ],
          },
        },
      }),
    );
    await page.getByText("View scorecard").click();
    await page.getByText("Second batter").waitFor();
    await page.getByRole("button", { name: "Sri Lanka Inning 1" }).click();
    await page.getByText("Test bowler").waitFor();
    await page.getByText("Open BCCI match centre").waitFor();
    await page.keyboard.press("Escape");
    await page.route("**/api/fixtures/2/scorecard", (route) =>
      route.fulfill({ json: { state: "unavailable" } }),
    );
    await page.getByText("View scorecard").click();
    await page.getByText(/Player details unavailable/).waitFor();
    await page.getByRole("dialog").getByText("74/1 (8.2)").waitFor();
    await page.getByRole("button", { name: "Close scorecard" }).click();
    await page.getByRole("button", { name: "Finished" }).click();
    await page.getByText(/No matching fixtures/).waitFor();
    await page.getByText("Live demo", { exact: true }).click();
    await page.locator(".score").waitFor();
    assert.deepEqual(errors, []);
    console.log(width, "fixtures, filters and demo passed");
    await page.close();
  }
} finally {
  await browser.close();
}
