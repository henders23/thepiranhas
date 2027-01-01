# The people: five crew, one to a trade, and six of the Concord's. Sizes are in metres.
# The body's drawn where it stands. Arms hang down from the shoulder and legs from the hip, each in its joint's own space,
# and only the left side is made here: build.py mirrors it.
import math
from mathutils import Matrix, Vector
from kit import Form, rad, turn
F = (math.pi / 2, 0, 0); X = (0, 0, math.pi / 2)

# Where every joint is. Arms are held out at 45 degrees, so nothing's hidden when it's painted.
TALL = .5444  # from metres to the size soldiers are in the game
OUT = math.pi / 4; way = Vector((math.sin(OUT), -math.cos(OUT), 0)); arm0 = Vector((.198, 1.44, -.02)); ARM, FORE = .285, .265
SPOT = {'Hips': (0, .98, 0), 'Spine': (0, 1.06, 0), 'Spine1': (0, 1.16, 0), 'Spine2': (0, 1.27, 0), 'Neck': (0, 1.52, -.015), 'Head': (0, 1.6, 0),
    'LeftShoulder': (.05, 1.46, -.02), 'LeftArm': arm0, 'LeftForeArm': arm0 + way * ARM, 'LeftHand': arm0 + way * (ARM + FORE),
    'LeftUpLeg': (.095, .95, 0), 'LeftLeg': (.1, .52, .01), 'LeftFoot': (.105, .105, -.015)}
