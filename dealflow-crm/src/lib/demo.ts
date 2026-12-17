/**
 * Demo sandbox rules. Pure (no Prisma) so the proxy can import it.
 *
 * Every visitor who clicks "Try the demo" gets their own throwaway account (role DEMO) with sample data.
 * Demo accounts can use their own workspace, but they can't see real members, send anything,
 * call paid AI, or open most of the proprietary content. Accounts are deleted after DEMO_TTL_HOURS.
 */
export const DEMO_ROLE = "DEMO";
/** Seeded members of the sample club. They can't sign in. */
export const DEMO_NPC_ROLE = "DEMO_NPC";
export const DEMO_TTL_HOURS = 48;
export const DEMO_EMAIL_DOMAIN = "demo.prospect.invalid";
export const DEMO_CLUB_NAME = "Demo Capital Club";

export function demoEnabled(): boolean {
  return ["1", "true", "yes"].includes((process.env.DEMO_ENABLED ?? "").toLowerCase());
}

/** Lab cases a demo account can open. Everything else stays in the full version. */
export const DEMO_LAB_CASES = new Set(["summit-lender", "summit-sponsor", "patchbay-seed"]);

export const DEMO_AI_MESSAGE = "AI drafting is turned off in the demo. In a club account, this writes it for you in a few seconds.";
export const DEMO_BLOCKED_MESSAGE = "That's turned off in the demo.";

/** Pages a demo account can open (prefix match). Anything else shows the "full version" page. */
const PAGE_ALLOW = [
  "/dashboard",
  "/learn",
  "/practice",
  "/questions",
  "/lab",
  "/recruiting",
  "/pipeline",
  "/offers",
  "/contacts",
  "/tasks",
  "/debriefs",
  "/emails",
  "/firms",
  "/deals",
  "/research",
  "/calendar",
  "/roadmap",
  "/club",
  "/stories",
  "/mock-interview",
  "/resume",
  "/pitch-builder",
  "/resources",
  "/cases",
  "/prep",
  "/profile",
  "/pricing",
  "/demo",
];
/** Inside allowed sections, these show real people and stay locked. */
const PAGE_DENY = ["/club/pe-broad", "/club/members"];

/** Paid AI endpoints. */
const AI_ROUTES = [
  /^\/api\/email-templates\/customize/,
  /^\/api\/resume\/review/,
  /^\/api\/mock-interview\/(session-summary|ai-feedback)/,
  /^\/api\/emails\/generate/,
  /^\/api\/deals\/[^/]+\/(stock-pitch|practice|pitch)/,
  /^\/api\/cases\/[^/]+\/bullets/,
  /^\/api\/fit\/answers\/(improve|feedback)/,
  /^\/api\/stories\/[^/]+\/polish/,
  /^\/api\/debriefs\/analyze/,
  /^\/api\/offers\/analyze/,
  /^\/api\/contacts\/[^/]+\/(draft-followup|pre-call-brief|draft-email|intro-request)/,
  /^\/api\/learn\/tutor/,
  /^\/api\/stock-pitches\/[^/]+\/outline/,
];

/** APIs closed to demo accounts for every method: other people, sending, billing, admin. */
const API_DENY = [
  "/api/admin",
  "/api/messages",
  "/api/study-groups",
  "/api/group-duels",
  "/api/challenges",
  "/api/school-alumni",
  "/api/schools",
  "/api/comp-data",
  "/api/integrations",
  "/api/stripe",
  "/api/vault",
  "/api/timelines",
  "/api/referral",
  "/api/signup",
  "/api/content-reports",
  "/api/bulk",
  "/api/imports",
  "/api/user/edu-email",
  "/api/user/verify-edu",
  "/api/notifications/phone",
  "/api/notifications/twilio",
  "/api/club/join-request",
  "/api/club/members",
  "/api/club/sharing",
  "/api/club/publish",
  "/api/lab/rooms/join",
  // Shared with everyone: community question bank, the global deal database, mentor inbox, sharing.
  "/api/questions/submit",
  "/api/learn/mentor-questions",
  "/api/mock-interview/questions",
];

