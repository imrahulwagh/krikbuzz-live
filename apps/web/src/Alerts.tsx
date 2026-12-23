import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
const url = "/api/matches/demo/alerts";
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
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const headers = {
    Authorization: "Bearer " + sessionStorage.getItem("token"),
    "Content-Type": "application/json",
  };
  useEffect(() => {
    if (!signedIn) return;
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
    const timer = setTimeout(() => {
      controller.abort();
      setState("Retry");
      setNote(
        "Alert setup timed out. Refresh the page and check your connection.",
      );
    }, 10000);
    async function load() {
      setState("Checking");
      setNote("");
      try {
        const r = await fetch(url, { headers, signal: controller.signal });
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
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (controller.signal.aborted) return;
        setOn(!!sub && sub.endpoint === d.endpoint);
        setKey(d.publicKey);
        setState("Ready");
        if (Notification.permission === "denied")
          setNote(
            "Notifications are blocked. Allow them in site settings and refresh.",
          );
      } catch {
        if (!controller.signal.aborted) {
          setState("Retry");
          setNote(
            "Could not load alerts. Check the server, PostgreSQL and Redis.",
          );
        }
      } finally {
        clearTimeout(timer);
      }
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [attempt, signedIn]);
  async function toggle() {
    setBusy(true);
    setNote("");
    try {
      if (!on && (await Notification.requestPermission()) !== "granted") {
        setNote("Allow notifications in your browser to enable alerts.");
        return;
      }
      const manager = (await navigator.serviceWorker.ready).pushManager;
      let sub = await manager.getSubscription();
      if (on) {
        if (!(await fetch(url, { method: "DELETE", headers })).ok)
          throw Error();
        setOn(false);
        await sub?.unsubscribe();
      } else {
        if (sub && sub.options.applicationServerKey) {
          const old = btoa(
            String.fromCharCode(
              ...new Uint8Array(sub.options.applicationServerKey),
            ),
          )
            .replaceAll("+", "-")
            .replaceAll("/", "_")
            .replace(/=+$/, "");
          if (old !== key) {
            await sub.unsubscribe();
            sub = null;
          }
        }
        sub ??= await manager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        });
        if (
          !(
            await fetch(url, {
              method: "POST",
              headers,
              body: JSON.stringify(sub),
            })
          ).ok
        )
          throw Error();
        setOn(true);
      }
    } catch {
      setNote(
        "Could not update alerts. Check browser permissions and connectivity.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="wicket-settings">
      <button
        disabled={busy || state === "Checking" || state === "Unavailable"}
        aria-pressed={key ? on : undefined}
        onClick={
          state === "Sign in"
            ? login
            : state === "Retry"
              ? () => retry((n) => n + 1)
              : toggle
        }
      >
        <Bell size={16} />
        Wicket alerts · {key ? (on ? "On" : "Off") : state}
      </button>
      <p role="status">
        {note ||
          (signedIn
            ? "Demo only · One device per account · 30 days"
            : "Sign in to get notified when a wicket falls.")}
      </p>
    </div>
  );
}
