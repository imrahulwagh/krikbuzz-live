import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
const url = "/api/matches/demo/alerts";
export function Alerts() {
  const [key, setKey] = useState("");
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const headers = {
    Authorization: "Bearer " + sessionStorage.getItem("token"),
    "Content-Type": "application/json",
  };
  useEffect(() => {
    if (!(
      "PushManager" in window &&
      "Notification" in window &&
      "serviceWorker" in navigator
    ))
      return;
    fetch(url, { headers })
      .then((r) => r.json())
      .then(async (d) => {
        if (!d.publicKey) return;
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        setOn(!!sub && sub.endpoint === d.endpoint);
        setKey(d.publicKey);
      })
      .catch(() => {});
  }, []);
  if (!key) return null;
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
    <div className="prompts">
      <button disabled={busy} aria-pressed={on} onClick={toggle}>
        <Bell size={16} />
        Wicket alerts · {on ? "On" : "Off"}
      </button>
      <p role="status">
        {note || "Demo only · One device per account · 30 days"}
      </p>
    </div>
  );
}
