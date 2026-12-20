"""Timing analysis for a single fixed accompaniment clock and separate voices."""
import numpy as np

HOP = .01


def envelope_features(audio, sr=16000):
    hop = round(sr * HOP)
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(audio, (512, 512)), 1024)[::hop]
    spectrum = abs(np.fft.rfft(frames * np.hanning(1024), axis=1)) ** 2
    frequency = np.fft.rfftfreq(1024, 1 / sr)
    bands, rises = [], []
    for lo, hi in [(70, 200), (200, 700), (700, 2200), (2200, 6000)]:
        energy = np.log(np.maximum(spectrum[:, (frequency >= lo) & (frequency < hi)].sum(axis=1), 1e-7))
        rise = np.maximum(0, energy - np.roll(energy, 2))
        rise[:15] = 0  # Do not let the array wrap create a false first beat.
        bands.append(energy)
        rises.append(np.convolve(rise, [.2, .6, .2], mode="same"))
    return np.array(bands), np.array(rises)


def guitar_clock(audio, start, end, target_bpm, source_bpm=None):
    _, bands = envelope_features(audio)
    strength = np.array([.5, .25, .15, .1]) @ bands
    if source_bpm:
        periods = np.linspace(30 / source_bpm * .99, 30 / source_bpm * 1.01, 41)
    else:
        periods = np.arange(.15, .5, .001)
    best = (-1, 0, 0)
    for period in periods:
        for phase in np.arange(0, period, .01):
            grid = np.arange(phase, end, period)
            grid = grid[(grid > max(start, .2)) & (grid < end - .1)]
            ix = np.round(grid / HOP).astype(int)
            if len(ix) < 8:
                continue
            values = np.max(np.array([strength[ix + j] for j in [-1, 0, 1]]), axis=0)
            score = float(values.mean())
            if score > best[0]:
                best = (score, float(period), float(phase))
    score, period, phase = best
    if score < .15 or not period:
        raise ValueError("The lead has no clear accompaniment pulse. Choose a rhythmic lead and set its original tempo.")
    # A supplied tempo is authoritative; phase and attack positions still come
    # from the recording. Automatic estimates are surfaced for listening review.
    if source_bpm:
        period = 30 / source_bpm
    speed = period / (30 / target_bpm)
    if not .5 <= speed <= 1.5:
        raise ValueError("The tempo change is too large for a natural mix. Choose a tempo closer to the lead.")
    accepted = []
    for k, expected in enumerate(np.arange(phase, end, period)):
        if not start + .15 < expected < end - .15:
            continue
        ix = np.arange(round((expected - .06) / HOP), round((expected + .06) / HOP) + 1)
        j = ix[np.argmax(strength[ix] - .2 * ((ix * HOP - expected) / .06) ** 2)]
        actual = j * HOP
        if strength[j] >= .35 and abs(actual - expected) <= .045:
            accepted.append([float(actual), float((expected - start) / speed), float(strength[j]), k])
    points = [[start, 0, 100, -1], *accepted, [end, (end - start) / speed, 100, -1]]
    while len(points) > 2:
        pairs = np.array(points)
        rates = np.diff(pairs[:, 0]) / np.diff(pairs[:, 1])
        bad = np.flatnonzero((rates < speed * .76) | (rates > speed * 1.25))
        if not len(bad):
            break
        j = int(bad[0])
        choices = [v for v in [j, j + 1] if 0 < v < len(points) - 1]
        points.pop(min(choices, key=lambda v: points[v][2]))
    return {"sourceBpm": 30 / period, "speed": speed, "confidence": score,
            "source": [v[0] for v in points], "target": [v[1] for v in points],
            "attacks": [v for v in points[1:-1]]}


def validate_map(source, target):
    source, target = np.asarray(source, dtype=float), np.asarray(target, dtype=float)
    if (len(source) < 2 or len(source) != len(target) or not np.isfinite(source).all()
            or not np.isfinite(target).all() or np.any(np.diff(source) <= 0)
            or np.any(np.diff(target) <= 0)):
        raise ValueError("Timing markers must be finite and strictly increasing.")
    return source, target


def voice_map(voice, reference, start, end, lead_start, lead_end, speed, anchors):
    """Explicit syllable anchors win; unmarked takes get a bounded envelope DTW.

    DTW only moves voices. It never defines or varies the accompaniment tempo.
    The result remains an editable suggestion, not a claim of phoneme accuracy.
    """
    if anchors:
        pairs = [(start, 0), *[(a["sourceSeconds"], (a["referenceSeconds"] - lead_start) / speed)
                              for a in anchors if start < a["sourceSeconds"] < end],
                 (end, (lead_end - lead_start) / speed)]
        source, target = validate_map(*zip(*pairs))
        return {"source": source.tolist(), "target": target.tolist(), "method": "reviewed_markers"}
    def features(audio, a, b):
        energy, rises = envelope_features(audio)
        ix = np.arange(round(a / HOP), round(b / HOP), 4)
        matrix = np.column_stack([energy[1:, ix].mean(axis=0), rises[1:, ix].mean(axis=0)])
        return np.clip((matrix - np.median(matrix, axis=0)) / np.maximum(matrix.std(axis=0), .1), -3, 3)
    ref, src = features(reference, lead_start, lead_end), features(voice, start, end)
    n, m = len(ref), len(src)
    if min(n, m) < 8:
        raise ValueError("Choose a longer shared musical phrase.")
    cost = np.full((n + 1, m + 1), np.inf, dtype=np.float32)
    route = np.zeros((n + 1, m + 1), dtype=np.uint8)
    cost[0, 0] = 0
    for i in range(1, n + 1):
        center = i * m / n
        for j in range(max(1, int(center - .12 * m)), min(m, int(center + .12 * m)) + 1):
            distances = [cost[i - 1, j - 1], cost[i - 1, j] + .7, cost[i, j - 1] + .7]
            move = int(np.argmin(distances))
            cost[i, j] = distances[move] + np.mean((ref[i - 1] - src[j - 1]) ** 2)
            route[i, j] = move
    if not np.isfinite(cost[n, m]):
        raise ValueError("These phrases need matching timing markers before they can be aligned.")
    i, j, path = n, m, []
    while i > 0 and j > 0:
        path.append((i - 1, j - 1))
        move = route[i, j]
        i -= move != 2
        j -= move != 1
    path = np.array(path[::-1])
    source, target = [start], [0.]
    # Sparse anchors limit rapid stretch changes. Blend toward constant-rate
    # timing when the envelope match is weak or irregular.
    for k in range(10, n - 8, 8):
        matches = path[path[:, 0] == k, 1]
        if not len(matches):
            continue
        fraction = .75 * float(np.median(matches)) / m + .25 * k / n
        s, t = start + fraction * (end - start), k / n * (lead_end - lead_start) / speed
        base_rate = (end - start) / ((lead_end - lead_start) / speed)
        rate = (s - source[-1]) / (t - target[-1])
        if base_rate * .65 < rate < base_rate * 1.5:
            source.append(s)
            target.append(t)
    source.append(end)
    target.append((lead_end - lead_start) / speed)
    validate_map(source, target)
    return {"source": source, "target": target, "method": "automatic_envelope", "cost": float(cost[n, m] / (n + m))}
