export function clipRange(start, end, duration) {
  if ([start, end].some((value) => String(value).trim() === "")) return null;
  const from = Number(start),
    to = Number(end);
  if (
    !Number.isFinite(duration) ||
    !Number.isFinite(from) ||
    !Number.isFinite(to) ||
    from < 0 ||
    to - from < 0.1 ||
    to > duration
  )
    return null;
  return { start: from, end: to };
}

export function subtitleFile(text, range) {
  const line = text
    .replace(/\r\n?/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
  if (!line || !range) return "";
  const ms = Math.round((range.end - range.start) * 1000);
  const parts = [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60];
  const end =
    parts.map((part) => String(part).padStart(2, "0")).join(":") +
    "," +
    String(ms % 1000).padStart(3, "0");
  return "1\n00:00:00,000 --> " + end + "\n" + line + "\n";
}
