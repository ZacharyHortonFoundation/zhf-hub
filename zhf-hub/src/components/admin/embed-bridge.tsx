"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * While the staff console is shown inside the Drive's "Impact Hub" tab (does nothing otherwise):
 *  - tells the Drive which page is open (so its address bar, menu highlight and title follow along);
 *  - follows the Drive's menu ("zhf-hub:navigate") without reloading the frame.
 * Messages are exchanged only with the Drive's own web address(es) (DRIVE_ORIGIN).
 */
export function EmbedBridge({ origins }: { origins: string[] }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const query = search.toString();

  useEffect(() => {
    if (window.self === window.top || !origins.length) return;
    const path = pathname + (query ? `?${query}` : "");
    // the new page's title is set just after navigation
    const t = setTimeout(() => {
      for (const o of origins) window.parent.postMessage({ type: "zhf-hub:location", path, title: document.title }, o);
    }, 60);
    return () => clearTimeout(t);
  }, [pathname, query, origins]);

  useEffect(() => {
    if (window.self === window.top || !origins.length) return;
    const onMessage = (e: MessageEvent) => {
      if (!origins.includes(e.origin)) return;
      const d = e.data as { type?: string; path?: string } | null;
      if (d?.type === "zhf-hub:navigate" && typeof d.path === "string" && d.path.startsWith("/admin") && !d.path.startsWith("//")) {
        router.push(d.path);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [origins, router]);

  return null;
}

/** On the sign-in page inside the Drive: ask the Drive to sign this person in again. */
export function EmbedNeedsSignIn({ origins, next }: { origins: string[]; next: string }) {
  useEffect(() => {
    if (window.self === window.top) return;
    for (const o of origins) window.parent.postMessage({ type: "zhf-hub:need-auth", next }, o);
  }, [origins, next]);
  return null;
}
