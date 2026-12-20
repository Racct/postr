"use strict";

const crypto = require("crypto");

const NARRATIVE_MODES = new Set([
  "startup_update",
  "meals",
  "user_interviews",
  "founder_story",
  "product_demo",
  "viral_surprise",
  "custom",
]);
const SOURCE_WINDOWS = new Set(["since_last", "last_7", "last_30", "custom", "all"]);
const SOURCE_MODES = new Set(["local_posts", "accounts"]);
const FORMATS = new Set(["vertical", "square", "landscape"]);
const MODE_KEYWORDS = {
  startup_update: [
    "build",
    "launch",
    "progress",
    "update",
    "startup",
    "team",
    "ship",
    "customer",
    "growth",
    "week",
  ],
  meals: [
    "meal",
    "food",
    "lunch",
    "dinner",
    "breakfast",
    "eat",
    "restaurant",
    "cook",
    "taste",
    "coffee",
  ],
  user_interviews: [
    "user",
    "customer",
    "interview",
    "feedback",
    "problem",
    "experience",
    "need",
    "quote",
  ],
  founder_story: ["founder", "started", "why", "story", "journey", "learned", "hard", "believe"],
  product_demo: [
    "demo",
    "product",
    "feature",
    "works",
    "show",
    "app",
    "release",
    "new",
    "before",
    "after",
  ],
};

function text(value, max = 1000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function boundedNumber(value, fallback, minimum, maximum) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, parsed)) : fallback;
}

function username(value) {
  return text(value, 80)
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "");
}

function unique(values) {
  return [...new Set((Array.isArray(values) ? values : []).filter(Boolean))];
}

function normalizedStyle(value = {}) {
  return {
    captions: value.captions !== false,
    captionStyle: ["bold", "clean", "karaoke"].includes(value.captionStyle)
      ? value.captionStyle
      : "bold",
    titleCards: value.titleCards !== false,
    progressBar: value.progressBar === true,
    transitions: ["smart", "hard_cut", "crossfade", "swipe"].includes(value.transitions)
      ? value.transitions
      : "smart",
    transitionDuration: boundedNumber(value.transitionDuration, 0.35, 0, 2),
    colorGrade: ["clean", "warm", "punchy", "natural"].includes(value.colorGrade)
      ? value.colorGrade
      : "clean",
    motion: ["subtle", "dynamic", "none"].includes(value.motion) ? value.motion : "subtle",
    musicMode: ["upbeat", "ambient", "cinematic", "original"].includes(value.musicMode)
      ? value.musicMode
      : "upbeat",
    musicUrl: /^https:\/\//.test(text(value.musicUrl, 3000)) ? text(value.musicUrl, 3000) : "",
    musicVolume: boundedNumber(value.musicVolume, 18, 0, 100),
    clipAudioVolume: boundedNumber(value.clipAudioVolume, 100, 0, 100),
    watermark: value.watermark !== false,
  };
}

function normalizeClip(value = {}, index = 0) {
  const durationSeconds = boundedNumber(value.durationSeconds, 6, 0.5, 3600);
  const trimStartSeconds = boundedNumber(value.trimStartSeconds, 0, 0, durationSeconds);
  const trimEndSeconds = boundedNumber(
    value.trimEndSeconds,
    Math.min(durationSeconds, trimStartSeconds + 7),
    trimStartSeconds + 0.5,
    durationSeconds,
  );
  return {
    jellyId: text(value.jellyId || value.id, 160),
    title: text(value.title, 240) || "Untitled Jelly",
    summary: text(value.summary, 1600),
    transcript: text(value.transcript, 6000),
    thumbnailUrl: /^https:\/\//.test(text(value.thumbnailUrl, 3000))
      ? text(value.thumbnailUrl, 3000)
      : "",
    videoUrl: /^https:\/\//.test(text(value.videoUrl, 3000)) ? text(value.videoUrl, 3000) : "",
    watchUrl: /^https:\/\//.test(text(value.watchUrl, 3000)) ? text(value.watchUrl, 3000) : "",
    durationSeconds,
    trimStartSeconds,
    trimEndSeconds,
    caption: text(value.caption || value.title, 280),
    beatLabel: text(value.beatLabel, 100),
    whyThis: text(value.whyThis, 500),
    createdAtMs: Math.max(0, Number(value.createdAtMs || 0)),
    likesCount: Math.max(0, Number(value.likesCount || 0)),
    commentsCount: Math.max(0, Number(value.commentsCount || 0)),
    order: index,
    creator: {
      userId: text(value.creator?.userId, 200),
      username: username(value.creator?.username),
      fullName: text(value.creator?.fullName, 160),
      profileImageUrl: /^https:\/\//.test(text(value.creator?.profileImageUrl, 3000))
        ? text(value.creator.profileImageUrl, 3000)
        : "",
    },
  };
}

