import test from "node:test";
import assert from "node:assert/strict";
import {readFile, readdir} from "node:fs/promises";
import {runInNewContext} from "node:vm";

const root = new URL("../web/", import.meta.url);
const scope = "https://example.org/postr/";
const files = await readdir(root, {recursive:true});
const handlers = {};
let installed;
const self = {
  registration: {scope},
  addEventListener(type, listener) { handlers[type] = listener; },
};
const cache = { addAll(requests) { installed = Array.from(requests, r => r.url); } };
const caches = {open: async () => cache};
runInNewContext(await readFile(new URL("offline.js",root),"utf8"), {self,caches,URL,Request,fetch:async () => { throw Error("offline"); }});

test("manifest keeps shortcuts inside Postr and declares real icon sizes", async () => {
  const manifest = JSON.parse(await readFile(new URL("postr.webmanifest",root),"utf8"));
  for (const item of [manifest.id,manifest.start_url,manifest.scope,...manifest.shortcuts.map(s=>s.url)])
    assert.equal(new URL(item, scope).pathname, "/postr/");
  for (const icon of manifest.icons) {
    const png = await readFile(new URL(icon.src,root));
    assert.equal(icon.sizes, png.readUInt32BE(16)+"x"+png.readUInt32BE(20));
  }
});

test("offline copy includes the actual editor modules and only existing local assets", async () => {
  let work;
  handlers.install({waitUntil(job){work=job;}});
  await work;
  assert.ok(installed.includes(scope));
  for (const path of files.filter(f => f.endsWith(".js") && f !== "offline.js"))
    assert.ok(installed.includes(scope+path), path);
  for (const item of installed)
    assert.ok(item === scope || (item.startsWith(scope) && files.includes(item.slice(scope.length))),item);
});

test("worker leaves accounts, external requests, query strings and writes alone", () => {
  const fail = () => assert.fail("unexpected interception");
  for (const url of [scope+"account", scope+"?from=private", scope+"app.js?version=x",
                     "https://example.org/", "https://rtdashin.web.app/postr"])
    handlers.fetch({request:new Request(url),respondWith:fail});
  handlers.fetch({request:new Request(scope, {method:"POST"}),respondWith:fail});
});

test("offline shortcuts and bookmarked routes recover the saved HTML", async () => {
  cache.match = async url => url;
  for (const bookmark of ["#projects", "index.html#crosspost", "#tools"]) {
    let copy;
    handlers.fetch({
      request: {url:scope+bookmark,method:"GET"},
      respondWith(response) { copy = response; },
    });
    assert.equal(await copy,scope+bookmark.split("#")[0]);
  }
});
