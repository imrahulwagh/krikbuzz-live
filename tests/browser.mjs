import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.on("pageerror", (e) => {
      throw e;
    });
    await page.addInitScript(() => {
      window.SpeechRecognition = class {
        start() {
          this.onresult({ results: [[{ transcript: "How many sixes?" }]] });
          this.onend();
        }
        abort() {}
      };
    });
    await page.goto(process.env.BASE_URL || "http://127.0.0.1:3000");
    await page.locator(".score").waitFor({ timeout: 8000 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.locator(".bars b").first().waitFor({ timeout: 5000 });
    await page.getByLabel("Use light theme").click();
    if (width < 851) {
      const card = page.locator(".dock").getByText("Card", { exact: true });
      await card.focus();
      await page.keyboard.press("Enter");
      assert(
        await page
          .locator(".card")
          .evaluate((el) => document.activeElement === el),
      );
    }
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.getByLabel("Use dark theme").click();
    await page.getByText("Sign in", { exact: true }).first().click();
    await page.getByText("Create account").click();
    await page.getByLabel("Name").fill("Demo");
    await page.getByLabel("Email").fill(crypto.randomUUID() + "@example.com");
    await page.getByLabel("Password").fill(crypto.randomUUID());
    await page.getByText("Continue").click();
    await page.getByText("Sign out").waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: "6-10" }).click();
    await page.getByText(/Prediction saved/).waitFor({ timeout: 4000 });
    await page.reload();
    await page.getByText("Sign out").waitFor({ timeout: 5000 });
    const message = "What a finish " + width;
    await page.getByLabel("Chat message", { exact: true }).fill(message);
    await page.getByRole("button", { name: "Send message" }).click();
    await page.getByText(message, { exact: true }).waitFor({ timeout: 5000 });
    await page.reload();
    await page.getByText(message, { exact: true }).waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: "Who is the top scorer?" }).click();
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await page.getByText(/Delivery #/).waitFor({ timeout: 8000 });
    await page.getByText("Voice question").click();
    assert.equal(
      await page.getByLabel("Match question").inputValue(),
      "How many sixes?",
    );
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.context().setOffline(true);
    await page.reload();
    await page.getByText(/Saved demo score/).waitFor({ timeout: 5000 });
    await page.locator(".score").waitFor({ timeout: 5000 });
    await page.context().setOffline(false);
    await page.getByText("● Live", { exact: true }).waitFor({ timeout: 12000 });
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
