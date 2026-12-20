"use strict";

// Original organic posts only. An article is an explicit link card, not a
// LinkedIn newsletter/article, story, carousel or an automatically sent series.
// Page images use immutable image URNs; the service verifies provider ownership.
// Payload references: learn.microsoft.com/linkedin/consumer/integrations/self-serve/share-on-linkedin
// and learn.microsoft.com/linkedin/marketing/community-management/shares/posts-api.
// Never scrape metadata or accept an unverified media URN as a thumbnail.
function publicationFormat(draft) {
  if (draft.format === "image") {
    const media = draft.media;
    if (
      Object.hasOwn(draft, "article") ||
      !media ||
      Array.isArray(media) ||
      Object.keys(media).some((key) => !["id", "altText"].includes(key)) ||
      !/^urn:li:image:[A-Za-z0-9_-]{1,200}$/.test(media.id || "") ||
      typeof media.altText !== "string" ||
      !media.altText.trim() ||
      [...media.altText].length > 4086 ||
      /[\u0000-\u001f\u007f]/.test(media.altText)
    )
      return null;
    return { format: "image", media: { id: media.id, altText: media.altText } };
  }
  if (Object.hasOwn(draft, "media")) return null;
  const format = draft.format === undefined ? "original_text" : draft.format;
  if (format === "original_text") return Object.hasOwn(draft, "article") ? null : { format };
  if (format !== "article") return null;
  const article = draft.article;
  if (
    !article ||
    typeof article !== "object" ||
    Array.isArray(article) ||
    Object.keys(article).some((key) => !["source", "title", "description"].includes(key))
  )
    return null;
  const bounded = (value, max) =>
    typeof value === "string" &&
    value.trim() &&
    [...value].length <= max &&
    !/[\u0000-\u001f\u007f]/.test(value);
  if (
    !bounded(article.source, 2000) ||
    !bounded(article.title, 200) ||
    !bounded(article.description, 256)
  )
    return null;
  try {
    const url = new URL(article.source);
    if (
      url.protocol !== "https:" ||
      !url.hostname ||
      url.username ||
      url.password ||
      article.source !== article.source.trim()
    )
      return null;
  } catch (_) {
    return null;
  }
  return {
    format,
    article: { source: article.source, title: article.title, description: article.description },
  };
}
module.exports = { publicationFormat };
