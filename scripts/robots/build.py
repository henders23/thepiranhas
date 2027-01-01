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
# Colour, roughness, metal, how easily it chips, what's under the paint, and how much dirt sticks to it.
STUFF = {
    'paint': (0xc9c5b8, .42, 0, 1, .9), 'trim': (0x24466b, .4, 0, 1, .7), 'steel': (0x80858a, .34, 1, .5, .8), 'dark': (0x2b2d31, .46, .75, .6, .7), 'rubber': (0x141416, .78, 0, 0, .5),
    'chrome': (0xd5d9de, .12, 1, 0, .2), 'glow': (0xff3a1c, .3, 0, 0, 0), 'cell': (0x58e0c8, .15, 0, 0, 0), 'hazard': (0xd99a14, .45, 0, 1, .8), 'copper': (0xb06a3e, .3, 1, .2, .6), 'cloth': (0x2a2231, .92, 0, 0, .6), 'tread': (0x1d1d1f, .75, .3, .3, 1),
}
lin = lambda h: tuple(((c / 255) ** 2.2) for c in ((h >> 16) & 255, (h >> 8) & 255, h & 255)) + (1,)
IMG = {}

def material(kind, colour):
    hexa, rough, metal, chip, filth = STUFF[kind]; hexa = colour.get(kind, hexa)
    m = bpy.data.materials.new(kind); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); L = t.links.new
    def n(type, **k):
        x = t.nodes.new(type)
        for a, b in k.items():
            if a.startswith('_'): x.inputs[int(a[1:])].default_value = b
            else: setattr(x, a, b)
        return x
    def math_(op, a, b=None, c=None, clamp=False):
        x = n('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: L(v, x.inputs[i])
        return x.outputs[0]
    def step(a, lo, hi): x = n('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP', clamp=True, _1=lo, _2=hi, _3=0., _4=1.); L(a, x.inputs[0]); return x.outputs[0]
    def mix(f, a, b):
        x = n('ShaderNodeMix', data_type='RGBA'); ins = [i for i in x.inputs if i.enabled]
        for i, v in zip(ins, (f, a, b)):
            if isinstance(v, (int, float, tuple)): i.default_value = v
            else: L(v, i)
        return [o for o in x.outputs if o.enabled][0]
    def noise(scale, detail=4, stretch=None, rough_=.55):
        g = n('ShaderNodeTexCoord').outputs['Object']; a = n('ShaderNodeAttribute', attribute_name='local').outputs['Vector']
        mp = n('ShaderNodeMapping'); L(a, mp.inputs[0])
        if stretch: mp.inputs['Scale'].default_value = stretch
        x = n('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = detail; x.inputs['Roughness'].default_value = rough_; L(mp.outputs[0], x.inputs['Vector']); return x.outputs[0]
    geo = n('ShaderNodeNewGeometry'); tint = n('ShaderNodeAttribute', attribute_name='tint').outputs['Fac']
    # Where its edges are: a rounded normal against the real one.
    bev = n('ShaderNodeBevel', samples=4); bev.inputs['Radius'].default_value = .009
    dot = n('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L(bev.outputs[0], dot.inputs[0]); L(geo.outputs['Normal'], dot.inputs[1])
    edge = step(math_('SUBTRACT', 1., dot.outputs['Value']), .004, .07)
    ao = n('ShaderNodeAmbientOcclusion', samples=8); ao.inputs['Distance'].default_value = .11; inn = ao.outputs['AO']
    near = n('ShaderNodeAmbientOcclusion', samples=8); near.inputs['Distance'].default_value = .022
    big, mid, fine, grit = noise(5), noise(26), noise(110, 3), noise(420, 2)
    streak = noise(9, 5, (7, .7, 7)); scratch = noise(30, 2, (1, .05, 1.3), .7)
    uv = n('ShaderNodeUVMap', uv_map='det'); det = n('ShaderNodeTexImage', image=IMG['engrave'], interpolation='Cubic', extension='EXTEND'); L(uv.outputs[0], det.inputs[0]); cut = math_('SUBTRACT', .784, det.outputs[0]); groove = step(cut, .05, .4)
    base = mix(math_('MULTIPLY', math_('SUBTRACT', tint, .5, clamp=True), .5), lin(hexa), (.02, .02, .025, 1) if kind in ('dark', 'rubber', 'cloth') else tuple(c * .62 for c in lin(hexa)[:3]) + (1,))
    base = mix(math_('MULTIPLY', step(big, .4, .7), .16), base, tuple(c * .55 for c in lin(hexa)[:3]) + (1,))
    r = math_('ADD', rough, math_('MULTIPLY', math_('SUBTRACT', mid, .5), .22)); mt = metal
    if kind in ('paint', 'trim', 'hazard'):
        d2 = n('ShaderNodeUVMap', uv_map='dec'); sep = n('ShaderNodeSeparateXYZ'); L(d2.outputs[0], sep.inputs[0]); cell = n('ShaderNodeAttribute', attribute_name='cell').outputs['Fac']
        x, y = sep.outputs[0], sep.outputs[1]; inside = math_('MULTIPLY', math_('MULTIPLY', math_('GREATER_THAN', x, 0.), math_('LESS_THAN', x, 1.)), math_('MULTIPLY', math_('GREATER_THAN', y, 0.), math_('LESS_THAN', y, 1.)))
        col = math_('MODULO', cell, 4.); row = math_('FLOOR', math_('DIVIDE', cell, 4.)); cb = n('ShaderNodeCombineXYZ')
        L(math_('DIVIDE', math_('ADD', col, x), 4.), cb.inputs[0]); L(math_('SUBTRACT', 1., math_('DIVIDE', math_('ADD', row, math_('SUBTRACT', 1., y)), 4.)), cb.inputs[1])
        mk = n('ShaderNodeTexImage', image=IMG['marks']); L(cb.outputs[0], mk.inputs[0])
        base = mix(math_('MULTIPLY', math_('MULTIPLY', mk.outputs['Alpha'], inside), step(fine, .36, .46)), base, mk.outputs[0])
        if kind == 'hazard':
            ob = n('ShaderNodeSeparateXYZ'); L(n('ShaderNodeAttribute', attribute_name='local').outputs['Vector'], ob.inputs[0])
            s = math_('FRACT', math_('MULTIPLY', math_('ADD', math_('ADD', ob.outputs[0], ob.outputs[1]), math_('MULTIPLY', ob.outputs[2], .6)), 14.)); base = mix(math_('GREATER_THAN', s, .5), base, (.012, .012, .013, 1))
    # Paint goes first where it catches on things: bare metal, with a ring of primer round it.
    wear = math_('ADD', math_('MULTIPLY', edge, .62), math_('ADD', math_('MULTIPLY', fine, .3), math_('MULTIPLY', big, .32)))
    bare = math_('MULTIPLY', step(wear, .86, .9), float(chip > 0)); primer = math_('MULTIPLY', step(wear, .8, .84), float(chip > 0))
    line = math_('MULTIPLY', step(scratch, .69, .72), .55 * float(chip > .4))
    if kind in ('paint', 'trim', 'hazard'):
        base = mix(math_('MULTIPLY', line, .6), base, (.16, .155, .15, 1)); base = mix(primer, base, (.13, .1, .085, 1)); base = mix(bare, base, (.36, .36, .37, 1))
        mt = math_('MULTIPLY', bare, .9); r = mix_r = math_('ADD', math_('MULTIPLY', r, math_('SUBTRACT', 1., bare)), math_('MULTIPLY', bare, .32))
    elif chip:
        base = mix(math_('MULTIPLY', step(wear, .74, .9), .75), base, (.5, .5, .5, 1)); r = math_('SUBTRACT', r, math_('MULTIPLY', step(wear, .74, .9), .14))
    # Oil and soot settle where nobody can get a rag in, and run down from there.
    shut = math_('SUBTRACT', 1., near.outputs['AO']); dirty = math_('ADD', math_('MULTIPLY', shut, 1.25), math_('MULTIPLY', step(math_('ADD', streak, math_('MULTIPLY', math_('SUBTRACT', 1., inn), .35)), .5, .85), .55), clamp=True)
    dirty = math_('MULTIPLY', math_('MAXIMUM', dirty, math_('MULTIPLY', groove, .85)), filth * .92, clamp=True)
    base = mix(dirty, base, (.028, .022, .017, 1)); r = math_('ADD', r, math_('MULTIPLY', dirty, .3), clamp=True)
    if not isinstance(mt, (int, float)) or mt: mt = math_('MULTIPLY', mt, math_('SUBTRACT', 1., math_('MULTIPLY', dirty, .8)))
    # Its surface: rounded edges, engraved lines, and the grain of whatever it's made of.
    tall = math_('SUBTRACT', math_('ADD', math_('MULTIPLY', grit, {'dark': .10, 'cloth': .3, 'rubber': .12}.get(kind, .03)), 0.), math_('MULTIPLY', cut, 2.2))
    bump = n('ShaderNodeBump'); bump.inputs['Strength'].default_value = .9; bump.inputs['Distance'].default_value = .0035; L(tall, bump.inputs['Height'])
    soft = n('ShaderNodeBevel', samples=4); soft.inputs['Radius'].default_value = .0035; L(soft.outputs[0], bump.inputs['Normal'])
    bs = n('ShaderNodeBsdfPrincipled'); L(base, bs.inputs['Base Color']); L(bump.outputs[0], bs.inputs['Normal'])
    for v, s in ((r, 'Roughness'), (mt, 'Metallic')):
        if isinstance(v, (int, float)): bs.inputs[s].default_value = v
        else: L(v, bs.inputs[s])
    lit = {'glow': 1., 'cell': .62}.get(kind, 0.)
    if lit: L(base, bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 5 * lit
    e1, e2, e3 = n('ShaderNodeEmission'), n('ShaderNodeEmission'), n('ShaderNodeEmission'); L(base, e1.inputs[0])
    c = n('ShaderNodeCombineColor'); L(inn, c.inputs[0]); c.inputs[2].default_value = lit
    if isinstance(mt, (int, float)): c.inputs[1].default_value = mt
    else: L(mt, c.inputs[1])
    L(c.outputs[0], e2.inputs[0]); L(r, e3.inputs[0]); o = n('ShaderNodeOutputMaterial'); L(bs.outputs[0], o.inputs[0]); im = n('ShaderNodeTexImage', name='bake'); t.nodes.active = im
    plain = n('ShaderNodeBsdfDiffuse'); L(bump.outputs[0], plain.inputs['Normal'])
    passes = {'normal': plain.outputs[0], 'colour': e1.outputs[0], 'mix': e2.outputs[0], 'rough': e3.outputs[0], 'all': bs.outputs[0]}
    return m, lambda name: L(passes[name], o.inputs[0]), im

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

def only(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob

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
