# Cutting and shaping for the robots, in Blender. Run by build.py, which says how.
# Every part is made in its own bone's space, the same space the game moves it in: +y up, +z forwards, sizes in tiles.
import bpy, bmesh, math
import numpy as np
from mathutils import Matrix, Vector, Euler

KINDS = ['paint', 'trim', 'steel', 'dark', 'rubber', 'chrome', 'glow', 'cell', 'hazard', 'copper', 'cloth', 'tread', 'coat', 'fabric', 'leather', 'glove', 'brass', 'skin', 'hair', 'eye', 'glass', 'cross', 'drape']
rad = math.radians
# How finely everything's cut. The engraving and the rounding of edges are painted on, so the shape only has to hold its outline.
FINE = .72
less = lambda n, least: n if n <= least else max(least, round(n * FINE))

def turn(r):  # the game's order: yaw, then pitch, then roll
    return Matrix.Rotation(r[1], 4, 'Y') @ Matrix.Rotation(r[0], 4, 'X') @ Matrix.Rotation(r[2], 4, 'Z')

def curve(points, steps):
    "A smooth line through rows of numbers."
    p = np.array(points, float); n = len(p)
    if steps <= n or n < 3: return p
    out = []
    for t in np.linspace(0, n - 1, steps):
        i = min(int(t), n - 2); f = t - i
        a, b, c, d = p[max(0, i - 1)], p[i], p[i + 1], p[min(n - 1, i + 2)]
        q = 0.5 * ((2 * b) + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3)
        out.append(np.clip(q, np.minimum(b, c) - 0.25 * abs(c - b) - 1e-9, np.maximum(b, c) + 0.25 * abs(c - b) + 1e-9))
    return np.array(out)

class Form:
    """A body of changing section. Each ring is [along, off x, off z, half width, half depth, squareness].
    Runs along y, or along z for feet and guns (then off/half are x and y)."""
    def __init__(self, rings, axis='y', steps=40):
        self.axis = axis
        self.r = curve([list(r) + [2.0] * (6 - len(r)) for r in rings], steps)
    def ring(self, v):
        t = min(max(v, 0), 1) * (len(self.r) - 1); i = min(int(t), len(self.r) - 2)
        return self.r[i] + (self.r[i + 1] - self.r[i]) * (t - i)
    def raw(self, a, v):
        y, ox, oz, rx, rz, p = self.ring(v)
        s, c = math.sin(rad(a)), math.cos(rad(a)); k = 2 / p
        x = ox + rx * math.copysign(abs(s) ** k, s); z = oz + rz * math.copysign(abs(c) ** k, c)
        return Vector((x, y, z)) if self.axis == 'y' else Vector((x, z, y))
    def at(self, a, v, off=0.0):
        p = self.raw(a, v)
        if not off: return p
        da = self.raw(a + 1.5, v) - self.raw(a - 1.5, v); dv = self.raw(a, min(1, v + .01)) - self.raw(a, max(0, v - .01))
        n = da.cross(dv)
        if n.length < 1e-12: return p
        n.normalize()
        y, ox, oz, *_ = self.ring(v); mid = Vector((ox, y, oz)) if self.axis == 'y' else Vector((ox, oz, y))
        if n.dot(p - mid) < 0: n.negate()
        return p + n * off

class Part:
    def __init__(self, bone, kind, bm, shade):
        self.bone, self.kind, self.bm, self.shade = bone, kind, bm, shade

