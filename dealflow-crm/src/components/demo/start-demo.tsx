"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";

/** Creates a private sample account and signs into it. */
export function StartDemoButton({ className, label = "Try the demo" }: { className?: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const start = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/demo/start", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { email?: string; password?: string; error?: string };
      if (!res.ok || !data.email || !data.password) throw new Error(data.error ?? "Couldn't start the demo.");
      const r = await signIn("credentials", { email: data.email, password: data.password, redirect: false });
      if (!r || r.error) throw new Error("Couldn't sign in to the demo.");
      window.location.assign("/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start the demo.");
      setBusy(false);
    }
  };

  return (
    <div className={className}>
      <Button variant="primary" size="lg" className="w-full" onClick={start} disabled={busy}>
        {busy ? "Setting up your demo…" : label}
      </Button>
      {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
    </div>
  );
}
