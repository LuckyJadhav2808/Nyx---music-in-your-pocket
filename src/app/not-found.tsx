import Link from "next/link";
import { EmptyArt } from "@/components/ui/Empty";

export default function NotFound() {
  return (
    <div className="grid place-items-center py-20 text-center">
      <EmptyArt kind="lost" />
      <p className="eyebrow mt-6">Error 404</p>
      <h1 className="mt-1 text-3xl font-extrabold">This track skipped ahead</h1>
      <p className="mt-2 max-w-xs text-muted">We couldn&apos;t find that page. Let&apos;s get you back to the music.</p>
      <Link href="/" className="press mt-6 inline-flex h-12 items-center rounded-full bg-accent px-7 font-semibold text-accentfg">
        Back home
      </Link>
    </div>
  );
}
