import { normalizeSong } from "./jellySongContract.js";

const RATE = 44100;
const db = (value) => 10 ** (value / 20);
const frequency = (pitch) => 440 * 2 ** ((pitch - 69) / 12);
function random(seed = 19) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}
export function waveform(buffer, count = 96) {
  const data = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / count));
  return Array.from({ length: count }, (_, bin) => {
    let peak = 0;
    for (let i = bin * step; i < Math.min(data.length, (bin + 1) * step); i += 16)
      peak = Math.max(peak, Math.abs(data[i]));
    return Math.round(peak * 1000) / 1000;
  });
}
function noise(ctx, seconds, seed = 11, decay = 0) {
  const buffer = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const rand = random(seed);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++)
      data[i] = (rand() * 2 - 1) * (decay ? (1 - i / data.length) ** decay : 1);
  }
  return buffer;
}
function envelope(ctx, target, time, length, volume, attack = 0.006) {
  const amp = ctx.createGain();
  amp.connect(target);
  const end = time + Math.max(0.012, length);
  const rise = Math.min(attack, length / 3);
  amp.gain.setValueAtTime(0, time);
  amp.gain.linearRampToValueAtTime(volume, time + rise);
  amp.gain.exponentialRampToValueAtTime(
    Math.max(0.00001, volume * 0.1),
    Math.max(time + rise, end - 0.01),
  );
  amp.gain.linearRampToValueAtTime(0, end);
  return amp;
}
function drum(ctx, target, note, time, noiseBuffer) {
  const kick = note.pitch === 36;
  const snare = note.pitch === 38;
  const duration = kick ? 0.34 : snare ? 0.18 : note.pitch === 46 ? 0.22 : 0.07;
  const amp = envelope(ctx, target, time, duration, note.velocity * (kick ? 0.9 : snare ? 0.4 : 0.14));
  if (kick) {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(45, time + 0.13);
    osc.connect(amp);
    osc.start(time);
    osc.stop(time + duration);
  } else {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = snare ? 1100 : 6500;
    source.connect(filter);
    filter.connect(amp);
    source.start(time);
    source.stop(time + duration);
    if (snare) {
      const body = ctx.createOscillator();
      body.frequency.value = 185;
      const gain = ctx.createGain();
      gain.gain.value = 0.23;
      body.connect(gain);
      gain.connect(amp);
      body.start(time);
      body.stop(time + duration);
    }
  }
}
function instrument(ctx, target, kind, note, time, length) {
  const amp = envelope(
    ctx,
    target,
    time,
    length + (kind === "pad" ? 0.3 : 0.1),
    note.velocity * (kind === "pad" ? 0.24 : 0.4),
    kind === "pad" ? 0.18 : 0.008,
  );
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 0.5;
  filter.frequency.setValueAtTime(kind === "bass" ? 650 : kind === "pad" ? 2100 : 4800, time);
  filter.frequency.exponentialRampToValueAtTime(
    kind === "bass" ? 160 : 900,
    time + Math.max(0.02, length),
  );
  filter.connect(amp);
  const layers =
    kind === "keys"
      ? [
          [1, 1, "sine"],
          [2, 0.25, "sine"],
          [3, 0.08, "sine"],
        ]
      : kind === "pad"
        ? [
            [1, 0.55, "sawtooth"],
            [1.003, 0.45, "triangle"],
          ]
        : kind === "bass"
          ? [
              [1, 0.9, "sine"],
              [2, 0.13, "triangle"],
            ]
          : [
              [1, 0.7, "triangle"],
              [2, 0.15, "sine"],
            ];
  for (const [ratio, level, type] of layers) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency(note.pitch) * ratio;
    const gain = ctx.createGain();
    gain.gain.value = level;
    osc.connect(gain);
    gain.connect(filter);
    osc.start(time);
    osc.stop(time + length + 0.4);
  }
}
export async function renderSong(raw, buffers = new Map()) {
  const song = normalizeSong(raw);
  const beatSeconds = 60 / song.bpm;
  const ctx = new OfflineAudioContext(2, Math.ceil(song.duration * RATE), RATE);
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 12;
  compressor.ratio.value = 3;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.14;
  const highpass = ctx.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = 27;
  compressor.connect(highpass);
  highpass.connect(ctx.destination);
  const reverb = ctx.createConvolver();
  reverb.buffer = noise(ctx, 1.8, 29, 3);
  reverb.connect(compressor);
  const hiss = noise(ctx, 0.4);
  const solo = song.tracks.some((t) => t.solo);
  const audible = song.tracks.filter((t) => !t.mute && (!solo || t.solo));
  let eventCount = 0;
  for (const track of audible) {
    const bus = ctx.createGain();
    bus.gain.value = db(track.gainDb);
    const pan = ctx.createStereoPanner();
    pan.pan.value = track.pan;
    bus.connect(pan);
    pan.connect(compressor);
    const send = ctx.createGain();
    send.gain.value = track.reverb;
    pan.connect(send);
    send.connect(reverb);
    if (track.delay) {
      const delay = ctx.createDelay(2);
      delay.delayTime.value = beatSeconds * 0.75;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.28;
      const wet = ctx.createGain();
      wet.gain.value = track.delay;
      pan.connect(wet);
      wet.connect(delay);
      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(compressor);
    }
    const duck = ctx.createGain();
    duck.connect(bus);
    if (["bass", "pad", "keys"].includes(track.kind) && audible.some((t) => t.kind === "drums")) {
      for (let time = 0; time < song.duration; time += beatSeconds) {
        duck.gain.setValueAtTime(0.6, time);
        duck.gain.linearRampToValueAtTime(1, time + beatSeconds * 0.65);
      }
    }
    if (track.kind === "sample") {
      for (const clip of track.clips) {
        const time = clip.beat * beatSeconds;
        if (time >= song.duration) continue;
        const original = buffers.get(clip.sourceId);
        if (!original) throw new Error(`Load the media for ${track.name} before playing or exporting.`);
        const rate = 2 ** (clip.pitch / 12);
        const length = Math.min(
          clip.length * beatSeconds,
          (original.duration - clip.offset) / rate,
          song.duration - time,
        );
        if (length <= 0) throw new Error(`The trim in ${track.name} is outside the source recording.`);
        const src = ctx.createBufferSource();
        let offset = clip.offset;
        if (clip.reverse) {
          const reversed = ctx.createBuffer(
            original.numberOfChannels,
            Math.ceil(length * rate * original.sampleRate),
            original.sampleRate,
          );
          for (let c = 0; c < original.numberOfChannels; c++) {
            const data = original.getChannelData(c);
            const dest = reversed.getChannelData(c);
            const start = Math.floor(offset * original.sampleRate);
            for (let i = 0; i < dest.length; i++) dest[i] = data[start + dest.length - 1 - i] || 0;
          }
          src.buffer = reversed;
          offset = 0;
        } else src.buffer = original;
        src.playbackRate.value = rate;
        // Flat clip body with short fades avoids clicks without pumping every syllable.
        const gain = ctx.createGain();
        const fade = Math.min(0.008, length / 3);
        const volume = db(clip.gainDb);
        gain.gain.setValueAtTime(0, time);
        gain.gain.linearRampToValueAtTime(volume, time + fade);
        gain.gain.setValueAtTime(volume, time + length - fade);
        gain.gain.linearRampToValueAtTime(0, time + length);
        src.connect(gain);
        gain.connect(duck);
        src.start(time, offset);
        src.stop(time + length);
      }
    } else {
      for (
        let loop = track.startBeat;
        loop * beatSeconds < song.duration && loop < track.endBeat;
        loop += track.loopBeats
      ) {
        for (const note of track.notes) {
          const beat = loop + note.beat;
          if (beat >= track.endBeat) continue;
          const swung = Math.round(note.beat * 2) % 2 ? song.swing * 0.5 : 0;
          const time = (beat + swung) * beatSeconds;
          if (time >= song.duration) continue;
          if (++eventCount > 6000)
            throw new Error(
              "This arrangement is too dense. Shorten the patterns or remove a few tracks.",
            );
          if (track.kind === "drums") drum(ctx, duck, note, time, hiss);
          else
            instrument(
              ctx,
              duck,
              track.kind,
              note,
              time,
              Math.min(
                note.length * beatSeconds,
                song.duration - time,
                (track.endBeat - beat) * beatSeconds,
              ),
            );
        }
      }
    }
  }
  const result = await ctx.startRendering();
  let peak = 0;
  for (let c = 0; c < result.numberOfChannels; c++) {
    const data = result.getChannelData(c);
    for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  }
  const scale = peak ? Math.min(1.5, 0.89 / peak) : 1;
  for (let c = 0; c < result.numberOfChannels; c++) {
    const data = result.getChannelData(c);
    for (let i = 0; i < data.length; i++)
      data[i] *= scale * Math.min(1, i / 220, (data.length - 1 - i) / (RATE * 0.35));
  }
  return result;
}
export function encodeWav(buffer) {
  const channels = buffer.numberOfChannels;
  const bytes = new ArrayBuffer(44 + buffer.length * channels * 2);
  const view = new DataView(bytes);
  const str = (offset, value) =>
    [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  str(0, "RIFF");
  view.setUint32(4, bytes.byteLength - 8, true);
  str(8, "WAVE");
  str(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  str(36, "data");
  view.setUint32(40, bytes.byteLength - 44, true);
  const data = Array.from({ length: channels }, (_, c) => buffer.getChannelData(c));
  for (let i = 0; i < buffer.length; i++)
    for (let c = 0; c < channels; c++) {
      const value = Math.max(-1, Math.min(1, data[c][i]));
      view.setInt16(44 + (i * channels + c) * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true);
    }
  return new Blob([bytes], { type: "audio/wav" });
}
export class SongAudio {
  constructor() {
    this.buffers = new Map();
    this.context = null;
    this.playing = null;
  }
  async ready() {
    if (!this.context || this.context.state === "closed")
      this.context = new (window.AudioContext || window.webkitAudioContext)();
    await this.context.resume();
    return this.context;
  }
  async decode(id, blob) {
    if (blob.size > 80 * 1024 * 1024) throw new Error("Choose a source under 80 MB.");
    const ctx = await this.ready();
    let buffer;
    try {
      buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
    } catch (_) {
      throw new Error(
        "This browser could not read the audio. Upload an MP4 with AAC audio, WAV, or MP3 instead.",
      );
    }
    if (buffer.duration > 600) throw new Error("Choose a source shorter than ten minutes.");
    this.buffers.set(id, buffer);
    return buffer;
  }
  stop() {
    if (this.playing) {
      this.playing.onended = null;
      try {
        this.playing.stop();
      } catch (_) {}
      this.playing.disconnect();
      this.playing = null;
    }
    cancelAnimationFrame(this.frame);
  }
  async play(buffer, offset, tick, ended) {
    this.stop();
    const ctx = await this.ready();
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    this.playing = src;
    const start = ctx.currentTime;
    src.start(start, offset);
    const update = () => {
      if (this.playing !== src) return;
      tick(Math.min(buffer.duration, offset + ctx.currentTime - start));
      this.frame = requestAnimationFrame(update);
    };
    update();
    src.onended = () => {
      this.stop();
      ended();
    };
  }
  close() {
    this.stop();
    this.context?.close();
    this.buffers.clear();
  }
}
export function downloadSong(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
