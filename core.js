export const destinations = [
  "Instagram",
  "TikTok",
  "YouTube",
  "Facebook",
  "Threads",
  "LinkedIn",
  "X",
];
export function validateDestinations(platforms, media) {
  if (!platforms.length || platforms.some((p) => !destinations.includes(p)))
    throw Error("Choose a destination.");
  if (media && !/^https:\/\/[^\s]+$/i.test(media))
    throw Error("Use a public HTTPS media link.");
  if (media) {
    const url = new URL(media);
    if (url.username || url.password || url.hash || url.search)
      throw Error(
        "Remove credentials, query parameters and fragments from the media link.",
      );
  }
}
export function post(text, platforms, when, media = "") {
  text = text.trim();
  if (!text || text.length > 20000)
    throw Error("Enter a caption up to 20,000 characters.");
  validateDestinations(platforms, media);
  return {
    version: 1,
    caption: text,
    media,
    platforms: [...new Set(platforms)],
    scheduledAt: when ? new Date(when).toISOString() : null,
  };
}
export function splitThread(text, n) {
  if (!Number.isInteger(n) || n < 20 || n > 3000)
    throw Error("Choose 20–3000 characters.");
  const letters = Array.from(text.trim()),
    parts = [];
  while (letters.length > n) {
    let pos = letters.slice(0, n + 1).findLastIndex((c) => /\s/u.test(c));
    if (pos < n / 3) pos = n;
    parts.push(letters.splice(0, pos).join("").trim());
    while (letters.length && /\s/u.test(letters[0])) letters.shift();
  }
  if (letters.length) parts.push(letters.join(""));
  return parts;
}
export function metrics(rows) {
  return rows
    .split(/\r?\n/)
    .filter((x) => x.trim())
    .map((line) => {
      const fields = line.split(",").map((s) => s.trim()),
        [name, ...rest] = fields;
      if (!name || rest.length !== 4 || rest.some((x) => !/^\d{1,12}$/.test(x)))
        throw Error(
          "Use one name and four nonnegative whole numbers per line.",
        );
      const [views, likes, comments, shares] = rest.map(Number);
      return {
        name,
        views,
        actions: likes + comments + shares,
        rate: views ? (100 * (likes + comments + shares)) / views : null,
      };
    })
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));
}
export function splitBudget(cents, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (
    !weights.length ||
    !Number.isSafeInteger(cents) ||
    cents < 0 ||
    cents > 1e8 ||
    weights.some((x) => !Number.isInteger(x) || x < 1 || x > 1e6)
  )
    throw Error(
      "Use positive whole weights up to one million and a budget up to one million.",
    );
  const values = weights.map((w) => Math.floor((cents * w) / sum)),
    order = weights
      .map((w, i) => [(cents * w) % sum, i])
      .sort((a, b) => b[0] - a[0]);
  const left = cents - values.reduce((a, b) => a + b, 0);
  for (let i = 0; i < left; i++) values[order[i][1]]++;
  return values;
}
export function simulate(prices, cash, period) {
  if (
    prices.length < period + 1 ||
    prices.length > 5000 ||
    prices.some((x) => !Number.isFinite(x) || x <= 0 || x > 1e10 || x < 1e-8) ||
    !Number.isInteger(period) ||
    period < 2 ||
    period > 100 ||
    !(cash > 0 && cash <= 1e8)
  )
    throw Error(
      "Use positive prices, a window of 2–100 and at least one more price than the window.",
    );
  let qty = 0,
    trades = [];
  for (let i = period; i < prices.length - 1; i++) {
    const avg = prices.slice(i - period, i).reduce((a, b) => a + b, 0) / period,
      price = prices[i + 1];
    if (prices[i] > avg && !qty) {
      qty = cash / price;
      cash = 0;
      trades.push([i + 2, "Buy", price]);
    } else if (prices[i] < avg && qty) {
      cash = qty * price;
      qty = 0;
      trades.push([i + 2, "Sell", price]);
    }
  }
  return { value: cash + qty * prices.at(-1), trades };
}
export function shareLink(platform, job) {
  const text = encodeURIComponent(
    [job.caption, job.media].filter(Boolean).join("\n"),
  );
  const media = encodeURIComponent(job.media);
  return {
    Instagram: "https://www.instagram.com/",
    TikTok: "https://www.tiktok.com/upload",
    YouTube: "https://studio.youtube.com/",
    Facebook: media
      ? "https://www.facebook.com/sharer/sharer.php?u=" + media
      : "https://www.facebook.com/",
    Threads: "https://www.threads.com/intent/post?text=" + text,
    LinkedIn: media
      ? "https://www.linkedin.com/sharing/share-offsite/?url=" + media
      : "https://www.linkedin.com/feed/",
    X: "https://twitter.com/intent/tweet?text=" + text,
  }[platform];
}
export async function deliver(job, endpoint, token, send = fetch) {
  const target = new URL(endpoint);
  if (
    target.protocol !== "https:" ||
    target.username ||
    target.password ||
    target.search ||
    target.hash ||
    !token.trim()
  )
    throw Error(
      "Use an HTTPS publisher URL without credentials or query strings and enter a publisher token.",
    );
  const messages = job.platforms.map((platform) => ({
    ...job,
    platforms: [platform],
  }));
  return Promise.all(
    messages.map(async (message) => {
      const body = JSON.stringify(message);
      const key = Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(JSON.stringify([target.href, message])),
          ),
        ),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      try {
        const response = await send(target.href, {
          method: "POST",
          body,
          credentials: "omit",
          referrerPolicy: "no-referrer",
          redirect: "error",
          signal: AbortSignal.timeout(30000),
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token.trim(),
            "Idempotency-Key": key,
          },
        });
        return [message.platforms[0], response.ok];
      } catch {
        return [message.platforms[0], false];
      }
    }),
  );
}