UP = {'Spine': 'Hips', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck', 'LeftShoulder': 'Spine2', 'LeftArm': 'LeftShoulder', 'LeftForeArm': 'LeftArm', 'LeftHand': 'LeftForeArm', 'LeftUpLeg': 'Hips', 'LeftLeg': 'LeftUpLeg', 'LeftFoot': 'LeftLeg'}
# Fingers: the first is for the trigger, and the other three go together.
KNUCKLE, LONG = -.094, (.04, .027, .023)
hand0 = Matrix.Translation(SPOT['LeftHand']) @ Matrix.Rotation(OUT, 4, 'Z')
thumbs = Matrix.Translation((-.014, -.03, .036)) @ turn((-.62, 0, -.35))
FINGER = {}
for n, z in (('Index', .031), ('Grip', -.008)):
    for i in range(3): FINGER[f'Left{n}{i + 1}'] = hand0 @ Matrix.Translation((0, KNUCKLE - sum(LONG[:i]), z)); UP[f'Left{n}{i + 1}'] = f'Left{n}{i}' if i else 'LeftHand'
for i in range(2): FINGER[f'LeftThumb{i + 1}'] = hand0 @ thumbs @ Matrix.Translation((0, -.038 * i, 0)); UP[f'LeftThumb{i + 1}'] = f'LeftThumb{i}' if i else 'LeftHand'
for n, m in FINGER.items(): SPOT[n] = m.translation[:]
# What each part's drawn against.
def frames():
    at = {b: Matrix.Identity(4) for b in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder')}
    for b in ('LeftUpLeg', 'LeftLeg', 'LeftFoot'): at[b] = Matrix.Translation(SPOT[b])
    for b in ('LeftArm', 'LeftForeArm', 'LeftHand'): at[b] = Matrix.Translation(SPOT[b]) @ Matrix.Rotation(OUT, 4, 'Z')
    at.update(FINGER); m = Matrix.Diagonal((-1, 1, 1, 1))
    for b in [b for b in at if b[:4] == 'Left']: at['Right' + b[4:]] = m @ at[b] @ m
    return at
def rig():
    "What the game needs to move it: where the joints are, what hangs off what, and how a hand closes."
    flip = lambda v: [-v[0], v[1], v[2]]; at = {b: [x for x in v] for b, v in SPOT.items()}; up = dict(UP)
    for b in [b for b in at if b[:4] == 'Left']: at['Right' + b[4:]] = flip(at[b])
    for b in [b for b in up if b[:4] == 'Left']: up['Right' + b[4:]] = up[b].replace('Left', 'Right')
    r = hand0.to_3x3(); hands = {'palm': hand0 @ Vector((-.034, -.074, .0)), 'fingers': r @ Vector((0, -1, 0)), 'normal': r @ Vector((-1, 0, 0)), 'thumb': (hand0 @ thumbs).to_3x3() @ Vector((.55, 0, -.83)).normalized(), 'curl': r @ Vector((0, 0, 1))}
    return {'at': {b: [round(x, 5) for x in v] for b, v in at.items()}, 'up': up, 'hand': {n: [round(x, 5) for x in v] for n, v in hands.items()}, 'scale': TALL}

trunk = Form([[.84, 0, 0, .09, .08], [.9, 0, -.006, .15, .106, 2.3], [.97, 0, -.004, .158, .11, 2.3], [1.05, 0, .003, .142, .102, 2.3], [1.12, 0, .007, .137, .1, 2.3], [1.22, 0, .01, .152, .11, 2.4], [1.32, 0, .006, .17, .116, 2.4], [1.41, 0, -.004, .164, .106, 2.3], [1.47, 0, -.014, .12, .085, 2.1], [1.52, 0, -.018, .078, .072]])
shell = Form([[1.05, 0, .006, .15, .114, 2.4], [1.14, 0, .012, .156, .124, 2.5], [1.24, 0, .017, .176, .138, 2.6], [1.33, 0, .012, .188, .142, 2.6], [1.41, 0, .0, .18, .13, 2.5], [1.475, 0, -.012, .14, .106, 2.3]])
hips = Form([[.84, 0, 0, .135, .108, 2.3], [.9, 0, -.004, .163, .116, 2.4], [.97, 0, -.003, .166, .119, 2.4], [1.04, 0, .003, .152, .112, 2.4], [1.1, 0, .006, .146, .11, 2.4]])
leg = Form([[.045, -.008, -.004, .08, .094], [-.04, 0, 0, .094, .102], [-.15, .003, .003, .089, .098], [-.27, .004, .006, .077, .084], [-.38, .005, .01, .068, .073], [-.45, .005, .011, .067, .071], [-.55, .007, -.002, .071, .077], [-.64, .008, -.01, .071, .079], [-.7, .009, -.014, .064, .07], [-.74, .01, -.015, .052, .056]])
shaft = Form([[-.2, .006, -.02, .058, .064, 2.1], [-.22, .006, -.02, .063, .07, 2.1], [-.3, .006, -.024, .057, .062, 2.1], [-.365, .005, -.025, .05, .055, 2.1], [-.42, .005, -.02, .049, .062, 2.1]])
foot = Form([[-.084, 0, -.056, .026, .026], [-.07, 0, -.04, .04, .05, 2.3], [-.02, 0, -.024, .047, .066, 2.3], [.04, .001, -.034, .047, .056, 2.4], [.1, .004, -.054, .05, .037, 2.5], [.155, .005, -.064, .048, .03, 2.6], [.188, .004, -.07, .034, .022, 2.4], [.198, .004, -.074, .016, .01]], axis='z')
sleeve = Form([[.05, .0, .0, .046, .052], [.0, 0, 0, .061, .065], [-.08, 0, 0, .06, .063], [-.17, 0, 0, .053, .056], [-.26, 0, 0, .049, .052], [-.32, 0, 0, .05, .053], [-.4, 0, 0, .05, .051], [-.48, 0, 0, .04, .043], [-.525, 0, 0, .034, .038]])
cuff = Form([[-.06, 0, 0, .052, .056, 2.2], [-.12, 0, 0, .055, .058, 2.3], [-.19, 0, 0, .046, .05, 2.3], [-.245, 0, 0, .04, .046, 2.3]])
ball = Form([[.085, 0, 0, .014, .016], [.078, 0, 0, .045, .05], [.055, 0, 0, .073, .08], [.02, 0, 0, .088, .097], [-.02, 0, 0, .093, .102], [-.07, 0, 0, .088, .098], [-.11, 0, 0, .08, .09]])
neck = Form([[1.43, 0, -.018, .075, .07], [1.48, 0, -.02, .06, .062], [1.56, 0, -.012, .054, .058], [1.62, 0, -.005, .05, .056]])
BACK = [('Spine2', 1.3), ('Spine1', 1.18), ('Spine', 1.1), ('Hips', 1.02)]; ELBOW = [('LeftArm', -.235), ('LeftForeArm', -.335)]; KNEE = [('LeftUpLeg', -.37), ('LeftLeg', -.5)]; SKIRT = [('Hips', .96), ('LeftUpLeg', .78)]

def crease(deep, *spots):
    "Cloth bunches where it's bent. Each spot is (where along, how far it spreads, how many folds)."
    def f(a, v):
        o = 0
        for at, wide, folds in spots:
            q = math.exp(-((v - at) / wide) ** 2); o += q * math.sin((v - at) / wide * folds * 1.6 + 1.3 * math.sin(rad(a) * 2 + at * 9)) * (.65 + .35 * math.sin(rad(a) * 3 + at * 20))
        return deep * o
    return f

def hand(k, skin='glove', plate=None):
    k.on('LeftHand', [('LeftForeArm', .012), ('LeftHand', -.012)])
    k.form(skin, Form([[.045, 0, 0, .034, .038, 2.1], [.01, 0, 0, .025, .034, 2.1], [-.02, 0, .002, .022, .04, 2.3], [-.06, 0, .002, .021, .047, 2.6], [-.09, 0, .0, .018, .046, 2.8], [-.104, 0, -.0, .013, .042, 2.6]], steps=16), 16, 9, sharp=70)
    k.on('LeftHand').form(skin, Form([[-.004, -.006, .02, .016, .02], [-.03, -.012, .032, .021, .024], [-.056, -.01, .03, .016, .018], [-.07, -.008, .026, .006, .008]], steps=10), 10, 6, sharp=70)
    if plate: k.cut(plate, [(-.036, -.03), (.036, -.03), (.042, -.082), (-.042, -.082)], .008, 'front', (.024, 0, 0), (0, math.pi / 2, 0), b=.003, round=.008)
    for f, z in enumerate((.0325, .0108, -.0105, -.031)):
        n = 'LeftIndex' if f == 0 else 'LeftGrip'; fat = .0104 if f < 3 else .0092; z0 = 0 if f == 0 else z + .008; z0 += .0015 if f == 0 else 0
        short = (1, 1.05, 1, .84)[f]
        for i in range(3):
            l = LONG[i] * (short if i == 2 else 1); k.on(n + str(i + 1)); r0, r1 = fat * (1 - i * .07), fat * (1 - (i + 1) * .07)
            # Each bit's a capsule that starts inside the last, so a bent finger has a knuckle and no gap.
            k.form(skin, Form([[r0 * .95, 0, z0, r0 * .35, r0 * .35], [r0 * .6, 0, z0, r0 * .82, r0 * .82], [0, 0, z0, r0 * 1.04, r0 * 1.02], [-l * .5, .0006, z0, r0 * .93, r0 * .94], [-l, 0, z0, r1, r1], [-l - r1 * .6, 0, z0, r1 * .78, r1 * .78], [-l - r1 * .95, 0, z0, r1 * .25, r1 * .25]], steps=12), 9, 7, sharp=75)
            if plate and i < 2: k.box(plate, .005, l * .62, r0 * 1.5, (r0 * .98, -l * .5, z0), b=.002)
    for i, l in enumerate((.038, .03)):
        k.on(f'LeftThumb{i + 1}'); r0, r1 = .0135 - i * .0015, .012 - i * .0015
        k.form(skin, Form([[r0 * .9, 0, 0, r0 * .5, r0 * .5], [0, 0, 0, r0, r0], [-l * .5, 0, 0, r0 * .93, r0 * .95], [-l, 0, 0, r1, r1], [-l - r1 * .8, 0, 0, r1 * .5, r1 * .5]], steps=10), 9, 6, sharp=75)

def under(k, cloth='fabric', boots='leather', gloves='glove', knuckles=None, bag=1.0, sleeves=None):
    "What everybody's got on: a suit, boots and gloves."
    k.on('Spine2', BACK).form(cloth, trunk, 30, 24, off=crease(.011, (.3, .1, 3), (.5, .09, 3)), sharp=80)
    k.on('LeftUpLeg', KNEE).form(cloth, leg, 22, 50, off=crease(.013 * bag, (.1, .07, 2), (.6, .11, 3), (.86, .09, 3)), sharp=80)
    k.on('LeftArm', ELBOW).form(sleeves or cloth, sleeve, 18, 42, off=crease(.01 * bag, (.16, .08, 2), (.56, .11, 3), (.86, .07, 2)), sharp=80)
    k.on('LeftLeg', [('LeftLeg', -.35), ('LeftFoot', -.41)]).form(boots, shaft, 20, 9, sharp=70, cap=False).form(boots, Form([[-.196, .006, -.02, .064, .071], [-.205, .006, -.02, .069, .076], [-.22, .006, -.02, .067, .074]]), 20, 3, sharp=70)
    k.on('LeftFoot').form(boots, foot, 18, 14, sharp=70)
    k.form('rubber', Form([[-.09, 0, -.089, .034, .014, 3], [-.06, 0, -.089, .046, .015, 4], [-.005, 0, -.088, .047, .014, 4], [.06, .002, -.089, .05, .014, 4], [.13, .005, -.089, .055, .014, 4], [.18, .004, -.088, .044, .014, 3.4], [.204, .004, -.087, .022, .012, 2.6]], axis='z'), 20, 12, sharp=45)
    k.box('rubber', .088, .016, .07, (0, -.097, -.05), b=.004)
    k.form('dark', foot, 16, 5, .7, 1, off=.002, sharp=60)
    # Laces, and the strap that keeps them out of the way.
    for i in range(5): k.on('LeftLeg', [('LeftLeg', -.35), ('LeftFoot', -.41)]); y = -.25 - i * .03; k.strap('rubber', [shaft.at(a, (y + .2) / -.22, .002) for a in (-38, -13, 13, 38)], .007, .004, (.005, None, -.03))
    k.strap(boots, [shaft.at(a, .25, .001) for a in range(-180, 181, 30)], .02, .005, (.005, None, -.03)).buckle(shaft, 70, .25, .02, .024, .006)
    hand(k, gloves, knuckles)
    k.on('LeftForeArm', [('LeftForeArm', -.2), ('LeftHand', -.3)]).form(gloves, Form([[-.2, 0, 0, .047, .05], [-.206, 0, 0, .052, .055], [-.222, 0, 0, .05, .053], [-.25, 0, 0, .04, .044], [-.275, 0, 0, .031, .039]]), 18, 7, sharp=60)

def belt(k, kind='leather', at=.985):
    v = (at - .84) / .26; k.on('Hips').plate(kind, hips, (-180, 180), (v - .075, v + .075), .004, .007, 30, 2, bevel=.0015).buckle(hips, 0, v, .062, .05, .012, 'brass'); return v
def cuirass(k, main='coat', heavy=0.0, number=None, belly=True):
    o, t = .004 + heavy * .01, .012 + heavy * .008; k.on('Spine2')
    k.plate(main, shell, (-77, 77), ([.5, .36, .27, .36, .5], [.86, .99, .9, .99, .86]), o, t, 20, 12, det=4, crown=.008, dec=(number, .74, .5, .2, .26) if number is not None else None)
    k.plate(main, shell, (102, 258), ([.42, .28, .2, .28, .42], [.86, .97, .99, .97, .86]), o, t, 18, 11, det=3, crown=.006)
    k.plate('steel', shell, (-4, 4), (.33, .86), o + t - .003, .008, 3, 9, bevel=.002)
    if belly:
        k.on('Spine1', BACK)
        for i in range(3): v = .02 + i * .1; k.plate(main, shell, (-62 + i * 3, 62 - i * 3), ([v, v - .03, v], [v + .11, v + .09, v + .11]), o - .002 * i, t * .8, 14, 3, det=6, bevel=.002)
    for s in (1, -1):  # straps under the arms
        k.on('Spine2', BACK)
        for v in (.34, .5): k.strap('leather', [shell.at(s * a, v, .003) for a in (70, 80, 90, 100, 110)], .024, .006).buckle(shell, s * 88, v, .03, .03, .01)
def straps(k, main='leather', wide=.034):
    "Over the shoulders, front and back."
    k.on('Spine2')
    for s in (1, -1):
        k.strap(main, [(s * .098, 1.27, shell.at(s * 34, .6, .02)[2] - .002), (s * .102, 1.34, .168), (s * .104, 1.41, .145), (s * .1, 1.468, .085), (s * .098, 1.492, .0), (s * .098, 1.475, -.085), (s * .096, 1.42, -.138), (s * .09, 1.3, -.158)], wide, .007, (None, 1.3, 0), 18)
        k.box('steel', wide * 1.25, .03, .01, (s * .103, 1.37, .165), (-.28, 0, 0), b=.003).box('dark', wide * .7, .014, .014, (s * .103, 1.37, .166), (-.28, 0, 0), b=.002)
def collar(k, main='coat', high=.1, open_=38, thick=.014, lean=.0):
    c = Form([[1.425, 0, -.005, .158, .12, 2.4], [1.46, 0, -.014, .135, .112, 2.3], [1.46 + high * .5, 0, -.022 - lean, .122, .11, 2.2], [1.46 + high, 0, -.03 - lean * 2, .128, .118, 2.2]])
    k.on('Spine2').plate(main, c, ([open_ + 10, open_, open_ + 8], [350 - open_, 360 - open_, 352 - open_]), (.0, [.72, .95, 1, .97, 1, .95, .72]), .0, thick, 30, 7, det=0, bevel=.004)
    k.plate('fabric', c, ([open_ + 6, open_ - 6], [354 - open_, 366 - open_]), (.0, [.66, .9, .95, .92, .95, .9, .66]), -.012, .011, 28, 6, sharp=70); return c
def pads(k, main='coat', r=1.0, layers=2, solo=False, rivets=True, dec=None):
    c = Form([[y * r, 0, 0, a * r, b * r] for y, x, z, a, b, *_ in ball.r.tolist()])
    k.on('LeftArm', solo=solo); tip = (0, 0, OUT - .62)  # it sits square to the shoulder, not to the arm
    k.plate(main, c, (-35, 215), (.03, [.62, .8, .9, .8, .62]), .002, .012 * r, 20, 9, at=(.004, .012, 0), r=tip, det=0, crown=.002, dec=dec)
    if layers > 1: k.plate(main, c, (-4, 184), ([.66, .83, .93, .83, .66], [.82, .98, 1, .98, .82]), -.003, .011, 16, 4, at=(.012, -.012, 0), r=(0, 0, tip[2] + .1), det=6)
    if layers > 2: k.plate(main, c, (4, 176), ([.7, .86, .95, .86, .7], [.84, .99, 1, .99, .84]), -.008, .011, 16, 4, at=(.012, -.045, 0), r=(0, 0, tip[2] + .2), det=6)
    k.plate('steel', c, (-30, 210), ([.54, .72, .82, .72, .54], [.6, .78, .88, .78, .6]), .013 * r, .004, 18, 2, at=(.004, .012, 0), r=tip, bevel=.0015)
def vambrace(k, main='coat', heavy=0):
    k.on('LeftForeArm').plate(main, cuff, (-20, 200), ([.12, .0, .12], [.84, .9, .84]), .003 + heavy * .004, .01 + heavy * .004, 13, 7, det=1, crown=.002)
    for v in (.3, .7): k.strap('leather', [cuff.at(a, v, .002) for a in range(190, 351, 32)], .016, .004, (0, None, 0))
    k.on('LeftArm', ELBOW[1:]).form('leather', Form([[-.235, .018, 0, .03, .04], [-.255, .024, 0, .036, .048], [-.285, .028, 0, .037, .05], [-.315, .024, 0, .034, .046], [-.335, .018, 0, .028, .038]]), 14, 6, sharp=70)
def knees(k, main='coat', greave=False, heavy=0):
    c = Form([[.075, 0, .012, .05, .06], [.05, 0, .014, .062, .072, 2.2], [0, .002, .016, .066, .078, 2.3], [-.06, .004, .008, .063, .073, 2.2], [-.085, .004, .004, .054, .064]])
    k.on('LeftLeg', [('LeftUpLeg', .1), ('LeftLeg', .01)]).plate(main, c, (-62, 62), ([.18, .06, .18], [.82, .94, .82]), .006, .014 + heavy * .004, 12, 8, det=6, crown=.006).plate('rubber', c, (-34, 34), ([.36, .32, .36], [.64, .7, .64]), .022 + heavy * .004, .005, 7, 4, det=2)
    for v in (.24, .78): k.strap('leather', [c.at(a, v, .003) for a in range(58, 303, 27)], .018, .005, (.003, None, 0))
    if greave:
        g = Form([[-.07, .005, -.005, .068, .076, 2.2], [-.16, .006, -.014, .07, .08, 2.2], [-.27, .006, -.022, .061, .07, 2.2], [-.37, .005, -.024, .054, .064, 2.1]])
        k.on('LeftLeg').plate(main, g, ([-70, -76, -58], [76, 82, 64]), ([.08, .02, .08], [.86, .96, .86]), .004, .012 + heavy * .004, 12, 9, det=3, crown=.003)
        for v in (.3, .66): k.strap('leather', [g.at(a, v, .003) for a in range(75, 292, 31)], .02, .005, (.006, None, -.015))
def thighs(k, main='coat', heavy=0, lo=.37):
    k.on('LeftUpLeg', KNEE).plate(main, leg, ([-42, -52, -36], [96, 104, 78]), ([.15, .1, .07, .07], [lo + .04, lo + .07, lo + .03]), .008 + heavy * .005, .012 + heavy * .004, 13, 8, det=1, crown=.004)
    for v in (.2, .33): k.strap('leather', [leg.at(a, v, .006) for a in range(95, 320, 32)], .022, .005, (.004, None, .004))
def holster(k, kind='leather'):
    "On the right leg, where the hand is."
    k.on('LeftUpLeg', KNEE, solo='Right').box(kind, .03, .13, .07, (.108, -.13, .0), (0, 0, .05), b=.01, top=(1.1, 1.25)).box(kind, .034, .035, .074, (.113, -.066, .005), (0, 0, .05), b=.008).cut('dark', [(-.035, -.06), (-.005, -.055), (-.012, .01), (-.045, .005)], .024, at=(.108, .0, .0), r=(0, 0, .05), b=.006, round=.008).rod('brass', .006, .006, (.132, -.066, .02), X, n=8)
    for y in (-.1, -.17): k.strap(kind, [leg.at(a, (.045 - y) / .785, .004) for a in range(0, 361, 30)], .02, .005, (.004, None, .004))
def knife(k):
    k.on('LeftUpLeg', KNEE).box('leather', .016, .17, .036, (.107, -.19, -.01), (0, 0, .07), b=.005, top=(1.1, 1.15)).rod('rubber', .012, .09, (.118, -.06, -.01), (0, 0, .07), n=10, b=.004).box('steel', .014, .01, .05, (.113, -.108, -.01), (0, 0, .07), b=.002)
def tails(k, kind='coat', lo=.5, gap=26, flare=.045, back=True, split=8):
    "The skirts of a coat. They go with whichever leg's nearer."
    y0 = 1.0; n = 9; rows = [[y0 - i / (n - 1) * (y0 - lo), .0, -.004, .182 + flare * (i / (n - 1)) ** .8, .142 + flare * 1.25 * (i / (n - 1)) ** .8, 2.3] for i in range(n)]
    f = Form(rows); fold = crease(.007, (.55, .35, 1))
    k.on('Hips', SKIRT)
    k.solo = 'Both'; k.plate(kind, f, ([gap, gap + 6], [180 - split / 2, 180 - split]), (.0, [.93, 1, .96, 1, .95, .99]), .0, .007, 26, 15, bevel=.002, sharp=75)
    return f
def cloak(k, kind='cloth', lo=.72, wide=1.0, front=46):
    n = 10; rows = [[1.5 - i * (1.5 - lo) / (n - 1), 0, -.02 - .05 * (i / (n - 1)), (.118 + .15 * min(1, i / 2.2) ** .7 - .012 * max(0, i - 3)) * wide, (.1 + .088 * min(1, i / 2.6) ** .8) * wide, 2.2] for i in range(n)]
    f = Form(rows); import kit as K
    k.on('Spine2', [('Spine2', 1.2), ('Spine', 1.02), ('Hips', .9)])
    lift = lambda a, v: .009 * v * math.sin(rad(a) * 9 + 2 * math.sin(v * 4))
    bm_at = f.at; f.at = lambda a, v, off=0.0: bm_at(a, v, off + lift(a, v))
    k.plate(kind, f, ([front, front + 30, front + 52, front + 60], [360 - front, 330 - front, 308 - front, 300 - front]), (.0, [.9, 1, .93, 1, .95, 1, .9]), .0, .006, 44, 20, bevel=.002, sharp=78); f.at = bm_at; return f
def scarf(k, kind='cloth', fat=.026):
    k.on('Spine2')
    for i, (y, r, z) in enumerate(((1.475, .108, .01), (1.505, .096, .004), (1.532, .088, -.002))):
        k.hose(kind, [[math.sin(a) * r, y + .012 * math.sin(a * 2 + i * 2), math.cos(a) * r * .94 - .012 + z] for a in [j / 12 * 2 * math.pi for j in range(13)]], fat - i * .003, 9)
def pipe(k, pts, r=.008, kind='rubber', **q): return k.hose(kind, pts, r, **q)

# ---- The crew ----
def saboteur(k):
    under(k); cuirass(k, number=11); straps(k); collar(k, high=.095); pads(k, layers=2); vambrace(k); knees(k); holster(k); thighs(k, lo=.3)
    v = belt(k)
    for a in (34, 62): k.pouch('leather', hips, a, v - .04, .052, .07, .035, .008)
    for a in (-36, -58): k.on('Hips').rod('hazard', .017, .1, hips.at(a, v - .02, .026), (0, 0, 0), n=12, b=.004).rod('dark', .009, .022, hips.at(a, v + .22, .026), n=8)
    k.pouch('fabric', hips, 180, v - .05, .15, .1, .06, .006)
    # Two satchel charges on a frame, and a reel of wire.
    k.on('Spine2').box('dark', .22, .3, .024, (0, 1.27, -.165), (-.06, 0, 0), b=.008)
    for y in (1.19, 1.34):
        k.box('fabric', .25, .125, .09, (0, y, -.218), (-.05, 0, 0), b=.016)
        for s in (-1, 1): k.strap('leather', [(s * .075, y - .068, -.17), (s * .075, y - .066, -.262), (s * .075, y + .066, -.268), (s * .075, y + .07, -.175)], .024, .005, (None, y, -.215))
        k.box('hazard', .09, .06, .012, (0, y, -.266), (-.05, 0, 0), b=.003).lens(.008, (.0, y + .046, -.268), (-math.pi / 2, 0, 0), .014)
    pipe(k, [[.1, 1.34, -.26], [.145, 1.3, -.25], [.14, 1.22, -.25], [.1, 1.19, -.26]], .005, 'copper')
    k.lathe('copper', [(.02, -.03), (.05, -.03), (.05, .03), (.02, .03)], (-.165, 1.2, -.18), X, 18).lathe('dark', [(0, -.037), (.06, -.037), (.06, -.03), (.02, -.029), (.02, .029), (.06, .03), (.06, .037), (0, .037)], (-.165, 1.2, -.18), X, 18)
def ghost(k):
    under(k, bag=1.1); cuirass(k, heavy=-.2, belly=False); vambrace(k, 'leather'); knees(k, 'leather'); knife(k); scarf(k)
    pads(k, r=.95, layers=3, solo='Right'); v = belt(k)
    cloak(k, 'drape', lo=.66, front=52); tails(k, 'leather', lo=.58, gap=34); k.on('Hips')
    for a in (28, 52, -30): k.pouch('leather', hips, a, v - .03, .045, .06, .028, .008)
    # A bedroll across the back, and a bandolier.
    k.on('Spine2').rod('fabric', .052, .34, (0, 1.08, -.215), X, n=16, b=.012)
    for s in (-1, 1): k.lathe('leather', [(.05, -.012), (.057, -.012), (.057, .012), (.05, .012)], (s * .1, 1.08, -.215), X, 16)
    k.on('Spine2', BACK); b = [shell.at(a, v, .018) for a, v in ((-62, .95), (-38, .8), (-14, .6), (12, .4), (36, .2), (62, .05))]; k.strap('leather', b, .036, .007)
    for a, v in ((-45, .85), (-32, .75), (-20, .65), (-8, .56), (4, .46), (16, .37)): k.rod('brass', .0068, .042, shell.at(a, v, .029), (0, rad(a), -.72), n=8, b=.002)
def gunner(k):
    under(k, knuckles='steel'); cuirass(k, heavy=1, number=2); collar(k, high=.13, thick=.022, lean=.01); pads(k, r=1.26, layers=3); vambrace(k, heavy=1); knees(k, greave=True, heavy=1); thighs(k, heavy=1, lo=.38)
    v = belt(k)
    k.on('Hips').plate('coat', hips, (-26, 26), ([.5, .2, -.0, .2, .5], .62), .012, .014, 9, 6, det=8)
    for s in (1, -1): k.plate('coat', hips, (s * 78 - 24, s * 78 + 24), ([.1, .02, .1], .6), .012, .014, 8, 6, det=6)
    for a in (150, 180, 210): k.pouch('fabric', hips, a, v - .06, .07, .09, .045, .01)
    # The drum the belt comes out of, and a bottle to keep the barrels cool.
    k.on('Spine2').box('dark', .2, .32, .05, (0, 1.27, -.178), b=.012)
    k.lathe('coat', [(0, -.07), (.1, -.07), (.115, -.058), (.115, -.03), (.108, -.025), (.108, .025), (.115, .03), (.115, .058), (.1, .07), (0, .07)], (-.03, 1.25, -.255), F, 24).lathe('steel', [(0, .07), (.05, .07), (.056, .076), (.056, .084), (.04, .09), (0, .09)], (-.03, 1.25, -.255), (-math.pi / 2, 0, 0), 16)
    k.rod('hazard', .034, .24, (.12, 1.3, -.225), n=16, b=.016).rod('brass', .012, .04, (.12, 1.44, -.225), n=10)
    k.hose('steel', [[-.1, 1.19, -.27], [-.18, 1.13, -.24], [-.22, 1.07, -.13], [-.2, 1.04, -.02], [-.185, 1.05, .05]], .021, 9, ribs=16)
def slicer(k):
    under(k, sleeves='drape'); cuirass(k, heavy=-.1, belly=False); collar(k, high=.085, open_=30); pads(k, r=.92, layers=1); vambrace(k); knees(k, 'rubber'); straps(k, 'fabric', .03); v = belt(k, 'fabric'); tails(k, 'drape', lo=.72, gap=40, flare=.03); k.on('Hips')
    for a in (30, 50, -30, -50): k.pouch('fabric', hips, a, v - .04, .04, .065, .03, .008)
    k.on('LeftForeArm', solo='Left').box('dark', .02, .11, .07, (.062, -.14, 0), b=.006).box('cell', .006, .085, .052, (.072, -.14, 0), b=.002)
    for i in range(3): k.box('rubber', .006, .012, .012, (.073, -.205, -.02 + i * .02), b=.002)
    # A rack of somebody else's computers.
    k.on('Spine2').box('dark', .24, .33, .1, (0, 1.27, -.212), (-.04, 0, 0), b=.014).box('coat', .25, .05, .11, (0, 1.42, -.215), (-.04, 0, 0), b=.012)
    for i in range(4): k.box('steel', .2, .048, .012, (0, 1.165 + i * .057, -.262 - i * .002), (-.04, 0, 0), b=.003).box('cell' if i % 2 else 'glow', .014, .008, .01, (.075, 1.165 + i * .057, -.268 - i * .002), (-.04, 0, 0), b=.001).box('dark', .1, .01, .01, (-.03, 1.165 + i * .057, -.268 - i * .002), (-.04, 0, 0), b=.002)
    for s in (-1, 1): k.box('coat', .014, .33, .115, (s * .126, 1.27, -.212), (-.04, 0, 0), b=.004)
    k.rod('dark', .004, .46, (.1, 1.64, -.225), (-.1, 0, .06), n=6).rod('glow', .007, .016, (.087, 1.868, -.247), (-.1, 0, .06), n=8).rod('rubber', .01, .05, (.112, 1.45, -.215), n=8)
    for s, h in ((1, 1.16), (-1, 1.19)): pipe(k, [[s * .1, h, -.25], [s * .19, h - .03, -.2], [s * .2, h - .02, -.08], [s * .168, h + .01, .05], [s * .12, h + .06, .125]], .007, 'rubber' if s > 0 else 'copper')
    k.lathe('dark', [(0, -.006), (.05, -.006), (.056, 0), (.056, .012), (.046, .016), (0, .012)], (-.07, 1.3, .168), (math.pi / 2 - .1, -.2, 0), 20).rod('cell', .034, .012, (-.07, 1.3, .176), (math.pi / 2 - .1, -.2, 0), n=18)
def medic(k):
    under(k, sleeves='drape'); cuirass(k, heavy=-.1, number=12, belly=False); collar(k, high=.1, open_=34); pads(k, r=1.0, layers=2, dec=(13, .5, .55, .24, .36)); vambrace(k, 'leather'); knees(k); straps(k); v = belt(k); tails(k, 'drape', lo=.62, gap=32); k.on('Hips')
    for a in (36, 58, -36, -58): k.pouch('leather', hips, a, v - .05, .05, .075, .035, .008)
    # A hard case with a cross on it, two bottles, and a bag at the hip.
    k.on('Spine2').box('paint', .27, .3, .11, (0, 1.27, -.218), (-.04, 0, 0), b=.02).box('dark', .276, .016, .116, (0, 1.3, -.219), (-.04, 0, 0), b=.004)
    k.box('cross', .035, .12, .008, (0, 1.265, -.276), (-.04, 0, 0), b=.002).box('cross', .12, .035, .008, (0, 1.265, -.276), (-.04, 0, 0), b=.002)
    for s in (-1, 1): k.box('steel', .03, .04, .014, (s * .085, 1.305, -.277), b=.003).rod('cell', .024, .17, (s * .165, 1.24, -.2), n=14, b=.008).rod('steel', .027, .03, (s * .165, 1.34, -.2), n=14).rod('steel', .027, .02, (s * .165, 1.15, -.2), n=14)
    pipe(k, [[.165, 1.36, -.2], [.16, 1.42, -.17], [.13, 1.46, -.1], [.14, 1.4, .1], [.12, 1.3, .16]], .006, 'rubber')
    k.pouch('paint', hips, -100, v - .22, .13, .12, .055, .012).box('cross', .006, .05, .016, hips.at(-100, v - .24, .07), b=.001).box('cross', .006, .016, .05, hips.at(-100, v - .24, .07), b=.001)
    k.strap('fabric', [hips.at(-100, v, .03), shell.at(-60, .3, .022), shell.at(-20, .62, .026), shell.at(18, .84, .024), (.11, 1.47, .09), (.12, 1.49, -.02), (.1, 1.45, -.12)], .03, .005, steps=24)

# ---- The Concord's ----
skull = Form([[1.565, 0, .035, .034, .04], [1.59, 0, .022, .054, .07, 2.2], [1.63, 0, .012, .068, .088, 2.3], [1.68, 0, .006, .075, .098, 2.3], [1.73, 0, .002, .079, .102, 2.2], [1.77, 0, -.003, .075, .097, 2.1], [1.805, 0, -.008, .057, .075], [1.825, 0, -.01, .025, .035], [1.83, 0, -.01, .008, .01]])
def mask(k, eyes='glow', kind='rubber'):
    "Nobody who works for them has a face."
    k.on('Neck', [('Head', 1.6), ('Spine2', 1.5)]).form('fabric', neck, 18, 8, off=crease(.003, (.5, .3, 4)), sharp=80).on('Head').form(kind, skull, 24, 18, off=.0)
    for s in (1, -1): k.lathe('dark', [(0, -.01), (.026, -.01), (.028, -.004), (.027, .008), (.021, .01), (.02, .003), (0, .003)], skull.at(s * 24, .44, .004), (math.pi / 2 - .05, s * .34, 0), 16).ball(eyes, .02, skull.at(s * 24, .44, .004), (math.pi / 2 - .05, s * .34, 0), .3, 0, 12)
    for s in (1, -1): k.lathe('steel', [(0, -.016), (.024, -.016), (.027, -.01), (.027, .014), (.023, .02), (0, .02)], (s * .052, 1.612, .088), (math.pi / 2 + .1, s * .75, 0), 14).rod('dark', .018, .006, (s * .067, 1.611, .1), (math.pi / 2 + .1, s * .75, 0), n=12)
    k.cut('dark', [(-.022, 1.585), (.022, 1.585), (.03, 1.62), (.018, 1.65), (-.018, 1.65), (-.03, 1.62)], .05, 'front', (0, 0, .096), b=.008, round=.01)
def helmet(k, style, main='coat'):
    k.on('Head')
    big = Form([[1.585, 0, .0, .088, .112, 2.3], [1.63, 0, .0, .094, .12, 2.3], [1.69, 0, .0, .098, .125, 2.3], [1.75, 0, -.002, .096, .122, 2.2], [1.8, 0, -.006, .08, .104, 2.1], [1.835, 0, -.01, .05, .068], [1.85, 0, -.012, .016, .02]])
    if style == 'pot':
        k.plate(main, big, (-180, 180), ([.42, .42, .36, .36, .52, .55, .52, .36, .36, .42, .42], .995), .002, .009, 34, 10, sharp=50).plate(main, big, (-180, 180), ([.4, .4, .34, .33, .47, .5, .47, .33, .34, .4, .4], [.44, .44, .38, .39, .54, .57, .54, .39, .38, .44, .44]), .008, .012, 34, 2)
        for s in (1, -1): k.strap('leather', [big.at(s * 82, .36, -.002), (s * .07, 1.6, .03), (0, 1.572, .07)], .014, .004, (0, 1.68, 0))
    if style == 'trooper':
        k.plate(main, big, (-180, 180), ([.05, .08, .3, .56, .52, .56, .3, .08, .05], .995), .004, .012, 36, 13, det=0, sharp=50).plate(main, big, (-62, 62), ([.1, .02, .0, .02, .1], [.36, .33, .27, .33, .36]), .006, .014, 16, 6, det=10, crown=.008)
        k.plate('glow', big, (-46, 46), ([.44, .42, .44], [.49, .47, .49]), -.002, .006, 14, 2, bevel=.001).plate('dark', big, (-58, 58), (.3, .58), -.014, .012, 14, 4)
        k.plate('steel', big, (-9, 9), ([.58, .55, .58], .97), .014, .006, 4, 8, bevel=.002)
        for s in (1, -1): k.rod('dark', .03, .022, (s * .104, 1.665, -.005), X, n=18, b=.005).rod('steel', .012, .03, (s * .104, 1.665, -.005), X, n=8); pipe(k, [[s * .05, 1.6, .118], [s * .085, 1.575, .06], [s * .085, 1.56, -.03], [s * .05, 1.54, -.08]], .009, ribs=10)
    if style == 'heavy':
        k.plate(main, big, (-180, 180), ([.02, .02, .1, .62, .58, .62, .1, .02, .02], .995), .016, .016, 36, 12, det=0, sharp=50).plate(main, big, (-72, 72), ([.06, -.0, .06], [.46, .43, .46]), .018, .018, 18, 7, det=2, crown=.006)
        k.plate('glow', big, (-50, 50), (.5, .545), .004, .007, 14, 2, bevel=.001).plate('dark', big, (-64, 64), (.4, .64), -.004, .012, 14, 4).plate('hazard', big, (-11, 11), (.7, .95), .031, .005, 5, 6, bevel=.002)
        for s in (1, -1): k.rod('steel', .034, .03, (s * .12, 1.66, -.005), X, n=18, b=.006)
    if style == 'riot':
        k.plate(main, big, (-180, 180), ([.05, .05, .2, .62, .6, .62, .2, .05, .05], .995), .008, .013, 36, 12, det=0, sharp=50).plate('glass', big, ([-64, -70, -58], [64, 70, 58]), ([.06, .0, .06], [.62, .6, .62]), .022, .006, 18, 8, crown=.006, bevel=.002)
        k.plate('steel', big, (-72, 72), ([.62, .6, .62], [.7, .68, .7]), .02, .009, 18, 2, bevel=.002)
        for s in (1, -1): k.rod('steel', .022, .02, (s * .114, 1.71, .02), X, n=14, b=.005)
    if style == 'cap':
        k.form('cloth', Form([[1.72, 0, .0, .088, .112], [1.76, 0, .002, .09, .114], [1.79, 0, .006, .118, .142], [1.812, 0, .014, .122, .15], [1.826, 0, .016, .09, .11], [1.832, 0, .016, .02, .03]]), 30, 12, sharp=70, r=(0, 0, 0)).plate(main, big, (-180, 180), (.52, .66), .003, .006, 30, 2)
        k.plate('glove', Form([[1.715, 0, .03, .09, .135], [1.735, 0, .01, .09, .115]]), (-62, 62), (0, 1), .0, .006, 16, 3).lathe('brass', [(0, 0), (.02, 0), (.022, .004), (.014, .01), (0, .012)], (0, 1.765, .128), (math.pi / 2 - .1, 0, 0), 12)
        for s in (1, -1): k.rod('dark', .028, .02, (s * .084, 1.665, -.005), X, n=16, b=.005)
    if style == 'hood':
        k.plate(main, big, (-180, 180), ([.3, .3, .3, .5, .5, .5, .3, .3, .3], .995), -.004, .01, 30, 9)
        hood = Form([[1.5, 0, -.04, .15, .13], [1.56, 0, -.02, .12, .13], [1.64, 0, -.004, .116, .146], [1.72, 0, .002, .12, .156], [1.79, 0, -.004, .11, .146], [1.845, 0, -.024, .078, .11], [1.875, 0, -.045, .03, .05], [1.88, 0, -.05, .008, .012]])
        k.plate('cloth', hood, ([64, 52, 42, 32, 18, 2], [296, 308, 318, 328, 342, 358]), (.0, .99), .0, .008, 32, 18, bevel=.003, sharp=72)
        k.lathe('dark', [(0, -.03), (.024, -.03), (.03, -.02), (.03, .03), (.036, .04), (.036, .06), (.03, .064), (.028, .05), (0, .05)], (-.03, 1.695, .11), F, 18).ball('glow', .027, (-.03, 1.695, .16), F, .35, 0, 14)
def operator(k):
    under(k, sleeves='drape', bag=1.3); mask(k); helmet(k, 'pot'); v = belt(k); tails(k, 'drape', lo=.52, gap=14, flare=.05); knees(k, 'leather')
    k.on('Spine2', BACK).form('drape', trunk, 30, 20, .26, .97, off=lambda a, v: .012 + crease(.004, (.4, .15, 3))(a, v), sharp=80); collar(k, 'drape', .06, 24, .009)
    for i in range(4): k.on('Spine2', BACK).rod('brass', .008, .006, trunk.at(4, .42 + i * .13, .016), (math.pi / 2, .07, 0), n=10)
    k.on('Hips')
    for s in (1, -1): k.pouch('leather', trunk, s * 32, .48, .06, .075, .034, .014).pouch('leather', hips, s * 40, v - .04, .055, .075, .036, .008)
    for s in (1, -1): k.strap('leather', [trunk.at(s * 26, .28, .018), trunk.at(s * 30, .5, .018), trunk.at(s * 34, .74, .018), (s * .1, 1.46, .068), (s * .1, 1.47, -.05), trunk.at(s * 150, .7, .018), trunk.at(s * 160, .3, .018)], .024, .005, (None, 1.25, 0), 20)
    k.on('Spine2').rod('fabric', .05, .3, (0, 1.39, -.17), X, n=14, b=.014).box('fabric', .26, .24, .1, (0, 1.24, -.17), b=.02); [k.lathe('leather', [(.049, -.01), (.055, -.01), (.055, .01), (.049, .01)], (s * .09, 1.39, -.17), X, 14) for s in (1, -1)]
def marauder(k):
    under(k, 'cloth', knuckles='steel'); mask(k); helmet(k, 'trooper'); cuirass(k, heavy=.3, number=5); collar(k, high=.055, open_=44, thick=.014); pads(k, layers=3, dec=(0, .5, .6, .2, .34)); vambrace(k); knees(k, greave=True); thighs(k); v = belt(k, 'rubber')
    for a in (44, 64, -44, -64, 160, 200): k.pouch('rubber', hips, a, v - .04, .05, .07, .034, .008)
    k.on('Hips').plate('coat', hips, (-22, 22), ([.5, .25, .05, .25, .5], .6), .008, .011, 8, 6, det=8)
    k.on('Spine2').cut('coat', [(-.1, 1.14), (.1, 1.14), (.12, 1.22), (.11, 1.4), (.07, 1.44), (-.07, 1.44), (-.11, 1.4), (-.12, 1.22)], .08, 'front', (0, 0, -.185), b=.016, round=.02); [k.box('dark', .13, .012, .02, (0, 1.2 + i * .03, -.222), (-.4, 0, 0), b=.003) for i in range(5)]
    for s in (1, -1): k.rod('steel', .024, .2, (s * .135, 1.28, -.175), n=14, b=.01)
def captain(k):
    under(k, 'cloth', sleeves='drape', gloves='paint'); mask(k); helmet(k, 'cap'); v = belt(k, 'glove'); tails(k, 'drape', lo=.44, gap=18, flare=.06); knees(k, 'dark', greave=True); collar(k, 'drape', .07, 26, .012); holster(k)
    k.on('Spine2', BACK).form('drape', trunk, 30, 20, .26, .97, off=.012, sharp=80).on('Spine2').plate('dark', shell, (-70, 70), ([.52, .4, .34, .4, .52], [.84, .96, .88, .96, .84]), .004, .011, 18, 10, det=4, crown=.006, dec=(8, .74, .55, .2, .28))
    c = Form([[.07, 0, 0, .05, .06], [.06, 0, 0, .072, .084], [.04, 0, 0, .08, .094], [.02, 0, 0, .08, .094]]); k.on('LeftArm').plate('brass', c, (-60, 240), (0, 1), .004, .01, 20, 4, at=(.0, .0, 0), r=(0, 0, .16), det=6)
    for i in range(9): a = rad(-50 + i * 35); k.rod('brass', .005, .045, (math.sin(a) * .083, -.003, math.cos(a) * .096), n=6)
    for i, c in enumerate(('brass', 'steel', 'brass')): k.on('Spine2').box('coat', .018, .022, .006, shell.at(36 + i * 8, .76, .018), (0, rad(36 + i * 8), 0), b=.001).lathe(c, [(0, 0), (.011, 0), (.011, .004), (0, .006)], shell.at(36 + i * 8, .69, .018), (math.pi / 2, rad(36 + i * 8), 0), 8)
    k.hose('brass', [shell.at(-52, .96, .02), shell.at(-44, .7, .03), shell.at(-24, .62, .034), shell.at(-10, .84, .024)], .005); cloak(k, 'cloth', lo=.5, front=96, wide=.97)
def heavy(k):
    under(k, 'cloth', knuckles='steel'); mask(k); helmet(k, 'heavy'); cuirass(k, heavy=1.3, number=6); collar(k, high=.1, open_=50, thick=.024, lean=.012); pads(k, r=1.32, layers=3, dec=(0, .5, .6, .2, .34)); vambrace(k, heavy=1.4); knees(k, greave=True, heavy=1.4); thighs(k, heavy=1.4, lo=.4); v = belt(k, 'rubber')
    k.on('Hips').plate('coat', hips, (-28, 28), ([.5, .2, -.05, .2, .5], .62), .014, .016, 9, 6, det=8)
    for s in (1, -1): k.plate('coat', hips, (s * 78 - 26, s * 78 + 26), ([.05, -.05, .05], .6), .014, .016, 8, 6, det=6)
    k.on('Spine2').cut('dark', [(-.13, 1.1), (.13, 1.1), (.15, 1.2), (.14, 1.42), (.09, 1.48), (-.09, 1.48), (-.14, 1.42), (-.15, 1.2)], .11, 'front', (0, 0, -.205), b=.018, round=.02)
    for s in (1, -1): k.lathe('coat', [(0, -.16), (.05, -.16), (.062, -.145), (.062, .12), (.045, .15), (0, .155)], (s * .08, 1.28, -.265), n=18).lathe('steel', [(.06, -.01), (.067, -.01), (.067, .01), (.06, .01)], (s * .08, 1.34, -.265), n=18)
    k.hose('steel', [[-.1, 1.14, -.27], [-.19, 1.09, -.25], [-.24, 1.05, -.13], [-.215, 1.03, -.02], [-.195, 1.05, .05]], .021, 9, ribs=16)
def warden(k):
    under(k, 'cloth', bag=1.1); mask(k); helmet(k, 'hood', 'dark'); cuirass(k, heavy=-.1, belly=False); vambrace(k, 'dark'); knees(k, 'dark'); knife(k); v = belt(k); cloak(k, 'drape', lo=.42, front=58, wide=1.04); pads(k, r=.94, layers=2, solo='Right'); k.on('Hips')
    for a in (28, 50, -30, -52): k.pouch('leather', hips, a, v - .04, .045, .07, .03, .008)
    k.on('Spine2', BACK); b = [shell.at(a, v, .018) for a, v in ((-62, .95), (-38, .8), (-14, .6), (12, .4), (36, .2), (62, .05))]; k.strap('leather', b, .034, .007)
    for a, v in ((-40, .81), (-26, .7), (-12, .59), (2, .48), (16, .37)): k.rod('brass', .0072, .05, shell.at(a, v, .029), (0, rad(a), -.72), n=8, b=.002)
def bulwark(k):
    under(k, 'cloth', knuckles='steel'); mask(k); helmet(k, 'riot'); cuirass(k, heavy=.6, number=9); collar(k, high=.06, open_=44, thick=.016); pads(k, r=1.08, layers=3, dec=(0, .5, .6, .2, .34)); vambrace(k, heavy=.6); knees(k, greave=True, heavy=.6); thighs(k, heavy=.5); v = belt(k, 'rubber')
    for a in (-44, -64, 150, 180, 210): k.pouch('rubber', hips, a, v - .04, .05, .07, .034, .008)
    k.on('Hips').plate('coat', hips, (-22, 22), ([.5, .25, .05, .25, .5], .6), .01, .012, 8, 6, det=8)
def shield(k):
    "Its handle's at the middle of it, and runs up and down."
    k.on('Gun'); z = -.46; sh = Form([[y, 0, z, .5, .5] for y in (-.62, -.3, 0, .3, .56)], steps=18)
    k.plate('dark', sh, (-29, 29), (.0, [.95, 1, 1, .95]), -.016, .015, 16, 16).plate('coat', sh, ([-24, -28, -28, -27], [24, 28, 28, 27]), ([.05, .01, .01, .05], .67), .0, .014, 16, 14, det=12).plate('coat', sh, ([-27, -20], [27, 20]), (.9, [.955, .99, .99, .955]), .0, .014, 16, 3, det=6)
    for s in (-1, 1): k.plate('coat', sh, (s * 22 - 5, s * 22 + 5), (.68, .89), .0, .014, 4, 4)
    k.plate('glass', sh, (-17, 17), (.69, .88), -.002, .007, 12, 6, bevel=.002).plate('steel', sh, (-17.5, 17.5), (.672, .69), .004, .014, 14, 2, bevel=.002).plate('steel', sh, (-17.5, 17.5), (.882, .9), .004, .014, 14, 2, bevel=.002)
    k.plate('hazard', sh, (-25, 25), (.04, .085), .013, .005, 14, 2, bevel=.002).plate('steel', sh, (-13, 13), ([.16, .14, .16], [.48, .51, .48]), .013, .008, 10, 7, det=13)
    k.plate('paint', sh, (-20, 20), (.54, .63), .0135, .002, 12, 2, bevel=.0005)
    for s in (-1, 1): k.plate('steel', sh, (s * 30 - 1.5, s * 30 + 1.5), (.05, .94), -.006, .023, 2, 12).bolts(.009, [(s * .17, y, .025) for y in (-.5, -.24, .02, .2)])
    k.box('dark', .05, .26, .03, (0, 0, .0), b=.008).rod('rubber', .0155, .15, (0, 0, -.06), n=14, b=.004)
    for y in (.08, -.08): k.box('steel', .03, .022, .075, (0, y, -.032), b=.005)
LOOK = {}
crew = lambda **c: {'wear': .05, 'fabric': 0x3f3b34, 'paint': 0xcfcabb, 'cell': 0x58e0c8, **c}
foe = lambda **c: {'wear': .015, 'fabric': 0x26282c, 'cloth': 0x2b2d33, 'leather': 0x2c2622, 'paint': 0xc9c5b8, 'glow': 0xff3a1c, 'boots': 0x1c1b1a, **c}
DESIGNS = {'saboteur': (saboteur, crew()), 'ghost': (ghost, crew(fabric=0x3a3a2e, cloth=0x2f3a34)), 'gunner': (gunner, crew(fabric=0x34383d)), 'slicer': (slicer, crew(fabric=0x2f2d38, glow=0xff9a2a)), 'medic': (medic, crew(fabric=0x45403a)),
    'operator': (operator, foe()), 'marauder': (marauder, foe()), 'captain': (captain, foe(cloth=0x18181c)), 'heavy': (heavy, foe()), 'warden': (warden, foe(cloth=0x33332a)), 'bulwark': (bulwark, foe()), 'shield': (shield, foe())}
