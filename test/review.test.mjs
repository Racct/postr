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
