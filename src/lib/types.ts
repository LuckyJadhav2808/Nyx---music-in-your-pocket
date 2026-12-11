export type Candidate = {
  videoId: string;
  title: string;
  channel: string;
  duration: number;
  thumb?: string;
  score?: number;
};

export type TrackSource = "youtube" | "spotify" | "search" | "manual";

export interface Track {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration?: number; // seconds
  art?: string;
  videoId?: string;
  candidates?: Candidate[];
  source: TrackSource;
  spotifyId?: string;
}

export type QTrack = Track & { qid: string };

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  art?: string;
  kind: "playlist" | "album";
  source: "manual" | "youtube" | "spotify" | "shared";
  sourceUrl?: string;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
  year?: string;
  artist?: string;
}

export interface PlaylistTrackRow {
  id?: number;
  playlistId: string;
  trackId: string;
  position: number;
}

export interface HistoryRow {
  id?: number;
  trackId: string;
  artist: string;
  at: number;
  hour: number;
  completed?: boolean;
  skipped?: boolean;
}

export interface MatchRow {
  key: string;
  videoId: string;
  candidates: Candidate[];
  manual?: boolean;
  at: number;
}

export interface AffinityRow {
  key: string; // "artist:<name>" | "track:<id>"
  plays: number;
  completed: number;
  skips: number;
  likes: number;
  lastAt: number;
}

export interface PaletteRow {
  key: string;
  primary: string;
  secondary: string;
  at: number;
}

export type PlayerStatus =
  | "idle"
  | "loading"
  | "buffering"
  | "playing"
  | "paused"
  | "stalled"
  | "recovering"
  | "error";

export type RepeatMode = "off" | "all" | "one";

export interface Mix {
  id: string;
  title: string;
  subtitle: string;
  eyebrow: string;
  tracks: Track[];
  href?: string;
}