/** Write endpoints (POST/PUT/PATCH/DELETE) a demo account may call: only their own workspace. */
const API_WRITE_ALLOW = [
  "/api/auth",
  "/api/demo",
  "/api/contacts",
  "/api/interactions",
  "/api/opportunities",
  "/api/tasks",
  "/api/firms",
  "/api/debriefs",
  "/api/offers",
  "/api/stories",
  "/api/fit",
  "/api/learn",
  "/api/mcq",
  "/api/questions",
  "/api/lab",
  "/api/mock-interview",
  "/api/deals",
  "/api/cases",
  "/api/stock-pitches",
  "/api/resume",
  "/api/notifications/read",
  "/api/user/ui-prefs",
  "/api/user/ping",
];

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export type DemoDecision = { ok: true } | { ok: false; kind: "ai" | "api" | "page"; feature?: string };

/** Decides whether a demo account may make this request. */
export function demoDecision(pathname: string, method: string): DemoDecision {
  if (pathname.startsWith("/api/")) {
    if (AI_ROUTES.some((r) => r.test(pathname))) return { ok: false, kind: "ai" };
    const deck = pathname.match(/^\/api\/lab\/cip\/([^/]+)/);
    if (deck && !DEMO_LAB_CASES.has(deck[1])) return { ok: false, kind: "api" };
    if (API_DENY.some((p) => under(pathname, p))) return { ok: false, kind: "api" };
    const write = !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
    if (write && !API_WRITE_ALLOW.some((p) => under(pathname, p))) return { ok: false, kind: "api" };
    if (write && /^\/api\/deals(\/[^/]+)?$/.test(pathname)) return { ok: false, kind: "api" };
    if (write && /^\/api\/stock-pitches\/[^/]+\/share/.test(pathname)) return { ok: false, kind: "api" };
    return { ok: true };
  }
  if (pathname === "/" || pathname === "/login") return { ok: true };
  if (PAGE_DENY.some((p) => under(pathname, p)) || !PAGE_ALLOW.some((p) => under(pathname, p))) {
    return { ok: false, kind: "page", feature: pathname.split("/").filter(Boolean).slice(0, 2).join("/") };
  }
  const lab = pathname.match(/^\/lab\/([^/]+)/);
  if (lab && !["a", "drills", "room", "join"].includes(lab[1]) && !DEMO_LAB_CASES.has(lab[1])) return { ok: false, kind: "page", feature: "lab-case" };
  return { ok: true };
}

/** What each locked area does, for the "in the full version" page. */
export const LOCKED_FEATURES: Record<string, { title: string; body: string }> = {
  "club/pe-broad": { title: "Club activity and standings", body: "Your members' activity feed, points standings and member profiles. Officers see who's prepping, who's going quiet, and who's ready for a referral." },
  "club/members": { title: "Member directory", body: "Every member's tracks, class year, target firms and progress in one directory, with filters for officers." },
  messages: { title: "Messages", body: "Direct and group messages between members, mentors and officers, with real-time delivery." },
  challenges: { title: "Challenges", body: "Head-to-head technical quizzes between members, live or on your own time, that feed club standings." },
  groups: { title: "Study groups", body: "Small groups that drill together, compete in weekly duels and earn points for their team." },
  timelines: { title: "Recruiting timelines", body: "Crowd-sourced dates for when each firm opens, interviews and makes offers, confirmed by votes from members." },
  vault: { title: "The Vault", body: "Your club's shared library: past decks, models, interview guides and case write-ups, upvoted by members." },
  "recruiting-calendar": { title: "Recruiting tracker", body: "A shared calendar of application windows and superdays, with member votes on what's real." },
  "lab-case": { title: "Full Underwriting Lab", body: "The full version has 26 cases across 14 strategies: direct lending, LBOs, growth, secondaries, distressed, real estate and more, each with a seller deck and data room." },
  settings: { title: "Integrations", body: "Google and Outlook calendar sync, text reminders and email digests." },
  admin: { title: "Officer tools", body: "Roster management, analytics, content publishing and account review for club officers." },
};
