"use client";
import Link from "next/link";
import { Link2 } from "lucide-react";
import { QuickRail } from "@/components/home/Rails";
import { QUICK } from "@/lib/quick";

export default function DiscoverPage() {
  return (
    <div className="space-y-9 pt-2">
      <div>
        <p className="eyebrow">Fresh for you</p>
        <h1 className="text-[34px] font-extrabold leading-tight tracking-tight">Discover</h1>
        <p className="mt-1 text-[15px] text-muted">Hand-picked searches to get the music flowing. Your listening shapes Home over time.</p>
      </div>
      <Link href="/import" className="card press flex items-center gap-4 p-4">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent text-accentfg"><Link2 size={20} /></span>
        <span>
          <span className="block font-bold">Have a Spotify or YouTube playlist?</span>
          <span className="block text-sm text-muted">Paste the link and play it in seconds.</span>
        </span>
      </Link>
      {QUICK.map((c, i) => (
        <QuickRail key={c.q} query={c.q} title={c.title} eyebrow={i % 2 ? "Trending" : "Editor's pick"} />
      ))}
    </div>
  );
}