class Kit:
    def __init__(self):
        self.parts = []; self.bone = ''; self.size = (1, 1, 1); self.seed = 0; self.soft = None; self.solo = False
    def on(self, bone, soft=None, solo=False):
        "`soft` shares a part between bones: [(bone, height), …] down its length. `solo` keeps it off the other side."
        self.bone = bone; self.soft = soft; self.solo = solo; return self
    def add(self, kind, bm, at=(0, 0, 0), r=(0, 0, 0), bevel=0.0, seg=2, sharp=32, tint=None, scale=(1, 1, 1)):
        if bevel:
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bm.normal_update()
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > rad(28)]
            bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=1 if bevel < .0075 else seg, profile=0.6, affect='EDGES', clamp_overlap=True, harden_normals=False)
        m = Matrix.Translation(at) @ turn(r) @ Matrix.Diagonal((*scale, 1))
        bm.transform(Matrix.Diagonal((*self.size, 1)) @ m)
        self.seed += 1
        p = Part(self.bone, kind, bm, sharp); p.tint = (self.seed * 0.618) % 1 if tint is None else tint
        p.soft, p.solo = self.soft, self.solo; self.parts.append(p)
        return self
    # ---- Solid bits ----
    def form(self, kind, f, n=20, steps=12, v0=0.0, v1=1.0, cap=True, off=0.0, **k):
        n, steps = less(n, 8), less(steps, 6); bm = bmesh.new(); rows = []
        for j in range(steps + 1):
            v = v0 + (v1 - v0) * j / steps
            rows.append([bm.verts.new(f.at(360 * i / n, v, off(360 * i / n, v) if callable(off) else off)) for i in range(n)])
        for a, b in zip(rows, rows[1:]):
            for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        if cap:
            for row in (rows[0], rows[-1]):
                c = bm.verts.new(sum((v.co for v in row), Vector()) / n)
                for i in range(n): bm.faces.new((row[i], row[(i + 1) % n], c))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.add(kind, bm, **k)
    def plate(self, kind, f, a, v, off=0.006, thick=0.012, nu=8, nv=7, det=0, dec=None, bevel=0.0035, crown=0.0, holes=(), **k):
        """Armour: a patch of a form, lifted off it. `a` is (from, to) in degrees and `v` is (from, to) along it; either end
        can be a list, which bends that edge. `det` is a design engraved in it, and `dec` a marking."""
        def edge(e, t):
            if isinstance(e, (int, float)): return e
            x = t * (len(e) - 1); i = min(int(x), len(e) - 2); return e[i] + (e[i + 1] - e[i]) * (x - i)
        bm = bmesh.new(); uv = bm.loops.layers.uv.new('det'); dc = bm.loops.layers.uv.new('dec')
        outer, where = [], {}
        nu, nv = less(nu, 3), less(nv, 3)
        for j in range(nv + 1):
            row = []
            for i in range(nu + 1):
                s, t = i / nu, j / nv
                av = edge(a[0], t) * (1 - s) + edge(a[1], t) * s; vv = edge(v[0], s) * (1 - t) + edge(v[1], s) * t
                lift = crown * math.sin(math.pi * s) * math.sin(math.pi * t)
                x = bm.verts.new(f.at(av, vv, off + thick + lift)); where[x] = (s, t); row.append(x)
            outer.append(row)
        for A, B in zip(outer, outer[1:]):
            for i in range(nu): bm.faces.new((A[i], A[i + 1], B[i + 1], B[i]))
        # Only the sides of it, and a lip: nobody sees the back.
        rim = outer[0][:] + [r[-1] for r in outer[1:]] + outer[-1][-2::-1] + [r[0] for r in outer[-2:0:-1]]
        low = []
        for x in rim:
            s, t = where[x]; av = edge(a[0], t) * (1 - s) + edge(a[1], t) * s; vv = edge(v[0], s) * (1 - t) + edge(v[1], s) * t
            y = bm.verts.new(f.at(av, vv, off)); where[y] = (s, t); low.append(y)
        for i in range(len(rim)):
            j = (i + 1) % len(rim); bm.faces.new((rim[i], low[i], low[j], rim[j]))
        bm.normal_update()
        mid = outer[nv // 2][nu // 2]; out = f.at(edge(a[0], .5) * .5 + edge(a[1], .5) * .5, edge(v[0], .5) * .5 + edge(v[1], .5) * .5, 1) - f.at(edge(a[0], .5) * .5 + edge(a[1], .5) * .5, edge(v[0], .5) * .5 + edge(v[1], .5) * .5)
        if mid.normal.dot(out) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        for face in bm.faces:
            for l in face.loops:
                s, t = where[l.vert]
                l[uv].uv = ((det % 4 + .02 + .96 * s) / 4, 1 - (det // 4 + .98 - .96 * t) / 4)
                if dec:
                    cell, cx, cy, w, h = dec; x, y = (s, t) if f.axis == 'y' else (1 - t, 1 - s) if edge(a[0], .5) > 0 else (t, s); x, y = (x - cx) / w + .5, (y - cy) / h + .5
                    l[dc].uv = (x, y)
                else: l[dc].uv = (-9, -9)
        if bevel:
            bm.normal_update(); rims = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > rad(48)]
            bmesh.ops.bevel(bm, geom=rims, offset=min(bevel, thick * .45), segments=1, profile=0.6, affect='EDGES', clamp_overlap=True)
        self.add(kind, bm, **k); self.parts[-1].dec = dec
        return self
    def box(self, kind, w, h, d, at=(0, 0, 0), r=(0, 0, 0), b=0.008, top=(1, 1), slide=0.0, det=None, **k):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            t = v.co.y + .5
            v.co = Vector((v.co.x * w * (1 + (top[0] - 1) * t), v.co.y * h, v.co.z * d * (1 + (top[1] - 1) * t) + slide * t))
        return self.add(kind, bm, at, r, bevel=min(b, w * .3, h * .3, d * .3), **k)
    def cut(self, kind, points, thick, plane='side', at=(0, 0, 0), r=(0, 0, 0), b=0.008, taper=1.0, round=0, **k):
        """A solid cut from a drawing: [forward, up] seen from the side, or [across, up] from the front.
        `taper` narrows its two faces, `round` softens the corners of the drawing."""
        pts = [Vector(p) for p in points]
        if round:
            new = []
            for i, p in enumerate(pts):
                a, c = pts[i - 1] - p, pts[(i + 1) % len(pts)] - p; ra, rc = min(round, a.length * .4), min(round, c.length * .4)
                p0, p2 = p + a.normalized() * ra, p + c.normalized() * rc
                new += [(p0 * (1 - t) ** 2 + p * 2 * t * (1 - t) + p2 * t * t) for t in (0, .33, .67, 1)]
            pts = new
        c = sum(pts, Vector((0, 0))) / len(pts); bm = bmesh.new(); rings = []
        for s, q in ((-.5, taper), (-.5 + .25, 1), (.25, 1), (.5, taper)) if taper != 1 else ((-.5, 1), (.5, 1)):
            row = []
            for p in pts:
                x = c + (p - c) * q
                row.append(bm.verts.new((s * thick, x.y, x.x) if plane == 'side' else (x.x, x.y, s * thick)))
            rings.append(row)
        n = len(pts)
        for A, B in zip(rings, rings[1:]):
            for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
        bm.faces.new(rings[0]); bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        k.setdefault('sharp', 32)
        return self.add(kind, bm, at, r, bevel=b, **k)
    def lathe(self, kind, line, at=(0, 0, 0), r=(0, 0, 0), n=20, b=0.0, smooth=0, **k):
        "Turned round y, from a list of [radius, height]."
        pts = curve(line, smooth) if smooth else line; n = less(n, 8)
        bm = bmesh.new(); rows = []
        for rr, y in pts:
            rows.append([bm.verts.new((0, y, 0))] * n if rr < 1e-5 else [bm.verts.new((math.sin(2 * math.pi * i / n) * rr, y, math.cos(2 * math.pi * i / n) * rr)) for i in range(n)])
        for A, B in zip(rows, rows[1:]):
            for i in range(n):
                f = [A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]]; f = [v for j, v in enumerate(f) if v not in f[:j]]
                if len(f) > 2: bm.faces.new(f)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.add(kind, bm, at, r, bevel=b, **k)
    def rod(self, kind, rr, h, at=(0, 0, 0), r=(0, 0, 0), r2=None, n=14, b=0.003, **k):
        r2 = rr if r2 is None else r2; b = min(b, rr * .35, h * .3)
        return self.lathe(kind, [(0, -h / 2), (rr - b, -h / 2), (rr, -h / 2 + b), (r2, h / 2 - b), (r2 - b, h / 2), (0, h / 2)], at, r, n, **k)
    def cup(self, kind, rr, h, wall, deep, at=(0, 0, 0), r=(0, 0, 0), n=16, **k):
        b = min(.003, wall * .3)
        return self.lathe(kind, [(0, -h / 2), (rr - b, -h / 2), (rr, -h / 2 + b), (rr, h / 2 - b), (rr - b, h / 2), (rr - wall, h / 2), (rr - wall, h / 2 - deep), (0, h / 2 - deep)], at, r, n, **k)
    def ball(self, kind, rr, at=(0, 0, 0), r=(0, 0, 0), flat=1.0, lo=-1.0, n=18, **k):
        a0 = math.asin(lo); steps = max(4, round(n / 2 * (1 - lo) / 2))
        line = [(max(0, math.cos(a0 + (math.pi / 2 - a0) * i / steps)) * rr, math.sin(a0 + (math.pi / 2 - a0) * i / steps) * rr * flat) for i in range(steps + 1)]
        if lo > -.99: line = [(0, line[0][1])] + line
        return self.lathe(kind, line, at, r, n, **k)
    def hose(self, kind, points, rr, n=8, ribs=0, **k):
        p = curve(points, max(7, len(points) * 5)) if not ribs else curve(points, ribs * 2 + 1)
        bm = bmesh.new(); rows = []; up = Vector((.13, .2, .97)).normalized()
        for i, c in enumerate(p):
            d = Vector(p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]).normalized(); x = d.cross(up).normalized(); y = d.cross(x).normalized(); up = -y if y.dot(up) < 0 else y
            y = up; q = rr * (1 if not ribs or i % 2 else .8)
            rows.append([bm.verts.new(Vector(c) + (x * math.cos(2 * math.pi * j / n) + y * math.sin(2 * math.pi * j / n)) * q) for j in range(n)])
        for A, B in zip(rows, rows[1:]):
            for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if sum((f.normal.dot(f.calc_center_median() - Vector(p[min(len(p) - 1, 1)])) for f in list(bm.faces)[:n]), 0) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        return self.add(kind, bm, sharp=80, **k)
    def strap(self, kind, points, wide, thick, mid=(0, None, 0), steps=0, **k):
        "A flat strap through some points, lying on whatever's inside it: its back is towards `mid` (None follows the strap)."
        p = [Vector(q) for q in curve(points, steps or max(7, len(points) * 4))]; bm = bmesh.new(); rows = []
        for i, c in enumerate(p):
            d = (p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]).normalized(); n = c - Vector([c[j] if m is None else m for j, m in enumerate(mid)])
            n = (n - d * n.dot(d)).normalized(); x = n.cross(d).normalized() * wide / 2; t = n * thick
            rows.append([bm.verts.new(q) for q in (c - x, c + x, c + x * .96 + t, c - x * .96 + t)])
        for A, B in zip(rows, rows[1:]):
            for i in range(4): bm.faces.new((A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]))
        bm.faces.new(rows[0]); bm.faces.new(rows[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.add(kind, bm, sharp=40, **k)
    def buckle(self, f, a, v, w=.04, h=.035, off=.014, kind='steel', tilt=0.0):
        at = f.at(a, v, off); r = (0, rad(a), tilt)
        return self.box(kind, w, h, .008, at, r, b=.003).box('dark', w * .55, h * .5, .012, at, r, b=.002)
    def pouch(self, kind, f, a, v, w, h, d, off=.0, flap=True, tilt=0.0, r0=0.0):
        "A pouch on a belt, with a flap and a stud."
        at = f.at(a, v, off + d / 2); r = (r0, rad(a), tilt); m = Matrix.Translation(at) @ turn(r)
        self.box(kind, w, h, d, at, r, b=.008, top=(.94, .9))
        if flap: self.box(kind, w * 1.05, h * .42, d * 1.06, m @ Vector((0, h * .32, d * .03)), r, b=.006).rod('brass', .005, .006, m @ Vector((0, h * .17, d * .57)), (r[0] + math.pi / 2, r[1], 0), n=8, b=.001)
        return self
    # ---- Bits they've all got ----
    def joint(self, rr, w, at=(0, 0, 0)):
        "A hub across x: a dark drum, a bright cap each end, and a bolt in the middle of it."
        z = (0, 0, math.pi / 2)
        self.lathe('dark', [(0, -w / 2), (rr * .86, -w / 2), (rr, -w * .36), (rr, -w * .12), (rr * .9, -w * .08), (rr * .9, w * .08), (rr, w * .12), (rr, w * .36), (rr * .86, w / 2), (0, w / 2)], at, z, 20)
        self.lathe('steel', [(0, -w * .57), (rr * .5, -w * .57), (rr * .6, -w * .5), (rr * .6, w * .5), (rr * .5, w * .57), (0, w * .57)], at, z, 14)
        return self.rod('dark', rr * .24, w * 1.22, at, z, n=6, b=.001)
    def piston(self, long, rr, at, r=(0, 0, 0)):
        d = turn(r) @ Vector((0, 1, 0)); a = Vector(at)
        self.lathe('dark', [(0, -long * .1), (rr * .8, -long * .1), (rr, -long * .07), (rr, long * .44), (rr * 1.18, long * .45), (rr * 1.18, long * .5), (0, long * .5)], a, r, 10)
        self.rod('chrome', rr * .52, long * .5, a - d * long * .3, r, n=10, b=.001)
        return self.ball('steel', rr * .95, a - d * long * .53, r, n=10)
    def bolts(self, rr, spots, r=(math.pi / 2, 0, 0)):
        for at in spots: self.lathe('steel', [(0, -rr * .5), (rr, -rr * .5), (rr, rr * .25), (rr * .8, rr * .5), (0, rr * .5)], at, r, 6)
        return self
    def lens(self, rr, at, r=(math.pi / 2, 0, 0), deep=.03):
        self.lathe('dark', [(0, -deep * .6), (rr * 1.4, -deep * .6), (rr * 1.5, -deep * .5), (rr * 1.5, deep * .42), (rr * 1.38, deep * .5), (rr * 1.2, deep * .5), (rr * 1.08, deep * .1), (0, deep * .1)], at, r, 18)
        return self.ball('glow', rr, Vector(at) + turn(r) @ Vector((0, deep * .08, 0)), r, .45, 0, 16)
    def mind(self, rr, h, at, r=(0, 0, 0)):
        "The jar, the cage round it, and whatever's left of whoever's inside."
        m = Matrix.Translation(at) @ turn(r)
        self.rod('cell', rr * .8, h * .84, at, r, n=14, b=.006)
        for s in (-1, 1):
            self.lathe('steel', [(0, -h * .09), (rr * .8, -h * .09), (rr, -h * .05), (rr, h * .04), (rr * .92, h * .08), (0, h * .08)], m @ Vector((0, s * h * .46, 0)), r, 14)
            self.lathe('dark', [(rr * .86, -h * .02), (rr * 1.04, -h * .02), (rr * 1.04, h * .02), (rr * .86, h * .02)], m @ Vector((0, s * h * .16, 0)), r, 14)
        for i in range(4):
            a = i / 4 * 2 * math.pi + .4; self.rod('dark', rr * .09, h * .86, m @ Vector((math.sin(a) * rr * .95, 0, math.cos(a) * rr * .95)), r, n=6, b=.001)
        return self
    def barrel(self, rr, long, at, shroud=.55):
        "A gun with a shroud, along +z from `at`."
        x, y, z = at; f = (math.pi / 2, 0, 0)
        self.rod('steel', rr * .6, long, (x, y, z + long / 2), f, rr * .54, 14)
        line = [(0, 0), (rr * .9, 0), (rr, long * shroud * .04)]
        for i in range(5):
            q = long * shroud * (.14 + i * .17); line += [(rr, q), (rr * .82, q + .004), (rr * .82, q + long * shroud * .06), (rr, q + long * shroud * .06 + .004)]
        self.lathe('dark', line + [(rr, long * shroud * .97), (rr * .8, long * shroud), (0, long * shroud)], at, f, 16)
        return self.lathe('dark', [(0, -rr), (rr * .8, -rr), (rr * .95, -rr * .7), (rr * .95, rr * .2), (rr * .8, rr * .3), (rr * .8, rr * .5), (rr * .95, rr * .6), (rr * .95, rr * .95), (rr * .85, rr), (rr * .5, rr), (rr * .5, -rr * .3), (0, -rr * .3)], (x, y, z + long), f, 16)
