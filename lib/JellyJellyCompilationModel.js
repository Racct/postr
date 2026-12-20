export const JELLY_COMPILATION_TEMPLATES = [
  {
    id: "startup_update",
    eyebrow: "BUILD IN PUBLIC",
    title: "Startup progress update",
    description:
      "Turn wins, setbacks, launches, and behind-the-scenes moments into a crisp founder update.",
    brief: "Tell the clearest story of what changed, why it mattered, and what we are building next.",
    accent: "cobalt",
  },
  {
    id: "meals",
    eyebrow: "LIFE LATELY",
    title: "Meals compilation",
    description: "Collect the best meals, reactions, and table moments into a quick, warm montage.",
    brief:
      "Make a satisfying meals montage with visual variety, genuine reactions, and a memorable ending.",
    accent: "tangerine",
  },
  {
    id: "user_interviews",
    eyebrow: "CUSTOMER VOICE",
    title: "User interview story",
    description: "Find the sharpest customer quotes and shape them into a problem-to-outcome narrative.",
    brief:
      "Build a customer-led story that opens with a real pain point and ends with a concrete outcome.",
    accent: "violet",
  },
  {
    id: "viral_surprise",
    eyebrow: "EDITOR'S PICK",
    title: "Surprise me",
    description: "Let Postr find an unexpected through-line and cut the strongest hook-first story.",
    brief:
      "Find a surprising, emotionally clear narrative in the available footage and optimize it for retention.",
    accent: "lime",
  },
];

export const NARRATIVE_OPTIONS = [
  { id: "startup_update", label: "Progress update" },
  { id: "meals", label: "Meals montage" },
  { id: "user_interviews", label: "User interviews" },
  { id: "founder_story", label: "Founder story" },
  { id: "product_demo", label: "Product demo" },
  { id: "viral_surprise", label: "Surprise narrative" },
  { id: "custom", label: "Custom direction" },
];

export const FORMAT_OPTIONS = [
  { id: "vertical", label: "9:16", detail: "Reels · TikTok · Shorts" },
  { id: "square", label: "1:1", detail: "Feed" },
  { id: "landscape", label: "16:9", detail: "YouTube · LinkedIn" },
];

export const JELLY_SOURCE_SUGGESTIONS = [];

export const EMPTY_PROJECT = {
  id: "",
  title: "Untitled Jelly story",
  status: "draft",
  narrativeMode: "startup_update",
  brief: JELLY_COMPILATION_TEMPLATES[0].brief,
  sourceMode: "local_posts",
  sources: [],
  sourceWindow: "since_last",
  startingAt: "",
  durationTarget: 45,
  format: "vertical",
  clipCountTarget: 8,
  selectedClips: [],
  storyBeats: [],
  renderFailureReason: "",
  style: {
    captions: true,
    captionStyle: "bold",
    titleCards: true,
    progressBar: false,
    transitions: "smart",
    transitionDuration: 0.35,
    colorGrade: "clean",
    motion: "subtle",
    musicMode: "upbeat",
    musicUrl: "",
    musicVolume: 18,
    clipAudioVolume: 100,
    watermark: true,
  },
};

export function createCompilationDraft(overrides = {}) {
  const sourceMode = ["local_posts", "accounts"].includes(overrides.sourceMode)
    ? overrides.sourceMode
    : Array.isArray(overrides.sources) && overrides.sources.length
      ? "accounts"
      : EMPTY_PROJECT.sourceMode;
  return {
    ...EMPTY_PROJECT,
    ...overrides,
    sourceMode,
    sources: [...(overrides.sources || EMPTY_PROJECT.sources)],
    selectedClips: [...(overrides.selectedClips || [])],
    storyBeats: [...(overrides.storyBeats || [])],
    style: { ...EMPTY_PROJECT.style, ...(overrides.style || {}) },
  };
}

export function applyCompilationTemplate(project, templateId) {
  const template = JELLY_COMPILATION_TEMPLATES.find((item) => item.id === templateId);
  if (!template) return createCompilationDraft(project);
  return createCompilationDraft({
    ...project,
    title: template.title,
    narrativeMode: template.id,
    brief: template.brief,
  });
}

export function normalizeUsername(value) {
  return String(value || "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, 80);
}

export function addCompilationSource(sources, value) {
  const username = normalizeUsername(value);
  if (!username) return sources;
  return [...new Set([...(sources || []).map(normalizeUsername).filter(Boolean), username])].slice(
    0,
    10,
  );
}

export function projectDuration(project) {
  return (project.selectedClips || []).reduce((total, clip) => {
    const start = Number(clip.trimStartSeconds || 0);
    const fallbackEnd = Number(clip.durationSeconds || 0);
    const end = Number(clip.trimEndSeconds || fallbackEnd);
    return total + Math.max(0, end - start);
  }, 0);
}

export function formatClock(seconds) {
  const safe = Math.max(0, Math.round(Number(seconds || 0)));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

export function moveClip(clips, index, direction) {
  const target = index + direction;
  if (index < 0 || target < 0 || target >= clips.length) return clips;
  const next = [...clips];
  [next[index], next[target]] = [next[target], next[index]];
  return next.map((clip, order) => ({ ...clip, order }));
}

export function renderStatusLabel(status) {
  return (
    {
      draft: "Draft",
      planned: "Postr cut",
      queued: "Rendering",
      rendering: "Rendering",
      complete: "Ready",
      failed: "Needs attention",
    }[status] || "Draft"
  );
}
