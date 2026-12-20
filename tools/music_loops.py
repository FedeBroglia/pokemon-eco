"""Detect two passes of a song and find a sample-aligned splice before attenuation."""
import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import soundfile as sf
from scipy import fft


def period(mono, rate):
    # Autocorrelate short-time spectra. This survives different oscillator
    # phases, drum fills and small timing variations on the second pass.
    hop = round(rate * .02)
    frames = np.lib.stride_tricks.sliding_window_view(mono, 2 * hop)[::hop, ::4]
    window = np.hanning(frames.shape[1]).astype('f')
    bands = np.abs(fft.rfft(frames * window, axis=1))[:, 1:150] ** .5
    bands -= bands.mean(axis=0)
    bands /= np.maximum(np.linalg.norm(bands, axis=1, keepdims=True), 1e-8)
    n = len(bands)
    size = fft.next_fast_len(2 * n)
    power = np.abs(fft.rfft(bands.T.copy(), size)) ** 2
    corr = fft.irfft(power.sum(axis=0), size)[:n] / np.arange(n, 0, -1)
    lo, hi = max(round(3 * rate / hop), n // 7), round(n * .54)
    lag = lo + np.argmax(corr[lo:hi])
    similarity = (bands[:-lag] * bands[lag:]).sum(axis=1)
    return int(lag * hop), corr[lag], similarity, hop


def smooth(x, width=31):
    return np.convolve(x, np.ones(width) / width, 'same')


def splice(samples, rate):
    if len(samples) < rate * 6:
        raise ValueError("too short for two passes")
    mono = samples.mean(axis=1)
    lag, confidence, similarity, hop = period(mono, rate)
    if confidence < .25:
        raise ValueError(f"weak repeat ({confidence:.2f})")

    # Compare the loudness of matching phrases instead of assuming a fade length.
    # Require an extended matching passage, not just a recurring drum hit.
    count = len(similarity)
    energy = (mono[:len(mono)//hop*hop].reshape(-1, hop)**2).mean(axis=1)
    level = smooth(energy)
    ratio = level[lag//hop:][:count] / (level[:count] + 1e-10)
    same = smooth(similarity) > .46
    good = same & (ratio > .88) & (ratio < 1.14)
    good &= level[:count] > level.mean() * .02
    runs = np.flatnonzero(np.diff(np.r_[False, smooth(same, min(101, count)) > .5, False])).reshape(-1, 2)
    start, end = max(runs, key=lambda x: x[1] - x[0], default=(0, 0))
    if (end - start) * hop < lag * .26 or good[start:end].mean() < .2:
        raise ValueError(f"no sustained level match ({confidence:.2f})")

    # Refine the rounded spectral lag by stereo waveform cross-correlation.
    # Search early in the matching passage to stay well ahead of the fade.
    best = np.inf
    half, margin = round(.10 * rate), 2 * hop
    candidates = np.flatnonzero(good[start+8:end-8]) + start + 8
    indices = np.linspace(0, int(len(candidates) * .4), min(40, len(candidates)), dtype=int)
    for i in candidates[indices]:
        a = i * hop - half
        b = a + lag - margin
        first = samples[a:a + 2*half]
        second = samples[b:b + 2*(half + margin)]
        if len(second) < 2*(half + margin):
            continue
        size = fft.next_fast_len(len(second))
        left = fft.rfft(first.T.copy(), size)
        right = fft.rfft(second.T.copy(), size)
        dot = fft.irfft((left.conj() * right).sum(axis=0), size)[:2*margin+1]
        power = np.r_[0., np.cumsum((second**2).sum(axis=1), dtype=float)]
        total = (first**2).sum() + power[len(first):] - power[:-len(first)]
        match = 2 * dot / (total + 1e-12)
        shift = match.argmax()
        if match[shift] < .45:
            continue
        # Minimize both the local waveform error and the discontinuity at the cut.
        error = ((first - second[shift:shift+len(first)])**2).sum(axis=1)
        w = round(rate * .012)
        acc = np.r_[0., np.cumsum(error, dtype=float)]
        local = (acc[2*w:] - acc[:-2*w]) / (2*w)
        cost = (local + 3 * (error[w:-w+1] + error[w-1:-w])) * len(first) / total[shift]
        j = cost.argmin()
        score = cost[j] + .15 * (1 - match[shift])
        if score < best:
            best = score
            cut = a + w + j
            points = dict(loopStart=round(float(cut / rate), 9),
                          loopEnd=round(float((cut + lag + shift - margin) / rate), 9))
    if best > .18:
        raise ValueError(f"weak waveform match ({confidence:.2f})")
    return points, best


def analyze(path):
    try:
        data, rate = sf.read(path, dtype='float32', always_2d=True)
        points, error = splice(data, rate)
        print(f"{path.name}  {points['loopStart']:.4f} -> {points['loopEnd']:.4f} s  "
              f"(splice error {error:.5f})", flush=True)
        return points
    except (ValueError, sf.LibsndfileError) as err:
        print(f"Skipped {path.name} - {err}", flush=True)


def import_flac(source, folder):
    """Stage this OST collection by game and disc. Keep only detected loops."""
    if not source.is_dir():
        raise ValueError(f"No OST directory at {source}")
    folder.mkdir(parents=True, exist_ok=True)
    imported = {}
    with TemporaryDirectory(dir=folder) as scratch:
        for path in sorted(source.rglob('*.flac')):
            game = path.parent.parent.name.removeprefix('pkmn-').removesuffix('-soundtrack').upper()
            disc = path.parent.name.split(' (')[0]
            dest = folder / f"{game} {disc} - {path.stem.strip()}.mp3"
            if dest.exists():
                continue
            temp = Path(scratch) / dest.name
            data, rate = sf.read(path, dtype='float32')
            sf.write(temp, data, rate, compression_level=.25, bitrate_mode='VARIABLE')
            points = analyze(temp)
            if points:
                imported[dest.name] = points
                temp.rename(dest)
            else:
                temp.unlink()
    return imported


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', nargs='?', type=Path,
                        default=Path(__file__).resolve().parents[1] / 'public/assets/music')
    parser.add_argument('--from-flac', type=Path, help="Import game/disc FLAC folders first")
    args = parser.parse_args()
    folder = args.directory
    imported = import_flac(args.from_flac, folder) if args.from_flac else {}
    tracks = sorted(p for p in folder.glob('*') if p.is_file() and p.suffix.lower() == '.mp3')
    if not tracks:
        parser.error(f"No MP3s in {folder}")

    def lookup(path):
        return imported.get(path.name) or analyze(path)

    with ThreadPoolExecutor(max_workers=4) as pool:
        manifest = {p.name: result for p, result in zip(tracks, pool.map(lookup, tracks)) if result}
    dest = folder / 'loop-points.json'
    temp = dest.with_suffix('.json.tmp')
    temp.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    temp.replace(dest)
    print(f"Wrote {len(manifest)}/{len(tracks)} loops to {dest}")


if __name__ == '__main__':
    main()
