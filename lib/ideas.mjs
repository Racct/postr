const skip = new Set(
  "about after before behind could doing every first going great their these there think video jellyjelly would where which while".split(
    " ",
  ),
);
function subjects(title) {
  return [...new Set(title.match(/[\p{L}][\p{L}\p{N}’-]{4,}/gu) || [])].filter(
    (w) => !skip.has(w.toLowerCase()),
  );
}
export function ideas(videos, dismissed = new Set()) {
  const unique = new Map(),
    frequency = new Map();
  for (const v of videos) {
    if (!v.title?.trim() || !/^[-\w]{1,120}$/.test(v.id)) continue;
    const score =
      ((v.likes + 3 * v.comments + 1) / (v.views + 40)) *
      Math.log2(v.views + 2);
    const key = v.title.trim().toLowerCase();
    if (!unique.has(key) || unique.get(key).score < score)
      unique.set(key, { ...v, score });
  }
  const posts = [...unique.values()];
  for (const v of posts)
    for (const w of new Set(subjects(v.title).map((t) => t.toLowerCase())))
      frequency.set(w, 1 + (frequency.get(w) || 0));
  const ranked = posts
    .filter((p) => !dismissed.has(p.id))
    .sort((a, b) => b.score - a.score);
  return ranked.slice(0, 6).map((v) => {
    const title = Array.from(v.title).slice(0, 100).join("");
    const topic = subjects(v.title)
      .sort(
        (a, b) =>
          frequency.get(b.toLowerCase()) - frequency.get(a.toLowerCase()),
      )
      .find((w) => frequency.get(w.toLowerCase()) > 1);
    const discussion = v.comments > 0 && v.comments >= v.likes / 3;
    const reason = discussion
      ? "Active discussion"
      : topic
        ? "Recurring subject · " + topic
        : v.likes > 0
          ? "Viewer reactions"
          : "Recent clip";
    const hook = discussion
      ? v.comments +
        " " +
        (v.comments === 1 ? "comment" : "comments") +
        " on this clip so far. What’s your take?"
      : topic
        ? "What should I cover next about " + topic + "?"
        : title.endsWith("?")
          ? "Curious how you’d answer this."
          : "What would you do differently?";
    const link = "https://jellyjelly.com/watch/" + v.id;
    const compose = (body) => body + "\n\n" + link;
    const variants = [compose(title + "\n\n" + hook), compose(title)];
    if (topic)
      variants.push(
        compose("I keep coming back to " + topic + ".\n\n" + title),
      );
    if (v.views > 1)
      variants.push(
        compose(
          v.views.toLocaleString("en-US") +
            " people watched this on JellyJelly.\n\n" +
            title,
        ),
      );
    return { ...v, reason, link, variants, text: variants[0] };
  });
}
