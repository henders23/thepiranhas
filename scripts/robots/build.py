"""Makes the robots: shapes them, paints them, bakes the paint, and writes what the game loads.
  python scripts/robots/build.py <work folder> [names…] [--look] [--size 2048]
Needs `pip install bpy pillow`, and poses.json in the work folder (see poses.mjs).
--look only takes a picture, which is quick."""
import warnings; warnings.simplefilter('ignore')
import bpy, bmesh, sys, os, json, math, struct, glob, time
import numpy as np
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit, people, sheets
DESIGNS = dict(people.DESIGNS)
try:
    import machines; DESIGNS.update(machines.DESIGNS)
except ImportError: pass
args = sys.argv[1:]; look = '--look' in args; size = int(args[args.index('--size') + 1]) if '--size' in args else 2048
work = args[0]; names = [a for a in args[1:] if a in DESIGNS] or list(DESIGNS)
out = os.path.join(work, 'raw'); os.makedirs(out, exist_ok=True)
sheets.engraving(f'{work}/engrave.png')
fonts = glob.glob(f'{work}/font.ttf') or glob.glob('/usr/share/fonts/**/*Bold*.ttf', recursive=True); sheets.marking(f'{work}/marks.png', fonts[0])
poses = json.load(open(f'{work}/poses.json'))
from paint import STUFF, IMG, lin, material, only
def weld(name, parts, bones, mats, mirror=False, move=None):
    "One mesh out of a lot of parts, standing where they stand."
    bm = bmesh.new(); det = bm.loops.layers.uv.new('det'); dec = bm.loops.layers.uv.new('dec'); cell = bm.faces.layers.float.new('cell'); tint = bm.faces.layers.float.new('tint'); bone = bm.faces.layers.int.new('bone'); loc = bm.verts.layers.float_vector.new('local')
    for p in parts:
        src = p.bm; a, b = src.loops.layers.uv.get('det'), src.loops.layers.uv.get('dec'); dst = move(p.bone) if move else p.bone; M = poses_now[dst]; flip = mirror
        src.verts.index_update(); vs = []
        for v in src.verts:
            q = v.co.copy()
            if flip: q.x = -q.x
            w = bm.verts.new(M @ q); w[loc] = q + Vector((p.tint * 7, p.tint * 13, p.tint * 5)); vs.append(w)
        for f in src.faces:
            idx = [v.index for v in f.verts]; ls = list(f.loops)
            if flip: idx, ls = idx[::-1], ls[::-1]
            try: g = bm.faces.new([vs[i] for i in idx])
            except ValueError: continue
            g.smooth = True; g.material_index = mats.index(p.kind); g[tint] = p.tint; g[bone] = bones.index(dst); g[cell] = (getattr(p, 'dec', None) or (0,))[0]
            for l, s in zip(g.loops, ls):
                l[det].uv = s[a].uv if a else (.02, .98); l[dec].uv = s[b].uv if b else (-9, -9)
        bm.normal_update()
        for v in vs:
            for e in v.link_edges:
                if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(p.shade): e.smooth = False
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob

