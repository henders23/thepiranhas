"""Throws away whatever nobody can ever see: the chest under the breastplate, the strap under the buckle.
It costs nothing to draw what isn't there, and nothing that's black can show through when the lighter lists are cut.
  python scripts/robots/unseen.py <raw folder> <names…>"""
import json, struct, sys
import numpy as np
from PIL import Image

def trim(folder, name, least=.1):
    raw = open(f'{folder}/{name}.bin', 'rb').read(); n = struct.unpack('<I', raw[:4])[0]; head = json.loads(raw[4:4 + n]); at = 4 + n; N, I = head['corners'], head['indices']
    if head.get('trimmed'): return
    idx = np.frombuffer(raw, '<u4', I, at).reshape(-1, 3); at += I * 4; after = raw[at:]
    uv = np.frombuffer(after, '<u2', N * 2, (N * 6 + 3) // 4 * 4).reshape(-1, 2) / 65535
    sky = np.asarray(Image.open(f'{folder}/{name}-mix.webp').convert('RGB'))[..., 0] / 255; h, w = sky.shape
    # Look at every triangle in a few places, and keep it if any of them gets some light.
    best = np.zeros(len(idx)); tri = uv[idx]
    for a, b, c in ((1, 1, 1), (4, 1, 1), (1, 4, 1), (1, 1, 4), (2, 2, .5), (2, .5, 2), (.5, 2, 2), (8, 1, 1), (1, 8, 1), (1, 1, 8)):
        p = (tri * np.array([a, b, c])[None, :, None]).sum(1) / (a + b + c); best = np.maximum(best, sky[np.clip(((1 - p[:, 1]) * h).astype(int), 0, h - 1), np.clip((p[:, 0] * w).astype(int), 0, w - 1)])
    # What bends might come into view later: the inside of a wrist, or the back of a knee.
    held = np.frombuffer(after, 'u1')[-N * 3:].reshape(-1, 3); limb = np.array([any(w in b for w in ('Arm', 'Hand', 'Leg', 'Foot', 'Index', 'Grip', 'Thumb')) for b in head['bones']])
    bends = (held[:, 2] > 8) & (held[:, 2] < 247) & (limb[held[:, 0]] | limb[held[:, 1]]); bends = bends[idx].any(1)
    keep = idx[(best > least) | bends]; head.update(indices=int(keep.size), trimmed=True); top = json.dumps(head).encode(); top += b' ' * (-len(top) % 4)
    with open(f'{folder}/{name}.bin', 'wb') as f: f.write(struct.pack('<I', len(top)) + top + keep.astype('<u4').tobytes() + after)
    print(name, len(idx), 'triangles,', len(keep), 'to be seen', flush=True)
if __name__ == '__main__':
    for n in sys.argv[2:]: trim(sys.argv[1], n)