function normalizeProject(value = {}) {
  const sources = unique((Array.isArray(value.sources) ? value.sources : []).map(username)).slice(0, 10);
  const sourceMode = SOURCE_MODES.has(value.sourceMode)
    ? value.sourceMode
    : sources.length
      ? "accounts"
      : "local_posts";
  const narrativeMode = NARRATIVE_MODES.has(value.narrativeMode)
    ? value.narrativeMode
    : "startup_update";
  const selectedClips = (Array.isArray(value.selectedClips) ? value.selectedClips : [])
    .map(normalizeClip)
    .filter((clip) => clip.jellyId)
    .slice(0, 40);
  const storyBeats = (Array.isArray(value.storyBeats) ? value.storyBeats : [])
    .slice(0, 40)
    .map((beat) => ({
      clipId: text(beat?.clipId, 160),
      label: text(beat?.label || beat?.title, 100),
      purpose: text(beat?.purpose || beat?.reason, 300),
    }));
  return {
    id: text(value.id, 160),
    title: text(value.title, 160) || "Untitled Jelly story",
    status: ["draft", "planned", "queued", "rendering", "complete", "failed"].includes(value.status)
      ? value.status
      : "draft",
    narrativeMode,
    brief: text(value.brief, 2400),
    sourceMode,
    sources,
    sourceWindow: SOURCE_WINDOWS.has(value.sourceWindow) ? value.sourceWindow : "since_last",
    startingAt: text(value.startingAt, 20),
    durationTarget: boundedNumber(value.durationTarget, 45, 10, 300),
    format: FORMATS.has(value.format) ? value.format : "vertical",
    clipCountTarget: Math.round(boundedNumber(value.clipCountTarget, 8, 3, 24)),
    selectedClips,
    storyBeats,
    rationale: text(value.rationale, 1200),
    style: normalizedStyle(value.style),
    renderUrl: /^https:\/\//.test(text(value.renderUrl, 3000)) ? text(value.renderUrl, 3000) : "",
    renderJobId: text(value.renderJobId, 160),
    renderFailureReason: text(value.renderFailureReason, 800),
  };
}

function transcriptFromJelly(jelly = {}) {
  const candidates = [jelly.transcript, jelly.voice_transcript, jelly.video?.transcript, jelly.summary];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return text(candidate, 6000);
    if (Array.isArray(candidate)) {
      const joined = candidate
        .map((entry) => text(entry?.text || entry?.content || entry, 1000))
        .filter(Boolean)
        .join(" ");
      if (joined) return text(joined, 6000);
    }
  }
  return "";
}

