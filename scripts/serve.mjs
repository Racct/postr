import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const port = Number(process.env.PORT || 4781);
const types = {
  html: "text/html",
  js: "text/javascript",
  css: "text/css",
  png: "image/png",
  svg: "image/svg+xml",
  webmanifest: "application/manifest+json",
};
createServer(async (req, res) => {
  const path =
    req.url.split("?")[0] === "/"
      ? "index.html"
      : req.url.split("?")[0].slice(1);
  const type = types[path.split(".").at(-1)];
  if (!/^(lib\/)?[a-zA-Z0-9_-]+\.(html|css|js|png|svg|webmanifest)$/.test(path) || !type) {
    res.writeHead(404).end();
    return;
  }
  try {
    const bytes = await readFile(new URL("../web/" + path, import.meta.url));
    res
      .writeHead(200, {
        "Content-Type": type,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      })
      .end(bytes);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, "127.0.0.1", () =>
  console.log("http://127.0.0.1:" + port + "/"),
);
