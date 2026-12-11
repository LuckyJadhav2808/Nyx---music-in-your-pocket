"use client";
import { useState } from "react";
import { Music2 } from "lucide-react";
import { cn, gradientFor, trackArt } from "@/lib/util";
import type { Track } from "@/lib/types";

interface ArtProps {
  src?: string;
  seed: string;
  className?: string;
  alt?: string;
  eager?: boolean;
}

/** Square-cropped artwork with graceful gradient fallback. 16:9 thumbs are centre-cropped via object-cover. */
export function Art({ src, seed, className, alt = "", eager }: ArtProps) {
  const [override, setOverride] = useState<{ forSrc?: string; url?: string; failed: boolean }>({ failed: false });
  const active = override.forSrc === src ? override : { url: src, failed: !src };
  const url = active.url;
  const failed = active.failed;
  return (
    <div className={cn("relative overflow-hidden bg-surface2", className)} style={failed ? { background: gradientFor(seed) } : undefined}>
      {failed ? (
        <div className="absolute inset-0 grid place-items-center text-white/70">
          <Music2 size={20} />
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={alt}
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          className="absolute inset-0 h-full w-full select-none object-cover"
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth <= 120 && url?.includes("maxresdefault")) {
              setOverride({ forSrc: src, url: url.replace("maxresdefault", "mqdefault"), failed: false });
            }
          }}
          onError={() => {
            if (url?.includes("maxresdefault")) setOverride({ forSrc: src, url: url.replace("maxresdefault", "mqdefault"), failed: false });
            else setOverride({ forSrc: src, failed: true });
          }}
        />
      )}
    </div>
  );
}

export function TrackArt({ track, lg, className, eager }: { track?: Pick<Track, "videoId" | "art" | "id" | "title">; lg?: boolean; className?: string; eager?: boolean }) {
  return <Art src={trackArt(track, lg)} seed={track?.id ?? "x"} className={className} eager={eager} alt={track?.title ?? ""} />;
}
