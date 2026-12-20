import { clipRange } from "./lib/clips.js";
import { encodeWav } from "./lib/jellySongAudio.js";
import { finalizeWebm } from "./lib/jellySongVideo.js";

export async function mix(files, volume, offset) {
  if (files.length !== 2 || files.some((f) => !f || f.size > 50000000))
    throw Error("Choose two audio files up to 50 MB each.");
  const ctx = new AudioContext();
  try {
    const buffers = await Promise.all(
      files.map(async (f) => ctx.decodeAudioData(await f.arrayBuffer())),
    );
    const duration = Math.max(buffers[0].duration, buffers[1].duration + offset);
    if (duration > 600 || offset < 0 || !Number.isFinite(offset))
      throw Error("Keep the total mix below ten minutes.");
    const out = new OfflineAudioContext(2, Math.ceil(duration * 44100), 44100);
    buffers.forEach((buffer, i) => {
      const s = out.createBufferSource(),
        gain = out.createGain();
      s.buffer = buffer;
      gain.gain.value = volume[i] / 100;
      s.connect(gain).connect(out.destination);
      s.start(i ? offset : 0);
    });
    return encodeWav(await out.startRendering());
  } finally {
    await ctx.close();
  }
}
export async function cut(videos, format, progress, signal) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream)
    throw Error("Use a browser with MediaRecorder and canvas capture.");
  const mime = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((m) =>
    MediaRecorder.isTypeSupported(m),
  );
  if (!mime) throw Error("Video recording is unavailable in this browser.");
  const rows = videos.map(({ video, start, end }) => {
    const range = clipRange(start, end, video.duration);
    if (!video.videoWidth || !range)
      throw Error("Wait for the video to load and check the start and end times.");
    return { video, ...range };
  });
  if (!rows.length) throw Error("Choose a video first.");
  const duration = rows.reduce((sum, r) => sum + r.end - r.start, 0);
  if (duration > 300) throw Error("Choose a total of five minutes or less.");
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] =
    format === "square" ? [720, 720] : format === "wide" ? [1280, 720] : [720, 1280];
  const ctx = canvas.getContext("2d"),
    stream = canvas.captureStream(30),
    audio = new AudioContext(),
    dest = audio.createMediaStreamDestination(),
    chunks = [];
  stream.addTrack(dest.stream.getAudioTracks()[0]);
  const recorder = new MediaRecorder(stream, { mimeType: mime });
  const done = new Promise((resolve, reject) => {
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onstop = resolve;
    recorder.onerror = () => reject(Error("Recording failed."));
  });
  let active;
  try {
    await audio.resume();
    for (let i = 0; i < rows.length; i++) {
      const { video, start, end } = rows[i];
      video.pause();
      active = document.createElement("video");
      active.playsInline = true;
      active.preload = "auto";
      const ready = new Promise((ok, fail) => {
        const timer = setTimeout(() => fail(Error("Could not load this video.")), 15000);
        active.onloadeddata = () => {
          clearTimeout(timer);
          ok();
        };
        active.onerror = () => {
          clearTimeout(timer);
          fail(Error("Unsupported video."));
        };
      });
      active.src = video.src;
      await ready;
      audio.createMediaElementSource(active).connect(dest);
      if (start > 0)
        await new Promise((ok, fail) => {
          const t = setTimeout(() => fail(Error("Could not seek.")), 10000);
          active.onseeked = () => {
            clearTimeout(t);
            ok();
          };
          active.currentTime = start;
        });
      if (signal.aborted) throw Error("Export cancelled.");
      const scale = Math.max(canvas.width / active.videoWidth, canvas.height / active.videoHeight),
        w = active.videoWidth * scale,
        h = active.videoHeight * scale;
      const draw = () => ctx.drawImage(active, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      draw();
      if (i === 0) recorder.start(1000);
      else recorder.resume();
      await active.play();
      const deadline = Date.now() + (end - start + 15) * 1000;
      while (active.currentTime < end && !active.ended) {
        if (signal.aborted || document.hidden || Date.now() > deadline)
          throw Error("Export stopped. Keep this tab visible and try again.");
        draw();
        progress(
          "Recording " +
            (i + 1) +
            " of " +
            rows.length +
            " · " +
            Math.ceil(end - active.currentTime) +
            " s left in clip",
        );
        await new Promise((ok) => setTimeout(ok, 30));
      }
      active.pause();
      active.removeAttribute("src");
      if (i < rows.length - 1) recorder.pause();
    }
    recorder.stop();
    await done;
    if (!chunks.length) throw Error("No video frames were captured.");
    const blob = new Blob(chunks, { type: mime.split(";")[0] });
    return mime.includes("webm") ? await finalizeWebm(blob, duration) : blob;
  } finally {
    active?.pause();
    if (recorder.state !== "inactive") recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
    await audio.close();
  }
}
