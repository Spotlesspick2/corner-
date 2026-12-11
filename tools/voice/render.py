#!/usr/bin/env python3
"""Render every coach line to small MP3 clips with an open-source neural voice (Kokoro-82M, Apache 2.0,
run through kokoro-onnx, MIT). Phones play the clips through Web Audio, which works where the
browser's own speech engine is silent (iPhone Safari).

  pip install kokoro-onnx soundfile
  model files (Apache 2.0): https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
      kokoro-v1.0.onnx + voices-v1.0.bin  ->  pass their folder with --models
  node tools/voice/collect.mjs            (writes tools/voice/corpus.json)
  python3 tools/voice/render.py --models DIR [--coach eli] [--only short]

Clips are keyed by an FNV-1a hash of the normalised line (the same key js/core/voice.js computes),
so re-running only renders lines that are new. Output: assets/voice/<coach>/<hash>.mp3 plus
assets/voice/<coach>/index.json  {hash: [milliseconds, mouth envelope at 25 fps]}.
"""
import argparse, json, os, re, subprocess, sys, tempfile
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', 'voice')

# each coach's own voice: a blend of the model's stock voices, so none is a stock voice as-is. Only the
# model's better-graded voices go in (am_michael, am_fenrir, am_puck; bm_george, bm_fable): the rougher ones
# (onyx, echo, santa, daniel) made the blends sound synthetic. No pitch shifting and no saturation either
# (both smear the formants and the breath, which is what tells the ear a voice is real); a coach in a gym
# just gets a short, hard-walled room. Every short line (calls, combinations, patter) gets two takes from a
# slightly different blend and pace, so the same call never sounds copied and pasted.
COACH_VOICE = {
    'eli': {'mix': {'am_michael': 0.55, 'am_fenrir': 0.45}, 'speed': 0.95, 'lang': 'en-us', 'punchy': True,
            'gym': {'room': 0.1}, 'take2': {'am_fenrir': 0.15}},
    'mack': {'mix': {'am_puck': 0.6, 'am_fenrir': 0.4}, 'speed': 1.05, 'lang': 'en-us', 'punchy': True,
             'gym': {'room': 0.09}, 'take2': {'am_michael': 0.15}},
    'askar': {'mix': {'bm_george': 0.8, 'bm_lewis': 0.2}, 'speed': 0.94, 'lang': 'en-gb', 'punchy': False,
              'gym': {'room': 0.07}, 'take2': {'bm_fable': 0.15}},
    'ramon': {'mix': {'am_puck': 0.75, 'am_michael': 0.25}, 'speed': 1.08, 'lang': 'en-us', 'punchy': True,
              'gym': {'room': 0.08}, 'take2': {'am_fenrir': 0.15}},
    'ilyas': {'mix': {'bm_fable': 0.8, 'bm_george': 0.2}, 'speed': 0.93, 'lang': 'en-gb', 'punchy': False,
              'gym': {'room': 0.07}, 'take2': {'bm_lewis': 0.12}},
}

def key_of(text):
    return re.sub(r'[^a-z0-9]+', ' ', text.lower()).strip()

def fnv(s):
    h = 0x811c9dc5
    for b in s.encode('utf-8'):
        h ^= b
        h = (h * 0x01000193) & 0xffffffff
    return '%08x' % h

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split()
def num(n):
    n = int(n)
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + ('' if n % 10 == 0 else '-' + ONES[n % 10])
    return str(n)

def tts_text(t):
    t = t.replace('·', ',').replace('›', ',').replace('×', ' times ')
    t = re.sub(r'\bVs\b\.?', 'Versus', t)
    t = re.sub(r'\bL-step', 'L step', t)
    t = re.sub(r'\s*\(([^)]*)\)', r', \1,', t)
    t = re.sub(r'(\d+)b\b', lambda m: num(m.group(1)) + ' body', t)
    t = re.sub(r'\d+', lambda m: num(m.group(0)), t)
    t = re.sub(r',\s*,', ',', t)
    t = re.sub(r',\s*([.!?])', r'\1', t)
    return t.strip()

def call_text(t, punchy):
    """A single call word or two ('one', 'slip right'): said the way a pad man calls it."""
    w = tts_text(t)
    w = w[:1].upper() + w[1:]
    return w + ('!' if punchy else '.')

def combo_text(t):
    """'one, two, three body' -> 'One-two, three body!': called in one breath, the way a pad man calls it."""
    parts = [p.strip() for p in t.split(',') if p.strip()]
    out, run = [], []
    for p in parts:
        if p.endswith('body'):
            if run: out.append('-'.join(run)); run = []
            out.append(p)
        else:
            run.append(p)
    if run: out.append('-'.join(run))
    w = ', '.join(out)
    return w[:1].upper() + w[1:] + '!'