function videoUrlFromJelly(jelly = {}) {
  return (
    unique(
      [
        jelly.video?.mp4_fallback,
        jelly.mp4_fallback,
        jelly.video?.mp4_preview,
        jelly.mp4_preview,
        jelly.video?.hls_master,
        jelly.hls_master,
      ].map((value) => (/^https:\/\//.test(text(value, 3000)) ? text(value, 3000) : "")),
    )[0] || ""
  );
}

function dateMs(value) {
  if (typeof value === "number") return value > 1e12 ? value : value * 1000;
  const parsed = Date.parse(text(value, 100));
  return Number.isFinite(parsed) ? parsed : 0;
}

function enrichClip(preview = {}, jelly = {}) {
  const duration =
    jelly.video?.original_duration || jelly.video?.duration || jelly.duration || preview.durationSeconds;
  return normalizeClip({
    ...preview,
    transcript: transcriptFromJelly(jelly) || preview.transcript,
    videoUrl: videoUrlFromJelly(jelly) || preview.videoUrl,
    durationSeconds: duration || 6,
    createdAtMs: dateMs(jelly.created_at || jelly.createdAt || jelly.inserted_at || preview.createdAtMs),
  });
}

function keywordScore(clip, project) {
  const haystack = `${clip.title} ${clip.summary} ${clip.transcript}`.toLowerCase();
  const modeWords = MODE_KEYWORDS[project.narrativeMode] || [];
  const briefWords = text(project.brief, 1000)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3);
  const matches = [...modeWords, ...briefWords].reduce(
    (score, word) => score + (haystack.includes(word) ? 6 : 0),
    0,
  );
  const engagement = Math.log10(1 + clip.likesCount * 2 + clip.commentsCount * 3) * 3;
  const recency = clip.createdAtMs
    ? Math.max(0, 4 - (Date.now() - clip.createdAtMs) / 86400000 / 30)
    : 0;
  const variety = clip.transcript ? 3 : clip.summary ? 1.5 : 0;
  if (project.narrativeMode === "viral_surprise") {
    const seed = crypto
      .createHash("sha1")
      .update(`${project.brief}|${clip.jellyId}`)
      .digest()
      .readUInt16BE(0);
    return matches * 0.35 + engagement + variety + (seed % 1200) / 100;
  }
  return matches + engagement + recency + variety;
}

function beatNames(mode, count) {
  const structures = {
    startup_update: [
      "The hook",
      "Where we started",
      "What changed",
      "Proof in the work",
      "The human moment",
      "What we learned",
      "Where we are now",
      "What comes next",
    ],
    meals: [
      "First taste",
      "Set the table",
      "The close-up",
      "Unexpected favorite",
      "The reaction",
      "One more bite",
      "The spread",
      "Final verdict",
    ],
    user_interviews: [
      "The sharp quote",
      "The old problem",
      "What they tried",
      "The turning point",
      "The product moment",
      "The outcome",
      "Why it matters",
      "Customer close",
    ],
    founder_story: [
      "Cold open",
      "The original problem",
      "Why we cared",
      "The hard part",
      "The breakthrough",
      "The people",
      "The belief",
      "The invitation",
    ],
    product_demo: [
      "The payoff first",
      "The problem",
      "Open the product",
      "Key move",
      "Proof",
      "Another use case",
      "Result",
      "Try it",
    ],
    viral_surprise: [
      "Pattern break",
      "Wait, what?",
      "Set the stakes",
      "Reveal",
      "Proof",
      "Escalation",
      "Payoff",
      "Loop the ending",
    ],
    custom: ["Hook", "Context", "Tension", "Turn", "Proof", "Payoff", "Reflection", "Close"],
  };
  const source = structures[mode] || structures.custom;
  return Array.from({ length: count }, (_, index) => source[index % source.length]);
}

function buildFallbackPlan(rawProject, rawClips) {
  const project = normalizeProject(rawProject);
  const ranked = (Array.isArray(rawClips) ? rawClips : [])
    .map((clip) => normalizeClip(clip))
    .filter((clip) => clip.jellyId)
    .sort((a, b) => keywordScore(b, project) - keywordScore(a, project));
  const count = Math.min(project.clipCountTarget, ranked.length);
  const labels = beatNames(project.narrativeMode, count);
  const perClip = Math.max(2.5, Math.min(10, project.durationTarget / Math.max(1, count)));
  const selectedClips = ranked.slice(0, count).map((clip, index) => ({
    ...clip,
    order: index,
    trimStartSeconds: 0,
    trimEndSeconds: Math.min(clip.durationSeconds || perClip, perClip),
    caption: clip.title,
    beatLabel: labels[index],
    whyThis: `${index === 0 ? "Strong opening signal" : "Clear supporting moment"} for ${labels[
      index
    ].toLowerCase()}, selected from @${clip.creator.username || "jelly"}.`,
  }));
  return {
    ...project,
    status: "planned",
    title:
      project.title === "Untitled Jelly story"
        ? `${labels[0] || "Jelly"}: ${selectedClips[0]?.title || "New story"}`
        : project.title,
    selectedClips,
    storyBeats: selectedClips.map((clip) => ({
      clipId: clip.jellyId,
      label: clip.beatLabel,
      purpose: clip.whyThis,
    })),
    rationale: `Postr reviewed ${ranked.length} eligible Jelly${
      ranked.length === 1 ? "" : "s"
    } and built a hook-first ${project.narrativeMode.replace(
      /_/g,
      " ",
    )} using topic fit, specificity, visual context, engagement, recency, and source variety.`,
  };
}

function startingAtMs(project, settings = {}, now = Date.now()) {
  if (project.sourceWindow === "all") return 0;
  if (project.sourceWindow === "last_7") return now - 7 * 86400000;
  if (project.sourceWindow === "last_30") return now - 30 * 86400000;
  if (project.sourceWindow === "custom") return dateMs(project.startingAt);
  return Math.max(0, Number(settings.lastUsedAtByMode?.[project.narrativeMode] || 0));
}

module.exports = {
  buildFallbackPlan,
  enrichClip,
  keywordScore,
  normalizeClip,
  normalizeProject,
  normalizedStyle,
  startingAtMs,
  transcriptFromJelly,
  username,
  videoUrlFromJelly,
};
