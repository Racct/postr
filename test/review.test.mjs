import test from "node:test";
import assert from "node:assert/strict";
import {destinations} from "../web/core.js";
import {prepareReview, readPlatforms} from "../web/review.js";
import {review} from "../scripts/publish.mjs";

test("preferences store platform names only and recover from invalid data", () => {
  for (const saved of [null, "", "null", "{}", "oops", '"X"']) assert.deepEqual(readPlatforms(saved), []);
  assert.deepEqual(readPlatforms('["X", "X", "Instagram", "other"]'), ["Instagram", "X"]);
});
test("public review covers all seven platforms, with distinct user handoffs", () => {
  const {rows, job, copy} = prepareReview("One & two", " https://media.example/clip ", destinations);
  assert.equal(rows.length, 7);
  assert.equal(copy,"One & two\nhttps://media.example/clip");
  for (const row of rows) {
    const url = new URL(row.url);
    assert.equal(url.protocol, "https:");
    if (["X", "Threads"].includes(row.platform)) assert.equal(url.searchParams.get("text"), copy);
    else if (["LinkedIn","Facebook"].includes(row.platform)) assert.ok([...url.searchParams.values()].includes(job.media));
    else assert.match(row.instruction, /Upload/);
  }
  assert.deepEqual(review(job,"https://example.org/publish").job.platforms,[...destinations].sort());
});
test("reject incomplete drafts, credential-bearing links and unknown platforms", () => {
  for (const input of [[" ", "", ["X"]],["draft", "", []],["draft", "", ["other"]],["draft", "https://user:pass@example.org/",["X"]],["draft","https://example.org/?q=a",["X"]]]) {
    assert.throws(() => prepareReview(...input));
  }
  const {rows} = prepareReview("x".repeat(3000), "", ["X","Threads"]);
  for (const row of rows) {
    assert.match(row.instruction, /paste/);
    assert.ok(row.url.length < 2000);
  }
});

import {sharePayload} from "../web/review.js";

test("manual local media and link-only shares never produce empty queue jobs", () => {
  const file = prepareReview("", "", destinations, {hasFile:true});
  assert.equal(file.job, null);
  assert.equal(file.rows.length, 7);
  assert.ok(file.rows.every(r => r.text === "" && !r.instruction.includes("paste")));
  const watch = prepareReview("", "https://www.youtube.com/watch?v=abc1234_X-Y", ["LinkedIn"]);
  assert.equal(watch.job, null);
  assert.equal(new URL(watch.rows[0].url).searchParams.get("url"), "https://youtu.be/abc1234_X-Y");
  for (const url of ["https://example.org/watch?v=abc1234_X-Y", "https://youtube.com/watch?v=abc1234_X-Y&key=secret", "https://me:pw@youtube.com/watch?v=abc1234_X-Y"])
    assert.throws(() => prepareReview("", url, ["X"]));
});

test("per-destination edits are isolated, pasted without duplicate links, and excluded from shared job export", () => {
  const link = "https://example.org/video";
  const {job, rows} = prepareReview("Original", link, ["X", "Threads", "Facebook", "LinkedIn"], {
    captions: {X:"Short 🚀", Facebook:"Page caption"},
  });
  assert.equal(job, null);
  assert.equal(new URL(rows[0].url).searchParams.get("text"), "Short 🚀\n" + link);
  assert.equal(rows[1].text, "Original\n" + link);
  assert.equal(rows[2].paste, "Page caption");
  assert.equal(rows[3].paste, "Original");
  assert.equal(prepareReview("Original", link, ["X"], {hasFile:true}).job, null);
  assert.ok(prepareReview("Original", link, ["X"], {captions:{X:" "}}).job);
});

test("device sharing handles text-only, file-only and unavailable sharing without dropping attachments", () => {
  const original = {name:"clip.mp4"};
  const share = () => { throw Error("never send during review"); };
  assert.equal(sharePayload({}, "text"), null);
  assert.deepEqual(sharePayload({share}, "text"), {text:"text"});
  assert.equal(sharePayload({share}, "text", original), null);
  assert.deepEqual(sharePayload({share, canShare: () => true}, "text", original), {files:[original], text:"text"});
  assert.deepEqual(sharePayload({share, canShare: p => !p.text}, "text", original), {files:[original]});
  assert.equal(sharePayload({share, canShare: () => { throw Error(); }}, "text", original), null);
});

test("a different caption for each destination works without a default", () => {
  const options = {captions:{X:"Short", Threads:"A long story"}};
  const {job, rows} = prepareReview("", "", ["X","Threads"], options);
  assert.equal(job, null);
  assert.deepEqual(rows.map(r => r.text), ["Short", "A long story"]);
  assert.throws(() => prepareReview("", "", ["X","LinkedIn"], options), /LinkedIn/);
});
