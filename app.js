import { prepareReview, readPlatforms, sharePayload } from "./review.js";
import { art } from "./art.js";
import { destinations, splitThread, metrics, splitBudget, simulate } from "./core.js";
import { cut, mix } from "./media.js";
import { clipRange, subtitleFile } from "./lib/clips.js";
import { PRESETS, createSong, addSource, id } from "./lib/jellySongContract.js";
import { renderSong, encodeWav, SongAudio } from "./lib/jellySongAudio.js";
import { JELLY_COMPILATION_TEMPLATES as templates } from "./lib/JellyJellyCompilationModel.js";
const tools = [
  [
    "clip",
    "Clip editor",
    "Video",
    "Trim a video and crop it for vertical, square or widescreen playback.",
  ],
  [
    "compile",
    "Compilation maker",
    "Video",
    "Arrange your JellyJelly clips and export them as a single video.",
  ],
  [
    "captions",
    "Caption studio",
    "Video",
    "Time your subtitles and download an SRT or WebVTT file.",
  ],
  [
    "song",
    "Song studio",
    "Audio",
    "Build a beat with synths, drums and a sample of your own.",
  ],
  [
    "mix",
    "Music mixer",
    "Audio",
    "Layer a voice recording over music and balance the two tracks.",
  ],
  [
    "writing",
    "Post writer",
    "Publishing",
    "Split long drafts into threads and check each post’s length.",
  ],
  [
    "crosspost",
    "Crossposting",
    "Publishing",
    "Connect JellyJelly and manage automatic posting.",
  ],
  [
    "engage",
    "Reply desk",
    "Community",
    "Organize comments and draft replies for review.",
  ],
  [
    "analytics",
    "Performance",
    "Community",
    "Compare engagement across posts using your own numbers.",
  ],
  [
    "tips",
    "Creator tips",
    "Community",
    "Manage authorized campaigns or preview a split locally.",
  ],
  [
    "trader",
    "Trading sandbox",
    "Community",
    "Replay a trading rule on sample prices with virtual funds.",
  ],
];
const repo = "https://github.com/Racct/postr",
  $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)],
  app = $("#app");
const val = (n) => $("#" + n).value,
  num = (n) => Number(val(n)),
  field = (name, label, type = "text", value = "", attr = "") =>
    `<label>${label}<input id="${name}" type="${type}" value="${value}" ${attr}></label>`,
  area = (n, l, v = "") =>
    `<label>${l}<textarea id="${n}" maxlength="20000">${v}</textarea></label>`;
const select = (n, l, values) =>
  `<label>${l}<select id="${n}">${values
    .map(([v, t]) => `<option value="${v}">${t}</option>`)
    .join("")}</select></label>`;
const button = (id, label, primary = true) =>
  `<button id="${id}" class="${primary ? "primary" : ""}">${label}</button>`;
const external = (suffix, label) =>
  `<a href="${repo}${suffix}" target="_blank" rel="noopener">${label}</a>`;
const make = (tag, text, cls = "") => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = cls;
  return node;
};
const result = (s) => {
  $("#result").textContent = s;
};
let timer,
  urls = [],
  controller,
  filter = "All tools",
  search = "",
  pending,
  tool;