def gym(a, sr, g, seed):
    """A coach in a gym, not a voice in a studio: presence, a little grit, a short hard-walled room."""
    rng = np.random.default_rng(seed)
    # cut the rumble, lift the presence (a raised voice lives around 2-4 kHz)
    b = np.copy(a)
    hp = np.zeros_like(b); prev_x = prev_y = 0.0; k = np.exp(-2 * np.pi * 110 / sr)
    for i in range(len(b)):
        prev_y = k * (prev_y + b[i] - prev_x); prev_x = b[i]; hp[i] = prev_y
    hi = hp - np.concatenate([[0.0], hp[:-1]]) * 0.82
    b = hp + g.get('presence', 0.2) * hi
    # (optional) grit: soft saturation
    d = g.get('drive')
    if d: b = np.tanh(b / (np.abs(b).max() + 1e-9) * d) / np.tanh(d)
    # the room: early reflections off the walls plus a short, dark decay
    n = int(sr * 0.42)
    t = np.arange(n) / sr
    ir = rng.standard_normal(n) * np.exp(-t * 16.5)
    ir = np.convolve(ir, np.ones(6) / 6, mode='same')  # walls swallow the top end
    ir[: int(0.006 * sr)] = 0
    for ms, gain in ((7, 0.5), (13, 0.32), (21, 0.22), (34, 0.14)):
        ir[int(ms * sr / 1000)] += gain
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    L = len(b) + n
    nf = 1 << (L - 1).bit_length()
    wet = np.fft.irfft(np.fft.rfft(b, nf) * np.fft.rfft(ir, nf), nf)[:L]
    dry = np.concatenate([b, np.zeros(n)])
    out = dry + g.get('room', 0.12) * wet * (np.abs(dry).max() / (np.abs(wet).max() + 1e-9))
    return out.astype(np.float32)

def trim(a, sr):
    thr = max(0.012, float(np.abs(a).max()) * 0.04)
    idx = np.where(np.abs(a) > thr)[0]
    if not len(idx): return a
    s = max(0, idx[0] - int(0.015 * sr)); e = min(len(a), idx[-1] + int(0.05 * sr))
    out = a[s:e].copy()
    f = int(0.006 * sr)
    out[:f] *= np.linspace(0, 1, f); out[-f:] *= np.linspace(1, 0, f)
    return out

def envelope(a, sr, fps=25):
    hop = sr // fps
    n = max(1, len(a) // hop)
    rms = np.array([np.sqrt(np.mean(a[i * hop:(i + 1) * hop] ** 2) + 1e-12) for i in range(n)])
    ref = np.percentile(rms, 90) + 1e-6
    lv = np.clip(rms / ref, 0, 1) ** 0.7
    return ''.join(np.base_repr(int(round(x * 35)), 36).lower() for x in lv)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--models', required=True)
    ap.add_argument('--coach', default='all')
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--only', default='all', help='short: call words, patter, cues and stock lines first')
    args = ap.parse_args()
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(args.models, 'kokoro-v1.0.onnx'), os.path.join(args.models, 'voices-v1.0.bin'))
    corpus = json.load(open(os.path.join(ROOT, 'tools', 'voice', 'corpus.json')))
    coaches = list(COACH_VOICE) if args.coach == 'all' else args.coach.split(',')
    import soundfile as sf
    for cid in coaches:
        cv = COACH_VOICE[cid]
        style = sum(k.get_voice_style(v) * w for v, w in cv['mix'].items())
        style2 = None
        if cv.get('take2'):
            extra = cv['take2']; keep = 1 - sum(extra.values())
            style2 = style * keep + sum(k.get_voice_style(v) * w for v, w in extra.items())
        d = os.path.join(args.out, cid)
        os.makedirs(d, exist_ok=True)
        ip = os.path.join(d, 'index.json')
        index = json.load(open(ip)) if os.path.exists(ip) else {}
        jobs = []  # (key text, words to say, short line?)
        for t in corpus['tokens'] + corpus['calls']:
            jobs.append((t, call_text(t, cv['punchy']), True))
        for t in corpus.get('combos', []):
            jobs.append((t, combo_text(t) if cv['punchy'] else tts_text(t).capitalize() + '.', True))
        sentences = []
        for t in corpus['lines'] + (corpus['long'] if args.only != 'short' else []):
            for s_ in re.split(r'(?<=[.!?])\s+', t.strip()):
                if s_: sentences.append(s_)
        if args.only == 'short':
            sentences = [x for x in sentences if len(x.split()) <= 9]
        for x in sentences: jobs.append((x, tts_text(x), len(x.split()) <= 4))
        seen, todo = set(), []
        for kt, say, short in jobs:
            h = fnv(key_of(kt))
            if h in seen: continue
            seen.add(h)
            takes = [(h, style, cv['speed'])]
            if short and style2 is not None: takes.append((h + '-2', style2, cv['speed'] * 1.045))
            for hk, st, sp in takes:
                if hk in index and os.path.exists(os.path.join(d, hk + '.mp3')): continue
                todo.append((hk, say, st, sp))
        print(cid, len(todo), 'to render', flush=True)
        tmp = tempfile.mkdtemp()
        g = cv.get('gym')
        for i, (h, say, st, sp) in enumerate(todo):
            a, sr = k.create(say, voice=st, speed=sp, lang=cv['lang'])
            a = trim(np.asarray(a, dtype=np.float32), sr)
            if g: a = trim(gym(a, sr, g, int(h[:8], 16)), sr)
            peak = float(np.abs(a).max()) or 1.0
            a = a * (0.89 / peak)
            wav = os.path.join(tmp, 'c.wav')
            sf.write(wav, a, sr)
            af = ['-af', 'asetrate=%d,aresample=24000,atempo=%.4f' % (int(sr * 2 ** (g['semis'] / 12)), 2 ** (-g['semis'] / 12))] if g and g.get('semis') else []
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, *af, '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '40k', os.path.join(d, h + '.mp3')], check=True)
            index[h] = [int(round(len(a) / sr * 1000)), envelope(a, sr)]
            if i % 40 == 0 or i == len(todo) - 1:
                json.dump(index, open(ip, 'w'), separators=(',', ':'))
                print(cid, i + 1, '/', len(todo), flush=True)
        json.dump(index, open(ip, 'w'), separators=(',', ':'))

if __name__ == '__main__':
    main()
