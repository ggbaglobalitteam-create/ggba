"use client";

import { useEffect, useState } from "react";
import { Button } from "./Button";

type Preferences = { available: boolean; utility: boolean; marketing: boolean };

export default function WhatsAppPreferences({ refresh }: { refresh: string | number }) {
  const [preferences, setPreferences] = useState<Preferences>();
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setStatus("");
    fetch("/api/user/whatsapp-consent", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load WhatsApp preferences.");
        setPreferences(await response.json());
      })
      .catch((error: Error) => { if (error.name !== "AbortError") setStatus(error.message); });
    return () => controller.abort();
  }, [refresh]);

  async function save() {
    setSaving(true);
    setStatus("");
    try {
      const response = await fetch("/api/user/whatsapp-consent", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(preferences),
      });
      if (!response.ok) throw new Error("Could not save WhatsApp preferences.");
      setStatus("WhatsApp preferences updated.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not save preferences.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border bg-white p-6">
      <h2 className="font-semibold">WhatsApp preferences</h2>
      {preferences?.available ? <>
        <label className="block"><input type="checkbox" checked={preferences.utility}
          onChange={(event) => setPreferences({ ...preferences, utility: event.target.checked })} /> KYC, application updates, and reminders</label>
        <label className="block"><input type="checkbox" checked={preferences.marketing}
          onChange={(event) => setPreferences({ ...preferences, marketing: event.target.checked })} /> Offers and announcements</label>
        <Button type="button" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save WhatsApp preferences"}</Button>
        <p className="text-sm">You can also reply STOP to opt out.</p>
      </> : <p className="text-sm">{preferences ? "Save your phone number with the country code to opt in." : "Loading preferences…"}</p>}
      {status && <p role="status">{status}</p>}
    </section>
  );
}
