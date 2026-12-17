import Link from "next/link";
import { Lock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { LOCKED_FEATURES } from "@/lib/demo";

export const metadata = { title: "In the full version" };

const CLUB = {
  title: "Bring Prospect to your club",
  body: "Club accounts get the full Underwriting Lab, the member directory and standings, messages, study groups, challenges, AI drafting and reviews, and officer tools for roster and content.",
};

export default async function DemoLockedPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f } = await searchParams;
  const feature = (f && LOCKED_FEATURES[f]) || (f === "club" ? CLUB : null) || { title: "In the full version", body: "This part of Prospect shows real members' data, so it's left out of the demo." };
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Card className="space-y-3 p-6">
        <div className="flex items-center gap-2 text-ink-2">
          <Lock className="h-4 w-4" aria-hidden />
          <span className="eyebrow">Not in the demo</span>
        </div>
        <h1 className="text-xl font-semibold">{feature.title}</h1>
        <p className="text-ink-2">{feature.body}</p>
        {feature !== CLUB ? <p className="text-sm text-ink-2">{CLUB.body}</p> : null}
        <p className="text-sm text-ink-2">To set up Prospect for your club, contact the person who sent you this demo.</p>
      </Card>
      <Link href="/dashboard" className="text-sm font-medium text-accent hover:underline">
        Back to the demo
      </Link>
    </div>
  );
}
