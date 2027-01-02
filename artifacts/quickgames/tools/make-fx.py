"""Makes the small white glow textures in assets/fx. The game tints them to any colour.
Run:  python3 tools/make-fx.py   (needs numpy and pillow)"""
import os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'fx')
rng = np.random.default_rng(3)

def save(name, alpha):
    a = np.clip(alpha, 0, 1) * 255
    a = np.clip(a + (rng.random(a.shape) - 0.5) * (a > 0.6), 0, 255)   # dither, so soft fades do not band
    im = np.full((*a.shape, 4), 255, np.uint8)
    im[..., 3] = np.round(a)
    Image.fromarray(im, 'RGBA').save(os.path.join(OUT, name), optimize=True)

def grid(w, h):
    y, x = np.mgrid[0:h, 0:w]
    return (x + 0.5) / w * 2 - 1, (y + 0.5) / h * 2 - 1

# soft ball with a hot middle
x, y = grid(96, 96); r = np.hypot(x, y)
save('glow.png', np.where(r < 1, 0.95 * np.exp(-(r / 0.2) ** 2) + 0.62 * np.clip(1 - r, 0, 1) ** 2.2, 0))

# one bead of the neon trail. Side by side they blend into an unbroken ribbon,
# because each one fades out exactly as the next fades in
x, y = grid(64, 96); ay = np.abs(y)
save('trail.png', np.cos(x * np.pi / 2) ** 2 * (0.75 * np.exp(-(y / 0.16) ** 2) + 0.6 * np.clip(1 - ay, 0, 1) ** 2.4))

# speed line: fades in, bright near the front, soft edges
x, y = grid(256, 12); t = (x + 1) / 2
save('streak.png', np.sin(np.pi * t ** 1.5) ** 1.2 * np.exp(-(y / 0.42) ** 2))

# shock wave ring
x, y = grid(256, 256); r = np.hypot(x, y)
save('ring.png', np.exp(-((r - 0.86) / 0.035) ** 2) + 0.5 * np.exp(-((r - 0.8) / 0.11) ** 2) * (r < 0.97))

# darker corners. Tinted, it also makes the coloured edge flashes
x, y = grid(160, 320); r = np.hypot(x * 0.92, y * 0.86)
save('vignette.png', np.clip((r - 0.5) / 0.72, 0, 1) ** 1.9)
print({f: os.path.getsize(os.path.join(OUT, f)) for f in sorted(os.listdir(OUT))})
