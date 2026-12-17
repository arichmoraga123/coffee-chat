/** Demo sandbox fence: which pages and APIs a demo account can reach. Run: npx tsx scripts/test-demo.ts */
import { demoDecision, DEMO_LAB_CASES } from "../src/lib/demo";

let fails = 0;
const check = (path: string, method: string, ok: boolean, kind?: string) => {
  const d = demoDecision(path, method);
  const good = d.ok === ok && (ok || !kind || (!d.ok && d.kind === kind));
  if (!good) {
    fails++;
    console.error(`FAIL ${method} ${path}: ${JSON.stringify(d)}`);
  }
};

// Own workspace works.
for (const p of ["/", "/dashboard", "/contacts", "/contacts/abc", "/pipeline", "/tasks", "/lab", "/lab/summit-lender", "/lab/a/xyz", "/lab/drills", "/club", "/club/events", "/learn/0-1", "/demo/locked"]) check(p, "GET", true);
for (const p of ["/api/contacts", "/api/contacts/abc", "/api/tasks/1", "/api/lab/attempts", "/api/lab/attempts/1/action", "/api/mcq/answer", "/api/deals/1/bookmark"]) check(p, "POST", true);
check("/api/lab/cip/summit-lender", "GET", true);
check("/api/contacts", "GET", true);

// Real people, sharing and admin stay closed.
for (const p of ["/messages", "/groups", "/challenges", "/club/pe-broad", "/club/pe-broad/members", "/club/members", "/admin", "/admin/users", "/vault", "/timelines", "/settings", "/alumni", "/schools/1", "/comp", "/lab/meadow-dental", "/clubhouse"]) check(p, "GET", false, "page");
for (const p of ["/api/messages", "/api/admin/users", "/api/study-groups", "/api/school-alumni", "/api/stripe/checkout", "/api/integrations/google", "/api/lab/cip/meadow-dental", "/api/lab/cip/meadow-dental/pdf"]) check(p, "GET", false, "api");
for (const p of ["/api/user/me", "/api/club/publish", "/api/club/join-request", "/api/questions/submit", "/api/learn/mentor-questions", "/api/deals", "/api/deals/1", "/api/stock-pitches/1/share", "/api/lab/rooms/join", "/api/email-templates", "/api/news"]) check(p, "POST", false, "api");

// Paid AI is always off.
for (const p of ["/api/emails/generate", "/api/resume/review", "/api/contacts/1/draft-email", "/api/learn/tutor", "/api/mock-interview/ai-feedback", "/api/deals/1/pitch", "/api/offers/analyze", "/api/debriefs/analyze"]) check(p, "POST", false, "ai");

if (DEMO_LAB_CASES.size !== 3) fails++;
console.log(fails ? `${fails} demo checks failed` : "demo fence: all checks passed");
process.exit(fails ? 1 : 0);
