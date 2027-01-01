"""Makes the people, their heads and their guns, the same way build.py makes the robots.
  python scripts/robots/crewbuild.py <work folder> [names…] [--look [angle]] [--size 2048]
--look only takes a picture, and --shape only writes the shape again, for when the pictures are still right."""
import warnings; warnings.simplefilter('ignore')
import bpy, bmesh, sys, os, json, math, struct, glob, time
import numpy as np
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit, crew, sheets, unseen
from paint import IMG, material, only
ALL = {n: (*d, 'body') for n, d in crew.DESIGNS.items()}
for mod, kind in (('heads', 'head'), ('guns', 'gun')):
    try: ALL.update({n: (*d, kind) for n, d in __import__(mod).DESIGNS.items()})
    except ModuleNotFoundError: pass
args = sys.argv[1:]; look = '--look' in args; work = args[0]; names = [a for a in args[1:] if a in ALL] or [n for n in ALL if not look]
given = int(args[args.index('--size') + 1]) if '--size' in args else 0
angles = [float(a) for a in args[args.index('--look') + 1:] if a.replace('.', '').replace('-', '').isdigit()] if look else []
SIZE = {'body': 2048, 'head': 512, 'gun': 1024}; KEEP = {'body': 1024}
out = os.path.join(work, 'rawcrew'); os.makedirs(out, exist_ok=True)
for n, f in (('engrave', sheets.engraving), ('marks', lambda p: sheets.marking(p, (glob.glob(f'{work}/font.ttf') or glob.glob('/usr/share/fonts/**/*Bold*.ttf', recursive=True))[0]))):
    if not os.path.exists(f'{work}/{n}.png') or not look: f(f'{work}/{n}.{os.getpid()}.png'); os.replace(f'{work}/{n}.{os.getpid()}.png', f'{work}/{n}.png')
FRAMES = crew.frames(); BONES = [b for b in crew.rig()['at']]; FRAMES['Gun'] = Matrix.Identity(4)
other = lambda b: ('Right' + b[4:]) if b[:4] == 'Left' else ('Left' + b[5:]) if b[:5] == 'Right' else b
flip = Matrix.Diagonal((-1, 1, 1, 1))

def weld(name, parts, kinds, bones):
    "One mesh out of every part. Anything there's two of is marked, and its twin's made afterwards."
    bm = bmesh.new(); det, dec = bm.loops.layers.uv.new('det'), bm.loops.layers.uv.new('dec'); F, V = bm.faces.layers, bm.verts.layers
    cell, tint, twin = F.float.new('cell'), F.float.new('tint'), F.int.new('twin'); loc, b1, b2, held, dab = V.float_vector.new('local'), V.int.new('b1'), V.int.new('b2'), V.float.new('held'), V.float_color.new('dab')
    for p in parts:
        src = p.bm; a, b = src.loops.layers.uv.get('det'), src.loops.layers.uv.get('dec'); sd = src.verts.layers.float_color.get('dab'); M = FRAMES[p.bone]; soft = [(x, h) for x, h in p.soft or [(p.bone, 0)]]; mir = p.solo == 'Right'
        if mir: M = flip @ M
        src.verts.index_update(); vs = []
        for v in src.verts:
            w = bm.verts.new(M @ v.co); w[loc] = v.co + Vector((p.tint * 7, p.tint * 13, p.tint * 5)); y = v.co.y; i = 0
            # Between one joint and the next it's held by both.
            while i < len(soft) - 1 and y < soft[i + 1][1]: i += 1
            n = min(i + 1, len(soft) - 1); k = 0 if n == i or y > soft[i][1] else (soft[i][1] - y) / (soft[i][1] - soft[n][1]); k = k * k * (3 - 2 * k)
            x, z = soft[i][0], soft[n][0]
            if mir: x, z = other(x), other(z)
            w[b1], w[b2], w[held] = bones.index(x), bones.index(z), 1 - k; w[dab] = v[sd] if sd else (0, 0, 0, 0); vs.append(w)
        for f in src.faces:
            idx, ls = [v.index for v in f.verts], list(f.loops)
            if mir: idx, ls = idx[::-1], ls[::-1]
            try: g = bm.faces.new([vs[i] for i in idx])
            except ValueError: continue
            g.smooth = True; g.material_index = kinds.index(p.kind); g[tint] = p.tint; g[cell] = (getattr(p, 'dec', None) or (0,))[0]; g[twin] = int(p.solo == 'Both' or (p.bone[:4] == 'Left' and not p.solo))
            for l, s in zip(g.loops, ls):
                l[det].uv = s[a].uv if a else (.02, .98); l[dec].uv = s[b].uv if b else (-9, -9)
        bm.normal_update()
        for v in vs:
            for e in v.link_edges:
                if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(p.shade): e.smooth = False
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob
def twin_of(ob):
    "The other side, only there to throw shade."
    bm = bmesh.new(); bm.from_mesh(ob.data); lay = bm.faces.layers.int['twin']; bmesh.ops.delete(bm, geom=[f for f in bm.faces if not f[lay]], context='FACES'); bm.transform(flip); bmesh.ops.reverse_faces(bm, faces=bm.faces)
    me = bpy.data.meshes.new('twin'); bm.to_mesh(me); bm.free(); t = bpy.data.objects.new('twin', me); bpy.context.collection.objects.link(t)
    for m in ob.data.materials: me.materials.append(m)
    return t

