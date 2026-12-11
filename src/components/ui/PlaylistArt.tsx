"use client";
import { Heart, Sparkles } from "lucide-react";
import { Art } from "./Art";
import { useLibrary } from "@/store/library";
import { trackArt } from "@/lib/util";

export function PlaylistArt({ id, className }: { id: string; className?: string }) {
  const art = useLibrary((s) => {
    const p = s.playlists.find((x) => x.id === id);
    if (p?.art) return p.art;
    const first = s.tracks[s.plTracks[id]?.[0] ?? ""];
    return trackArt(first);
  });
  if (id === "liked")
    return (
      <div className={`grid place-items-center bg-gradient-to-br from-[#2a2e86] to-[#8a6cf0] text-white ${className ?? ""}`}>
        <Heart size={30} fill="currentColor" />
      </div>
    );
  if (id === "week")
    return (
      <div className={`grid place-items-center bg-gradient-to-br from-[#0f1140] to-[#c9a24a] text-white ${className ?? ""}`}>
        <Sparkles size={30} />
      </div>
    );
  return <Art src={art} seed={id} className={className} />;
}
