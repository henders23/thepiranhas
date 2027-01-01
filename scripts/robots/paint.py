# The paint: what everything's made of, and how it wears. Used by build.py and crewbuild.py.
import bpy, math
# Colour, roughness, metal, how easily it chips, what's under the paint, and how much dirt sticks to it.
STUFF = {
    'paint': (0xc9c5b8, .42, 0, 1, .9), 'trim': (0x24466b, .4, 0, 1, .7), 'steel': (0x80858a, .34, 1, .5, .8), 'dark': (0x2b2d31, .46, .75, .6, .7), 'rubber': (0x141416, .78, 0, 0, .5),
    'chrome': (0xd5d9de, .12, 1, 0, .2), 'glow': (0xff3a1c, .3, 0, 0, 0), 'cell': (0x58e0c8, .15, 0, 0, 0), 'hazard': (0xd99a14, .45, 0, 1, .8), 'copper': (0xb06a3e, .3, 1, .2, .6), 'cloth': (0x2a2231, .92, 0, 0, .6), 'tread': (0x1d1d1f, .75, .3, .3, 1),
    # And for people. The coat's the colour of whoever's wearing it, so it's painted pale and the game dyes it.
    'coat': (0xd6d2c6, .46, 0, 1, .9), 'fabric': (0x45403a, .9, 0, 0, .7), 'leather': (0x4a3323, .58, 0, .2, .7), 'glove': (0x26221f, .68, 0, .1, .6), 'brass': (0xa67c38, .32, 1, .3, .7), 'glass': (0x1b2c33, .08, .2, 0, .25), 'cross': (0x2c8f63, .5, 0, .4, .5),
    'drape': (0xd6d2c6, .88, 0, 0, .8), 'skin': (0xc08a68, .5, 0, 0, .12), 'hair': (0x2c1f17, .62, 0, 0, .3), 'eye': (0xe6e0d6, .12, 0, 0, 0),
}
lin = lambda h: tuple(((c / 255) ** 2.2) for c in ((h >> 16) & 255, (h >> 8) & 255, h & 255)) + (1,)
IMG = {}

