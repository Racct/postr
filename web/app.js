import { art } from "./art.js";
import {
  deliver,
  shareLink,
  post,
  splitThread,
  metrics,
  splitBudget,
  simulate,
  destinations,
} from "./core.js";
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
    "Write once and choose where to share.",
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
    "Split a budget across creators by weight and preview the amounts.",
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
  app.innerHTML = `<section class="banner extras"><h1>Extras</h1><p>Make something to share.</p></section><div class="filters"><div class="pills">${cats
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
  const title = prompt("Project name", tool[1])?.trim();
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
    '<div class="pane"><section class="banner"><h1>Drafts</h1></section><p>Your last 100 saves in this browser. Text and settings stay on this device. Select media again when reopening a project.</p><div id="list" class="panel"></div></div>';
  if (!projects().length)
    $("#list").innerHTML =
      'No drafts yet. <a href="#crosspost">Write your first post</a>.';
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
      if (p.key === "calendar")
        return file(JSON.stringify(p), "calendar-draft.json");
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
  app.innerHTML = `<div class="pane"><section class="banner"><h1>Help</h1></section><p>Independent, open-source tools for JellyJelly creators.</p><section class="panel"><h2>Start with your own media</h2><p>Choose a video or recording you have permission to use. Editing happens here in your browser. Keep this tab visible during export. A recent desktop Chromium browser works best for recording.</p><h2>Save your work</h2><p>Save project keeps text and settings in this browser, including any links you enter. Saved text is visible to anyone using this browser profile. Delete projects on shared computers. Media files stay outside project storage.</p><h2>Publish on your own terms</h2><p>Review your post, then open each destination and confirm there. For automated delivery, use your own authorized publisher. Drafts do not send automatically. It has no posting credentials or access to Racct accounts. To automate publishing, download a job in Crossposting and follow the ${external(
    "#publishing",
    "publisher instructions",
  )} to run your own delivery service. Each provider needs your own authorization. Tips and trading are simulations.</p><h2>Make it yours</h2><p>${external(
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
let draft;
function crosspost() {
  const marks = ["◎", "♪", "▶", "f", "@", "in", "𝕏"];
  panel(`<div id="editor"><div class="row spread"><strong>Post to</strong><button class="link" id="all">Select all</button></div>
 <div class="networks">${destinations
   .map(
     (p, i) =>
       `<label><input type="checkbox" id="to${p}"><i aria-hidden="true" class="net n${i}">${marks[i]}</i>${p}</label>`,
   )
   .join("")}</div>
 <div class="paper"><textarea id="caption" aria-label="Post text" maxlength="20000" placeholder="What do you want to share?"></textarea>
 <div class="row spread"><div class="row"><button id="link" class="link">＋ Add link</button><button id="later" class="link">◷ Schedule</button></div><small id="count">0</small></div>
 <div id="linkbox" hidden>${field(
   "media",
   "Public media or post link",
   "url",
   "",
   "placeholder='https://…'",
 )}</div>
 <div id="timebox" hidden>${field(
   "when",
   "Publish at · local time",
   "datetime-local",
 )}<small>Requires a connected publisher. Saving a draft alone won’t send it.</small></div></div>
 <div class="row spread bottom">${button("save", "Save draft", false)}${button(
   "go",
   "Review post  →",
 )}</div></div><div id="review" hidden></div>`);
  const selected = () => destinations.filter((p) => $("#to" + p).checked);
  const read = () => ({
    caption: val("caption"),
    platforms: selected(),
    when: val("when"),
    media: val("media").trim(),
  });
  function sync() {
    draft = read();
    $("#count").textContent = Array.from(draft.caption).length + " characters";
    $("#all").textContent =
      draft.platforms.length === destinations.length
        ? "Clear all"
        : "Select all";
    if (draft.media) $("#linkbox").hidden = false;
    if (draft.when) $("#timebox").hidden = false;
  }
  if (draft && !pending) {
    for (const id of ["caption", "when", "media"])
      $("#" + id).value = draft[id];
    for (const p of draft.platforms) $("#to" + p).checked = true;
  }
  $("#content").oninput = sync;
  sync();
  $("#all").onclick = () => {
    const check = selected().length !== destinations.length;
    for (const p of destinations) $("#to" + p).checked = check;
    sync();
  };
  for (const [btn, box, id] of [
    ["link", "linkbox", "media"],
    ["later", "timebox", "when"],
  ]) {
    $("#" + btn).onclick = () => {
      const area = $("#" + box);
      area.hidden = !area.hidden;
      if (area.hidden) $("#" + id).value = "";
      else $("#" + id).focus();
      sync();
    };
  }
  on("save", () => {
    const d = read();
    if (!d.caption.trim()) throw Error("Write a caption first.");
    const fields = [
      ["caption", d.caption],
      ["media", d.media],
      ["when", d.when],
      ...destinations.map((p) => ["to" + p, d.platforms.includes(p)]),
    ];
    const data = {
      key: "crosspost",
      title: d.caption.trim().slice(0, 58),
      fields,
      created: Date.now(),
    };
    localStorage.setItem(
      storage,
      JSON.stringify([data, ...projects()].slice(0, 100)),
    );
    toast("Saved in Drafts on this device.");
  });
  on("go", () => {
    const d = read(),
      job = post(d.caption, d.platforms, d.when, d.media);
    if (job.scheduledAt && Date.parse(job.scheduledAt) <= Date.now())
      throw Error("Choose a future time or turn off scheduling.");
    const view = $("#review");
    $("#editor").hidden = true;
    view.hidden = false;
    view.innerHTML = `<div class="row spread"><strong>Review post</strong><button id="edit">Edit</button></div><div class="result" id="preview"></div><div id="manual"></div>
 <details id="automatic"><summary>Send through my publisher</summary><p>Only use your own trusted connector. It receives the post and must handle scheduling. ${external(
   "#publishing",
   "Setup guide",
 )}</p>
 ${field(
   "endpoint",
   "Publisher URL",
   "url",
   "",
   "placeholder='https://…' autocomplete='off'",
 )}${field(
   "token",
   "Short-lived publisher token",
   "password",
   "",
   "autocomplete='off'",
 )}<small>Never enter a social account password or a platform API key. This token stays out of drafts.</small><div class="actions">${button(
   "send",
   "Send to publisher",
 )}</div><div id="receipts" role="status"></div></details>
 <div class="row spread bottom"><button id="export">Download job</button><button id="reset">New post</button></div>`;
    $("#preview").textContent = [
      job.caption,
      job.media,
      job.platforms.join(" · "),
      job.scheduledAt &&
        "Planned for " + new Date(job.scheduledAt).toLocaleString(),
    ]
      .filter(Boolean)
      .join("\n\n");
    $("#edit").onclick = () => {
      view.replaceChildren();
      view.hidden = true;
      $("#editor").hidden = false;
    };
    $("#reset").onclick = () => {
      if (confirm("Clear this composer and start another post?")) {
        draft = null;
        render();
      }
    };
    $("#export").onclick = () =>
      file(JSON.stringify(job, null, 2), "postr-job.json", "application/json");
    if (job.scheduledAt) $("#automatic").open = true;
    else {
      const manual = $("#manual");
      manual.innerHTML = `<strong>Finish on each platform</strong><p>Open each app and confirm the post there. Paste the caption and attach your media if needed.</p><div class="actions"><button id="copy">Copy caption</button></div>`;
      on("copy", async () => {
        await navigator.clipboard.writeText(job.caption);
        toast("Caption copied");
      });
      if (navigator.share) {
        const local = make("input", "");
        local.type = "file";
        local.accept = "image/*,video/*";
        const mediaLabel = make(
          "label",
          "Optional photo or video for device sharing",
        );
        mediaLabel.append(local);
        if (navigator.canShare) manual.append(mediaLabel);
        const b = make("button", "Share via device");
        b.onclick = async () => {
          const files = [...local.files];
          const data = {
            text: job.caption,
            ...(job.media ? { url: job.media } : {}),
            ...(files.length ? { files } : {}),
          };
          if (navigator.canShare && !navigator.canShare(data))
            return toast(
              "Your device can’t share this combination. Attach the file in the destination app.",
            );
          try {
            await navigator.share(data);
          } catch (e) {
            if (e.name !== "AbortError")
              toast("Open the destination app and share there.");
          }
        };
        $("#copy").after(b);
      }
      for (const p of job.platforms) {
        const row = make("div", "", "row spread entry"),
          a = make("a", "Open " + p + " ↗", "btn"),
          label = make("label", ""),
          check = make("input", "");
        a.href = shareLink(p, job);
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        check.type = "checkbox";
        label.append(check, " Posted");
        row.append(a, label);
        manual.append(row);
      }
    }
    on("send", async (signal) => {
      const endpoint = new URL(val("endpoint"));
      if (job.scheduledAt && Date.parse(job.scheduledAt) <= Date.now())
        throw Error("Update the scheduled time first.");
      if (
        !confirm(
          "Send to " +
            endpoint.origin +
            " for " +
            job.platforms.join(", ") +
            "? Only continue if you trust this publisher and have not already shared this post.",
        )
      )
        return;
      const token = val("token");
      $("#token").value = "";
      const work = deliver(job, endpoint.href, token);
      $("#edit").disabled = $("#reset").disabled = true;
      try {
        const receipts = await work;
        if (signal.aborted) return;
        $("#send").hidden = true;
        for (const [p, ok] of receipts)
          $("#receipts").append(
            make(
              "p",
              p +
                (ok
                  ? " · Accepted by publisher. Verify publication there."
                  : " · Unconfirmed. Check your publisher before retrying."),
            ),
          );
      } finally {
        if (!signal.aborted) $("#edit").disabled = $("#reset").disabled = false;
      }
    });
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
        '<div class="compose"><section class="banner"><h1>One post.<br>Everywhere.</h1></section><section class="panel" id="content"></section></div>';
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
      if (key === "crosspost") $("#content").dispatchEvent(new Event("input"));
    }
  }
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", render);
render();
