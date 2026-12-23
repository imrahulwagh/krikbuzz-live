import { readFileSync, appendFileSync } from "node:fs";
import * as push from "web-push";
const env = readFileSync(".env", "utf8");
if (/^VAPID_(PUBLIC|PRIVATE)_KEY=.+/m.test(env)) {
  console.log("Existing VAPID configuration preserved.");
} else {
  const keys = push.generateVAPIDKeys();
  appendFileSync(
    ".env",
    "\nVAPID_PUBLIC_KEY=" +
      keys.publicKey +
      "\nVAPID_PRIVATE_KEY=" +
      keys.privateKey +
      "\n",
  );
  console.log("Local signing keys saved in .env. Restart the server.");
}
