import "server-only";
import { randomBytes } from "crypto";
import { hash } from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { DEMO_CLUB_NAME, DEMO_EMAIL_DOMAIN, DEMO_NPC_ROLE, DEMO_ROLE, DEMO_TTL_HOURS } from "@/lib/demo";

/** Max demo accounts one IP can start per hour, and live demo accounts overall. */
const PER_IP_PER_HOUR = 5;
const MAX_LIVE = 500;

const DAY = 86_400_000;
const daysFrom = (n: number) => new Date(Date.now() + n * DAY);
/** n days out at 6 PM Eastern (23:00 UTC), for club events. */
const eveningIn = (n: number) => {
  const d = daysFrom(n);
  d.setUTCHours(23, 0, 0, 0);
  return d;
};

export async function isDemoUser(userId: string): Promise<boolean> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  return u?.role === DEMO_ROLE;
}

const NPCS = [
  { key: "president", name: "Jordan Ellis", role: "president", tracks: ["Private Equity"], year: 2027 },
  { key: "vp", name: "Priya Raman", role: "vp", tracks: ["Investment Banking"], year: 2027 },
  { key: "m1", name: "Marcus Chen", role: "member", tracks: ["Private Credit"], year: 2028 },
  { key: "m2", name: "Sofia Alvarez", role: "member", tracks: ["Investment Banking", "Private Equity"], year: 2028 },
  { key: "m3", name: "Ethan Brooks", role: "member", tracks: ["Hedge Fund"], year: 2029 },
  { key: "m4", name: "Hannah Okafor", role: "member", tracks: ["Private Equity"], year: 2029 },
];

/** The sample school, club and members. Idempotent: upserts and never deletes. */
export async function ensureDemoClub(): Promise<string> {
  const school = await prisma.school.upsert({
    where: { domain: DEMO_EMAIL_DOMAIN },
    create: { name: "Demo University", shortName: "Demo U", domain: DEMO_EMAIL_DOMAIN, location: "Anytown, USA" },
    update: {},
  });
  const club = await prisma.club.upsert({
    where: { schoolId_name: { schoolId: school.id, name: DEMO_CLUB_NAME } },
    create: { schoolId: school.id, name: DEMO_CLUB_NAME, type: "finance", description: "A sample finance club for the Prospect demo.", isPublic: false },
    update: {},
  });
  const existing = await prisma.clubAnnouncement.count({ where: { clubId: club.id } });
  // Locked placeholder password: NPCs can never sign in (accountActive false and an unusable hash).
  const ids: Record<string, string> = {};
  for (const n of NPCS) {
    const email = `npc-${n.key}@${DEMO_EMAIL_DOMAIN}`;
    const u = await prisma.user.upsert({
      where: { email },
      create: { email, name: n.name, passwordHash: "!", role: DEMO_NPC_ROLE, accountActive: false, onboardingDone: true, schoolId: school.id, careerTracks: n.tracks, classYear: n.year, xp: 400 + n.name.length * 37 },
      update: {},
      select: { id: true },
    });
    ids[n.key] = u.id;
    await prisma.clubMember.upsert({
      where: { clubId_userId: { clubId: club.id, userId: u.id } },
      create: { clubId: club.id, userId: u.id, role: n.role },
      update: {},
    });
  }
  if (existing) return club.id;

  await prisma.clubAnnouncement.createMany({
    data: [
      { clubId: club.id, authorId: ids.president, isPinned: true, title: "Welcome to recruiting season", body: "Superday prep starts next week. Finish the LBO lessons and log at least three coffee chats in your pipeline before our first mock round." },
      { clubId: club.id, authorId: ids.vp, title: "Mock interview signups are open", body: "Grab a slot on the events page. Bring your walk-me-through-your-resume and one deal you can talk about for two minutes." },
    ],
  });
  await prisma.clubEvent.createMany({
    data: [
      { clubId: club.id, title: "LBO modeling workshop", description: "Paper LBO walkthrough, then build one live in Excel.", date: eveningIn(5), location: "Business College, Room 210", type: "meeting", createdById: ids.president },
      { clubId: club.id, title: "Alumni panel: private credit", description: "Three alumni in direct lending talk about their recruiting paths and day-to-day.", date: eveningIn(12), location: "Virtual", type: "meeting", createdById: ids.vp },
      { clubId: club.id, title: "Mock superday", description: "Two technical rounds and one fit round with officers.", date: eveningIn(19), location: "Library, 3rd floor", type: "meeting", createdById: ids.president },
    ],
  });
  await prisma.clubPost.createMany({
    data: [
      { clubId: club.id, authorId: ids.president, type: "assignment", title: "Week 3: accounting fundamentals", content: "Finish Lessons 1.1 to 1.4 and get 80% on the daily set three days in a row.", dueDate: daysFrom(6), allowDone: true },
      { clubId: club.id, authorId: ids.vp, type: "case_study", title: "Summit Elevator: credit memo", content: "Run the Summit Elevator case in the Underwriting Lab from the lender seat. We'll debrief your covenant choices on Thursday.", dueDate: daysFrom(9), allowDone: true },
      { clubId: club.id, authorId: ids.president, type: "reading", title: "How sponsors think about leverage", content: "A short primer on why leverage multiples move with rates and what that means for returns." },
    ],
  });
  return club.id;
}

