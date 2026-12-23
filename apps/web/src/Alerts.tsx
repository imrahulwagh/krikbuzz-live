import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
const url = "/api/matches/demo/alerts";
async function bounded<T>(task: Promise<T>, ms = 6000): Promise<T> {
  let timer: number | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(
          () => reject(new DOMException("Timed out", "TimeoutError")),
          ms,
        );
      }),
    ]);
  } finally {
    window.clearTimeout(timer);
  }
}
async function localNotice(title: string, body: string, tag: string) {
  const options = { body, tag, renotify: true };
  try {
    const worker = await bounded(navigator.serviceWorker.ready, 1800);
    await bounded(worker.showNotification(title, options));
  } catch {
    // Desktop browsers can display a page notification without an active worker.
    new Notification(title, options);
  }
}
export function Alerts({
  signedIn,
  login,
}: {
  signedIn: boolean;
  login: () => void;
}) {
  const [attempt, retry] = useState(0);
  const [state, setState] = useState(signedIn ? "Checking" : "Sign in");

  const [key, setKey] = useState("");
  const [on, setOn] = useState(false);
  const [tabOnly, setTabOnly] = useState(false);
  const [diagnostic, report] = useState("");
  const [offer, setOffer] = useState(false);
  useEffect(() => {
    if (!on && !tabOnly) return;
    function ack(e: MessageEvent) {
      if (e.data?.type === "wicket-test-failed")
        report(
          "Push reached the browser but notification display failed. Check site permissions.",
        );
      if (e.data?.type === "wicket-test-received")
        report(
          "Browser received the test. If no banner appeared, check Windows notification settings and Do not disturb.",
        );
    }
    navigator.serviceWorker.addEventListener("message", ack);
    function notify(e: Event) {
      const { seq, body } = (e as CustomEvent).detail;
      setNote("Wicket · " + body);

      localNotice("Wicket · Krikbuzz demo", body, "demo-wicket-" + seq).catch(
        () =>
          setNote(
            "Browser notification failed. Check notification permissions.",
          ),
      );
    }
    window.addEventListener("demo-wicket", notify);
    return () => {
      window.removeEventListener("demo-wicket", notify);
      navigator.serviceWorker.removeEventListener("message", ack);
    };
  }, [on, tabOnly]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const headers = {
    Authorization: "Bearer " + sessionStorage.getItem("token"),
    "Content-Type": "application/json",
  };
  useEffect(() => {
    if (!signedIn || tabOnly) return;
    if (
      !window.isSecureContext ||
      !(
        "PushManager" in window &&
        "Notification" in window &&
        "serviceWorker" in navigator
      )
    ) {
      setState("Unavailable");
      setNote("Use a supported browser on localhost or HTTPS.");
      return;
    }
    const controller = new AbortController();
    let stage = "Alert server";
    async function load() {
      setOffer(false);
      setState("Checking");
      setNote("");
      try {
        const r = await fetch(url, {
          headers,
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(10000),
          ]),
        });
        if (controller.signal.aborted) return;
        if (r.status === 401) {
          setState("Sign in");
          setNote("Session expired. Sign in again.");
          return;
        }
        if (!r.ok) throw Error();
        const d = await r.json();
        if (controller.signal.aborted) return;
        if (!d.publicKey) {
          setState("Retry");
          setNote(
            "Push keys unavailable. Run npm run push:setup and restart the server.",
          );
          return;
        }
        stage = "Service worker activation";
        const reg = await bounded(navigator.serviceWorker.ready);
        if (controller.signal.aborted) return;
        stage = "Browser subscription lookup";
        const sub = await bounded(reg.pushManager.getSubscription());

        if (controller.signal.aborted) return;
        setOn(!!sub && sub.endpoint === d.endpoint);
        setKey(d.publicKey);
        setState("Ready");
        if (Notification.permission === "denied")
          setNote(
            "Notifications are blocked. Allow them in site settings and refresh.",
          );
      } catch (err) {
        if (!controller.signal.aborted) {
          setState("Retry");
          setOffer(true);
          setNote(
            stage === "Alert server"
              ? "Could not load alerts. Check the server, PostgreSQL and Redis."
              : stage +
                  (err instanceof DOMException && err.name === "TimeoutError"
                    ? " timed out."
                    : " failed.") +
                  " Try Test browser or use tab alerts.",
          );
        }
      }
    }
    void load();
    return () => {
      controller.abort();
    };
  }, [attempt, signedIn, tabOnly]);
  useEffect(() => {
    if (!on) return;
    if (!diagnostic.startsWith("Push service accepted")) return;
    const id = setTimeout(
      () =>
        report(
          "No push confirmation after 30 seconds. Try Test browser. Live tab alerts remain enabled.",
        ),
      30000,
    );
    return () => clearTimeout(id);
  }, [diagnostic, on]);
  async function testBrowser() {
    try {
      if (
        Notification.permission !== "granted" &&
        (await Notification.requestPermission()) !== "granted"
      ) {
        report("Allow notifications in site settings first.");
        return;
      }
      await localNotice(
        "Krikbuzz browser test",
        "Direct notification from this tab.",
        "krik-direct",
      );
      report(
        "Browser accepted the local notification. If no banner appeared, press Win + N and check Chrome notifications and Do not disturb.",
      );
    } catch {
      report(
        "Direct notification failed. Check browser permissions for localhost.",
      );
    }
  }
  async function testAlert() {
    setBusy(true);
    try {
      const reg = await bounded(navigator.serviceWorker.ready);
      const sub = await bounded(reg.pushManager.getSubscription());
      if (!sub) {
        setOn(false);
        report("Subscription missing. Turn alerts on again.");
        return;
      }
      report("Sending test…");
      const r = await fetch(url + "/test", {
        method: "POST",
        headers,
        body: JSON.stringify({ endpoint: sub.endpoint }),
        signal: AbortSignal.timeout(10000),
      });
      if (r.ok)
        report((old) =>
          old === "Sending test…"
            ? "Push service accepted the test. Waiting for browser confirmation."
            : old,
        );
      else if (r.status === 429)
        report("Wait 15 seconds before testing again.");
      else if (r.status === 502) {
        const { status } = await r.json();
        report(
          status
            ? "Push provider returned " +
                status +
                ". Switch alerts off and back on."
            : "Push request failed. Check server connectivity and signing keys.",
        );
      } else
        report(
          "Subscription check failed (" +
            r.status +
            "). Switch alerts off and back on.",
        );
    } catch {
      report("Could not reach the alert service.");
    } finally {
      setBusy(false);
    }
  }
  async function toggle() {
    report("");
    if (tabOnly) {
      setTabOnly(false);
      setNote("");
      return;
    }
    setBusy(true);
    setNote("");
    setOffer(false);
    let stage = "Permission";
    try {
      if (
        !on &&
        Notification.permission !== "granted" &&
        (await Notification.requestPermission()) !== "granted"
      ) {
        setNote(
          "Allow notifications for localhost in site settings and refresh.",
        );
        return;
      }
      stage = "Browser subscription";
      const manager = (await bounded(navigator.serviceWorker.ready))
        .pushManager;
      let sub = await bounded(manager.getSubscription());
      if (!on) {
        const bytes = Uint8Array.from(
          atob(key.replaceAll("-", "+").replaceAll("_", "/")),
          (c) => c.charCodeAt(0),
        );
        const previous = sub?.options.applicationServerKey;
        if (
          sub &&
          previous &&
          (previous.byteLength !== bytes.length ||
            new Uint8Array(previous).some((v, i) => v !== bytes[i]))
        ) {
          await sub.unsubscribe();
          sub = null;
        }
        sub ??= await manager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: bytes,
        });
      }
      stage = "Server registration";
      const response = await fetch(url, {
        method: on ? "DELETE" : "POST",
        headers,
        body: on ? undefined : JSON.stringify(sub),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        if (response.status === 401) {
          setKey("");
          setState("Sign in");
          setNote("Session expired. Sign in again.");
          return;
        }
        setNote(
          response.status === 400
            ? "Server rejected this browser subscription (400). Try a standard Chrome or Edge window."
            : "Alert server returned " +
                response.status +
                ". Check Redis and retry.",
        );
        setOffer(!on && response.status === 400);
        return;
      }
      if (on) {
        setOn(false);
        stage = "Browser removal";
        await sub?.unsubscribe();
      } else setOn(true);
    } catch (error) {
      const code =
        error instanceof DOMException ? error.name : "Connection error";
      setNote(
        stage +
          " failed (" +
          code +
          "). " +
          (stage === "Browser subscription"
            ? "Try a regular Chrome or Edge window, or use tab alerts."
            : "Check your connection and retry."),
      );
      setOffer(!on && stage === "Browser subscription");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="wicket-settings">
      <button
        disabled={busy || state === "Checking" || state === "Unavailable"}
        aria-pressed={key ? on || tabOnly : undefined}
        onClick={
          tabOnly
            ? toggle
            : state === "Sign in"
              ? login
              : state === "Retry"
                ? () => retry((n) => n + 1)
                : toggle
        }
      >
        <Bell size={16} />
        Wicket alerts ·{" "}
        {tabOnly ? "Tab only" : key ? (on ? "On" : "Off") : state}
      </button>
      {on && (
        <button disabled={busy} onClick={testAlert}>
          Test push
        </button>
      )}
      {signedIn && "Notification" in window && (
        <button disabled={busy} onClick={testBrowser}>
          Test browser
        </button>
      )}
      {diagnostic && <p role="status">{diagnostic}</p>}
      {offer && (
        <button
          onClick={async () => {
            try {
              if (
                Notification.permission !== "granted" &&
                (await Notification.requestPermission()) !== "granted"
              ) {
                setNote("Allow notifications in site settings first.");
                return;
              }
              await localNotice(
                "Krikbuzz demo",
                "Wicket alerts enabled while this demo tab stays open.",
                "krik-test",
              );
              setOffer(false);
              setTabOnly(true);
              setNote(
                "Keep this demo tab open. Reloading turns tab alerts off.",
              );
            } catch {
              setNote(
                "Browser blocked the test notification. Check site permissions.",
              );
            }
          }}
        >
          Use tab alerts
        </button>
      )}
      <p role="status">
        {note ||
          (signedIn
            ? "Demo only · One device per account · 30 days"
            : "Sign in to get notified when a wicket falls.")}
      </p>
    </div>
  );
}
