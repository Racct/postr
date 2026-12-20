import { post } from "../web/core.js";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, readdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const hash = (s) => createHash("sha256").update(s).digest("hex");
export function review(data, url) {
  const endpoint = new URL(url);
  if (
    endpoint.protocol !== "https:" ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash
  )
    throw Error("Use a plain HTTPS endpoint");
  const { caption, media, platforms, scheduledAt, version } = data;
  if (
    version !== 1 ||
    typeof media !== "string" ||
    !Array.isArray(platforms) ||
    !(scheduledAt === null || (typeof scheduledAt === "string" && scheduledAt.endsWith("Z")))
  )
    throw Error("Invalid job");
  const job = post(caption, platforms, scheduledAt, media);
  job.platforms.sort();
  return { job, id: hash(JSON.stringify([endpoint.href, job])) };
}
async function create(path, data) {
  try {
    await writeFile(path, data, { flag: "wx", mode: 0o600 });
    return true;
  } catch (e) {
    if (e.code === "EEXIST") return false;
    throw e;
  }
}
export async function run(dir, url, token, send = fetch) {
  if (!token) throw Error("Missing token");
  let problems = 0;
  for (const file of await readdir(dir)) {
    if (!/^[a-f0-9]{64}\.json$/.test(file)) continue;
    const { job, id } = review(JSON.parse(await readFile(dir + "/" + file, "utf8")), url);
    if (file !== id + ".json") throw Error("Approval mismatch");
    if (Date.parse(job.scheduledAt) > Date.now()) continue;
    for (const platform of job.platforms) {
      const key = hash(id + platform),
        path = dir + "/" + key;
      if (!(await create(path + ".claim", JSON.stringify({ id, platform })))) {
        try {
          await readFile(path + ".accepted");
        } catch {
          problems++;
          console.error("Check outstanding claim", key);
        }
        continue;
      }
      try {
        const response = await send(url, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(30000),
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
            "Idempotency-Key": key,
          },
          body: JSON.stringify({ ...job, platforms: [platform] }),
        });
        if (!response.ok) throw Error();
        await create(path + ".accepted", new Date().toISOString());
        console.log("Accepted", platform, key);
      } catch {
        problems++;
        console.error("Verify delivery before retrying", platform, key);
      }
    }
  }
  return problems;
}
async function main(args) {
  const { POSTR_WEBHOOK_URL: url, POSTR_WEBHOOK_TOKEN: token } = process.env;
  const dir = "queue";
  if (args.length === 1 && args[0] === "--run") {
    if (await run(dir, url, token)) process.exitCode = 1;
    return;
  }
  const { job, id } = review(JSON.parse(await readFile(args[0], "utf8")), url);
  if (args.length === 1) {
    console.log(new URL(url).origin, JSON.stringify(job, null, 2), id);
    return;
  }
  if (args.length !== 3 || args[1] !== "--approve" || args[2] !== id) throw Error();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  console.log(
    (await create(dir + "/" + id + ".json", JSON.stringify(job))) ? "Queued" : "Already queued",
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch(() => {
    console.error("Check job, endpoint, approval, token and queue directory.");
    process.exitCode = 1;
  });
