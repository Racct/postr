"use strict";

const { createHash, randomUUID } = require("node:crypto");
const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const text = (s, limit = 160) => typeof s === "string" && s.trim() === s && !!s && s.length <= limit;
const hold = (reason) => ({ status: "held", reason });

// Input comes from the authenticated owner config, never from generated text.
// Bind every prompt, priority, handle and immutable destination to the review.
function reviewProfiles({ ownerUid, creatorId, profiles }) {
  const ids = new Set(),
    accounts = new Set(),
    ranks = new Set();
  if (
    !text(ownerUid) ||
    !text(creatorId) ||
    !Array.isArray(profiles) ||
    !profiles.length ||
    profiles.length > 16 ||
    profiles.filter((p) => p.default === true).length !== 1
  )
    throw Error("invalid_profiles");
  const routes = profiles
    .map((p) => {
      if (
        !text(p.id, 48) ||
        !/^[a-z0-9_-]+$/.test(p.id) ||
        ids.has(p.id) ||
        !text(p.prompt, 1200) ||
        !Number.isSafeInteger(p.priority) ||
        ranks.has(p.priority) ||
        typeof p.default !== "boolean" ||
        typeof p.paused !== "boolean" ||
        !Array.isArray(p.destinations) ||
        !p.destinations.length
      )
        throw Error("invalid_profile");
      ids.add(p.id);
      ranks.add(p.priority);
      const platforms = new Set();
      const destinations = p.destinations.map(({ platform, accountId, handle }) => {
        const key = JSON.stringify([platform, accountId]);
        if (
          !["instagram", "youtube", "tiktok"].includes(platform) ||
          platforms.has(platform) ||
          !text(accountId) ||
          !text(handle) ||
          accounts.has(key)
        )
          throw Error("invalid_destination");
        platforms.add(platform);
        accounts.add(key);
        return { platform, accountId, handle };
      });
      return {
        id: p.id,
        prompt: p.prompt,
        priority: p.priority,
        default: p.default,
        paused: p.paused,
        destinations,
      };
    })
    .sort((a, b) => a.priority - b.priority);
  return { routes, scope: hash([ownerUid, creatorId, routes]) };
}

async function choose(routes, content, classify) {
  if (routes.length === 1) return { route: routes[0].id, reason: "single_profile" };
  // Paused profiles still participate so their posts cannot leak to the default.
  const choices = routes.filter((p) => !p.default).map(({ id, prompt }) => ({ id, prompt }));
  const allowed = new Set(choices.map((p) => p.id));
  const result = await classify({ content, choices });
  if (
    !result ||
    result.ambiguous !== false ||
    !Array.isArray(result.matches) ||
    result.matches.length > allowed.size ||
    result.matches.some((id) => !allowed.has(id)) ||
    new Set(result.matches).size !== result.matches.length
  )
    return hold("ambiguous");
  const match = routes.find((p) => result.matches.includes(p.id));
  return {
    route: (match || routes.find((p) => p.default)).id,
    reason: !match ? "unrelated" : result.matches.length > 1 ? "priority" : "prompt_match",
  };
}

// No provider calls. The caller supplies fresh verified source and grant readers.
// Preview never writes. The normal worker still owns cadence, idempotent job
// creation and authorization at send time. This decision is not a send grant.
async function decideProfile({ config, source, classify, verify, store, preview = false }) {
  config = structuredClone(config);
  const { routes, scope } = reviewProfiles(config);
  if (
    !text(source?.id) ||
    !text(source.revision) ||
    source.creatorId !== config.creatorId ||
    source.ownerUid !== config.ownerUid ||
    source.verified !== true ||
    !text(source.content, 12000)
  )
    return hold("source");
  if (!preview && config.confirmedScope !== scope) return hold("review_required");
  const key = "postr-route-" + hash([config.ownerUid, config.creatorId, source.id]);
  const input = hash([scope, source.revision, source.content]);
  const content = source.content;
  const compute = async () => {
    try {
      return await choose(routes, content, classify);
    } catch {
      return hold("classifier_unavailable");
    }
  };
  let decision;
  if (preview) {
    decision = await compute();
  } else {
    // Claim before inference. A lost worker leaves a review hold, never a second decision.
    const token = randomUUID();
    const claim = await store.update(key, (old) =>
      old ? null : { id: key, input, token, status: "pending", recordType: "postr_profile_decision" },
    );
    if (claim?.token === token) {
      const choice = await compute();
      await store.update(key, (old) =>
        old?.token === token && old.status === "pending"
          ? { ...old, status: "decided", ...choice }
          : null,
      );
    }
    decision = await store.get(key);
    if (decision?.input !== input) return hold("changed_review");
    if (decision.status !== "decided") return hold(decision.reason || "pending_review");
  }
  if (!decision.route) return hold(decision.reason);
  const route = routes.find((p) => p.id === decision.route);
  if (!route || route.paused) return hold("route_unavailable");
  for (const destination of route.destinations) {
    try {
      const grant = await verify({ ...destination });
      if (
        grant?.eligible !== true ||
        grant.ownerUid !== config.ownerUid ||
        grant.creatorId !== config.creatorId ||
        grant.accountId !== destination.accountId ||
        grant.platform !== destination.platform ||
        grant.handle !== destination.handle
      )
        return hold("grant_required");
    } catch {
      return hold("grant_required");
    }
  }
  return {
    status: preview ? "preview" : "selected",
    scope,
    route: route.id,
    reason: decision.reason,
    destinations: route.destinations,
  };
}

module.exports = { reviewProfiles, decideProfile };

const topics = [/\b(?:music|song|beat|melody)\b/i, /\b(?:travel|trip|journey)\b/i];
function exampleClassifier({ content, choices }) {
  const tokens = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []);
  const words = tokens(content);
  if (
    (!words.size && !topics.some((re) => re.test(content))) ||
    /\b(?:not|never|without|no longer)\b/i.test(content)
  )
    return { ambiguous: true, matches: [] };
  const matches = [];
  for (const { id, prompt } of choices) {
    if (/\b(?:not|never|except|without|exclude)\b/i.test(prompt))
      return { ambiguous: true, matches: [] };
    const features = topics.filter((re) => re.test(prompt));
    if (
      features.length
        ? features.some((re) => re.test(content))
        : [...tokens(prompt)].some((word) => words.has(word))
    )
      matches.push(id);
  }
  return { ambiguous: false, matches };
}

module.exports.exampleClassifier = exampleClassifier;
module.exports.choose = choose;
