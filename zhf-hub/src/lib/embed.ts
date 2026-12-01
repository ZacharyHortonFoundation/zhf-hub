/**
 * Showing ZHF Hub inside the Drive dashboard (drive.zacharyhortonfoundation.org → "Impact Hub").
 *
 * - DRIVE_ORIGIN: the Drive's web address(es), comma-separated. Only these may show ZHF Hub in a frame
 *   (Content-Security-Policy frame-ancestors) and talk to it with postMessage.
 * - DRIVE_SSO_SECRET: shared with the Drive (IMPACT_HUB_SSO_SECRET there); signs the one-minute
 *   sign-in tokens the Drive sends to /api/sso/drive.
 * - Inside a frame, the staff console hides its own menu (the Drive's menu is used instead). Each page
 *   decides that for itself in the browser, so a console open on its own in another tab is unaffected.
 */
export function driveOrigins(): string[] {
  return (process.env.DRIVE_ORIGIN ?? "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter((s) => /^https?:\/\/[^/]+$/.test(s));
}

/** Runs before anything is drawn: inside a frame, hide our own menu and its space. */
export const EMBED_HIDE_MENU_SCRIPT =
  'if(window.self!==window.top){var s=document.createElement("style");' +
  's.textContent="[data-admin-sidebar]{display:none!important}[data-admin-main]{padding-left:0!important}";' +
  "document.head.appendChild(s)}";