function sampleFirms() {
  return [
    { name: "Northbridge Capital", type: "PE" as const, location: "New York, NY", aum: "$12B", focus: "Middle-market buyouts" },
    { name: "Harborline Partners", type: "IB" as const, location: "Chicago, IL", focus: "Industrials M&A" },
    { name: "Granite Peak Credit", type: "PE" as const, location: "Los Angeles, CA", aum: "$30B", focus: "Direct lending" },
    { name: "Evergreen Advisors", type: "IB" as const, location: "Charlotte, NC", focus: "Healthcare coverage" },
  ];
}

/** Gives a fresh demo account a lived-in workspace. All names and firms are made up. */
async function seedWorkspace(userId: string) {
  const firms: Record<string, string> = {};
  for (const f of sampleFirms()) {
    const row = await prisma.firm.create({ data: { ...f, userId }, select: { id: true } });
    firms[f.name] = row.id;
  }
  const people = [
    { fullName: "Alex Morgan", firm: "Northbridge Capital", title: "Associate", group: "Industrials", cat: "PE" as const, warmth: "HOT", strength: 4, ref: "HIGH" as const, met: "Alumni panel", notes: "Grew up near campus. Was in our club in 2021. Said to reach out before the on-cycle process starts." },
    { fullName: "Taylor Nguyen", firm: "Harborline Partners", title: "Analyst", group: "Industrials M&A", cat: "IB" as const, warmth: "WARM", strength: 3, ref: "MEDIUM" as const, met: "Cold email", notes: "Works on aerospace deals. Recommended reading their recent sell-side for an elevator services company." },
    { fullName: "Jamie Patel", firm: "Granite Peak Credit", title: "Vice President", group: "Sponsor Finance", cat: "PE" as const, warmth: "WARM", strength: 2, ref: "MEDIUM" as const, met: "LinkedIn", notes: "Direct lending. Asked what I'd look at first in a credit memo: talk about leverage, coverage and the add-backs." },
    { fullName: "Riley Kim", firm: "Evergreen Advisors", title: "Associate", group: "Healthcare", cat: "IB" as const, warmth: "COLD", strength: 1, ref: "LOW" as const, met: "Career fair", notes: "" },
    { fullName: "Casey Rivera", firm: "Northbridge Capital", title: "Principal", group: "Business Services", cat: "PE" as const, warmth: "ADVOCATE", strength: 5, ref: "HIGH" as const, met: "Referred by Alex Morgan", notes: "Offered to pass my resume to recruiting." },
  ];
  const contacts: Record<string, string> = {};
  for (const [i, p] of people.entries()) {
    const c = await prisma.contact.create({
      data: {
        userId,
        firmId: firms[p.firm],
        fullName: p.fullName,
        email: `${p.fullName.toLowerCase().replace(/\s+/g, ".")}@example.com`,
        title: p.title,
        group: p.group,
        location: "New York, NY",
        school: "Demo University",
        recruitingCategory: p.cat,
        referralProbability: p.ref,
        relationshipStrength: p.strength,
        warmthScore: p.warmth,
        howWeMet: p.met,
        notes: p.notes,
        priority: i < 2 ? "A" : "B",
        lastInteractionDate: p.warmth === "COLD" ? null : daysFrom(-(i * 9 + 4)),
        source: "manual",
      },
      select: { id: true },
    });
    contacts[p.fullName] = c.id;
  }
  await prisma.interaction.createMany({
    data: [
      { userId, contactId: contacts["Alex Morgan"], date: daysFrom(-4), type: "COFFEE_CHAT", kind: "coffee_chat", notes: "30 minutes on Zoom. Walked through how they got from banking to PE.", adviceGiven: "Know one deal cold. Be ready to talk about why middle market.", actionItems: ["Send thank-you note", "Read the Northbridge portfolio page"], actionItemsChecked: [0], followUpDate: daysFrom(10) },
      { userId, contactId: contacts["Taylor Nguyen"], date: daysFrom(-13), type: "CALL", kind: "phone_call", notes: "Quick call about the summer analyst timeline.", firmInsights: "Group is lean, so analysts get real modeling work early." },
      { userId, contactId: contacts["Jamie Patel"], date: daysFrom(-22), type: "LINKEDIN", kind: "linkedin_message", notes: "Connected after their alumni post. Agreed to a call next month." },
      { userId, contactId: contacts["Casey Rivera"], date: daysFrom(-31), type: "IN_PERSON", kind: "in_person", notes: "Met at the firm's campus event, then coffee the next week.", followUpDate: daysFrom(2) },
    ],
  });
  await prisma.opportunity.createMany({
    data: [
      { userId, firmId: firms["Northbridge Capital"], role: "Private Equity Summer Analyst", stage: "NETWORKING", priority: "HIGH", contactName: "Alex Morgan", applicationDeadline: daysFrom(21) },
      { userId, firmId: firms["Harborline Partners"], role: "Investment Banking Summer Analyst", stage: "FIRST_ROUND", priority: "HIGH", contactName: "Taylor Nguyen" },
      { userId, firmId: firms["Granite Peak Credit"], role: "Private Credit Summer Analyst", stage: "APPLIED", priority: "MEDIUM", contactName: "Jamie Patel" },
      { userId, firmId: firms["Evergreen Advisors"], role: "Healthcare IB Summer Analyst", stage: "TARGET", priority: "LOW" },
    ],
  });
  await prisma.task.createMany({
    data: [
      { userId, contactId: contacts["Alex Morgan"], taskType: "THANK_YOU", dueDate: daysFrom(0), notes: "Thank Alex for the coffee chat" },
      { userId, contactId: contacts["Casey Rivera"], taskType: "FOLLOW_UP", dueDate: daysFrom(2), notes: "Send updated resume to Casey" },
      { userId, contactId: contacts["Jamie Patel"], taskType: "CHECK_IN", dueDate: daysFrom(6), notes: "Schedule the call with Jamie" },
      { userId, contactId: contacts["Taylor Nguyen"], taskType: "APPLY", dueDate: daysFrom(-1), notes: "Prep for the Harborline first round" },
    ],
  });
  await prisma.interviewDebrief.create({
    data: {
      userId,
      firmName: "Harborline Partners",
      round: "First round",
      date: daysFrom(-3),
      questionsAsked: ["Walk me through a DCF", "How do the three statements link?", "Why industrials?"],
      whatWentWell: "Fit answers felt natural. Good energy on why industrials.",
      improvements: "Tripped on how depreciation flows through cash flow. Drill the accounting lessons again.",
      outcome: "Waiting",
    },
  });
}

