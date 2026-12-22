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
    await page.getByText(/Scores are off/).waitFor();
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
              time: Date.now(),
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
