# A head for everybody who might join, made to match their portrait in public/faces. Sizes are in metres, standing where they stand.
import math, random, bmesh
from mathutils import Vector, Matrix, noise
from kit import Form, rad, turn, less
F = (math.pi / 2, 0, 0); X = (0, 0, math.pi / 2); PI = math.pi
lin = lambda h: tuple(((c / 255) ** 2.2) for c in ((h >> 16) & 255, (h >> 8) & 255, h & 255))
bell = lambda x, y, x0, y0, sx, sy: math.exp(-((x - x0) / sx) ** 2 - ((y - y0) / sy) ** 2)
def along(pts, y):
    for (a, p), (b, q) in zip(pts, pts[1:]):
        if (a - y) * (b - y) <= 0: t = (y - a) / (b - a); t = t * t * (3 - 2 * t); return p + (q - p) * t
    return 0
def sheet(rows, close=True):
    bm = bmesh.new(); lay = bm.verts.layers.float_color.new('dab'); vs = [[bm.verts.new(p) for p in r] for r in rows]; n = len(vs[0])
    for v in bm.verts: v[lay] = (0, 0, 0, 0)
    for a, b in zip(vs, vs[1:]):
        for i in range(n if close else n - 1): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    return bm, vs

class Face:
    def __init__(s, wide=1.0, jaw=1.0, long=1.0, brow=1.0, nose=1.0, flat=0.0, lips=1.0, chin=1.0, cheek=1.0, age=0.0, fat=0.0, skull=1.0):
        s.__dict__.update(locals()); w, j = wide, jaw * wide
        s.f = Form([[1.577, 0, .05, .016 * j, .018], [1.586, 0, .042, .036 * j, .042 + .006 * fat], [1.604, 0, .03, .051 * j, .062], [1.63, 0, .018, .0595 * (j + w) / 2 + .006 * fat, .079], [1.66, 0, .01, .0665 * w, .09], [1.69, 0, .004, .0705 * w, .096], [1.72, 0, .0, .0735 * w * skull, .098], [1.755, 0, -.004, .0755 * w * skull, .098 * skull], [1.79, 0, -.008, .067 * w * skull, .085 * skull], [1.815, 0, -.012, .045 * skull, .057], [1.8285, 0, -.014, .015, .019]], steps=60)
        s.nosey = [(1.735, .0), (1.715, .004), (1.7, .0095 * nose), (1.685, .0185 * nose), (1.669, .031 * nose), (1.661, .027 * nose), (1.6535, .005), (1.648, 0)]
    def dent(s, x, y):
        m = abs(x); w = along([(1.735, .012), (1.70, .0075), (1.685, .009), (1.668, .0125), (1.6535, .012), (1.648, .012)], y) or .012
        w *= 1 + .35 * s.flat
        d = along(s.nosey, y) * math.exp(-(x / w) ** 2 * 1.15) + .0085 * bell(m, y, .0125 * (1 + .3 * s.flat), 1.6605, .0062, .0062)
        d += -.0165 * bell(m, y, .0315, 1.697, .0165, .0105) + .0095 * s.brow * bell(m, y, .03, 1.7155, .021, .0065) + .004 * (s.brow - .6) * bell(x, y, 0, 1.713, .012, .007)
        d += .0078 * s.cheek * bell(m, y, .047, 1.674, .016, .012) - .0062 * (1 + s.age) * (1 - s.fat) * bell(m, y, .046, 1.638, .012, .018) + .007 * s.fat * bell(m, y, .04, 1.645, .02, .018)
        d += s.lips * (.0078 * bell(x, y, 0, 1.6385, .0175, .0042) + .0086 * bell(x, y, 0, 1.6275, .0155, .0045)) - .0078 * bell(x, y, 0, 1.633, .021, .0017) + .003 * bell(x, y, 0, 1.634, .026, .014)
        d += .0105 * s.chin * bell(x, y, 0, 1.6, .016, .0095) - .003 * bell(x, y, 0, 1.6165, .016, .004)
        d += -.0045 * s.age * bell(m - .0165, (y - 1.645) * .8, (1.66 - y) * .55, .0, .003, .016) - .0032 * s.age * (bell(x, y, 0, 1.738, .035, .002) + bell(x, y, 0, 1.748, .032, .002)) - .0025 * s.age * bell(m, y, .034, 1.682, .012, .002)
        return d
    def at(s, a, y, off=0.0):
        v = (y - 1.577) / (1.8285 - 1.577)
        # Rings aren't spaced evenly, so find the one at this height.
        lo, hi = 0.0, 1.0
        for _ in range(14):
            m = (lo + hi) / 2
            if s.f.ring(m)[0] < y: lo = m
            else: hi = m
        p = s.f.at(a, (lo + hi) / 2, off); c = math.cos(rad(a))
        if c > 0: p.z += s.dent(p.x, p.y) * min(1, c * 1.8)
        return p
    def skin(s, k, tone, dab=None, n=46, m=52, kind='skin'):
        n, m = 2 * (less(n * 2, 40) // 2), less(m * 2, 40) * 9 // 10
        ys = [1.5772 + (1.8282 - 1.5772) * t for t in [(i / (m - 1)) for i in range(m)]]; an = [180 * math.copysign(abs(t) ** 1.45, t) for t in [(2 * i / n - 1) for i in range(n)]]
        bm, vs = sheet([[s.at(a, y) for a in an] for y in ys]); lay = bm.verts.layers.float_color['dab']
        for row in (vs[0], vs[-1]): bm.faces.new(row)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); red = (tone[0] * .8, tone[1] * .42, tone[2] * .42); dark = tuple(c * .3 for c in tone)
        for v in bm.verts:
            x, y, z = v.co; c = (0, 0, 0, 0)
            if z > .03:
                q = min(1, 1.1 * (bell(x, y, 0, 1.6385, .019, .0036) + bell(x, y, 0, 1.6275, .0165, .0042))) * .62; c = (*red, q)
                q = max(.75 * bell(x, y, 0, 1.633, .02, .0018), .9 * bell(abs(x), y, .0068, 1.6545, .0035, .0026), .4 * bell(abs(x), y, .0315, 1.699, .016, .009))
                if q > c[3]: c = (*dark, q)
            if dab:
                e = dab(x, y, z)
                if e and e[3] > c[3] * .9: c = e
            v[lay] = c
        k.on('Head').add(kind, bm, sharp=80, tint=.3)
        nk = Form([[1.42, 0, -.02, .078, .07], [1.47, 0, -.018, .061, .06], [1.53, 0, -.012, .054, .056], [1.58, 0, -.004, .055, .06], [1.625, 0, -.004, .053, .062]]); k.on('Neck', [('Head', 1.6), ('Spine2', 1.48)]).form(kind, nk, 20, 10, sharp=80, tint=.3)
        return s
    def eyes(s, k, iris=0x4a2f1c, white=0xbdb3a4, blind=(), glow=None, lid='skin', size=1.0, narrow=0.0, red_=0.0):
        k.on('Head')
        for q in (1, -1):
            r = .0122 * size; c = Vector((q * .0312, 1.6975, s.at(math.degrees(math.atan2(.0312, .09)), 1.6975).z - r * .46)); bad = q in blind
            bm = bmesh.new(); lay = bm.verts.layers.float_color.new('dab'); rings = []
            for d in (0, .2, .24, .46, .52, .8, 1.15, 1.6):
                col = (.8, .82, .8, .9) if bad and d < .5 else (.004, .004, .005, 1) if d <= .2 else (*lin(iris), 1) if d <= .46 else (*lin(white), 1); row = []
                for i in range(12 if d else 1):
                    v = bm.verts.new(c + Vector((math.sin(d) * math.sin(i * PI / 6), math.sin(d) * math.cos(i * PI / 6), math.cos(d))) * r); v[lay] = col; row.append(v)
                rings.append(row if d else row * 12)
            for a, b in zip(rings, rings[1:]):
                for i in range(12): f = [a[i], a[(i + 1) % 12], b[(i + 1) % 12], b[i]]; f = [v for j, v in enumerate(f) if v not in f[:j]]; bm.faces.new(f)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces); k.add(glow or 'eye', bm, sharp=80)
            # Lids: two bits of a slightly bigger ball.
            for lo, hi in ((.24 - narrow * .5, 1.5), (-1.3, -.34 + narrow * .4)):
                R = r * 1.13; rows = [[c + Vector((math.sin(b) * math.cos(t) * 1.16, math.sin(t + (.1 * q * math.sin(b))), math.cos(b) * math.cos(t))) * R for b in [-1.45 + 2.9 * i / 9 for i in range(10)]] for t in [lo + (hi - lo) * j / 4 for j in range(5)]]
                bm, _ = sheet(rows, False); bm.normal_update()
                if sum(f.normal.z for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
                k.add(lid, bm, sharp=80, tint=.3)
        return s
    def ears(s, k, size=1.0, kind='skin'):
        for q in (1, -1):
            e = Form([[-.022, 0, .004, .0035, .007], [-.012, 0, .002, .006, .0115], [.004, 0, -.002, .0065, .0155], [.02, 0, -.005, .0055, .0145], [.03, 0, -.004, .003, .008]]); k.on('Head').form(kind, e, 14, 8, at=(q * (s.at(90, 1.69).x + .003), 1.69, -.006), r=(-.12, q * -.35, q * -.12), scale=(size,) * 3, sharp=80, tint=.3)
            k.form('dark' if kind != 'skin' else kind, Form([[-.008, 0, .002, .003, .005], [.016, 0, -.002, .003, .008]]), 10, 3, at=(q * (s.at(90, 1.69).x + .0078), 1.69, -.003), r=(-.12, q * -.35, q * -.12), tint=.3)
        return s
    def cover(s, k, kind, deep, n=54, m=40, lo=1.58, hi=1.828, rough=.0, seed=1, sharp=75, bone='Head'):
        "Hair: a skin over the head, as deep as `deep(a, y)` says. Nothing where that's nothing."
        an = [-180 + 360 * i / n for i in range(n)]; ys = [lo + (hi - lo) * j / (m - 1) for j in range(m)]; rows, depth = [], []
        for y in ys:
            row, ds = [], []
            for a in an:
                d = deep(a, y); ds.append(d); p = s.at(a, y); q = (d if d else -.004) + (rough * noise.noise(Vector((a * .11 * max(.3, math.cos((y - 1.7) * 7)), y * 26, seed))) if d > 0 else 0); c = Vector((0, 1.70, -.006)); row.append(p + (p - c).normalized() * q)
            rows.append(row); depth.append(ds)
        bm, vs = sheet(rows); bm.faces.new(vs[-1]) if min(depth[-1]) > 0 else None; flat = {v: depth[j][i] for j, r in enumerate(vs) for i, v in enumerate(r)}
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(flat[v] <= 0 for v in f.verts)], context='FACES'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.normal_update()
        if sum(f.normal.dot(f.calc_center_median() - Vector((0, 1.7, 0))) for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        k.on(bone).add(kind, bm, sharp=sharp, tint=.3); return s
    def brows(s, k, fat=1.0, tilt=0.0, kind='hair'):
        for q in (1, -1):
            for i in range(7):
                a = 6 + i * 3.6; y = 1.7125 + .006 * math.sin(i / 6 * 2.2) + tilt * (a - 18) * .00022; lock(k, [s.at(q * a, y - .0022, .0002), s.at(q * (a + 3.5), y + .001, .0022 * fat), s.at(q * (a + 7.5), y + .0006, .0003)], .0029 * fat, .0006, kind, 5)
        return s
def lock(k, pts, r0, r1=.001, kind='hair', n=7):
    "Something that tapers: a lock of hair, a horn, a tusk."
    from kit import curve
    p = [Vector(c) for c in curve(pts, max(6, len(pts) * 3))]; rows = []; up = Vector((.3, .2, .93))
    for i, c in enumerate(p):
        d = (p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]).normalized(); x = d.cross(up).normalized(); y = d.cross(x); t = i / (len(p) - 1); r = r0 + (r1 - r0) * t ** 1.2
        rows.append([c + (x * math.cos(2 * PI * j / n) + y * math.sin(2 * PI * j / n)) * r for j in range(n)])
    bm, vs = sheet(rows); bm.faces.new(vs[0]); bm.faces.new(vs[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return k.on('Head').add(kind, bm, sharp=70, tint=.3)
def tuft(k, f, spots, long, r, lean=(0, .5, -.5), seed=1, kind='hair', curl=.3):
    R = random.Random(seed)
    for a, y in spots:
        p = f.at(a, y, -.002); o = (p - Vector((0, 1.69, -.01))).normalized(); q = long * R.uniform(.7, 1.25); d = (o + Vector(lean) + Vector([R.uniform(-curl, curl) for _ in range(3)])).normalized()
        lock(k, [p, p + (o * .5 + d * .5) * q * .5, p + d * q], r * R.uniform(.8, 1.2), .0008, kind, 5)
def top(front=1.755, side=1.70, back=1.62, deep=.006):
    line = [(0, front), (30, front + .004), (48, front - .012), (60, side + .012), (68, side - .03), (76, side - .03), (84, side + .014), (98, side + .016), (110, side - .02), (128, back), (180, back)]
    def f(a, y):
        e = next(p + (q - p) * (abs(a) - m) / (n - m) for (m, p), (n, q) in zip(line, line[1:]) if abs(a) <= n) + .004 * noise.noise(Vector((a * .2, 0, front * 50)))
        return max(-.004, min(deep, (y - e) * .6))
    return f
def beard(deep=.012, high=1.655, lip=True, drop=0):
    line = [(0, high - .004 if lip else 1.625), (22, high - .008), (40, high - .012), (62, high + .012), (74, high + .03), (78, 1.5), (180, 1.5)]
    def f(a, y):
        m = abs(a); e = next(p + (q - p) * (m - i) / (j - i) for (i, p), (j, q) in zip(line, line[1:]) if m <= j); d = (e - y) * .7
        mouth = math.hypot((m - 0) / 20, (y - 1.6325) / .0095) - 1; d = min(d, mouth * .012, (77 - m) * .0012)
        return max(-.004, min(deep, d)) * (1 + drop * max(0, 1.61 - y) * 30 if d > 0 else 1)
    return f
def island(deep, **lines):
    "A patch of hair in between angles and heights: `a=(from, to)`, `y=(from, to)`."
    (a0, a1), (y0, y1) = lines['a'], lines['y']
    return lambda a, y: max(-.004, min(deep, (abs(a) - a0) * .0012, (a1 - abs(a)) * .0012, (y - y0) * .6, (y1 - y) * .6))
def fringe(deep, high, low=1.64, start=62):
    "What's left round the sides when the top has gone, going round the ear."
    return lambda a, y: max(-.004, min(deep, (abs(a) - start) * .0012, (high - y) * .6, (y - low) * .6, (math.hypot((abs(a) - 88) / 16, (y - 1.69) / .026) - 1) * .012))
def glasses(k, r=.0175, kind='dark', y=1.694):
    k.on('Head')
    for q in (1, -1): k.lathe(kind, [(r - .0005, -.0015), (r + .0022, -.0015), (r + .0022, .0015), (r - .0005, .0015)], (q * .0305, y, .1075), F, 20); k.hose(kind, [[q * .049, y + .004, .106], [q * .068, y + .006, .07], [q * .0745, y + .004, -.004]], .0018, 6)
    k.hose(kind, [[-.013, y + .003, .108], [0, y + .0065, .111], [.013, y + .003, .108]], .0016, 6)
def stubble(tone, amount=.45, high=1.652, scalp=None, line=1.755, freckles=0, scar=None, extra=None):
    "What's under the skin: shaved hair, freckles, scars."
    def f(x, y, z):
        p = Vector((x * 400, y * 400, z * 400)); g = noise.noise(p) * .5 + .5; m = math.atan2(abs(x), z); c = None
        if extra: c = extra(x, y, z)
        if c: return c
        if scar and scar(x, y): return (.42, .1, .08, .7)
        if amount and y < high and m < 1.35 and not (abs(x) < .024 and 1.622 < y < 1.643): return (*tone, amount * (.6 + .5 * g) * min(1, (high - y) / .01))
        if scalp is not None and y > (line if m < .62 else line - .055 * min(1, (m - .62) / .4) if m < 1.9 else 1.62) and not (1.2 < m < 1.75 and y < 1.71): return (*tone, scalp * (.75 + .35 * g))
        if freckles and z > .05 and 1.655 < y < 1.70 and g > .66: return (.34, .12, .05, freckles)
    return f
def human(tone, hair=0x2c1f17, **more): return lambda fn: (fn, {'skin': tone, 'hair': hair, 'wear': .03, 'fabric': 0x3a352c, 'cloth': 0x4a4a42, **more})
T = lambda h: lin(h)
PEOPLE = {}
def who(name, *a, **b):
    def put(fn): PEOPLE[name] = human(*a, **b)(fn); return fn
    return put

# ---- The humans ----
@who('Corrigan', 0xc98e6c, 0x8c3a2c)
def _(k):
    f = Face(jaw=.93, age=.35, cheek=1.2).skin(k, T(0xc98e6c), stubble((.05, .03, .03), 0, scar=lambda x, y: abs(y - 1.682 - x * .5) < .002 and abs(x) < .016)).eyes(k, 0x5a7a8a, narrow=.15).ears(k).brows(k)
    f.cover(k, 'hair', top(1.768, 1.70, 1.635, .007), rough=.005); tuft(k, f, [(a, y) for y in (1.775, 1.79, 1.805, 1.818) for a in range(-70, 71, 20)], .036, .0105, (.6, -.25, .25), 3)
@who('Doyle', 0xd9a07c, 0x3f8a34)
def _(k):
    f = Face(wide=1.06, jaw=1.14, fat=1.0, lips=1.15, nose=.85).skin(k, T(0xd9a07c), stubble((.05, .035, .025), 0, scalp=.4, freckles=.5)).eyes(k, 0x4a6a3a).ears(k).brows(k, 1.0); k.rod('brass', .0022, .002, f.at(9, 1.662, .002), F, n=8)
    for i in range(11): y = [1.782, 1.8, 1.812, 1.822, 1.828, 1.826, 1.818, 1.8, 1.77, 1.735, 1.7][i]; a = 0 if i < 5 else 180; [lock(k, [f.at(a + q, y, -.004), f.at(a + q, y, .03) + Vector((q * .0006, .012, 0)), f.at(a + q, y, .062) + Vector((q * .0016, .03, -.012))], .019, .0015, 'hair', 7) for q in (-5, 5)]
@who('Crake', 0xbd8a68, 0x8a8378, cloth=0x26282b)
def _(k):
    f = Face(jaw=.88, age=1.2, cheek=1.35, nose=1.2).skin(k, T(0xbd8a68), stubble((.25, .23, .2), .35)).eyes(k, 0x5a6a70, narrow=.2).ears(k, 1.1).brows(k, 1.3)
    f.cover(k, 'hair', fringe(.009, 1.78), rough=.01); moustache(k, f, .034, .0062, 1.3)
    k.on('Head').form('cloth', Form([[1.74, 0, .0, .083, .105], [1.755, 0, .004, .098, .124], [1.79, 0, .006, .106, .135], [1.818, 0, .0, .09, .116], [1.835, 0, -.005, .05, .066], [1.84, 0, -.005, .012, .016]]), 28, 10, sharp=70, r=(.0, 0, 0)).plate('cloth', Form([[1.738, 0, .03, .088, .126], [1.752, 0, .01, .085, .108]]), (-58, 58), (0, 1), .0, .008, 14, 3).rod('cloth', .008, .006, (0, 1.842, -.005), n=10)
def moustache(k, f, long=.03, r=.006, drop=1.0):
    for q in (1, -1): lock(k, [f.at(q * 1, 1.6485, .003), f.at(q * 11, 1.648, .006), f.at(q * 22, 1.641 - .006 * drop, .006), f.at(q * 30, 1.63 - .016 * drop, .006)], r, .0012, 'hair', 8); lock(k, [f.at(q * 3, 1.646, .004), f.at(q * 14, 1.643, .008), f.at(q * 26, 1.634 - .01 * drop, .008)], r * .8, .001, 'hair', 7)
@who('Lune', 0xe2b394, 0xc08a3a)
def _(k):
    f = Face(wide=.98, jaw=.9, nose=.8, chin=.8, brow=.5, lips=1.2).skin(k, T(0xe2b394), stubble((0, 0, 0), 0, freckles=.75)).eyes(k, 0x5a7a8c, size=1.1).ears(k, .9).brows(k, .8); glasses(k, .0195)
    f.cover(k, 'hair', top(1.768, 1.70, 1.625, .009), rough=.006); c = Vector((0, 1.85, -.045)); R = random.Random(4)
    k.ball('hair', .036, c, n=16, tint=.3); [k.hose('hair', [c + Vector((math.sin(t + i) * .034, math.cos(i * 1.3) * .018 + .008 * math.sin(2 * t), math.cos(t + i) * .034)) for t in [j * .6 for j in range(9)]], .0068, 6) for i in range(5)]
    for q in (1, -1): lock(k, [f.at(q * 44, 1.765, .004), f.at(q * 62, 1.72, .014), f.at(q * 66, 1.67, .012), f.at(q * 62, 1.63, .016)], .0045)
@who('Pym', 0xd6a688, 0x6b3d24)
def _(k):
    burn = lambda x, y, z: (.38, .07, .05, min(.85, 3 * (bell(x, y, .055, 1.62, .022, .035) - .25) * (1 + noise.noise(Vector((x * 160, y * 160, 0)))))) if x > .015 and bell(x, y, .055, 1.62, .022, .035) > .25 else None
    f = Face(wide=.97, jaw=.88, long=1.1, age=.5, cheek=.8).skin(k, T(0xd6a688), stubble((.1, .05, .03), 0, extra=burn)).eyes(k, 0x5a5a4a, narrow=.15).ears(k, 1.1).brows(k, .8); glasses(k, .0165, 'steel')
    f.cover(k, 'hair', fringe(.007, 1.775), rough=.006)
@who('Adeyo', 0x6a4029, 0x120c0a)
def _(k): Face(jaw=1.03, lips=1.5, nose=1.0, flat=.8, cheek=1.2).skin(k, T(0x6a4029), stubble((.012, .008, .006), .35, scalp=.55)).eyes(k, 0x2a180e, blind=(-1,)).ears(k).brows(k, .9)
@who('Baptiste', 0xc4906e, 0x17120f)
def _(k): f = Face(wide=1.04, jaw=1.08, brow=1.5, nose=1.1).skin(k, T(0xc4906e), stubble((.02, .015, .012), .5, scalp=.75)).eyes(k, 0x3f4a50, narrow=.25).ears(k).brows(k, 1.7, -3); f.cover(k, 'hair', beard(.022, 1.662, True, 1.6), rough=.012); moustache(k, f, .03, .008, .8); f.cover(k, 'hair', lambda a, y: max(-.004, min(.006, (y - 1.772 - .012 * max(0, 1 - abs(a) / 50)) * .5)), rough=.004); tuft(k, f, [(a, y) for y in (1.584, 1.596, 1.61) for a in range(-50, 51, 20)], .05, .008, (0, -1.1, .3), 2, curl=.25)
@who('Marrable', 0xcc9574, 0xb9b2a4)
def _(k):
    f = Face(wide=1.02, age=1.3, nose=1.25, brow=1.3).skin(k, T(0xcc9574), stubble((.3, .28, .25), .25)).eyes(k, 0x5a6a78, narrow=.25).ears(k, 1.15).brows(k, 1.9); f.cover(k, 'hair', fringe(.007, 1.762), rough=.008)
    moustache(k, f, .04, .0098, 1.1); moustache(k, f, .04, .0075, 1.5); k.on('Head').ball('leather', .017, f.at(-19.5, 1.698, -.002), F, .4, 0, 14); k.strap('leather', [f.at(a, y, .003) for a, y in ((-19, 1.703), (0, 1.735), (30, 1.765), (70, 1.78), (110, 1.76), (150, 1.72), (190, 1.69), (230, 1.672), (270, 1.667), (300, 1.672), (328, 1.688), (341, 1.698))], .0055, .0015, (0, 1.7, 0), 34)
@who('Ishi', 0xd8a584, 0x0e0c0e)
def _(k):
    f = Face(wide=1.0, jaw=.9, nose=.75, flat=.4, brow=.5, lips=1.25, cheek=1.2).skin(k, T(0xd8a584), stubble((0, 0, 0), 0, freckles=.35)).eyes(k, 0x1f120c, narrow=.3).ears(k, .9).brows(k, .8)
    f.cover(k, 'hair', top(1.772, 1.695, 1.61, .01), rough=.004); p = [Vector(c) for c in ((.055, 1.64, -.05), (.085, 1.58, -.02), (.098, 1.52, .05), (.1, 1.46, .1), (.102, 1.39, .145), (.1, 1.32, .16))]
    from kit import curve
    c = [Vector(q) for q in curve([list(q) for q in p], 30)]; k.on('Spine2')
    for j in range(3): k.hose('hair', [q + Vector((math.sin(i * .85 + j * 2.1) * .0085, 0, math.cos(i * 1.7 + j * 4.2) * .0055)) for i, q in enumerate(c)], .0085, 6)
    k.rod('fabric', .0125, .016, p[-1], (.1, 0, 0), n=10); k.hose('hair', [p[-1], p[-1] + Vector((0, -.03, .002)), p[-1] + Vector((0, -.055, .0))], .0075, 6)
@who('Tavita', 0xb07a4e, 0x17100c)
def _(k):
    ink = lambda x, y, z: (.02, .02, .025, .75) if abs(x) > .05 and y < 1.615 and math.sin(x * 900) * math.sin(y * 700) > .1 else None
    Face(wide=1.1, jaw=1.24, fat=.6, brow=1.3, flat=.8, nose=1.05, lips=1.3, chin=1.2).skin(k, T(0xb07a4e), stubble((.02, .014, .01), .2, scalp=.55, scar=lambda x, y: abs(x + .012 - (y - 1.68) * .4) < .0028 and abs(y - 1.678) < .016, extra=ink)).eyes(k, 0x2a180e, narrow=.3).ears(k).brows(k, 1.3, 2)
@who('Harjit', 0xa8744c, 0x0f0c0b, cloth=0x7a1f1a)
def _(k):
    f = Face(nose=1.2, brow=1.2).skin(k, T(0xa8744c), stubble((.02, .015, .012), .5)).eyes(k, 0x2a180e).ears(k).brows(k, 1.7); f.cover(k, 'hair', beard(.018, 1.668, True, 1.8), rough=.008); moustache(k, f, .03, .0066, .1); tuft(k, f, [(a, y) for y in (1.584, 1.598) for a in range(-45, 46, 18)], .045, .009, (0, -1.1, .25), 7, curl=.2)
    k.on('Head').form('cloth', Form([[1.735, 0, -.002, .088, .108], [1.76, 0, -.005, .108, .128], [1.8, 0, -.014, .114, .134], [1.84, 0, -.024, .095, .114], [1.868, 0, -.03, .055, .07], [1.876, 0, -.03, .014, .02]]), 30, 12, sharp=80)
    for i in range(8): h = i / 7; k.hose('cloth', [(math.sin(a) * (.098 + .016 * math.sin(h * PI) - .03 * h * h), 1.742 + h * .1 + (.016 + h * .012) * math.cos(a) * (1 if i % 2 else .7) + .01 * math.sin(a * (1 if i % 2 else -1)), math.cos(a) * (.118 + .014 * math.sin(h * PI) - .034 * h * h) - .004 - h * .024) for a in [2.6 + j / 16 * 2 * PI for j in range(18)]], .0135, 7)
@who('Okoro', 0x573524, 0xb4b0a8)
def _(k):
    f = Face(wide=1.03, age=1.0, flat=.8, nose=1.1, lips=1.35, brow=1.2).skin(k, T(0x573524)).eyes(k, 0x22140c, narrow=.15).ears(k, 1.1).brows(k, 1.4); f.cover(k, 'hair', top(1.775, 1.70, 1.64, .008), rough=.008); f.cover(k, 'hair', beard(.011, 1.67), rough=.009)
    k.on('Spine2').lathe('steel', [(0, 0), (.03, 0), (.034, .01), (.026, .03), (.012, .04), (0, .04)], (.035, 1.44, .155), (1.3, .3, 0), 14).rod('dark', .016, .03, (.07, 1.43, .145), (.5, 0, 1.2), n=12); k.hose('rubber', [[.03, 1.42, .165], [.05, 1.34, .19], [.09, 1.28, .18]], .011, ribs=10)
@who('Rooney', 0xdb9f80, 0xa8421a)
def _(k):
    f = Face(wide=1.0, jaw=1.02, chin=1.1, nose=1.1, lips=.8).skin(k, T(0xdb9f80), stubble((.25, .09, .03), .25, freckles=.8)).eyes(k, 0x4a6a78, narrow=.2).ears(k, 1.15).brows(k, 1.2, 3); f.cover(k, 'hair', top(1.768, 1.70, 1.63, .012), rough=.012)
    f.cover(k, 'hair', island(.009, a=(54, 78), y=(1.612, 1.73)), rough=.008); tuft(k, f, [(a, y) for y in (1.765, 1.785, 1.805, 1.82) for a in range(-160, 180, 20)], .05, .011, (.6, .05, .1), 8, curl=.55)
@who('Baek', 0xd0a072, 0x14100e)
def _(k):
    f = Face(wide=1.05, jaw=1.06, flat=.5, nose=.9, cheek=1.2).skin(k, T(0xd0a072), stubble((.02, .015, .012), .12, scalp=.5)).eyes(k, 0x1c100a, narrow=.35).ears(k).brows(k, 1.1)
    k.on('Head').plate('steel', f.f, (18, 62), (.74, .89), .001, .003, 8, 6, det=6, bevel=.001).plate('steel', f.f, (34, 58), (.66, .735), .001, .0025, 6, 3, bevel=.001); k.bolts(.0028, [f.at(a, y, .004) for a, y in ((24, 1.772), (56, 1.772), (24, 1.80), (56, 1.80))], (.9, .7, 0))
@who('Quispe', 0xb87c52, 0x100d0d, cloth=0x6e241c)
def _(k):
    f = Face(wide=1.01, nose=1.25, cheek=1.35, age=.5).skin(k, T(0xb87c52), stubble((.02, .015, .012), .4)).eyes(k, 0x24140c, narrow=.2).ears(k).brows(k, 1.3); f.cover(k, 'hair', top(1.776, 1.695, 1.625, .009), rough=.005); f.cover(k, 'hair', island(.004, a=(-9, 15), y=(1.57, 1.612)), rough=.003)
    for i in range(5): lock(k, [(.008 * (i - 2), 1.70, -.1), (.012 * (i - 2), 1.68, -.145), (.014 * (i - 2), 1.6, -.165), (.01 * (i - 2), 1.5, -.16)], .014, .003)
    k.on('Head').rod('cloth', .016, .014, (0, 1.692, -.112), (1.2, 0, 0), n=12); lock(k, [f.at(20, 1.785, .004), f.at(28, 1.75, .02), f.at(34, 1.70, .016)], .003); wrap(k)
def wrap(k, kind='cloth'):
    k.on('Spine2')
    for i, (y, r) in enumerate(((1.47, .128), (1.5, .112), (1.53, .1))): k.hose(kind, [(math.sin(a) * r, y + .014 * math.sin(a * 2 + i * 2), math.cos(a) * r * .95 - .008) for a in [2.6 + j / 12 * 2 * PI for j in range(14)]], .025 - i * .003, 9)

@who('Prisoner', 0xc99a7c, 0x4a3626)
def _(k): f = Face(jaw=.96, age=.7, cheek=1.5, nose=1.05).skin(k, T(0xc99a7c), stubble((.06, .045, .035), .55)).eyes(k, 0x5a5a48, narrow=.1).ears(k).brows(k, 1.2, 3); f.cover(k, 'hair', top(1.772, 1.70, 1.63, .011), rough=.01); tuft(k, f, [(a, y) for y in (1.775, 1.795, 1.815) for a in range(-150, 180, 26)], .035, .009, (.3, -.1, .3), 11, curl=.5)

# ---- The Krell ----
def krell(tone, crest=0, brute=0.0, eye=0xd8a83a, **more):
    def put(name):
        def go(fn): PEOPLE[name] = (fn, {'skin': tone, 'hair': crest or tone, 'wear': .03, 'cloth': 0x2e2c28, 'fabric': 0x3a352c, **more}); return fn
        return go
    return put
def fin(k, pts, tips, thick=.0035, kind='skin'):
    "A web of skin held out on spines. `pts` is where each spine starts, and `tips` where it ends."
    rows = []; n = 6; m = len(pts)
    for t in [i / (n - 1) for i in range(n)]:
        row = []
        for i in range(m * 2 - 1):
            a, b = i // 2, min(m - 1, (i + 1) // 2); p = (Vector(pts[a]) + Vector(pts[b])) / 2; q = (Vector(tips[a]) + Vector(tips[b])) / 2
            if i % 2: q = p + (q - p) * .76
            row.append(p + (q - p) * t + Vector((0, math.sin(t * PI) * .006, 0)))
        rows.append(row)
    for s in (-1, 1):
        bm, _ = sheet([[c + Vector((s * thick * .3, 0, 0)) for c in r] for r in rows], False); bm.normal_update()
        if sum(f.normal.x for f in bm.faces) * s < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        k.on('Head').add(kind, bm, sharp=80, tint=.3)
    for p, q in zip(pts, tips): p, q = Vector(p), Vector(q); lock(k, [p, (p + q) / 2 + Vector((0, .006, 0)), q], .0062, .0012, kind, 6)
def crestof(k, f, n=7, long=.13, rise=.05, droop=0.0, kind='skin', seed=1, ragged=0.0):
    "The blades that go back off the top of their heads, and the fins where ears would be."
    R = random.Random(seed)
    for w, count, big in ((0, n, 1), (.03, n - 1, .9), (.055, n - 2, .75)):
        for q in ((1,) if not w else (1, -1)):
            for i in range(count):
                # Round the back of the skull, from the crown down.
                t = i / max(1, count - 1); phi = rad(78 - 78 * t - w * 220); wide = f.wide * f.skull; p = Vector((q * w * wide, 1.725 + .094 * math.sin(phi), -.012 - .088 * math.cos(phi) * (1 - w * 3.5)))
                l = long * big * (1.15 - .55 * t) * R.uniform(1 - ragged, 1.06); up = rise * (1 - t) + .012
                lock(k, [p + Vector((-q * w * .1, -.012, .024)), p + Vector((q * w * .22, up * .75 - droop * .01, -l * .42)), p + Vector((q * w * .55, up * 1.3 - droop * .05, -l))], (.019 - .006 * t) * (1.1 - w * 4), .0012, kind, 7)
    for q in (1, -1):
        b = f.at(90, 1.69).x - .004; fin(k, [(q * b, 1.665 + i * .017, -.008 - i * .004) for i in range(4)], [(q * (b + .028 + .007 * i), 1.648 + i * .032, -.062 - .016 * i) for i in range(4)], kind=kind)
def brute(**m): return Face(**{**dict(wide=1.12, jaw=1.3, brow=2.0, nose=.9, flat=1.1, lips=1.1, chin=1.3, cheek=1.3, age=.8), **m})
def slim(**m): return Face(**{**dict(wide=.95, jaw=.84, brow=.9, nose=.85, lips=1.1, chin=.9, cheek=1.4), **m})
spots = lambda c, size, cut, q=.9: lambda x, y, z: (*c, q) if noise.noise(Vector((x, y, z)) * size) > cut else None
@krell(0x8c2f22)('Skael')
def _(k): f = Face(brow=1.5, cheek=1.3, nose=1.05, age=.3).skin(k, T(0x8c2f22), stubble((0, 0, 0), 0, scar=lambda x, y: abs(x - .03 - (y - 1.7) * .5) < .0018 and 1.66 < y < 1.74)).eyes(k, 0xc07a2a, narrow=.3).brows(k, 1.3, -4, 'skin'); crestof(k, f, 7, .15, .06, ragged=.45, seed=3)
@krell(0x6b7358, eye=0x8a6a2a)('Gorrem')
def _(k):
    f = brute(wide=1.18, jaw=1.42).skin(k, T(0x6b7358), spots(T(0x4a5140), 60, .25, .5)).eyes(k, 0x9a6a20, narrow=.3).brows(k, 2.6, -4, 'skin'); crestof(k, f, 6, .12, .04, droop=.6)
    for a, l in ((15, .036), (-15, .03), (25, .02), (-25, .022)): p = f.at(a, 1.622, -.002); lock(k, [p, p + Vector((a * .0002, l * .5, .01)), p + Vector((a * .0003, l, .004))], .0062, .001, 'paint', 7)
@krell(0xcfd0c0, hair=0xb9baa9)('Vessa')
def _(k): f = slim().skin(k, T(0xcfd0c0), lambda x, y, z: (.006, .006, .008, .95) if z > .02 and abs(y - 1.699 - abs(x) * .06) < .0135 - .05 * max(0, abs(x) - .05) else None).eyes(k, 0xa8823a, narrow=.1); crestof(k, f, 8, .19, .07)
@krell(0xc4a021)('Drizh')
def _(k): f = Face(cheek=1.3, brow=1.1, jaw=.95).skin(k, T(0xc4a021), spots((.012, .01, .008), 95, .22, .92)).eyes(k, 0x3a2a12, narrow=.25).brows(k, 1.1, -3, 'skin'); crestof(k, f, 7, .15, .055); k.on('Head').hose('dark', [f.at(18, 1.745, .001), f.at(20, 1.70, .004), f.at(17, 1.665, .001)], .0012, 5); [k.hose('dark', [f.at(15, y, .001), f.at(23, y + .002, .001)], .001, 5) for y in (1.672, 1.685, 1.715, 1.728, 1.74)]
@krell(0x74211c)('Thurk')
def _(k):
    f = Face(wide=1.02, lips=1.4, flat=.5, cheek=1.2, brow=1.2).skin(k, T(0x74211c)).eyes(k, 0xb0702a, narrow=.15).brows(k, 1.2, -2, 'skin'); crestof(k, f, 8, .15, .05); k.on('Head')
    for p in ((.0, 1.872, -.10), (.04, 1.85, -.08), (-.04, 1.85, -.08), (.098, 1.735, -.095), (-.098, 1.735, -.095), (.088, 1.69, -.062), (-.088, 1.69, -.062), (.05, 1.80, -.11), (-.05, 1.80, -.11)): k.lathe('brass', [(.0085, -.0015), (.0115, -.0015), (.0115, .0015), (.0085, .0015)], p, (.4, .8, 1.2), 12)
@krell(0x3f9a88)('Ilka')
def _(k): f = slim(wide=.97, lips=1.3, brow=.5, nose=.7).skin(k, T(0x3f9a88), lambda x, y, z: (.6, .75, .6, .6) if z > .04 and 1.66 < y < 1.745 and noise.noise(Vector((x, y, z)) * 330) > .42 else None).eyes(k, 0x1f5a50, size=1.15); crestof(k, f, 8, .17, .06)
@krell(0x9a9468, hair=0xb5b08c)('Hadrak')
def _(k): f = Face(wide=.97, age=2.0, nose=1.5, cheek=1.6, jaw=.92, brow=1.8).skin(k, T(0x9a9468), spots(T(0x6e6a48), 110, .28, .5)).eyes(k, 0x8a7a3a, narrow=.3).brows(k, 1.5, -2, 'skin'); crestof(k, f, 9, .17, .05, ragged=.5, seed=6); tuft(k, f, [(a, 1.59) for a in range(-32, 33, 8)], .07, .0028, (0, -1.4, .2), 4, curl=.2)
@krell(0x232325)('Zeth')
def _(k): f = Face(wide=1.02, brow=1.7, cheek=1.3, jaw=1.05).skin(k, T(0x232325), stubble((0, 0, 0), 0, extra=lambda x, y, z: (.55, .42, .22, .8) if z > .03 and (abs(abs(x) - .05 + (y - 1.67) * .4) < .0016 and 1.63 < y < 1.69 or abs(y - 1.68 + abs(x) * .2) < .0013 and .028 < abs(x) < .06) else None)).eyes(k, 0xff8a1c, 0xff6a10, glow='glow', narrow=.35).brows(k, 1.4, -5, 'skin'); crestof(k, f, 7, .16, .06)
PEOPLE['Zeth'][1]['glow'] = 0xff7a1c
@krell(0x5d6b80)('Brodd')
def _(k): f = brute(wide=1.1, jaw=1.2, nose=1.1, flat=.7).skin(k, T(0x5d6b80), stubble((0, 0, 0), 0, scar=lambda x, y: abs(x - .02 + (y - 1.74) * .25 + .003 * math.sin(y * 500)) < .002 and y > 1.70 or abs(x + .035 - (y - 1.66) * .6) < .0016 and y < 1.69)).eyes(k, 0x8a6a3a, narrow=.35).brows(k, 2.0, -5, 'skin'); crestof(k, f, 6, .13, .05, droop=.3)
@krell(0x5a93b8)('Serrin')
def _(k): f = Face(jaw=.92, cheek=1.35).skin(k, T(0x5a93b8), lambda x, y, z: (.72, .72, .68, .9) if z > .0 and (abs(abs(x) - .045 - (1.70 - y) * .55) < .0042 and y < 1.70 or abs(y - 1.735 - abs(x) * .5) < .0048 or abs(x) > .035 and abs(y - 1.668) < .0038) else None).eyes(k, 0xa07a3a, narrow=.15).brows(k, 1.0, -2, 'skin'); crestof(k, f, 8, .17, .055)
@krell(0x6f9098)('Ulmek')
def _(k): f = brute(wide=1.02, jaw=1.08, age=1.9, nose=1.35, flat=.9).skin(k, T(0x6f9098), spots(T(0x8a5a3a), 130, .36, .5)).eyes(k, 0xcfd6d2, blind=(1, -1), narrow=.1).brows(k, 1.5, 2, 'skin'); crestof(k, f, 6, .12, .03, droop=.8)
@krell(0x3b3b6a)('Durrok')
def _(k):
    f = brute(wide=1.16, jaw=1.36).skin(k, T(0x3b3b6a)).eyes(k, 0x8a7ab0, narrow=.4).brows(k, 2.5, -5, 'skin'); crestof(k, f, 6, .12, .04, droop=.4); k.on('Spine2').lathe('steel', [(.1, -.022), (.128, -.022), (.134, -.014), (.134, .014), (.128, .022), (.1, .022)], (0, 1.505, -.006), (.12, 0, 0), 28).box('dark', .05, .05, .03, (0, 1.49, .128), (.12, 0, 0), b=.006)
    k.bolts(.007, [(math.sin(a) * .134, 1.505 - .016 * math.cos(a), math.cos(a) * .134 - .006) for a in (.6, 1.2, 1.9, -.6, -1.2, -1.9)]); [k.lathe('steel', [(.008, -.003), (.014, -.003), (.014, .003), (.008, .003)], (.075 + i * .012, 1.47 - i * .022, .125 + i * .004), (1.57 * (i % 2), .5, 0), 10) for i in range(5)]
@krell(0x2fa0a0)('Niv')
def _(k):
    f = slim(nose=1.1, jaw=.9).skin(k, T(0x2fa0a0)).eyes(k, 0x1c1410, size=1.1).brows(k, 1.0, -2, 'skin'); k.on('Head')
    hood = Form([[1.5, 0, -.04, .135, .12], [1.56, 0, -.02, .11, .12], [1.64, 0, -.008, .1, .126], [1.72, 0, -.006, .103, .134], [1.79, 0, -.012, .096, .128], [1.845, 0, -.03, .068, .096], [1.875, 0, -.05, .03, .045], [1.88, 0, -.055, .008, .012]]); k.plate('cloth', hood, ([64, 56, 48, 40, 24, 2], [296, 304, 312, 320, 336, 358]), (.0, .99), .0, .007, 32, 18, bevel=.003, sharp=72)
    fin(k, [(0, 1.8 + .018 * i, -.135 + .012 * i) for i in range(4)], [(0, 1.79 + .045 * i, -.235 + .02 * i) for i in range(4)]); wrap(k)
@krell(0x3f6f9c)('Gask')
def _(k):
    f = brute(wide=1.04, jaw=1.05, nose=1.2, lips=.5, age=1.3).skin(k, T(0x3f6f9c), stubble((0, 0, 0), 0, scar=lambda x, y: x > .02 and (abs(x - .045 + (y - 1.68) * .5) < .003 or abs(x - .055 + (y - 1.66) * .9) < .0022))).eyes(k, 0xc8a83a, narrow=.3).brows(k, 1.6, 4, 'skin'); crestof(k, f, 6, .11, .05, ragged=.4, seed=5)
    k.on('Head'); [k.box('eye', .0052, .0085, .004, f.at(a, 1.6335 + abs(a) * .00022, .0022), (0, rad(a), 0), b=.0008) for a in range(-22, 23, 5)]
@krell(0x6a4690, coat=0x3a4356)('Tarsk')
def _(k): f = Face(nose=1.15, brow=1.4, jaw=1.02, cheek=1.35, age=.4, lips=.8).skin(k, T(0x6a4690)).eyes(k, 0xb8a0d8, narrow=.35).brows(k, 1.4, -6, 'skin'); crestof(k, f, 7, .15, .06)
@krell(0x46788a, leather=0x3a2416)('Hobb')
def _(k): f = brute(wide=1.08, jaw=1.16, age=1.4).skin(k, T(0x46788a)).eyes(k, 0xa07a3a, narrow=.35).brows(k, 2.0, 0, 'skin'); crestof(k, f, 6, .13, .05); k.on('Head').hose('dark', [f.at(-12, 1.633, -.002), f.at(-16, 1.627, .03), f.at(-22, 1.61, .055), f.at(-25, 1.612, .068)], .0036, 7); p = f.at(-25, 1.618, .07); k.lathe('leather', [(0, -.018), (.01, -.016), (.014, -.004), (.0145, .016), (.011, .018), (.0095, .004), (0, .002)], p, (0, 0, 0), 14).ball('glow', .009, p + Vector((0, .006, 0)), flat=.3, lo=0, n=10)

# ---- The Synths ----
def synth(name, **c):
    def go(fn): PEOPLE[name] = (fn, {'wear': .09, 'cell': 0x8fd4ff, 'glow': 0xffa02a, 'paint': 0x9a968a, 'cloth': 0x4a4a42, **c}); return fn
    return go
def post(k, r=.045):
    "A neck that's all pipes."
    k.on('Neck', [('Head', 1.6), ('Spine2', 1.48)]).hose('rubber', [[0, 1.44, -.01], [0, 1.52, -.008], [0, 1.61, 0]], r, 16, ribs=9)
    for a in range(0, 360, 60): x, z = math.sin(rad(a)), math.cos(rad(a)); k.hose('steel' if a % 120 else 'copper', [[x * .07, 1.45, z * .07 - .01], [x * .064, 1.53, z * .062 - .006], [x * .046, 1.61, z * .046]], .0055, 6)
def rivets(k, pts, r=.0045, turn_=F): return k.bolts(r, pts, turn_)
def ring(k, kind, r, wide, deep, at, n=24): return k.lathe(kind, [(r, -deep / 2), (r + wide, -deep / 2), (r + wide, deep * .3), (r + wide * .6, deep / 2), (r, deep / 2)], at, F, n)
@synth('Crossing', paint=0x33486a, glow=0xff2a14, cell=0xff9a1c)
def _(k):
    post(k); k.on('Head').cut('paint', [(-.055, 1.585), (.055, 1.585), (.072, 1.62), (.072, 1.93), (.055, 1.955), (-.055, 1.955), (-.072, 1.93), (-.072, 1.62)], .1, 'front', b=.008, round=.012).box('dark', .1, .3, .012, (0, 1.785, .05), b=.004)
    for y, c in ((1.885, 'cell'), (1.785, 'glass'), (1.685, 'glow')): ring(k, 'dark', .034, .009, .03, (0, y, .064)); k.ball(c, .035, (0, y, .052), F, .4, 0, 18); k.plate('dark', Form([[.0, 0, 0, .046, .046], [.045, 0, 0, .046, .046]]), (-80, 80), (0, 1), 0, .003, 12, 2, at=(0, y, .06), r=(math.pi / 2, 0, PI))
    for q in (1, -1): k.rod('steel', .012, .03, (q * .078, 1.885, 0), X, n=8).rod('steel', .012, .03, (q * .078, 1.685, 0), X, n=8)
    for i in range(3): k.box('dark', .04, .005, .006, (0, 1.605 + i * .011, .051), b=.001)
def diver(k, lens):
    post(k, .05); k.on('Spine2').lathe('brass', [(.085, -.03), (.13, -.03), (.135, -.02), (.125, 0), (.11, .02), (.085, .02)], (0, 1.505, -.005), n=30); k.on('Head').ball('brass', .135, (0, 1.72, 0), n=34).lathe('brass', [(.08, -.02), (.108, -.02), (.112, -.01), (.108, .012), (.08, .016)], (0, 1.605, 0), n=28)
    k.lathe('brass', [(.056, -.02), (.08, -.02), (.084, -.012), (.084, .012), (.078, .018), (.06, .018), (.056, .008)], (0, 1.725, .124), F, 28); rivets(k, [(math.sin(a) * .071, 1.725 + math.cos(a) * .071, .143) for a in [i * PI / 5 for i in range(10)]], .005)
    for q in (1, -1):
        k.lathe('brass', [(0, -.02), (.05, -.02), (.054, -.01), (.05, .014), (.036, .016), (.034, .004), (0, .004)], (q * .128, 1.74, -.01), (0, 0, -q * PI / 2), 20); k.ball('glass', .035, (q * .13, 1.74, -.01), (0, 0, -q * PI / 2), .35, 0, 14); [k.rod('steel', .003, .07, (q * .147, 1.74, -.01), (a, 0, 0), n=6) for a in (.5, 2.07)]
    k.rod('brass', .016, .05, (.1, 1.64, .08), (1.1, .9, 0), n=12).rod('steel', .021, .014, (.118, 1.648, .096), (1.1, .9, 0), n=8); k.hose('brass', [[0, 1.852, .02], [0, 1.868, -.01], [0, 1.852, -.045]], .007)
    lens()
@synth('Bellows', brass=0x8a6a34, glow=0xff9a3a)
def _(k): diver(k, lambda: (k.ball('glass', .057, (0, 1.725, .124), F, .3, 0, 22), k.ball('glow', .03, (0, 1.725, .1385), F, .35, 0, 16)))
@synth('Porthole', brass=0x8f7030)
def _(k):
    def eye():
        bm = bmesh.new(); lay = bm.verts.layers.float_color.new('dab'); c = Vector((0, 1.725, .098)); rings = []
        for d in (0, .22, .26, .5, .54, .9, 1.3): rings.append([bm.verts.new(c + Vector((math.sin(d) * math.sin(i * PI / 10), math.sin(d) * math.cos(i * PI / 10), math.cos(d))) * .055) for i in range(20)])
        for d, r in zip((0, .22, .26, .5, .54, .9, 1.3), rings):
            for v in r: v[lay] = (.005, .005, .006, 1) if d <= .22 else (*lin(0x6a5a34), 1) if d <= .5 else (*lin(0xe4d8bc), 1)
        for a, b in zip(rings, rings[1:]):
            for i in range(20): bm.faces.new((a[i], a[(i + 1) % 20], b[(i + 1) % 20], b[i]))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); k.add('eye', bm, sharp=80)
    diver(k, eye)
@synth('Wicket', paint=0x59613c, cell=0x3fc4ff)
def _(k): post(k); k.on('Head').cut('paint', [(.108, 1.58), (.125, 1.72), (.11, 1.94), (.02, 1.965), (-.09, 1.94), (-.1, 1.66), (-.06, 1.6)], .15, 'side', b=.008, taper=.86).cut('dark', [(.126, 1.765), (.126, 1.8), (.06, 1.8), (.06, 1.765)], .147, 'side', b=.002).box('cell', .13, .012, .006, (0, 1.783, .1255), b=.002); rivets(k, [(q * .045, y, z) for q in (1, -1) for y, z in ((1.61, .113), (1.74, .1265), (1.92, .113))]); k.box('dark', .012, .2, .01, (0, 1.68, .119), (.1, 0, 0), b=.003)
@synth('Plumb', paint=0xd8cdb4, cell=0xa9dcff)
def _(k):
    post(k); k.on('Head').lathe('paint', [(0, 1.585), (.088, 1.585), (.1, 1.6), (.105, 1.7), (.1, 1.78), (.082, 1.83), (.05, 1.855), (0, 1.862)], (0, 0, 0), n=32).hose('paint', [[0, 1.852, .035], [0, 1.885, .01], [0, 1.885, -.02], [0, 1.85, -.045]], .009).lathe('dark', [(.1, -.002), (.1075, -.002), (.1075, .002), (.1, .002)], (0, 1.615, 0), n=32)
    for q in (1, -1): ring(k, 'steel', .018, .007, .02, (q * .04, 1.735, .096), 18); k.ball('cell', .0185, (q * .04, 1.735, .09), F, .6, 0, 14)
    k.hose('dark', [(math.sin(a) * .1055, 1.668 + 5 * a * a * .012, math.cos(a) * .1055) for a in (-.34, -.2, -.07, .07, .2, .34)], .0035, 6); rivets(k, [(math.sin(a) * .105, 1.63, math.cos(a) * .105) for a in (.5, -.5, 1.2, -1.2)], .005)
@synth('Hinge', paint=0xb3a78a, cell=0x8fd4ff)
def _(k):
    f = Face(wide=1.0, jaw=.8, cheek=2.4, nose=.1, lips=0, chin=.9, age=1.5, brow=1.8, skull=1.04); post(k, .035); an = range(-180, 180, 8); ys = [1.648 + i * .009 for i in range(21)]; bm, vs = sheet([[f.at(a, min(y, 1.828)) for a in an] for y in ys]); bm.faces.new(vs[0]); bm.faces.new(vs[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); k.on('Head').add('paint', bm, sharp=60)
    for q, c in ((1, 'cell'), (-1, 'glow')): ring(k, 'dark', .014, .008, .02, (q * .032, 1.697, .086), 18); k.ball(c, .0145, (q * .032, 1.697, .083), F, .8, 0, 14); k.hose('steel', [[q * .062, 1.655, .02], [q * .064, 1.62, .03], [q * .045, 1.585, .07], [0, 1.575, .088]], .006); k.hose('copper', [[q * .03, 1.6, .02], [q * .034, 1.55, .035], [q * .05, 1.5, .03]], .003)
    k.cut('dark', [(-.011, 1.655), (.011, 1.655), (.003, 1.679), (-.003, 1.679)], .02, 'front', (0, 0, .094), b=.002); [k.box('paint', .0062, .012, .006, (math.sin(a) * .05, 1.643, .042 + math.cos(a) * .052), (0, a, 0), b=.0012) for a in [-.9 + i * .2 for i in range(10)]]; [k.box('paint', .0062, .011, .006, (math.sin(a) * .046, 1.59, .038 + math.cos(a) * .05), (0, a, 0), b=.0012) for a in [-.7 + i * .2 for i in range(8)]]
    k.plate('dark', f.f, (20, 70), (.72, .93), .001, .004, 8, 6, det=5)
@synth('Latch', paint=0xa35a34, trim=0xa35a34)
def _(k):
    f = Face(wide=1.06, jaw=1.12, nose=1.5, cheek=1.2, brow=2.0, lips=.9, chin=1.5); post(k); f.skin(k, T(0xa35a34), kind='copper', n=40, m=40); f.ears(k, 1.0, 'copper'); k.on('Head')
    for q in (1, -1): k.rod('copper', .017, .02, (q * .08, 1.69, -.004), X, n=14); lock(k, [f.at(q, 1.648, .004), f.at(q * 14, 1.645, .008), f.at(q * 26, 1.648, .009), f.at(q * 31, 1.658, .01)], .0062, .001, 'dark', 8); k.plate('dark', f.f, (q * 20 - 9, q * 20 + 9), (.49, .515), .0, .004, 5, 2)
    rivets(k, [f.at(a, y, .002) for a, y in ((40, 1.77), (-40, 1.77), (70, 1.64), (-70, 1.64), (30, 1.61), (-30, 1.61))], .0035)
@synth('Dial', paint=0xb9ad92, cell=0x9fd0e8)
def _(k):
    post(k); c = (0, 1.735, 0); k.on('Head').lathe('steel', [(0, -.07), (.1, -.07), (.125, -.05), (.128, .03), (.12, .05), (.104, .05), (.1, .036), (0, .036)], c, F, 34).rod('paint', .1, .01, (0, 1.735, .034), F, n=32).lathe('dark', [(.04, .0), (.058, .0), (.06, .02), (.05, .034), (.042, .034), (.04, .01)], (0, 1.735, .038), F, 24).ball('cell', .042, (0, 1.735, .045), F, .5, 0, 20)
    for i in range(24): a = i * PI / 12; k.box('dark', .0028, .016 if i % 3 else .026, .003, (math.sin(a) * .086, 1.735 + math.cos(a) * .086, .0405), (0, 0, -a), b=.0004)
    for a in (.9, 1.57, 2.3, -.9, -1.57, -2.3): k.rod('steel', .011, .024, (math.sin(a) * .134, 1.735 + math.cos(a) * .134, 0), (0, 0, -a), n=8)
@synth('Gantry', paint=0xb9b19c, cell=0xffa41c)
def _(k):
    post(k); k.on('Head').box('paint', .25, .2, .19, (0, 1.72, 0), b=.014).box('hazard', .2, .045, .008, (0, 1.79, .094), b=.002).box('hazard', .2, .045, .008, (0, 1.655, .094), b=.002)
    for i in range(4): ring(k, 'dark', .0165, .006, .016, (-.0825 + i * .055, 1.723, .098), 16); k.ball('cell', .017, (-.0825 + i * .055, 1.723, .094), F, .6, 0, 12)
    rivets(k, [(q * .11, y, .097) for q in (1, -1) for y in (1.64, 1.8)], .009); [k.rod('steel', .02, .02, (q * .13, 1.72, 0), X, n=10) for q in (1, -1)]
@synth('Beacon', paint=0xbdb296, glow=0xff2414)
def _(k):
    post(k); k.on('Head').lathe('paint', [(0, 1.585), (.098, 1.585), (.1, 1.6), (.07, 1.84), (0, 1.84)], (0, 0, 0), n=28).lathe('steel', [(0, 1.835), (.088, 1.835), (.092, 1.842), (.088, 1.852), (0, 1.852)], (0, 0, 0), n=28).lathe('paint', [(0, 1.93), (.07, 1.93), (.072, 1.938), (.04, 1.965), (.01, 1.985), (0, 1.99)], (0, 0, 0), n=24).rod('glass', .05, .08, (0, 1.892, 0), n=20).ball('glow', .03, (0, 1.892, .03), F, .9, 0, 16)
    for i in range(8): a = i * PI / 4 + .39; k.rod('steel', .0035, .085, (math.sin(a) * .058, 1.892, math.cos(a) * .058), n=6).rod('steel', .003, .028, (math.sin(a) * .086, 1.866, math.cos(a) * .086), n=6)
    ring(k, 'steel', .026, .006, .02, (0, 1.892, .055)); k.lathe('steel', [(.084, -.002), (.088, -.002), (.088, .002), (.084, .002)], (0, 1.88, 0), n=26).box('dark', .03, .05, .01, (0, 1.63, .094), (-.12, 0, 0), b=.003); [k.box('dark', .022, .005, .012, (.045, 1.75 + i * .012, .072), (-.12, .5, 0), b=.001) for i in range(3)]
@synth('Pitprop', paint=0x6e6a62, hazard=0xc98a14, trim=0xc98a14)
def _(k):
    post(k); k.on('Head').cut('paint', [(-.05, 1.585), (.05, 1.585), (.078, 1.64), (.08, 1.76), (-.08, 1.76), (-.078, 1.64)], .16, 'front', b=.008).box('dark', .13, .045, .02, (0, 1.71, .075), b=.004).ball('glow', .014, (-.032, 1.712, .084), F, .6, 0, 12).box('glass', .05, .035, .006, (.034, 1.71, .086), b=.002); rivets(k, [(q * .045, y, .083) for q in (1, -1) for y in (1.61, 1.665)], .004); [k.box('dark', .03, .005, .008, (-.02, 1.625 + i * .012, .08), (0, 0, .2), b=.001) for i in range(3)]
    k.form('trim', Form([[1.755, 0, 0, .1, .112], [1.79, 0, -.002, .1, .114], [1.83, 0, -.004, .084, .098], [1.858, 0, -.006, .05, .06], [1.868, 0, -.006, .014, .02]]), 30, 10, sharp=60).form('trim', Form([[1.75, 0, .012, .12, .145], [1.757, 0, .012, .122, .147], [1.764, 0, .008, .104, .12]]), 32, 3); [k.hose('trim', [[x, 1.79, .108 - abs(x) * .4], [x, 1.85, .055], [x, 1.868 - abs(x) * .2, -.006], [x, 1.85, -.066], [x, 1.79, -.115 + abs(x) * .4]], .007, 6) for x in (-.032, 0, .032)]
@synth('Clinker', paint=0x4d3a30, glow=0xff7a14, wear=.14)
def _(k):
    post(k); k.on('Head').box('paint', .21, .25, .19, (0, 1.72, 0), b=.01).box('paint', .225, .085, .2, (0, 1.815, .004), b=.008).box('dark', .15, .06, .012, (0, 1.69, .092), b=.003).box('glow', .135, .046, .006, (0, 1.69, .0965), b=.002)
    for i in range(8): k.box('dark', .005, .05, .008, (-.0595 + i * .017, 1.69, .102), b=.001)
    rivets(k, [(q * .1, y, .1) for q in (1, -1) for y in (1.61, 1.66, 1.72)] + [(x, 1.845, .105) for x in (-.1, -.033, .033, .1)], .0055); k.rod('steel', .022, .03, (.118, 1.72, 0), X, n=12).rod('steel', .022, .03, (-.118, 1.72, 0), X, n=12); k.lathe('dark', [(0, 0), (.022, 0), (.02, .05), (.028, .055), (.028, .066), (.018, .066), (.018, .05), (0, .05)], (.055, 1.855, -.04), n=14)
@synth('Dugout', paint=0x555a3a, trim=0x555a3a, cell=0xf0ead0)
def _(k):
    post(k); k.on('Head').cut('paint', [(-.045, 1.585), (.045, 1.585), (.074, 1.63), (.076, 1.77), (-.076, 1.77), (-.074, 1.63)], .16, 'front', b=.009); [(ring(k, 'dark', .013, .005, .012, (q * .032, 1.71, .083), 14), k.ball('cell', .0135, (q * .032, 1.71, .08), F, .7, 0, 12)) for q in (1, -1)]; [k.box('dark', .032, .005, .008, (0, 1.625 + i * .011, .08), b=.001) for i in range(4)]; [k.box('dark', .016, .005, .008, (.05, 1.65 + i * .01, .08), b=.001) for i in range(4)]
    k.form('trim', Form([[1.728, 0, 0, .128, .15], [1.735, 0, 0, .126, .148], [1.76, 0, 0, .108, .128], [1.8, 0, -.002, .102, .12], [1.84, 0, -.005, .08, .096], [1.866, 0, -.006, .04, .05], [1.872, 0, -.006, .01, .014]]), 34, 14, sharp=60).strap('leather', [(0, 1.752, .134), (0, 1.8, .121), (0, 1.85, .082), (0, 1.877, 0), (0, 1.85, -.092), (0, 1.76, -.13)], .012, .003, (None, 1.75, 0)); [k.strap('leather', [(q * .1, 1.74, .0), (q * .078, 1.66, .03), (q * .04, 1.58, .06)], .011, .003, (0, 1.68, 0)) for q in (1, -1)]
@synth('Salver', paint=0x101114, trim=0xd8d2c4, cell=0xffffff, wear=-.06)
def _(k):
    f = Face(wide=1.06, jaw=1.05, nose=1.1, cheek=1.0, brow=1.9, lips=0); post(k); f.skin(k, T(0x101114), kind='paint', n=40, m=40); k.on('Head').plate('steel', Form([[1.6, 0, .018, .062, .084], [1.625, 0, .016, .068, .092], [1.66, 0, .01, .074, .098]]), (-82, 82), (0, 1), .004, .008, 20, 4, det=7); [k.plate('cell', f.f, (q * 20 - 9, q * 20 + 9), (.475, .498), .0025, .004, 5, 2) for q in (1, -1)]; [k.rod('paint', .018, .016, (q * .078, 1.69, -.004), X, n=14) for q in (1, -1)]
    k.on('Spine2').cut('dark', [(-.045, 1.452), (-.008, 1.466), (.008, 1.466), (.045, 1.452), (.045, 1.488), (.008, 1.474), (-.008, 1.474), (-.045, 1.488)], .016, 'front', (0, 0, .118), b=.003)
@synth('Furrow', paint=0x7c5a42, cloth=0xa88642, glow=0xff8a1c, wear=.12)
def _(k):
    post(k); k.on('Head').box('paint', .16, .19, .16, (0, 1.68, 0), b=.008); ring(k, 'dark', .027, .009, .02, (-.02, 1.71, .084)); k.ball('glow', .028, (-.02, 1.71, .08), F, .6, 0, 16); rivets(k, [(q * .068, y, .083) for q in (1, -1) for y in (1.6, 1.64, 1.755)], .004); k.box('dark', .004, .18, .004, (.035, 1.68, .081), b=.001)
    brim = Form([[1.745, 0, 0, .205, .215], [1.752, 0, 0, .2, .21], [1.772, 0, 0, .12, .13], [1.785, 0, 0, .093, .098], [1.84, 0, 0, .078, .082], [1.9, 0, -.004, .056, .06], [1.935, 0, -.01, .03, .034], [1.945, 0, -.012, .008, .01]]); k.form('cloth', brim, 36, 18, off=lambda a, v: .006 * math.sin(rad(a) * 5) * (1 - v), sharp=80).strap('leather', [(math.sin(a) * .094, 1.79, math.cos(a) * .099) for a in [i * PI / 8 for i in range(17)]], .018, .003, (0, None, 0))
    R = random.Random(2); [lock(k, [(math.sin(a) * .19, 1.748, math.cos(a) * .2), (math.sin(a) * .225, 1.742 + R.uniform(-.01, .01), math.cos(a) * .235)], .0028, .0008, 'cloth', 4) for a in [i * .42 for i in range(15)]]
@synth('Canvas', paint=0x857a6e, cell=0xffe08a, leather=0xb59a6a, wear=.11)
def _(k):
    post(k); k.on('Head').box('paint', .165, .12, .17, (0, 1.79, .0), b=.008).box('paint', .15, .08, .15, (0, 1.69, -.006), b=.005).box('paint', .17, .065, .175, (0, 1.625, .004), b=.008).box('dark', .05, .014, .01, (.04, 1.716, .07), b=.002).ball('cell', .0075, (.042, 1.716, .073), F, .6, 0, 10); k.box('dark', .09, .004, .004, (0, 1.64, .0925), b=.001)
    for r, y, z in ((.5, 1.735, .0875), (-.5, 1.735, .0915)): k.box('leather', .085, .02, .004, (-.035, y, z), (0, 0, r), b=.001)
    rivets(k, [(x, y, .094) for x in (-.072, -.024, .024, .072) for y in (1.608,)] + [(q * .072, y, .087) for q in (1, -1) for y in (1.77, 1.835)], .0048)
DESIGNS = {n.lower(): d for n, d in PEOPLE.items()}