def material(kind, colour):
    hexa, rough, metal, chip, filth = STUFF[kind]; hexa = colour.get(kind, hexa); worn = colour.get('wear', 0)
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
    base = mix(math_('MULTIPLY', math_('SUBTRACT', tint, .5, clamp=True), .5), lin(hexa), lin(hexa) if kind in ('skin', 'eye', 'hair') else (.02, .02, .025, 1) if kind in ('dark', 'rubber', 'cloth') else tuple(c * .62 for c in lin(hexa)[:3]) + (1,))
    base = mix(math_('MULTIPLY', step(big, .4, .7), .16), base, tuple(c * .55 for c in lin(hexa)[:3]) + (1,))
    r = math_('ADD', rough, math_('MULTIPLY', math_('SUBTRACT', mid, .5), .22)); mt = metal
    if kind in ('paint', 'trim', 'hazard', 'coat'):
        d2 = n('ShaderNodeUVMap', uv_map='dec'); sep = n('ShaderNodeSeparateXYZ'); L(d2.outputs[0], sep.inputs[0]); cell = n('ShaderNodeAttribute', attribute_name='cell').outputs['Fac']
        x, y = sep.outputs[0], sep.outputs[1]; inside = math_('MULTIPLY', math_('MULTIPLY', math_('GREATER_THAN', x, 0.), math_('LESS_THAN', x, 1.)), math_('MULTIPLY', math_('GREATER_THAN', y, 0.), math_('LESS_THAN', y, 1.)))
        col = math_('MODULO', cell, 4.); row = math_('FLOOR', math_('DIVIDE', cell, 4.)); cb = n('ShaderNodeCombineXYZ')
        L(math_('DIVIDE', math_('ADD', col, x), 4.), cb.inputs[0]); L(math_('SUBTRACT', 1., math_('DIVIDE', math_('ADD', row, math_('SUBTRACT', 1., y)), 4.)), cb.inputs[1])
        mk = n('ShaderNodeTexImage', image=IMG['marks']); L(cb.outputs[0], mk.inputs[0])
        base = mix(math_('MULTIPLY', math_('MULTIPLY', mk.outputs['Alpha'], inside), step(fine, .36, .46)), base, mk.outputs[0])
        if kind == 'hazard':
            ob = n('ShaderNodeSeparateXYZ'); L(n('ShaderNodeAttribute', attribute_name='local').outputs['Vector'], ob.inputs[0])
            s = math_('FRACT', math_('MULTIPLY', math_('ADD', math_('ADD', ob.outputs[0], ob.outputs[1]), math_('MULTIPLY', ob.outputs[2], .6)), 14.)); base = mix(math_('GREATER_THAN', s, .5), base, (.012, .012, .013, 1))
    soft_ = kind in ('drape', 'cloth', 'fabric', 'leather', 'glove', 'skin', 'hair')
    if kind in ('skin', 'hair', 'eye'):
        # Colour put on by hand, over the top.
        dab = n('ShaderNodeAttribute', attribute_name='dab'); base = mix(dab.outputs['Alpha'], base, dab.outputs['Color'])
    if kind == 'skin': base = mix(math_('MULTIPLY', step(fine, .5, .72), .22), base, tuple(c * .6 for c in lin(hexa)[:3]) + (1,)); base = mix(math_('MULTIPLY', step(mid, .5, .7), .25), base, (lin(hexa)[0] * .95, lin(hexa)[1] * .62, lin(hexa)[2] * .58, 1))
    if kind in ('cloth', 'fabric', 'drape'): base = mix(math_('MULTIPLY', step(wear_of := math_('ADD', math_('MULTIPLY', edge, .5), math_('MULTIPLY', mid, .8)), .5, .85), .3), base, tuple(min(1, c * 2.2 + .01) for c in lin(hexa)[:3]) + (1,))
    # Paint goes first where it catches on things: bare metal, with a ring of primer round it.
    wear = math_('ADD', math_('MULTIPLY', edge, .62), math_('ADD', math_('MULTIPLY', fine, .3), math_('MULTIPLY', big, .32)))
    bare = math_('MULTIPLY', step(wear, .86 - worn, .9 - worn), float(chip > 0)); primer = math_('MULTIPLY', step(wear, .8 - worn, .84 - worn), float(chip > 0))
    line = math_('MULTIPLY', step(scratch, .69, .72), .55 * float(chip > .4))
    if kind in ('paint', 'trim', 'hazard', 'coat'):
        base = mix(math_('MULTIPLY', line, .6), base, (.16, .155, .15, 1)); base = mix(primer, base, (.13, .1, .085, 1)); base = mix(bare, base, (.36, .36, .37, 1))
        mt = math_('MULTIPLY', bare, .9); r = mix_r = math_('ADD', math_('MULTIPLY', r, math_('SUBTRACT', 1., bare)), math_('MULTIPLY', bare, .32))
    elif chip:
        base = mix(math_('MULTIPLY', step(wear, .74, .9), .5 if soft_ else .75), base, tuple(min(1, c * 3 + .01) for c in lin(hexa)[:3]) + (1,) if soft_ else (.5, .5, .5, 1)); r = math_('SUBTRACT', r, math_('MULTIPLY', step(wear, .74, .9), .14))
    # Oil and soot settle where nobody can get a rag in, and run down from there.
    shut = math_('SUBTRACT', 1., near.outputs['AO']); dirty = math_('ADD', math_('MULTIPLY', shut, 1.25), math_('MULTIPLY', step(math_('ADD', streak, math_('MULTIPLY', math_('SUBTRACT', 1., inn), .35)), .5, .85), .55), clamp=True)
    dirty = math_('MULTIPLY', math_('MAXIMUM', dirty, math_('MULTIPLY', groove, .85)), filth * .92, clamp=True)
    base = mix(dirty, base, (.028, .022, .017, 1)); r = math_('ADD', r, math_('MULTIPLY', dirty, .3), clamp=True)
    if not isinstance(mt, (int, float)) or mt: mt = math_('MULTIPLY', mt, math_('SUBTRACT', 1., math_('MULTIPLY', dirty, .8)))
    # Its surface: rounded edges, engraved lines, and the grain of whatever it's made of.
    tall = math_('SUBTRACT', math_('ADD', math_('MULTIPLY', grit, {'dark': .10, 'cloth': .3, 'rubber': .12, 'fabric': .34, 'drape': .3, 'leather': .16, 'glove': .2, 'skin': .1, 'hair': 0.}.get(kind, .03)), 0.), math_('MULTIPLY', cut, 2.2))
    if soft_ and kind not in ('skin', 'hair'): tall = math_('ADD', tall, math_('MULTIPLY', noise(13, 3, (1, 2.1, 1), .5), {'leather': .8, 'glove': .8, 'drape': 6.}.get(kind, 8.)))
    if kind == 'skin': tall = math_('ADD', tall, math_('MULTIPLY', fine, .25))
    if kind == 'hair': tall = math_('ADD', tall, math_('MULTIPLY', noise(60, 3, (1, .09, 1), .6), 2.4))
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
    e4 = n('ShaderNodeEmission'); dyed = math_('SUBTRACT', 1., primer) if kind == 'coat' else 1. if kind == 'drape' else 0.
    if kind == 'coat': L(dyed, e4.inputs[0])
    else: e4.inputs[0].default_value = (dyed, dyed, dyed, 1)
    passes = {'mask': e4.outputs[0], 'normal': plain.outputs[0], 'colour': e1.outputs[0], 'mix': e2.outputs[0], 'rough': e3.outputs[0], 'all': bs.outputs[0]}
    return m, lambda name: L(passes[name], o.inputs[0]), im

def only(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
