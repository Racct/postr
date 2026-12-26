import { destinations, post, shareLink } from "./core.js";

export function readPlatforms(saved) {
  try {
    const names = JSON.parse(saved);
    if (Array.isArray(names)) return destinations.filter((p) => names.includes(p));
  } catch { /* A corrupt preference must not prevent a new draft. */ }
  return [];
}

export function prepareReview(caption, link, platforms) {
  const job = post(caption, platforms, null, link.trim());
  const copy = [job.caption, job.media].filter(Boolean).join("\n");
  const rows = job.platforms.map((platform) => {
    const compose = platform === "X" || platform === "Threads";
    const linkOnly = job.media && ["LinkedIn", "Facebook"].includes(platform);
    const url = shareLink(platform, job);
    // Very long URL payloads can be truncated before reaching a composer.
    const manual = url.length > 2000;
    const instruction = !manual && compose
      ? "Check the prefilled text and attach any video."
      : !manual && linkOnly
        ? "Check the shared link and paste your caption."
        : ["Instagram", "YouTube", "TikTok"].includes(platform)
          ? "Upload the original file and paste your text."
          : "Create a post and paste your text.";
    return {platform, instruction, url: manual ? shareLink(platform, {caption:"", media:""}) : url};
  });
  return {job, copy, rows};
}
