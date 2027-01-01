"use client";

import { Download, Share } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Registers the service worker and hands it the files this page needs offline. */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    const register = async () => {
      await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
      const { active } = await navigator.serviceWorker.ready;
      const urls = performance
        .getEntriesByType("resource")
        .map((entry) => entry.name)
        .filter((name) => name.startsWith(`${location.origin}/_next/static/`));
      active?.postMessage({ type: "KEEP_OFFLINE", urls: [...new Set(urls)] });
    };
    const start = () => void register().catch((error) => console.warn("Offline mode is off", error));
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, []);
  return null;
}

/** Install button where the browser offers one, written steps on iOS. */
export function InstallPrompt() {
  const [event, setEvent] = useState<InstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => setEvent(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    const frame = requestAnimationFrame(() => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      // iPadOS reports itself as a Mac, so check for touch as well.
      const ios =
        /iPhone|iPad/.test(navigator.userAgent) ||
        (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
      setIsIos(ios && !standalone);
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!event && !isIos) return null;
  return (
    <div className="relative">
      <Button
        variant="outline" className="h-11" aria-expanded={event ? undefined : showSteps}
        onClick={async () => {
          if (!event) return setShowSteps(!showSteps);
          await event.prompt();
          await event.userChoice;
          setEvent(null);
        }}
      >
        <Download aria-hidden="true" /> Install
      </Button>
      {!event && showSteps && (
        <p className="absolute right-0 z-20 mt-2 w-64 rounded-lg border bg-card p-3 text-sm shadow-lg">
          Tap <Share className="inline size-4" aria-label="Share" /> in the browser bar, then Add to Home
          Screen.
        </p>
      )}
    </div>
  );
}
