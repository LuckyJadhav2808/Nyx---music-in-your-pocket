export function Equalizer({ playing = true }: { playing?: boolean }) {
  return (
    <span className={`eq ${playing ? "" : "paused"}`} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}
