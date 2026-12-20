/* global globalThis */
/* eslint-disable strict */
"use strict";
// Canonical Song Studio format. Copied into the dashboard by syncRemovalSources.js.
const KINDS = ["sample", "drums", "bass", "keys", "pad", "pluck"];
const KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const PRESETS = [
  {
    id: "afterglow",
    name: "Afterglow",
    bpm: 124,
    key: 9,
    description: "Intimate voices, warm keys, a euphoric lift.",
    prompt:
      "Make a beautiful, intimate electronic song from these real moments. Find a short, emotionally resonant vocal hook, chop it rhythmically, and let it breathe. Add warm extended chords, a rounded sub, swung garage drums, delicate ear candy, and a lift followed by a gentle landing. Keep the sampled voice recognizable; leave space instead of layering constantly.",
  },
  {
    id: "blue_hour",
    name: "Blue hour",
    bpm: 108,
    key: 2,
    description: "Soft piano, deep space, a slow-burning groove.",
    prompt:
      "Build a tender, spacious song around the human voice. Use sparse broken drums, soft electric piano, suspended minor chords, subtle tape-like warmth, wide pads, and a restrained bassline. Begin with the raw moment, gradually reveal the harmony, and end with a lovely unresolved tail.",
  },
  {
    id: "night_bus",
    name: "Night bus",
    bpm: 132,
    key: 5,
    description: "Skippy drums, playful chops, late-night energy.",
    prompt:
      "Make a propulsive UK-garage-inspired track: syncopated vocal call and response, skippy hats, a punchy rounded kick, warm bass movement, and bright plucked harmonies. Vary the last bar of each phrase and create a small breakdown before the final lift. Avoid harsh highs and let the hook lead.",
  },
];
const id = () =>
  globalThis.crypto?.randomUUID?.() ||
  `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const text = (v, n = 120) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const number = (v, fallback, min, max) =>
  Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Number(v))) : fallback;
const safeId = (v) => (/^[\w-]{1,100}$/.test(v || "") ? v : id());
const list = (v, max, label) => {
  if (!Array.isArray(v)) return [];
  if (v.length > max) throw new Error(`Use at most ${max} ${label}.`);
  return v;
};
const url = (v) => {
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password ? u.href.slice(0, 3000) : "";
  } catch (_) {
    return "";
  }
};

function normalizeSong(raw = {}) {
  if (!raw || typeof raw !== "object") throw new Error("Choose a Song Studio project.");
  const duration = Number(raw.duration) === 60 ? 60 : 15;
  const bpm = number(raw.bpm, 124, 60, 180);
  const sources = list(raw.sources, 24, "source clips").map((s) => ({
    id: safeId(s.id),
    name: text(s.name) || "Jelly sample",
    jellyId: text(s.jellyId, 160),
    creator: text(s.creator, 80),
    videoUrl: url(s.videoUrl),
    watchUrl: url(s.watchUrl),
    type: s.type === "video" ? "video" : "audio",
    duration: number(s.duration, 6, 0.02, 600),
    local: s.local === true,
    transcript: text(s.transcript, 1500),
    peaks: list(s.peaks, 128, "waveform bins").map((v) => number(v, 0, 0, 1)),
  }));
  if (new Set(sources.map((s) => s.id)).size !== sources.length)
    throw new Error("Source IDs must be unique.");
  const sourceMap = new Map(sources.map((s) => [s.id, s]));
  const tracks = list(raw.tracks, 16, "tracks").map((t) => {
    if (!KINDS.includes(t.kind)) throw new Error("Choose a supported instrument.");
    const loopBeats = number(t.loopBeats, 16, 4, 64);
    return {
      id: safeId(t.id),
      name: text(t.name, 80) || t.kind,
      kind: t.kind,
      gainDb: number(t.gainDb, -9, -48, 6),
      pan: number(t.pan, 0, -1, 1),
      mute: t.mute === true,
      solo: t.solo === true,
      reverb: number(t.reverb, 0.15, 0, 0.8),
      delay: number(t.delay, 0, 0, 0.6),
      startBeat: number(t.startBeat, 0, 0, 180),
      endBeat: number(t.endBeat, 180, 0, 180),
      loopBeats,
      notes: list(t.notes, 128, "notes per pattern").map((n) => ({
        id: safeId(n.id),
        beat: number(n.beat, 0, 0, loopBeats - 0.0625),
        length: number(n.length, 0.25, 0.0625, 16),
        pitch: Math.round(number(n.pitch, 60, 24, 96)),
        velocity: number(n.velocity, 0.7, 0.01, 1),
      })),
      clips: list(t.clips, 128, "chops per track").map((c) => {
        const source = sourceMap.get(c.sourceId);
        if (!source) throw new Error("A sample refers to missing media. Add its source first.");
        const offset = number(c.offset, 0, 0, Math.max(0, source.duration - 0.02));
        const pitch = number(c.pitch, 0, -12, 12);
        return {
          id: safeId(c.id),
          sourceId: source.id,
          beat: number(c.beat, 0, 0, 180),
          offset,
          length: number(
            c.length,
            1,
            0.015,
            Math.max(0.015, (((source.duration - offset) / 2 ** (pitch / 12)) * bpm) / 60),
          ),
          pitch,
          gainDb: number(c.gainDb, 0, -36, 6),
          reverse: c.reverse === true,
        };
      }),
    };
  });
  if (new Set(tracks.map((t) => t.id)).size !== tracks.length)
    throw new Error("Track IDs must be unique.");
  for (const track of tracks) {
    for (const entries of [track.notes, track.clips]) {
      if (new Set(entries.map((e) => e.id)).size !== entries.length)
        throw new Error("Notes and chops need unique IDs within each track.");
    }
  }
  return {
    version: 1,
    id: safeId(raw.id),
    title: text(raw.title) || "A little more human",
    duration,
    bpm,
    key: Math.round(number(raw.key, 9, 0, 11)),
    swing: number(raw.swing, 0.16, 0, 0.45),
    preset: PRESETS.some((p) => p.id === raw.preset) ? raw.preset : "afterglow",
    brief: text(raw.brief, 4000),
    revision: Math.round(number(raw.revision, 0, 0, 1e9)),
    sources,
    tracks,
  };
}

function makeTrack(kind, song) {
  const notes = [];
  const note = (beat, pitch, length = 0.25, velocity = 0.7) =>
    notes.push({ id: id(), beat, pitch, length, velocity });
  const root = 48 + song.key;
  for (let bar = 0; bar < 4; bar++) {
    const b = bar * 4;
    const chord = [0, -4, 3, -2][bar];
    if (kind === "drums") {
      [0, 1.75, 2.5].forEach((v, i) => note(b + v, 36, 0.25, i ? 0.7 : 0.95));
      [1, 3].forEach((v) => note(b + v, 38, 0.2, 0.65));
      for (let i = 0; i < 8; i++) note(b + i / 2, i === 7 ? 46 : 42, 0.15, i % 2 ? 0.36 : 0.24);
      if (bar === 3) note(b + 3.75, 38, 0.12, 0.3);
    }
    if (kind === "bass")
      [0, 1.75, 3].forEach((v, i) =>
        note(b + v, root - 24 + chord + (i === 2 ? 12 : 0), i ? 0.65 : 1.4, 0.65),
      );
    const voicing = bar === 0 ? [0, 3, 7, 10, 14] : bar === 3 ? [0, 4, 7, 10, 14] : [0, 4, 7, 11, 14];
    if (kind === "keys" || kind === "pad")
      voicing.forEach((p, i) =>
        note(
          b + i * 0.025,
          root + chord + p,
          kind === "pad" ? 3.9 : 2.5,
          kind === "pad" ? 0.26 : 0.48 - i * 0.035,
        ),
      );
    if (kind === "pluck")
      [0.5, 1.5, 2.75, 3.5].forEach((v, i) =>
        note(
          b + v,
          root + 12 + chord + [voicing[2], voicing[4], voicing[3], voicing[1]][i],
          0.4,
          i % 2 ? 0.35 : 0.5,
        ),
      );
  }
  return {
    id: id(),
    kind,
    name: {
      sample: "Jelly chops",
      drums: "Pocket drums",
      bass: "Warm sub",
      keys: "Soft keys",
      pad: "Cloud pad",
      pluck: "Little sparks",
    }[kind],
    gainDb: kind === "sample" ? -3 : kind === "drums" ? -8 : -12,
    pan: kind === "pluck" ? 0.25 : 0,
    mute: false,
    solo: false,
    reverb: ["keys", "pad", "pluck"].includes(kind) ? 0.3 : 0.04,
    delay: kind === "pluck" ? 0.22 : 0,
    loopBeats: 16,
    startBeat: kind === "drums" || kind === "bass" ? 4 : 0,
    endBeat: 180,
    clips: [],
    notes,
  };
}
function createSong(presetId = "afterglow") {
  const preset = PRESETS.find((p) => p.id === presetId) || PRESETS[0];
  const song = normalizeSong({
    id: id(),
    bpm: preset.bpm,
    key: preset.key,
    preset: preset.id,
    brief: preset.prompt,
  });
  return { ...song, tracks: ["drums", "bass", "keys", "pad"].map((kind) => makeTrack(kind, song)) };
}
function addSource(song, source, beat = 0) {
  const next = normalizeSong({ ...song, sources: [...song.sources, source] });
  const track = makeTrack("sample", song);
  track.name = source.name;
  track.clips = [
    {
      id: id(),
      sourceId: source.id,
      beat,
      offset: 0,
      length: (Math.min(source.duration, 2) * song.bpm) / 60,
      pitch: 0,
      gainDb: 0,
      reverse: false,
    },
  ];
  return normalizeSong({ ...next, tracks: [...song.tracks, track] });
}
function chopTrack(song, trackId, division = 0.5) {
  return normalizeSong({
    ...song,
    tracks: song.tracks.map((t) => {
      if (t.id !== trackId || !t.clips.length) return t;
      const first = t.clips[0];
      const source = song.sources.find((s) => s.id === first.sourceId);
      const total = (song.duration * song.bpm) / 60;
      const step = 2;
      const clips = [];
      for (let beat = first.beat; beat < total && clips.length < 128; beat += step) {
        const index = clips.length;
        clips.push({
          ...first,
          id: id(),
          beat,
          length: division,
          offset: Math.min(
            source.duration - 0.05,
            first.offset + ((index % 3) * division * 60) / song.bpm,
          ),
          gainDb: index % 4 === 3 ? -4 : 0,
        });
      }
      return { ...t, clips };
    }),
  });
}
function songHistory(state, action) {
  if (action.type === "reset") return { past: [], present: action.song, future: [] };
  if (action.type === "sync")
    return { ...state, present: { ...state.present, revision: action.revision } };
  if (action.type === "undo" && state.past.length)
    return {
      past: state.past.slice(0, -1),
      present: { ...state.past[state.past.length - 1], revision: state.present.revision },
      future: [state.present, ...state.future],
    };
  if (action.type === "redo" && state.future.length)
    return {
      past: [...state.past, state.present],
      present: { ...state.future[0], revision: state.present.revision },
      future: state.future.slice(1),
    };
  if (action.type !== "edit") return state;
  return {
    past: [...state.past, state.present].slice(-60),
    present: normalizeSong(action.song),
    future: [],
  };
}
export {
  KINDS,
  KEYS,
  PRESETS,
  id,
  normalizeSong,
  makeTrack,
  createSong,
  addSource,
  chopTrack,
  songHistory,
};
