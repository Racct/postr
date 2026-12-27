import { destinations, post, shareLink, validateDestinations } from "./core.js";

export function readPlatforms(saved) {
  try {
    const names = JSON.parse(saved);
    if (Array.isArray(names)) return destinations.filter((p) => names.includes(p));
  } catch { /* A corrupt preference must not prevent a new draft. */ }
  return [];
}

// A watch URL needs its video ID. Convert only that known public format.
// Never forward tracking codes, private query strings or fragments.
function publicLink(input) {
  const link = input.trim();
  if (!link) return "";
  let url;
  try { url = new URL(link); } catch { throw Error("Use a valid public HTTPS link."); }
  if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
      ["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname) &&
      url.pathname === "/watch" && /^\?v=[a-zA-Z0-9_-]{11}$/.test(url.search) && !url.hash)
    return "https://youtu.be/" + url.searchParams.get("v");
  return link;
}

export function sharePayload(device, copy, original) {
  if (typeof device.share !== "function") return null;
  const text = copy ? {text: copy} : {};
  if (!original) return copy ? text : null;
  const files = [original];
  try {
    if (device.canShare?.({files, ...text})) return {files, ...text};
    if (device.canShare?.({files})) return {files};
  } catch { /* Some browsers expose sharing but reject this file type. */ }
  return null;
}

export function prepareReview(caption, link, platforms, {hasFile = false, captions = {}} = {}) {
  const media = publicLink(link);
  // Local files and link-only drafts are manual. Keep the queue contract strict.
  const body = caption.trim();
  validateDestinations(platforms, media);
  if (body.length > 20000) throw Error("Enter a caption up to 20,000 characters.");
  const copy = [body, media].filter(Boolean).join("\n");
  let canExport = Boolean(body) && !hasFile;
  const rows = [...new Set(platforms)].map((platform) => {
    const variant = captions[platform]?.trim() || body;
    if (!variant && !media && !hasFile)
      throw Error("Add a caption, link or file for " + platform + ".");
    if (variant !== body) canExport = false;
    if (variant.length > 20000) throw Error("Shorten your " + platform + " caption.");
    const message = {caption: variant, media};
    const text = [variant, media].filter(Boolean).join("\n");
    const compose = text && (platform === "X" || platform === "Threads");
    const linkOnly = media && ["LinkedIn", "Facebook"].includes(platform);
    const url = shareLink(platform, message);
    const manual = url.length > 2000;
    const upload = ["Instagram", "YouTube", "TikTok"].includes(platform);
    const instruction = !manual && compose
      ? "Check the prefilled text and attach any media."
      : !manual && linkOnly
        ? (variant ? "Check the shared link and paste your caption." : "Check the shared link before posting.")
        : upload
          ? "Upload " + (platform === "YouTube" ? "your video" : "the original file") + (text ? " and paste your text." : ".")
          : (text ? "Create a post and paste your text." : "Attach your file in the app.");
    return {
      platform, instruction, text, caption: variant,
      paste: !manual && linkOnly ? variant : text,
      url: manual ? shareLink(platform, {caption:"", media:""}) : url,
    };
  });
  return {job: canExport ? post(body, platforms, null, media) : null, copy, rows};
}
