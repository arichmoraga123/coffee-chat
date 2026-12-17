import Link from "next/link";
import { Card } from "@/components/ui/card";
import { StartDemoButton } from "@/components/demo/start-demo";
import { demoEnabled } from "@/lib/demo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Try Prospect" };

const FEATURES = [
  ["Recruiting pipeline", "Contacts, coffee chats, follow-ups and applications in one place, with reminders so nobody goes cold."],
  ["Lessons and practice", "Technical lessons, a question bank and a daily set that builds a streak."],
  ["Underwriting Lab", "Real-format deal cases with a seller deck, data room, Excel model and graded debrief."],
  ["Club tools", "Announcements, events, assignments and progress tracking for officers."],
];

export default function DemoPage() {
  const on = demoEnabled();
  return (
    <div className="mx-auto mt-12 max-w-xl space-y-6">
      <div>
        <p className="eyebrow">Prospect</p>
        <h1 className="mt-1 text-2xl font-semibold">See how Prospect works</h1>
        <p className="mt-2 text-ink-2">
          Click below for a private sample account. It comes with contacts, a pipeline and a sample club, so you can try every part of the app. It&apos;s yours alone and gets deleted after 48 hours. No signup needed.
        </p>
      </div>
      <Card className="space-y-4 p-6">
        <ul className="space-y-3">
          {FEATURES.map(([t, d]) => (
            <li key={t}>
              <p className="font-medium">{t}</p>
              <p className="text-sm text-ink-2">{d}</p>
            </li>
          ))}
        </ul>
        {on ? <StartDemoButton /> : <p className="text-sm text-ink-2">The demo isn&apos;t open right now.</p>}
      </Card>
      <p className="text-sm text-ink-2">
        Already a member?{" "}
        <Link href="/login" className="text-ink underline-offset-4 hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
