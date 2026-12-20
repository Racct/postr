export function activeVideoClip(song, seconds) {
  const beat = (seconds * song.bpm) / 60;
  const solo = song.tracks.some((t) => t.solo);
  return song.tracks
    .filter((t) => t.kind === "sample" && !t.mute && (!solo || t.solo))
    .flatMap((t) => t.clips)
    .filter((c) => c.beat <= beat && c.beat + c.length > beat)
    .sort((a, b) => b.beat - a.beat)[0];
}
// MediaRecorder's streaming WebM omits duration. Add it to Segment/Info so
// downloaded songs have a finite duration in players (no re-encoding needed).
export async function finalizeWebm(blob, duration, { normalizeDuration = false } = {}) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const element = (at) => {
    const start = at;
    let idWidth = 1;
    while (idWidth < 4 && !(bytes[at] & (0x80 >> (idWidth - 1)))) idWidth++;
    let id = 0;
    for (let i = 0; i < idWidth; i++) id = id * 256 + bytes[at++];
    let sizeWidth = 1;
    while (sizeWidth < 8 && !(bytes[at] & (0x80 >> (sizeWidth - 1)))) sizeWidth++;
    let size = bytes[at] & (0xff >> sizeWidth);
    at++;
    for (let i = 1; i < sizeWidth; i++) size = size * 256 + bytes[at++];
    return { id, start, idWidth, sizeWidth, data: at, size, end: Math.min(bytes.length, at + size) };
  };
  let segment;
  for (let at = 0; at < bytes.length; ) {
    const e = element(at);
    if (e.id === 0x18538067) {
      segment = e;
      break;
    }
    if (e.end <= at) return blob;
    at = e.end;
  }
  if (!segment) return blob;
  let info;
  for (let at = segment.data; at < segment.end; ) {
    const e = element(at);
    if (e.id === 0x1549a966) {
      info = e;
      break;
    }
    if (e.end <= at) return blob;
    at = e.end;
  }
  if (!info) return blob;
  let scale = 1000000;
  let durationField;
  for (let at = info.data; at < info.end; ) {
    const e = element(at);
    if (e.id === 0x4489) {
      if (!normalizeDuration) return blob;
      durationField = e;
    }
    if (e.id === 0x2ad7b1) {
      scale = 0;
      for (let i = e.data; i < e.end; i++) scale = scale * 256 + bytes[i];
    }
    if (e.end <= at) return blob;
    at = e.end;
  }
  const durationTicks = (duration * 1e9) / scale;
  if (durationField) {
    // Replace the recorded duration without moving clusters or changing offsets.
    const { data, size, end } = durationField;
    if (end > info.end || end - data !== size || (size !== 4 && size !== 8)) return blob;
    const view = new DataView(bytes.buffer);
    if (size === 4) view.setFloat32(data, durationTicks, false);
    else view.setFloat64(data, durationTicks, false);
    return new Blob([bytes], { type: blob.type });
  }
  // The browser writes an unknown-length Segment with Info before any clusters.
  // Leave other muxers untouched; shifting a SeekHead would invalidate offsets.
  const following = element(info.end);
  if (
    following.id !== 0x1654ae6b ||
    segment.end !== bytes.length ||
    segment.size < bytes.length ||
    info.size + 11 >= 127
  )
    return blob;
  const durationElement = new Uint8Array(11);
  durationElement.set([0x44, 0x89, 0x88]);
  new DataView(durationElement.buffer).setFloat64(3, durationTicks, false);
  return new Blob(
    [
      bytes.slice(0, info.start + info.idWidth),
      new Uint8Array([0x80 | (info.size + 11)]),
      bytes.slice(info.data, info.end),
      durationElement,
      bytes.slice(info.end),
    ],
    { type: blob.type },
  );
}
export async function exportSongVideo(song, audioBuffer, blobs, { signal, progress = () => {} } = {}) {
  const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/mp4"].find(
    (type) => window.MediaRecorder?.isTypeSupported(type),
  );
  if (!mimeType || !HTMLCanvasElement.prototype.captureStream)
    throw new Error(
      "Video export needs a browser with canvas recording, such as Chrome. WAV export is still available.",
    );
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 1280;
  const draw = canvas.getContext("2d");
  const videos = new Map();
  const urls = [];
  let ctx;
  let stream;
  let recorder;
  let frame;
  let audio;
  const aborted = () => {
    if (signal?.aborted) throw new Error("Export cancelled.");
  };
  try {
    for (const source of song.sources.filter((s) => s.type === "video")) {
      aborted();
      const blob = blobs.get(source.id);
      if (!blob) throw new Error(`Load ${source.name} before exporting video.`);
      const video = document.createElement("video");
      const url = URL.createObjectURL(blob);
      urls.push(url);
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      await new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Could not prepare video: ${source.name}.`)),
          12000,
        );
        video.onloadeddata = () => {
          clearTimeout(timer);
          resolve();
        };
        video.onerror = () => {
          clearTimeout(timer);
          reject(new Error(`Could not read video: ${source.name}.`));
        };
        video.src = url;
      });
      videos.set(source.id, video);
    }
    aborted();
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    await ctx.resume();
    const destination = ctx.createMediaStreamDestination();
    audio = ctx.createBufferSource();
    audio.buffer = audioBuffer;
    audio.connect(destination);
    draw.fillStyle = "#111b22";
    draw.fillRect(0, 0, 720, 1280);
    stream = canvas.captureStream(30);
    destination.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5000000 });
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    await new Promise((resolve, reject) => {
      let failure;
      let settled = false;
      const fail = (error) => {
        if (settled) return;
        failure = error;
        if (recorder.state !== "inactive") recorder.stop();
        else {
          settled = true;
          reject(error);
        }
      };
      const abort = () => fail(new Error("Export cancelled."));
      const visibility = () => {
        if (document.hidden)
          fail(
            new Error(
              "Video export paused because the tab was hidden. Keep Song Studio visible and export again.",
            ),
          );
      };
      signal?.addEventListener("abort", abort, { once: true });
      document.addEventListener("visibilitychange", visibility);
      recorder.onerror = () =>
        fail(new Error("The browser could not finish this video. Try WAV or another browser."));
      recorder.onstop = () => {
        settled = true;
        signal?.removeEventListener("abort", abort);
        document.removeEventListener("visibilitychange", visibility);
        failure ? reject(failure) : resolve();
      };
      recorder.start(1000);
      const start = ctx.currentTime;
      audio.start(start);
      audio.onended = () => {
        if (recorder.state !== "inactive") recorder.stop();
      };
      let currentId = "";
      const paint = () => {
        if (settled || failure) return;
        try {
          const seconds = Math.max(0, ctx.currentTime - start);
          const clip = activeVideoClip(song, seconds);
          const source = song.sources.find((s) => s.id === clip?.sourceId);
          const video = videos.get(source?.id);
          draw.fillStyle = "#101c24";
          draw.fillRect(0, 0, 720, 1280);
          if (video && clip) {
            const rate = 2 ** (clip.pitch / 12);
            const elapsed = (seconds - (clip.beat * 60) / song.bpm) * rate;
            const target =
              clip.offset + (clip.reverse ? ((clip.length * 60) / song.bpm) * rate - elapsed : elapsed);
            if (clip.id !== currentId) {
              videos.forEach((v) => v.pause());
              currentId = clip.id;
              video.currentTime = Math.max(0, Math.min(video.duration - 0.01, target));
              video.playbackRate = rate;
              if (!clip.reverse)
                video
                  .play()
                  .catch(() => fail(new Error("The source video could not play during export.")));
            }
            if ((clip.reverse || Math.abs(video.currentTime - target) > 0.12) && !video.seeking)
              video.currentTime = Math.max(0, Math.min(video.duration - 0.01, target));
            if (video.readyState >= 2) {
              const scale = Math.max(720 / video.videoWidth, 1080 / video.videoHeight);
              draw.drawImage(
                video,
                (720 - video.videoWidth * scale) / 2,
                (1080 - video.videoHeight * scale) / 2,
                video.videoWidth * scale,
                video.videoHeight * scale,
              );
            }
          } else {
            if (currentId) {
              videos.forEach((v) => v.pause());
              currentId = "";
            }
            const gradient = draw.createRadialGradient(360, 520, 10, 360, 520, 560);
            gradient.addColorStop(0, "#6e9988");
            gradient.addColorStop(1, "#142530");
            draw.fillStyle = gradient;
            draw.fillRect(0, 0, 720, 1080);
            const samples = audioBuffer.getChannelData(0);
            const at = Math.floor(seconds * audioBuffer.sampleRate);
            draw.fillStyle = "#d8eadc";
            for (let i = 0; i < 64; i++) {
              const h = 8 + Math.abs(samples[Math.min(samples.length - 1, at + i * 100)] || 0) * 320;
              draw.fillRect(42 + i * 10, 540 - h / 2, 4, h);
            }
          }
          draw.fillStyle = "#101c24";
          draw.fillRect(0, 1060, 720, 220);
          draw.fillStyle = "#eaf1e9";
          draw.font = "bold 32px sans-serif";
          draw.fillText(song.title.slice(0, 35), 36, 1120, 648);
          draw.font = "20px sans-serif";
          draw.fillStyle = "#a5b8b2";
          draw.fillText(
            source?.creator ? `@${source.creator} · JellyJelly` : "Made in JellyJelly Song Studio",
            36,
            1170,
          );
          draw.fillStyle = "#9ee0b2";
          draw.fillRect(36, 1230, 648 * Math.min(1, seconds / song.duration), 4);
          progress(Math.min(1, seconds / song.duration));
          frame = requestAnimationFrame(paint);
        } catch (error) {
          fail(error);
        }
      };
      paint();
    });
    const blob = new Blob(chunks, { type: mimeType });
    return {
      blob: mimeType.startsWith("video/webm") ? await finalizeWebm(blob, song.duration) : blob,
      extension: mimeType.startsWith("video/mp4") ? "mp4" : "webm",
    };
  } finally {
    cancelAnimationFrame(frame);
    if (recorder?.state === "recording") recorder.stop();
    try {
      audio?.stop();
    } catch (_) {}
    stream?.getTracks().forEach((t) => t.stop());
    await ctx?.close();
    videos.forEach((v) => {
      v.pause();
      v.removeAttribute("src");
      v.load();
    });
    urls.forEach((u) => URL.revokeObjectURL(u));
  }
}