for name in names:
    t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.view_settings.view_transform = 'Standard'
    IMG['engrave'] = bpy.data.images.load(f'{work}/engrave.png'); IMG['engrave'].colorspace_settings.name = 'Non-Color'; IMG['marks'] = bpy.data.images.load(f'{work}/marks.png')
    make, scale, colour, *more = DESIGNS[name]; k = kit.Kit(); k.size = scale; make(k); pose = poses[name]
    poses_now = {b: Matrix(np.array(v).reshape(4, 4).T.tolist()) for b, v in pose.items()}; bones = list(pose)
    copies = more[0] if more else {b: [('l' + b[1:], True)] for b in bones if b[0] == 'r' and 'l' + b[1:] in bones}
    missing = {p.bone for p in k.parts} - set(bones); assert not missing, missing
    kinds = [x for x in kit.KINDS if any(p.kind == x for p in k.parts)]; mats = {x: material(x, colour) for x in kinds}
    main = weld(name, k.parts, bones, kinds); others = []
    for i in range(max([len(v) for v in copies.values()] or [0])):
        for mir in (True, False):
            ps = [p for p in k.parts if p.bone in copies and i < len(copies[p.bone]) and copies[p.bone][i][1] == mir]
            if ps: others.append((weld(f'{name}{i}{mir}', ps, bones, kinds, mir, lambda b, i=i: copies[b][i][0]), ps, mir, i))
    for ob in [main] + [o[0] for o in others]:
        for x in kinds: ob.data.materials.append(mats[x][0])
        only(ob); w = ob.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60; bpy.ops.object.modifier_apply(modifier='w')
    tris = sum(len(f.vertices) - 2 for ob in [main] + [o[0] for o in others] for f in ob.data.polygons)
    print(name, len(k.parts), 'parts', tris, 'tris', round(time.time() - t0, 1), 's', flush=True)
    if look:
        w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.3, .36, .45, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
        tall = max((ob.matrix_world @ v.co).y for ob in bpy.data.objects if ob.type == 'MESH' for v in ob.data.vertices)
        for loc, e, s, c in (((2, 4, 3.5), 260, .7, (1, .93, .82)), ((-3.5, 2.5, -2), 160, 1, (.7, .85, 1)), ((-2.5, 1.5, 3.5), 60, 2, (1, .9, .8))):
            l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = s; l.color = c; o = bpy.data.objects.new('l', l); o.location = loc; o.rotation_euler = (Vector((0, tall / 2, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
        bpy.ops.mesh.primitive_plane_add(size=30, rotation=(-math.pi / 2, 0, 0)); g = bpy.data.materials.new('g'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.05, .05, .055, 1); bpy.context.object.data.materials.append(g)
        cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(co); sc.camera = co; cam.lens = 70
        sc.render.resolution_x, sc.render.resolution_y = 640, 900; sc.cycles.samples = 14; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'; sc.render.image_settings.file_format = 'PNG'
        for i, a in enumerate((.55, 3.6)[:1 if '--front' in args else 2]):
            far = tall * 2.55 + .5; co.location = (math.sin(a) * far, tall * .85, math.cos(a) * far); d = Vector((0, tall * .5, 0)) - co.location
            z = -d.normalized(); x = Vector((0, 1, 0)).cross(z).normalized(); y = z.cross(x); co.rotation_euler = Matrix((x, y, z)).transposed().to_euler()
            sc.render.filepath = f'{work}/look_{name}_{i}.png'; bpy.ops.render.render(write_still=True)
        print(name, 'looked', round(time.time() - t0, 1), 's', flush=True); continue
    full = size; size = min(full, 1024) if name in ('tick', 'eye') else full
    # Flatten it. Faces get more of the sheet than feet do.
    only(main); main.data.uv_layers.new(name='atlas'); main.data.uv_layers.active = main.data.uv_layers['atlas']
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0, area_weight=.3); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    lay = main.data.uv_layers['atlas'].data; at = main.data.attributes['bone'].data; big = [bones.index(b) for b in bones if b == 'head']
    for f in main.data.polygons:
        q = 1.5 if at[f.index].value in big else 1
        if q != 1:
            for l in f.loop_indices: lay[l].uv = lay[l].uv * q
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=.0016, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
    main.data.uv_layers['atlas'].active_render = True
    sc.render.bake.margin = 6; sc.render.bake.use_clear = True; sc.cycles.use_denoising = False; got = {}
    for what, kind, spp in (('colour', 'EMIT', 5), ('mix', 'EMIT', 6), ('rough', 'EMIT', 2), ('normal', 'NORMAL', 4)):
        im = bpy.data.images.new(what, size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        for x in kinds: mats[x][2].image = im; mats[x][1](what)
        sc.cycles.samples = spp; only(main); bpy.ops.object.bake(type=kind); px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); got[what] = px.reshape(size, size, 4)[::-1, :, :3]
        print(' ', what, round(time.time() - t0, 1), 's', flush=True)
    from PIL import Image
    save = lambda a, n, s, q: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).resize((s, s), Image.LANCZOS).save(f'{out}/{name}-{n}.webp', quality=q, method=6)
    c = np.clip(got['colour'], 0, 1); save(np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055), 'colour', size, 86)
    nr = got['normal'].copy(); nr[..., 2] = got['rough'][..., 0]; save(nr, 'relief', size, 90); save(got['mix'], 'mix', size // 2, 88)
    # And the shape. Each corner: where it is in its bone, which way it faces, where it is on the sheet, which bone.
    P, Nn, UV, B, idx = [], [], [], [], []; uvs = np.array([l.uv[:] for l in main.data.uv_layers['atlas'].data]); faces = {}
    def write(ob, ps, mir, uvof):
        me = ob.data; me.calc_loop_triangles(); inv = [poses_now[b].inverted() for b in bones]; rot = [m.to_3x3() for m in inv]; ba = me.attributes['bone'].data; norms = me.corner_normals; seen = {}
        for tri in me.loop_triangles:
            b = ba[tri.polygon_index].value
            for l in tri.loops:
                v = me.loops[l].vertex_index; u = uvof(l); nn = rot[b] @ norms[l].vector; key = (v, b, round(u[0], 5), round(u[1], 5), round(nn.x, 1), round(nn.y, 1), round(nn.z, 1)); i = seen.get(key)
                if i is None: i = seen[key] = len(P); P.append((inv[b] @ me.vertices[v].co)[:]); Nn.append(nn[:]); UV.append((u[0], u[1])); B.append(b)
                idx.append(i)
    write(main, k.parts, False, lambda l: uvs[l])
    # A copy has the same faces in the same order, so it has the same place on the sheet.
    bybone = {}
    fb = [main.data.attributes['bone'].data[f.index].value for f in main.data.polygons]
    for f in main.data.polygons: bybone.setdefault(bones[fb[f.index]], []).append(f)
    for ob, ps, mir, i in others:
        order = []; seen_b = []; count = {}
        # Walk the parts the way weld did, taking each bone's faces in turn.
        src = {b: iter(fs) for b, fs in bybone.items()}; back = {copies[b][i][0]: b for b in copies if i < len(copies[b])}; ba = ob.data.attributes['bone'].data; table = {}
        for f in ob.data.polygons:
            g = next(src[back[bones[ba[f.index].value]]]); a, c2 = list(f.loop_indices), list(g.loop_indices); assert len(a) == len(c2)
            if mir:
                # Blender may start the face at another corner, so match by place.
                inv, inv2 = poses_now[bones[ba[f.index].value]].inverted(), poses_now[back[bones[ba[f.index].value]]].inverted(); where = []
                for l in c2: q = inv2 @ main.data.vertices[main.data.loops[l].vertex_index].co; q.x = -q.x; where.append(q)
                for l in a: q = inv @ ob.data.vertices[ob.data.loops[l].vertex_index].co; table[l] = c2[min(range(len(where)), key=lambda j: (where[j] - q).length_squared)]
            else: table.update(zip(a, c2))
        write(ob, ps, mir, lambda l: uvs[table[l]])
    P, Nn, UV = np.array(P), np.array(Nn), np.array(UV); reach = float(abs(P).max()); n = len(P)
    head = json.dumps({'bones': bones, 'reach': reach, 'corners': n, 'indices': len(idx)}).encode(); head += b' ' * (-len(head) % 4)
    with open(f'{out}/{name}.bin', 'wb') as f:
        f.write(struct.pack('<I', len(head)) + head); f.write(np.array(idx, '<u4').tobytes())
        f.write(np.round(P / reach * 32767).astype('<i2').tobytes() + b'\0' * (-n * 6 % 4)); f.write(np.round(np.clip(UV, 0, 1) * 65535).astype('<u2').tobytes())
        f.write(np.round(np.c_[Nn, np.zeros(n)] * 127).astype('i1').tobytes()); f.write(np.array(B, 'u1').tobytes())
    size = full; print(name, 'done', n, 'corners', len(idx) // 3, 'tris', round(time.time() - t0, 1), 's', flush=True)