function toast(s) {
  clearTimeout(timer);
  $("#toast").textContent = s;
  timer = setTimeout(() => ($("#toast").textContent = ""), 4100);
}
function url(blob) {
  const u = URL.createObjectURL(blob);
  urls.push(u);
  return u;
}
function download(blob, name) {
  const a = make("a", "");
  a.href = url(blob);
  a.download = name;
  a.click();
}
function file(text, name, type = "text/plain") {
  download(new Blob([text], { type }), name);
}
function on(name, fn) {
  const b = $("#" + name),
    signal = controller.signal;
  b.onclick = async () => {
    b.disabled = true;
    try {
      await fn(signal);
    } catch (e) {
      if (!signal.aborted) toast(e.message);
    } finally {
      b.disabled = false;
    }
  };
}
function panel(body) {
  $("#content").innerHTML =
    body + '<div id="result" class="result" role="status"></div>';
}
function library() {
  const extras = tools.filter((t) => t[0] !== "crosspost");
  const cats = ["All tools", ...new Set(extras.map((t) => t[2]))];
  app.innerHTML = `<section class="banner extras"><h1>Extras</h1><p>Make something to share.</p></section><div class="next"><a href="#projects">Local projects</a><a href="https://rtdashin.web.app/postr#postr-x">X suggestions ↗</a><a href="https://jellyjelly-postr.racctteam.chatgpt.site/#tips">Creator Tips ↗</a></div><div class="filters"><div class="pills">${cats
    .map((c) => `<button>${c}</button>`)
    .join(
      "",
    )}</div><label class="search"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="#77778b" stroke-width="1.7"><circle cx="8" cy="8" r="6"/><path d="m12 12 6 6"/></svg><input id="search" type="search" placeholder="Search tools" aria-label="Search tools"></label></div><div class="grid" id="cards"></div>`;
  $("#search").value = search;
  const paint = () => {
    all(".pills button").forEach((b) => {
      b.classList.toggle("on", b.textContent === filter);
      b.setAttribute("aria-pressed", String(b.textContent === filter));
    });
    $("#cards").innerHTML =
      extras
        .map(([id, title, cat, desc], i) =>
          (filter === "All tools" || filter === cat) &&
          [id, title, cat, desc]
            .join(" ")
            .toLowerCase()
            .includes(search.trim().toLowerCase())
            ? `<a href="#${id}" class="tile">${art(
                i >= 6 ? i + 2 : i,
              )}<div class="info"><h2>${title}<span aria-hidden="true">↗</span></h2><p>${desc}</p></div></a>`
            : "",
        )
        .join("") ||
      "<p>No matching tools. Try another category or search.</p>";
  };
  all(".pills button").forEach(
    (b) =>
      (b.onclick = () => {
        filter = b.textContent;
        paint();
      }),
  );
  $("#search").oninput = (e) => {
    search = e.target.value;
    paint();
  };
  paint();
}
const storage = "postr.open.projects.v1";
function projects() {
  try {
    return JSON.parse(localStorage.getItem(storage) || "[]");
  } catch {
    return [];
  }
}
function save() {
  const fields = all(
    "#content input:not([type=file]),#content textarea,#content select",
  )
    .filter((x) => x.id)
    .map((e) => [e.id, e.type === "checkbox" ? e.checked : e.value]);
  saveFields(fields, "Project name");
}
function saveFields(fields, label) {
  const title = prompt(label, tool[1])?.trim();
  if (!title) return;
  const data = {
    title: title.slice(0, 80),
    key: tool[0],
    fields,
    created: Date.now(),
  };
  localStorage.setItem(
    storage,
    JSON.stringify([data, ...projects()].slice(0, 100)),
  );
  toast("Saved on this device. Keep the original media files.");
}
function list() {
  app.innerHTML =
    '<div class="pane"><section class="banner"><h1>Local projects</h1></section><p>Your last 100 saves in this browser. Text and settings stay on this device. Select media again when reopening a project.</p><div id="list" class="panel"></div></div>';
  if (!projects().length) $("#list").innerHTML = "No local projects yet.";
  projects().forEach((p, i) => {
    const row = make("div", "", "entry"),
      r = make("div", "", "row"),
      open = make("button", "Open"),
      del = make("button", "Delete");
    r.append(make("strong", p.title), open, del);
    row.append(
      r,
      make(
        "small",
        (p.key === "calendar"
          ? "Legacy calendar"
          : tools.find((t) => t[0] === p.key)?.[1]) +
          " · " +
          (new Map(p.fields).get("when")
            ? "Planned " +
              new Date(new Map(p.fields).get("when")).toLocaleString()
            : new Date(p.created).toLocaleString()),
      ),
    );
    $("#list").append(row);
    open.onclick = () => {
      if (p.key === "calendar" || (p.key === "crosspost" && !new Map(p.fields).has("destinations")))
        return file(JSON.stringify(p), "saved-draft.json");
      pending = p;
      location.hash = p.key;
    };
    del.onclick = () => {
      if (confirm("Remove this saved project?")) {
        localStorage.setItem(
          storage,
          JSON.stringify(projects().filter((_, j) => j !== i)),
        );
        list();
      }
    };
  });
}
function guide() {
  app.innerHTML = `<div class="pane"><section class="banner"><h1>Help</h1></section><p>Independent, open-source tools for JellyJelly creators.</p><section class="panel"><h2>Start with your own media</h2><p>Choose a video or recording you have permission to use. Editing happens here in your browser. Keep this tab visible during export. A recent desktop Chromium browser works best for recording.</p><h2>Install Postr</h2><p>Open Postr online first. Choose Install Postr when available or use Add to Home Screen in your browser’s Share menu. Open the installed app online once before relying on it offline. Reconnect to publish and check accounts.</p><h2>Save your work</h2><p>Save project keeps text and settings in this browser, including any links you enter. Saved text is visible to anyone using this browser profile. Delete projects on shared computers. Media files stay outside project storage.</p><h2>Automatic posting</h2><p>Sign in to Postr by phone, verify your JellyJelly account and connect each destination. Review and enable supported accounts. Check History for confirmed results. X suggestions open in X for your approval.</p><h2>Make it yours</h2><p>${external(
    "",
    "Fork the repository",
  )} and run these commands with Node 20 or newer.</p><pre>git clone https://github.com/Racct/postr.git
cd postr
npm start</pre><p>Edit web/app.js for tools, web/art.js for illustrations and web/style.css for the theme. Run npm test before sharing a change.</p><a class="btn primary" href="${repo}" target="_blank" rel="noopener">View on GitHub</a></section></div>`;
}
function outputMedia(blob, tag, name) {
  const player = make(tag, "");
  player.controls = true;
  player.src = url(blob);
  const a = make("a", "Download " + name, "btn primary");
  a.download = name;
  a.href = player.src;
  $("#result").replaceChildren(player, a);
}
function videoTool(multiple) {
  const savedTimes = new Map(pending?.fields || []);
  panel(
    (multiple
      ? select(
          "template",
          "Story brief",
          templates.map((t) => [t.id, t.title]),
        ) + '<p id="brief"></p>'
      : "") +
      field(
        "files",
        multiple ? "Choose videos in sequence" : "Choose video",
        "file",
        "",
        'accept="video/*" ' + (multiple ? "multiple" : ""),
      ) +
      '<div id="clips"></div>' +
      select("shape", "Center crop", [
        ["tall", "Vertical · 9:16"],
        ["square", "Square · 1:1"],
        ["wide", "Landscape · 16:9"],
      ]) +
      button("go", "Export video") +
      '<p class="note">Up to 5 minutes total. Recording takes place in real time. Keep this tab visible.</p>',
  );
  if (multiple) {
    $("#template").onchange = () =>
      ($("#brief").textContent = templates.find(
        (t) => t.id === val("template"),
      ).brief);
    $("#template").onchange();
  }
  $("#files").onchange = () => {
    const files = [...$("#files").files];
    if (files.length > 12) {
      toast("Choose up to 12 clips.");
      return;
    }
    $("#clips").replaceChildren();
    files.forEach((f, i) => {
      const row = make("article", "", "entry"),
        v = make("video", "");
      v.src = url(f);
      v.controls = true;
      v.preload = "metadata";
      v.playsInline = true;
      const r = make("div", "", "row");
      r.append(make("strong", f.name));
      if (multiple) {
        for (const [title, swap] of [
          ["Earlier", () => row.previousElementSibling?.before(row)],
          ["Later", () => row.nextElementSibling?.after(row)],
          [
            "Remove",
            () => {
              v.pause();
              row.remove();
            },
          ],
        ]) {
          const b = make("button", title);
          b.onclick = swap;
          r.append(b);
        }
      }
      const times = make("div", "", "split");
      times.innerHTML =
        field("from" + i, "Start (s)", "number", "0", 'step="0.1" min="0"') +
        field("to" + i, "End (s)", "number", "", 'step="0.1" min="0"');
      v.onloadedmetadata = () => {
        const [a, b] = times.querySelectorAll("input");
        a.value = savedTimes.get(a.id) ?? 0;
        b.value = Math.min(
          savedTimes.get(b.id) ?? Infinity,
          Math.floor(v.duration * 1000) / 1000,
        );
      };
      v.onerror = () => toast("This browser cannot play the selected video.");
      row.append(r, v, times);
      $("#clips").append(row);
    });
  };
  on("go", async (signal) => {
    const rows = all("#clips article").map((r) => {
      const [a, b] = r.querySelectorAll("input");
      return { video: r.querySelector("video"), start: a.value, end: b.value };
    });
    result("Preparing video…");
    try {
      const blob = await cut(rows, val("shape"), result, signal);
      if (!signal.aborted)
        outputMedia(
          blob,
          "video",
          "postr." + (blob.type.includes("mp4") ? "mp4" : "webm"),
        );
    } catch (e) {
      if (!signal.aborted) result("");
      throw e;
    }
  });
}
function captions() {
  panel(
    field("video", "Optional reference video", "file", "", 'accept="video/*"') +
      '<video controls hidden id="ref"></video>' +
      area(
        "lines",
        "One cue per line · start seconds | end seconds | text",
        "0 | 2 | A new day\n2 | 5 | A new story",
      ) +
      '<div class="actions">' +
      button("srt", "Download SRT") +
      button("vtt", "Download WebVTT", false) +
      "</div>",
  );
  $("#video").onchange = () => {
    if ($("#video").files[0]) {
      $("#ref").src = url($("#video").files[0]);
      $("#ref").hidden = false;
    }
  };
  for (const type of ["srt", "vtt"])
    on(type, () => {
      let last = 0;
      const stamp = (t) =>
        subtitleFile("x", { start: 0, end: t })
          .split(" --> ")[1]
          .split("\n")[0]
          .replace(",", type === "srt" ? "," : ".");
      const lines = val("lines")
        .trim()
        .split("\n")
        .map((line, i) => {
          const [a, b, ...rest] = line.split("|"),
            t = rest.join("|").trim(),
            range = clipRange(a, b, $("#ref").duration || 86400);
          if (!range || !t || range.start < last || t.includes("-->"))
            throw Error("Check timing and text on line " + (i + 1));
          last = range.end;
          return (
            i +
            1 +
            "\n" +
            stamp(range.start) +
            " --> " +
            stamp(range.end) +
            "\n" +
            t +
            "\n"
          );
        });
      file(
        (type === "vtt" ? "WEBVTT\n\n" : "") + lines.join("\n"),
        "captions." + type,
      );
      result(lines.length + " cues exported.");
    });
}
function song() {
  panel(
    select(
      "preset",
      "Starting sound",
      PRESETS.map((p) => [p.id, p.name]),
    ) +
      '<div class="split">' +
      field("bpm", "Tempo (BPM)", "number", "124", 'min="60" max="180"') +
      select("length", "Length", [
        ["15", "15 seconds"],
        ["60", "60 seconds"],
      ]) +
      '</div><div class="actions">' +
      ["drums", "bass", "keys", "pad"]
        .map(
          (k) => `<label><input type="checkbox" id="${k}" checked>${k}</label>`,
        )
        .join("") +
      "</div>" +
      field(
        "sample",
        "Optional opening sample",
        "file",
        "",
        'accept="audio/*,video/*"',
      ) +
      button("go", "Render track"),
  );
  $("#preset").onchange = () =>
    ($("#bpm").value = PRESETS.find((p) => p.id === val("preset")).bpm);
  on("go", async (signal) => {
    const s = createSong(val("preset")),
      sample = $("#sample").files[0];
    s.duration = num("length");
    s.bpm = num("bpm");
    if (s.bpm < 60 || s.bpm > 180)
      throw Error("Set the tempo between 60 and 180 BPM.");
    s.tracks = s.tracks.filter((t) => $("#" + t.kind).checked);
    if (!s.tracks.length && !sample)
      throw Error("Choose an instrument or a sample.");
    const player = new SongAudio();
    try {
      let song = s;
      if (sample) {
        const key = id(),
          buffer = await player.decode(key, sample);
        song = addSource(s, {
          id: key,
          name: "Sample",
          duration: buffer.duration,
          local: true,
        });
      }
      const audio = await renderSong(song, player.buffers);
      if (!signal.aborted) outputMedia(encodeWav(audio), "audio", "song.wav");
    } finally {
      player.close();
    }
  });
}
function mixer() {
  panel(
    ["Voice", "Backing track"]
      .map(
        (t, i) =>
          field("sound" + i, t, "file", "", 'accept="audio/*,video/*"') +
          field(
            "vol" + i,
            t + " volume",
            "range",
            i ? "30" : "80",
            'min="0" max="100"',
          ),
      )
      .join("") +
      field(
        "delay",
        "Backing track delay (s)",
        "number",
        "0",
        'min="0" step="0.1"',
      ) +
      button("go", "Mix audio"),
  );
  on("go", async (signal) => {
    const blob = await mix(
      [0, 1].map((i) => $("#sound" + i).files[0]),
      [num("vol0"), num("vol1")],
      num("delay"),
    );
    if (!signal.aborted) outputMedia(blob, "audio", "mix.wav");
  });
}
function writing() {
  panel(
    area("draft", "Draft") +
      field("limit", "Characters per post", "number", "280") +
      button("go", "Download thread"),
  );
  function parts() {
    return splitThread(val("draft"), num("limit"));
  }
  const paint = () => {
    try {
      const a = parts();
      result(a.length ? "" : "Start typing to preview your thread.");
      a.forEach((text, i) => {
        const el = make("section", "", "entry");
        el.append(
          make(
            "small",
            "Post " + (i + 1) + " · " + [...text].length + " characters",
          ),
          make("div", text),
        );
        $("#result").append(el);
      });
    } catch (e) {
      result(e.message);
    }
  };
  $("#draft").oninput = $("#limit").oninput = paint;
  paint();
  on("go", () => {
    const a = parts();
    if (!a.length) throw Error("Write a draft first.");
    file(a.join("\n\n"), "thread.txt");
  });
}
function crosspost() {
  panel(`<section class="quick" aria-labelledby="create-title">
    <div class="row spread"><h2 id="create-title">Where do you want to post?</h2><button id="all" class="link">Select all</button></div>
    <p>No sign-in needed here. Review your post, then publish in each app.</p>
    <div class="networks" role="group" aria-label="Destinations">${destinations.map((p, i) =>
      `<label><input type="checkbox" value="${p}" aria-label="${p}"><span class="net n${i}" aria-hidden="true">${["◎", "♪", "▶", "f", "@", "in", "𝕏"][i]}</span>${p}</label>`
    ).join("")}</div>
    <label>Caption<textarea id="caption" maxlength="20000" placeholder="What would you like to share?"></textarea></label>
    <details id="custom" hidden><summary>Customize captions by platform</summary><p>Leave a field blank to use your main caption.</p>
      ${destinations.map(p => area("caption-" + p, p + " caption")).join("")}</details>
    <div class="split">
      <label>Public link (optional)<input type="url" id="media" placeholder="https://…" aria-describedby="link-help"></label>
      <label>Photo or video (optional)<input id="original" type="file" accept="image/*,video/*" aria-describedby="link-help"></label>
    </div>
    <p id="link-help">Use a public HTTPS link without tracking parameters. Files stay on this device until you share them.</p>
    <div id="attachment" hidden><div id="player"></div><button id="remove" class="link">Remove file</button></div>
    <div class="actions"><button id="go" class="primary">Review post</button><button id="draft">Save draft</button>
      <a class="drafts" href="#projects">My drafts</a><button id="remember" class="link">Save destinations</button>
      <button id="forget" class="link">Forget choices</button></div>
    <div id="review" hidden tabindex="-1" aria-label="Post review"></div></section>
    <div class="sourceCard"><div class="sourceIcon" aria-hidden="true">▶</div>
      <div><h2>Schedule YouTube Shorts</h2><p>Sign in to Business Shorts, connect your channel and choose when to publish. Google’s review is in progress, so access may be limited.</p></div>
      <a class="btn start" href="https://rtdashin.web.app/postr?studio=shorts" target="_blank" rel="noopener noreferrer">Open Business Shorts</a></div>
    <div class="sourceCard"><div class="sourceIcon" aria-hidden="true">✦</div>
      <div><h2>Automate JellyJelly posts</h2><p>Sign in by phone and verify your JellyJelly profile to request access. Each account needs provider approval and your posting consent.</p></div>
      <a class="btn start" href="https://rtdashin.web.app/postr" target="_blank" rel="noopener noreferrer">Connections &amp; schedules</a></div>
    <div class="next"><a href="https://rtdashin.web.app/postr#postr-activity" target="_blank" rel="noopener noreferrer">Posting history</a>
      <a href="https://rtdashin.web.app/postr#postr-x" target="_blank" rel="noopener noreferrer">X suggestions</a></div>`);
  const prefs = "postr.destinations.v1", inputs = all(".networks input");
  const selected = () => inputs.filter(e => e.checked).map(e => e.value);
  const review = $("#review"), picker = $("#original");
  function invalidate() {
    review.hidden = true;
    review.replaceChildren();
    const names = selected();
    $("#all").textContent = names.length === inputs.length ? "Clear all" : "Select all";
    $("#custom").hidden = !names.length;
    for (const p of destinations) {
      const box = $("#caption-" + p);
      box.parentElement.hidden = !names.includes(p);
    }
  }
  function choose(names) {
    for (const el of inputs) el.checked = names.includes(el.value);
    invalidate();
  }
  if (pending?.key === "crosspost") {
    const fields = new Map(pending.fields);
    for (const id of ["caption", "media", ...destinations.map(p => "caption-" + p)])
      $("#" + id).value = fields.get(id) || "";
    choose(readPlatforms(fields.get("destinations")));
    $("#custom").open = selected().some(p => val("caption-" + p));
    if (fields.get("hadFile")) {
      $("#link-help").textContent = "This draft used a file. Select the original again if you want to share it.";
    }
    pending = null;
  } else {
    try { choose(readPlatforms(localStorage.getItem(prefs))); } catch { choose([]); }
  }
  $(".quick").addEventListener("input", invalidate);
  on("all", () => choose(selected().length === inputs.length ? [] : destinations));
  on("remember", () => {
    if (!selected().length) throw Error("Choose at least one destination.");
    localStorage.setItem(prefs, JSON.stringify(selected()));
    toast("Destinations saved in this browser.");
  });
  on("forget", () => {
    localStorage.removeItem(prefs);
    choose([]);
    toast("Destination preferences cleared.");
  });
  on("draft", () => {
    const names = selected();
    const fields = ["caption", "media", ...names.map(p => "caption-" + p)].map(id => [id, val(id)]);
    if (val("media").trim()) prepareReview("", val("media"), names.length ? names : destinations);
    if (!fields.some(([, v]) => v.trim())) throw Error("Add some text or a link first. Files aren’t saved.");
    fields.push(["destinations", JSON.stringify(names)], ["hadFile", !!picker.files[0]]);
    saveFields(fields, "Save text and links in this browser? Anyone using this profile can read them. Name your draft");
  });
  let objectUrl;
  function attachment() {
    invalidate();
    const original = picker.files[0];
    if (original) $("#link-help").textContent = "Files stay on this device until you share them.";
    const player = $("#player");
    player.replaceChildren();
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      urls = urls.filter(u => u !== objectUrl);
      objectUrl = null;
    }
    $("#attachment").hidden = !original;
    if (!original) return;
    if (!/^(image|video)\//.test(original.type) || !original.size) {
      picker.value = "";
      $("#attachment").hidden = true;
      return toast("Choose a non-empty photo or video.");
    }
    const isVideo = original.type.startsWith("video/");
    const media = make(isVideo ? "video" : "img", "");
    if (isVideo) { media.controls = true; media.playsInline = true; media.preload = "metadata"; }
    else media.alt = "Selected photo";
    media.onerror = () => {
      if (player.contains(media)) player.replaceChildren(make("p", "No preview in this browser. Check the original file before uploading."));
    };
    objectUrl = url(original);
    media.src = objectUrl;
    player.append(media);
  }
  picker.onchange = attachment;
  on("remove", () => { picker.value = ""; attachment(); });
  on("go", () => {
    invalidate();
    const original = picker.files[0];
    const captions = Object.fromEntries(selected().map(p => [p, val("caption-" + p)]));
    const {job, rows} = prepareReview(val("caption"), val("media"), selected(), {hasFile: !!original, captions});
    review.hidden = false;
    review.append(make("h2", "Review before sharing"),
      make("p", "Check the account and audience in each app. Opening a link can pass text or a URL to that platform. Only the app can confirm publication."));
    if (original) review.append(make("p", original.name + " · Platform links can’t attach a file. Share it from your device where supported or upload the original in each app."));
    for (const row of rows) {
      const {platform, text, instruction, paste} = row;
      const section = make("section", "", "handoff");
      const heading = make("h3", platform);
      const open = make("a", "Open " + platform, "btn primary");
      open.href = row.url;
      open.target = "_blank";
      open.rel = "noopener noreferrer";
      const actions = make("div", "", "actions");
      const preview = make("textarea", "");
      preview.readOnly = true;
      preview.value = text;
      preview.setAttribute("aria-label", platform + " text");
      section.append(heading);
      if (text) section.append(preview);
      section.append(make("p", instruction));
      if (original?.type.startsWith("image/") && platform === "YouTube")
        section.append(make("p", "This file is a photo. Choose a video for a YouTube upload."));
      if (text) {
        const copy = make("button", paste && paste !== text ? "Copy caption" : "Copy text");
        const value = paste || text;
        copy.onclick = async () => {
          try { await navigator.clipboard.writeText(value); toast("Copied for " + platform + "."); }
          catch { preview.focus(); preview.select(); preview.setSelectionRange(0, value.length); toast("Text selected. Use Copy on your device."); }
        };
        actions.append(copy);
      }
      const payload = original?.type.startsWith("image/") && platform === "YouTube" ? null : sharePayload(navigator, text, original);
      if (payload) {
        const share = make("button", original ? payload.text ? "Share file and text" : "Share file" : "Share text");
        share.onclick = async () => {
          try { await navigator.share(payload); }
          catch (e) { if (e.name !== "AbortError") toast("Open the app to share manually."); }
        };
        actions.append(share);
      }
      actions.append(open);
      section.append(actions);
      review.append(section);
    }
    if (job) {
      const advanced = make("details", "");
      const exportButton = make("button", "Download queue job");
      exportButton.onclick = () => file(JSON.stringify(job, null, 2), "postr-job.json", "application/json");
      const docs = make("a", "Setup instructions");
      docs.href = repo + "#optional-self-hosted-queue";
      docs.target = "_blank";
      docs.rel = "noopener";
      advanced.append(make("summary", "Use a self-hosted connector"), make("p", "Approve this job on your own server. Downloading does not submit it. Use a media URL from storage your connector trusts."), exportButton, docs);
      review.append(advanced);
    }
    review.focus();
    review.scrollIntoView({block:"start"});
  });
}
function engage() {
  panel(
    area(
      "inbox",
      "Comments · one per line",
      "Can you share the full clip?\nLove this setup!",
    ) + button("go", "Prepare replies"),
  );
  const replies = new Map();
  on("go", () => {
    const lines = val("inbox")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length || lines.length > 100)
      throw Error("Paste 1 to 100 comments.");
    result("");
    const rows = lines.map((comment, i) => {
      const row = make("div", "", "entry"),
        reply = make("textarea", ""),
        label = make("label", comment);
      reply.id = "reply" + i;
      reply.value =
        replies.get(i + comment) ??
        (comment.endsWith("?")
          ? "Thanks for asking! "
          : "Thanks for watching!");
      reply.oninput = () => replies.set(i + comment, reply.value);
      label.append(reply);
      row.append(label);
      $("#result").append(row);
      return { comment, reply };
    });
    const b = make("button", "Export drafts", "primary");
    b.onclick = () =>
      file(
        rows
          .map(({ comment, reply }) => comment + "\n" + reply.value)
          .join("\n\n"),
        "replies.txt",
      );
    $("#result").append(b);
  });
}
function analytics() {
  panel(
    area(
      "stats",
      "Post, views, likes, comments, shares",
      "Launch,1200,96,8,10\nBehind the scenes,750,80,12,4",
    ) + button("go", "Compare posts"),
  );
  on("go", () => {
    const rows = metrics(val("stats"));
    if (!rows.length) throw Error("Add a post.");
    result("Actions per view · likes, comments and shares combined\n");
    const max = Math.max(1, ...rows.map((r) => r.rate));
    for (const row of rows) {
      const b = make("div", "", "bar");
      b.style.width = (100 * row.rate) / max + "%";
      $("#result").append(
        make(
          "div",
          row.name +
            " · " +
            (row.rate === null ? "No views" : row.rate.toFixed(2) + "%") +
            " · " +
            row.actions +
            " actions",
        ),
        b,
      );
    }
  });
}
function tips() {
  panel(
    '<p><a class="btn primary" href="https://jellyjelly-postr.racctteam.chatgpt.site/#tips">Open Creator Tips →</a></p><p>Campaign settings, spending and receipts are available to authorized operators. The calculator below only previews a split.</p>' +
      field("amount", "Budget in dollars", "number", "100", 'step=".01"') +
      area("weights", "Creator | weight", "Creator A | 2\nCreator B | 1") +
      button("go", "Calculate split") +
      '<p class="note">Preview only. No money moves.</p>',
  );
  on("go", () => {
    const rows = val("weights")
      .trim()
      .split("\n")
      .map((l) => l.split("|").map((x) => x.trim()));
    if (
      rows.some((r) => r.length !== 2 || !r[0]) ||
      !/^\d+(\.\d{1,2})?$/.test(val("amount"))
    )
      throw Error("Check the budget and weights.");
    const cents = splitBudget(
      Math.round(num("amount") * 100),
      rows.map((r) => Number(r[1])),
    );
    result(
      rows
        .map(([name], i) => name + " · $" + (cents[i] / 100).toFixed(2))
        .join("\n"),
    );
  });
}
function trader() {
  panel(
    area(
      "prices",
      "Prices from oldest to newest",
      "10, 13, 11, 15, 16, 17, 14, 12, 11, 14, 16, 13",
    ) +
      '<div class="split">' +
      field("cash", "Virtual dollars", "number", "1000") +
      field("window", "Moving average window", "number", "3") +
      "</div>" +
      button("go", "Run simulation") +
      '<p class="note">Buy above the previous average and sell below it at the following price. No fees, real trades or wallet connection.</p>',
  );
  on("go", () => {
    const { value, trades } = simulate(
      val("prices")
        .trim()
        .split(/[,\s]+/)
        .map(Number),
      num("cash"),
      num("window"),
    );
    result(
      "Final virtual value · $" +
        value.toFixed(2) +
        "\n" +
        trades
          .map(([n, t, p]) => "Step " + n + " · " + t + " at " + p)
          .join("\n"),
    );
  });
}
function render() {
  controller?.abort();
  controller = new AbortController();
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
  const key = location.hash.slice(1) || "crosspost";
  tool = tools.find((t) => t[0] === key);
  for (const a of all("nav a"))
    a.classList.toggle(
      "active",
      a.hash === "#" + (tool && key !== "crosspost" ? "tools" : key),
    );
  document.title = (tool?.[1] || "JellyJelly creator tools") + " · Postr";
  if (key === "projects") list();
  else if (key === "guide") guide();
  else if (!tool) library();
  else {
    if (key === "crosspost")
      app.innerHTML =
        '<div class="compose"><section class="banner"><h1>One post.<br>Seven apps.</h1></section><section class="panel" id="content"></section></div>';
    else
      app.innerHTML = `<div class="pane"><div class="row topline"><a href="#tools">‹ All tools</a>${button(
        "save",
        "Save project",
        false,
      )}</div><h1>${tool[1]}</h1><p>${
        tool[3]
      }</p><section class="panel" id="content"></section><p class="note">Files stay on your device. Save project stores text and settings only. ${external(
        "/tree/main/web",
        "View source",
      )}</p></div>`;
    const run = {
      clip: () => videoTool(false),
      compile: () => videoTool(true),
      captions,
      song,
      mix: mixer,
      writing,
      crosspost,

      engage,
      analytics,
      tips,
      trader,
    };
    run[key]();
    if (key !== "crosspost") on("save", save);
    if (pending?.key === key) {
      if (key === "engage") {
        $("#inbox").value =
          pending.fields.find((a) => a[0] === "inbox")?.[1] || "";
        $("#go").click();
      }
      for (const [id, v] of pending.fields) {
        const e = document.getElementById(id);
        if (!e || !$("#content").contains(e) || e.type === "file") continue;
        if (e.type === "checkbox") e.checked = v;
        else e.value = v;
        e.dispatchEvent(new Event("input"));
      }
      if (key === "compile") $("#template").onchange();
      pending = null;
    }
  }
  window.scrollTo(0, 0);
}
// Some browsers miss the online event after reopening a cached document.
// Recheck only the local connectivity flag while the notice is visible.
let offlineCheck;
function connection() {
  clearTimeout(offlineCheck);
  $("#offline").hidden = navigator.onLine;
  if (!navigator.onLine && !document.hidden) offlineCheck = setTimeout(connection, 1500);
}
document.addEventListener("visibilitychange", connection);
connection();
window.addEventListener("offline", connection);
window.addEventListener("online", connection);
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  const install = $("#install");
  install.hidden = false;
  install.onclick = async () => {
    install.hidden = true;
    install.onclick = null;
    try { await event.prompt(); }
    catch { toast("Use the install option in your browser menu."); }
  };
});
window.addEventListener("appinstalled", () => { $("#install").hidden = true; });
if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("./offline.js").catch(() => {
    // Private browsing or disabled storage can still use the live editor.
  });
}

window.addEventListener("hashchange", render);
render();