for name in names:
    t0 = time.time(); make, colour, sort = ALL[name]; size = given or SIZE[sort]
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.view_settings.view_transform = 'Standard'
    IMG['engrave'] = bpy.data.images.load(f'{work}/engrave.png'); IMG['engrave'].colorspace_settings.name = 'Non-Color'; IMG['marks'] = bpy.data.images.load(f'{work}/marks.png')
    k = kit.Kit(); more = make(k) or {}; bones = BONES if sort != 'gun' and name != 'shield' else ['Gun']
    kinds = [x for x in kit.KINDS if any(p.kind == x for p in k.parts)]; shown = dict(colour)
    if look: shown.setdefault('coat', {'saboteur': 0x2f8f7c, 'ghost': 0x748048, 'gunner': 0xb4b8bb, 'slicer': 0x7a4a9a, 'medic': 0xd39a2c, 'captain': 0x9c2a22, 'operator': 0x6b7280, 'warden': 0x4b4a3a}.get(name, 0x34506e))
    mats = {x: material(x, shown) for x in kinds}; main = weld(name, k.parts, kinds, bones)
    for x in kinds: main.data.materials.append(mats[x][0])
    only(main); w = main.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60; bpy.ops.object.modifier_apply(modifier='w'); twin = twin_of(main)
    tris = sum(len(f.vertices) - 2 for ob in (main, twin) for f in ob.data.polygons); print(name, len(k.parts), 'parts', tris, 'tris', round(time.time() - t0, 1), 's', flush=True)
    if look:
        w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.3, .36, .45, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .6
        pts = np.array([v.co[:] for v in main.data.vertices]); lo, hi = pts.min(0), pts.max(0); mid = Vector(((0 if sort != 'gun' else (lo[0] + hi[0]) / 2), (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2)); big = float(max(hi[1] - lo[1], (hi[2] - lo[2]) * (1 if sort == 'gun' else .5), .1)); q = big / 1.9
        for l_, e, s, c in (((2, 2.6, 3.5), 200, .7, (1, .93, .82)), ((-3.5, 2, -2), 130, 1, (.7, .85, 1)), ((-2.5, .6, 3.5), 60, 2, (1, .9, .8))):
            l = bpy.data.lights.new('l', 'AREA'); l.energy = e * q * q; l.size = s * q; l.color = c; o = bpy.data.objects.new('l', l); o.location = Vector(l_) * q + mid; o.rotation_euler = (mid - o.location).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
        cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(co); sc.camera = co; cam.lens = 70
        sc.render.resolution_x, sc.render.resolution_y = (700, 900) if sort == 'body' else (600, 600) if sort == 'head' else (900, 500); sc.cycles.samples = 14; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'; sc.render.image_settings.file_format = 'PNG'
        for i, a in enumerate(angles or (.5, 3.6)):
            far = big * (2.3 if sort != 'gun' else 2.1); co.location = mid + Vector((math.sin(a) * far, big * .25, math.cos(a) * far)); z = (co.location - mid).normalized(); x = Vector((0, 1, 0)).cross(z).normalized(); co.rotation_euler = Matrix((x, z.cross(x), z)).transposed().to_euler()
            sc.render.filepath = f'{work}/look_{name}_{i}.png'; bpy.ops.render.render(write_still=True)
        print(name, 'looked', round(time.time() - t0, 1), 's', flush=True); continue
    only(main); main.data.uv_layers.new(name='atlas'); main.data.uv_layers.active = main.data.uv_layers['atlas']
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0, area_weight=.3); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    lay = main.data.uv_layers['atlas'].data; face = 1.35 if sort == 'body' else 1
    if face != 1 and 'Head' in bones:
        h = bones.index('Head'); at = main.data.attributes['b1'].data
        for f in main.data.polygons:
            if at[f.vertices[0]].value == h:
                for l in f.loop_indices: lay[l].uv = lay[l].uv * face
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=.0016 if size > 1000 else .004, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
    main.data.uv_layers['atlas'].active_render = True; sc.render.bake.margin = 6; sc.render.bake.use_clear = True; sc.cycles.use_denoising = False; got = {}
    for what, kind, spp in (('colour', 'EMIT', 5), ('mask', 'EMIT', 2), ('mix', 'EMIT', 6), ('rough', 'EMIT', 2), ('normal', 'NORMAL', 4)):
        if '--shape' in args or (what == 'mask' and 'coat' not in kinds): continue
        im = bpy.data.images.new(what, size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        for x in kinds: mats[x][2].image = im; mats[x][1](what)
        sc.cycles.samples = spp; only(main); bpy.ops.object.bake(type=kind); px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); got[what] = px.reshape(size, size, 4)[::-1, :, :3]
    from PIL import Image
    save = lambda a, n, s, q: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).resize((s, s), Image.LANCZOS).save(f'{out}/{name}-{n}.webp', quality=q, method=6)
    fine = min(size, KEEP.get(sort, size))  # baked big and kept small, so the edges are clean
    if got:
        c = np.clip(got['colour'], 0, 1); save(np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055), 'colour', fine, 84)
        nr = got['normal'].copy(); nr[..., 2] = got['rough'][..., 0]; save(nr, 'relief', fine, 86)
        # How open it is, then how much it's metal (up to .7) or a lamp (past .85), then how much it takes their coat's colour.
        mx = got['mix'].copy(); lamp = mx[..., 2]; mx[..., 1] = np.where(lamp > .1, .85 + .15 * lamp, mx[..., 1] * .7); mx[..., 2] = got['mask'][..., 0] if 'mask' in got else 0
        save(mx, 'mix', fine // 2, 88)
    me = main.data; me.calc_loop_triangles(); uvs = me.uv_layers['atlas'].data; A = lambda n: me.attributes[n].data; b1, b2, held, twins, norms = A('b1'), A('b2'), A('held'), A('twin'), me.corner_normals; P, Nn, UV, B, idx, seen = [], [], [], [], [], {}
    for m in (False, True):
        for tri in me.loop_triangles:
            if m and not twins[tri.polygon_index].value: continue
            for l in (tri.loops if not m else reversed(tri.loops)):
                v = me.loops[l].vertex_index; u = uvs[l].uv; nn = norms[l].vector; key = (m, v, round(u[0], 5), round(u[1], 5), round(nn.x, 1), round(nn.y, 1), round(nn.z, 1)); i = seen.get(key)
                if i is None:
                    i = seen[key] = len(P); s = -1 if m else 1; c = me.vertices[v].co; P.append((c.x * s, c.y, c.z)); Nn.append((nn.x * s, nn.y, nn.z)); UV.append((u[0], u[1])); q = (bones[b1[v].value], bones[b2[v].value]); q = [bones.index(other(x) if m else x) for x in q]; B.append((q[0], q[1], round(held[v].value * 255)))
                idx.append(i)
    P, Nn, UV, B = np.array(P), np.array(Nn), np.array(UV), np.array(B); reach = float(abs(P).max()); n = len(P)
    head = json.dumps({'bones': bones, 'reach': reach, 'corners': n, 'indices': len(idx), 'rig': {**(crew.rig() if bones is BONES else {'scale': crew.TALL}), **more}}).encode(); head += b' ' * (-len(head) % 4)
    with open(f'{out}/{name}.bin', 'wb') as f:
        f.write(struct.pack('<I', len(head)) + head); f.write(np.array(idx, '<u4').tobytes())
        f.write(np.round(P / reach * 32767).astype('<i2').tobytes() + b'\0' * (-n * 6 % 4)); f.write(np.round(np.clip(UV, 0, 1) * 65535).astype('<u2').tobytes())
        f.write(np.round(np.c_[Nn, np.zeros(n)] * 127).astype('i1').tobytes()); f.write(B.astype('u1').tobytes())
    unseen.trim(out, name)
    print(name, 'done', n, 'corners', len(idx) // 3, 'tris', round(time.time() - t0, 1), 's', flush=True)