export type StartResult = { ok: true; email: string; password: string } | { ok: false; status: number; error: string };

/** Creates a throwaway demo account with sample data. The caller signs in with the returned one-time credentials. */
export async function startDemo(ip: string | null): Promise<StartResult> {
  const since = new Date(Date.now() - 3_600_000);
  const [fromIp, live] = await Promise.all([
    ip ? prisma.user.count({ where: { role: DEMO_ROLE, signupIp: ip, createdAt: { gte: since } } }) : Promise.resolve(0),
    prisma.user.count({ where: { role: DEMO_ROLE } }),
  ]);
  if (fromIp >= PER_IP_PER_HOUR) return { ok: false, status: 429, error: "Too many demos from this network. Try again in an hour." };
  if (live >= MAX_LIVE) return { ok: false, status: 503, error: "The demo is busy right now. Try again later." };

  const clubId = await ensureDemoClub();
  const club = await prisma.club.findUnique({ where: { id: clubId }, select: { schoolId: true } });
  const tag = randomBytes(6).toString("hex");
  const email = `demo-${tag}@${DEMO_EMAIL_DOMAIN}`;
  const password = randomBytes(18).toString("base64url");
  const user = await prisma.user.create({
    data: {
      email,
      name: "Demo Student",
      passwordHash: await hash(password, 10),
      role: DEMO_ROLE,
      onboardingDone: true,
      schoolId: club?.schoolId,
      careerTracks: ["Private Equity", "Investment Banking"],
      classYear: new Date().getFullYear() + 2,
      signupIp: ip,
      shareFirms: false,
      // Inactive so demo visitors don't swell the sample club's member count; the club still resolves via the school.
      clubMemberships: { create: { clubId, role: "member", active: false } },
    },
    select: { id: true },
  });
  try {
    await seedWorkspace(user.id);
  } catch (e) {
    console.error("demo seed failed", e);
  }
  return { ok: true, email, password };
}

/** Deletes demo accounts older than the TTL. Their data cascades with them. */
export async function purgeExpiredDemos(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - DEMO_TTL_HOURS * 3_600_000);
  const old = await prisma.user.findMany({ where: { role: DEMO_ROLE, createdAt: { lt: cutoff } }, select: { id: true }, take: 500 });
  let n = 0;
  for (const u of old) {
    try {
      await prisma.user.delete({ where: { id: u.id } });
      n++;
    } catch (e) {
      console.error("demo purge failed", u.id, e);
    }
  }
  return n;
}
