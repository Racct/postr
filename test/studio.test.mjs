import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { post, splitBudget, metrics } from "../web/core.js";
import { clipRange, subtitleFile } from "../web/lib/clips.js";
import { encodeWav } from "../web/lib/jellySongAudio.js";
import { review, run } from "../scripts/publish.mjs";
test("media boundaries and duration", () => {
  assert.equal(clipRange(1, 5, 4), null);
  assert.match(subtitleFile("hello", clipRange(1, 3.5, 4)), /00:00:02,500/);
});
test("PCM header", async () => {
  const wav = encodeWav({
    numberOfChannels: 1,
    length: 2,
    sampleRate: 44100,
    getChannelData: () => [0, 1],
  });
  assert.equal(wav.size, 48);
  assert.equal(await wav.slice(0, 4).text(), "RIFF");
});
test("analytics and rounding", () => {
  assert.deepEqual(splitBudget(10, [1, 1, 1]), [4, 3, 3]);
  assert.equal(metrics("clip,100,5,2,1")[0].rate, 8);
});
const url = "https://example.org/post";
test("reject unsafe links and bind approval", () => {
  assert.throws(() => post("hi", ["X"], null, url + "?a=b"));
  const job = post("hi", ["X"], null);
  assert.throws(() => review(job, "http://example.org"));
  assert.notEqual(review(job, url).id, review(job, url + "2").id);
});
test("concurrent workers skip future jobs and never retry uncertain deliveries", async (t) => {
  const dir = await mkdtemp(tmpdir() + "/studio-");
  t.after(() => rm(dir, { recursive: true }));
  for (const when of [null, "2099-01-01"]) {
    const { job, id } = review(post("hi", ["X", "Threads", "X"], when), url);
    await writeFile(dir + "/" + id + ".json", JSON.stringify(job));
  }
  const calls = [];
  const worker = () =>
    run(dir, url, "mock", async (_, options) => {
      const [platform] = JSON.parse(options.body).platforms;
      calls.push(platform);
      return { ok: platform === "X" };
    });
  await Promise.all([worker(), worker()]);
  assert.equal(await worker(), 1);
  assert.deepEqual(calls.sort(), ["Threads", "X"]);
});
import { deliver, shareLink, destinations } from "../web/core.js";
test("review links encode text and cover each network", () => {
  const job = post("a & b #c", destinations, null);
  for (const p of destinations)
    assert.equal(new URL(shareLink(p, job)).protocol, "https:");
  assert.equal(
    new URL(shareLink("X", job)).searchParams.get("text"),
    job.caption,
  );
});
test("scheduled browser delivery preserves timing, omits cookies and isolates failures", async () => {
  const job = post("hi", ["Instagram", "X"], "2099-06-01T15:00:00Z");
  const calls = [];
  const send = async (target, o) => {
    calls.push(o);
    if (JSON.parse(o.body).platforms[0] === "X") throw Error();
    return { ok: true };
  };
  await assert.rejects(deliver(job, "http://example.org", "mock", send));
  await assert.rejects(deliver(job, url, "", send));
  assert.deepEqual(await deliver(job, url, "mock", send), [
    ["Instagram", true],
    ["X", false],
  ]);
  assert.equal(calls.length, 2);
  assert.equal(new Set(calls.map((x) => x.headers["Idempotency-Key"])).size, 2);
  for (const o of calls) {
    assert.equal(JSON.parse(o.body).scheduledAt, job.scheduledAt);
    assert.equal(o.redirect, "error");
    assert.equal(o.credentials, "omit");
  }
});
