export function ideas(videos) {
  const unique = new Map();
  for (const v of videos) {
    if (!v.title || !v.title.trim() || !/^[-\w]{1,120}$/.test(v.id)) continue;
    const score =
      ((v.likes + 3 * v.comments + 1) / (v.views + 40)) *
      Math.log2(v.views + 2);
    const key = v.title.trim().toLowerCase();
    if (!unique.has(key) || unique.get(key).score < score)
      unique.set(key, { ...v, score });
  }
  return [...unique.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((v, i) => {
      const title = Array.from(v.title).slice(0, 78).join("");
      const prompt = [
        "What would you do differently?",
        "Which part deserves a follow-up?",
        "What am I missing?",
      ][i % 3];
      const link = "https://jellyjelly.com/watch/" + v.id;
      return { ...v, link, text: title + "\n\n" + prompt + "\n" + link };
    });
}
