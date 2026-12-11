import type { ReactNode } from "react";

type Kind = "lost" | "library" | "queue" | "search" | "heart" | "import" | "lyrics";

/** Small inline-SVG illustrations in the Nyx palette. */
export function EmptyArt({ kind }: { kind: Kind }) {
  const accent = "var(--accent)";
  const soft = "var(--surface-2)";
  const common = { width: 160, height: 130, viewBox: "0 0 160 130", fill: "none", "aria-hidden": true } as const;
  switch (kind) {
    case "library":
      return (
        <svg {...common}>
          <rect x="22" y="44" width="70" height="70" rx="16" fill={soft} />
          <rect x="52" y="22" width="70" height="70" rx="16" fill={accent} opacity=".16" />
          <rect x="70" y="40" width="70" height="70" rx="18" fill="var(--surface)" stroke={accent} strokeWidth="2" />
          <circle cx="105" cy="75" r="18" stroke={accent} strokeWidth="2.5" />
          <circle cx="105" cy="75" r="4" fill={accent} />
        </svg>
      );
    case "queue":
      return (
        <svg {...common}>
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <rect x="26" y={26 + i * 30} width="108" height="22" rx="11" fill={i === 0 ? accent : soft} opacity={i === 0 ? 0.9 : 1} />
              <circle cx="40" cy={37 + i * 30} r="6" fill={i === 0 ? "#fff" : "var(--line)"} />
            </g>
          ))}
        </svg>
      );
    case "search":
      return (
        <svg {...common}>
          <circle cx="72" cy="58" r="30" stroke={accent} strokeWidth="5" />
          <path d="M95 82l24 24" stroke={accent} strokeWidth="7" strokeLinecap="round" />
          <path d="M60 58h24M72 46v24" stroke={accent} strokeWidth="3" strokeLinecap="round" opacity=".35" />
        </svg>
      );
    case "heart":
      return (
        <svg {...common}>
          <path d="M80 108S34 80 34 52a24 24 0 0146-10 24 24 0 0146 10c0 28-46 56-46 56z" fill={accent} opacity=".14" stroke={accent} strokeWidth="3" />
          <circle cx="80" cy="60" r="7" fill={accent} />
        </svg>
      );
    case "import":
      return (
        <svg {...common}>
          <rect x="34" y="26" width="92" height="78" rx="20" fill="var(--surface)" stroke={accent} strokeWidth="2.5" />
          <path d="M80 44v34m0 0l-14-14m14 14l14-14" stroke={accent} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="56" y="88" width="48" height="6" rx="3" fill={accent} opacity=".25" />
        </svg>
      );
    case "lyrics":
      return (
        <svg {...common}>
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x="34" y={30 + i * 22} width={[92, 70, 84, 52][i]} height="9" rx="4.5" fill={i === 1 ? accent : "var(--line)"} />
          ))}
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="80" cy="65" r="44" fill={soft} />
          <circle cx="80" cy="65" r="30" stroke={accent} strokeWidth="2.5" strokeDasharray="4 6" />
          <circle cx="80" cy="65" r="6" fill={accent} />
          <path d="M104 40l16-14" stroke={accent} strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
  }
}

export function EmptyState({ kind, title, text, children }: { kind: Kind; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="grid place-items-center px-4 py-12 text-center">
      <EmptyArt kind={kind} />
      <h3 className="mt-5 text-xl font-extrabold">{title}</h3>
      <p className="mt-1.5 max-w-xs text-[15px] text-muted">{text}</p>
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}
