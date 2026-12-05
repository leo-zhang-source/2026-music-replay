# Bakes the light of one gallery bay for The Long Players room.
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/blender/bake_gallery_bay.py -- public/light
#
# One sleeve hangs on a wall under a ceiling spot. Cycles works out how that
# light really falls: the soft pool on the wall, the shadow under the sleeve,
# the bounce on the floor. The site repeats this bay for each album, so the
# result is saved as three separate ingredients it can mix and tint live:
#   red   = light from the lamp (with the sleeve's drop shadow, but lit behind the sleeve)
#   green = light bounced off the sleeve itself (tinted with the album colour)
#   blue  = ambient occlusion (the shading where sleeve and floor meet the wall)
# All distances are in units of the sleeve's size.
import bpy, sys, os
import numpy as np

out_dir = os.path.abspath(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else os.getcwd()
SIZE = 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 384
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = True
    scene.cycles.device = 'GPU'
except Exception as e:
    print('GPU not available, baking on CPU:', e)
world = bpy.data.worlds.new('dark'); world.use_nodes = True
world.node_tree.nodes['Background'].inputs[1].default_value = 0.0
scene.world = world
world.light_settings.distance = 0.55      # ambient occlusion only looks for nearby surfaces

def diffuse(name, value, image=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); d = nt.nodes.new('ShaderNodeBsdfDiffuse')
    d.inputs['Color'].default_value = (value, value, value, 1); nt.links.new(d.outputs[0], o.inputs[0])
    if image:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = image; nt.nodes.active = t
    return m

def quad(name, corners, material):
    mesh = bpy.data.meshes.new(name); mesh.from_pydata(corners, [], [(0, 1, 2, 3)])
    uv = mesh.uv_layers.new(name='UVMap')
    for i, co in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]): uv.data[i].uv = co
    obj = bpy.data.objects.new(name, mesh); scene.collection.objects.link(obj)
    mesh.materials.append(material); return obj

def image(name):
    img = bpy.data.images.new(name, SIZE, SIZE, float_buffer=True, is_data=True)
    return img

W, FLOOR, CEIL, DEPTH = 1.5, -1.15, 1.45, 3.0
wall_img, floor_img = image('wall'), image('floor')
# Receivers (baked). The wall faces -Y, into the room.
wall = quad('wall', [(-W, 0, FLOOR), (W, 0, FLOOR), (W, 0, CEIL), (-W, 0, CEIL)], diffuse('wall', 0.8, wall_img))
floor = quad('floor', [(-W, -DEPTH, FLOOR), (W, -DEPTH, FLOOR), (W, 0, FLOOR), (-W, 0, FLOOR)], diffuse('floor', 0.8, floor_img))
# Surroundings, so light bounces the way it would in the full room.
side = diffuse('surround', 0.55)
quad('wall_l', [(-W * 5, 0, FLOOR), (-W, 0, FLOOR), (-W, 0, CEIL), (-W * 5, 0, CEIL)], side)
quad('wall_r', [(W, 0, FLOOR), (W * 5, 0, FLOOR), (W * 5, 0, CEIL), (W, 0, CEIL)], side)
quad('floor_l', [(-W * 5, -DEPTH * 2, FLOOR), (-W, -DEPTH * 2, FLOOR), (-W, 0, FLOOR), (-W * 5, 0, FLOOR)], side)
quad('floor_r', [(W, -DEPTH * 2, FLOOR), (W * 5, -DEPTH * 2, FLOOR), (W * 5, 0, FLOOR), (W, 0, FLOOR)], side)
quad('floor_f', [(-W, -DEPTH * 2, FLOOR), (W, -DEPTH * 2, FLOOR), (W, -DEPTH, FLOOR), (-W, -DEPTH, FLOOR)], side)
quad('ceiling', [(-W * 5, -DEPTH * 2, CEIL), (W * 5, -DEPTH * 2, CEIL), (W * 5, 0, CEIL), (-W * 5, 0, CEIL)], diffuse('ceiling', 0.12)).data.flip_normals()

# The sleeve: a thin slab standing just off the wall.
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.05, 0))
sleeve = bpy.context.active_object; sleeve.scale = (1, 0.035, 1)
dark = diffuse('sleeve_dark', 0.02)
sleeve.data.materials.append(dark)
# The printed face, as a light source: it throws the album's colour into the
# room and onto the floor, but not back onto the wall behind it.
glow = bpy.data.materials.new('sleeve_glow'); glow.use_nodes = True
gn = glow.node_tree; gn.nodes.clear()
go = gn.nodes.new('ShaderNodeOutputMaterial'); ge = gn.nodes.new('ShaderNodeEmission')
geo = gn.nodes.new('ShaderNodeNewGeometry'); inv = gn.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'
inv.inputs[0].default_value = 1.0; gn.links.new(geo.outputs['Backfacing'], inv.inputs[1])
gn.links.new(inv.outputs[0], ge.inputs['Strength']); gn.links.new(ge.outputs[0], go.inputs[0])
face = quad('face', [(-0.5, -0.07, -0.5), (0.5, -0.07, -0.5), (0.5, -0.07, 0.5), (-0.5, -0.07, 0.5)], glow)

# The ceiling spot, out from the wall and aimed just below the sleeve's centre.
lamp_data = bpy.data.lights.new('spot', 'SPOT')
lamp_data.energy = 260; lamp_data.spot_size = np.radians(54); lamp_data.spot_blend = 0.72; lamp_data.shadow_soft_size = 0.07
lamp = bpy.data.objects.new('spot', lamp_data); scene.collection.objects.link(lamp)
lamp.location = (0, -1.18, 1.4)
aim = bpy.data.objects.new('aim', None); scene.collection.objects.link(aim); aim.location = (0, 0, -0.12)
track = lamp.constraints.new('TRACK_TO'); track.target = aim; track.track_axis = 'TRACK_NEGATIVE_Z'; track.up_axis = 'UP_Y'

def bake(obj, img, kind):
    bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); bpy.context.view_layer.objects.active = obj
    if kind == 'AO': bpy.ops.object.bake(type='AO', margin=8, use_clear=True)
    else: bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=8, use_clear=True)
    px = np.empty(SIZE * SIZE * 4, dtype=np.float32); img.pixels.foreach_get(px)
    return px.reshape(SIZE, SIZE, 4)[:, :, 0].copy()

def blur(a, r=2):
    # A light box blur takes the last of the sampling noise out of the soft gradients.
    k = 2 * r + 1; p = np.pad(a, r, mode='edge'); c = np.cumsum(np.cumsum(p, 0), 1); c = np.pad(c, ((1, 0), (1, 0)))
    return (c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]) / (k * k)

peaks = {}
for obj, img, name in ((wall, wall_img, 'wall'), (floor, floor_img, 'floor')):
    # The lamp alone, with nothing hanging: the full pool of light on the bare wall.
    lamp.hide_render = False; face.hide_render = True; sleeve.hide_render = True
    bare = blur(bake(obj, img, 'LIGHT'))
    # The lamp with the sleeve in place, to learn where its shadow falls.
    sleeve.hide_render = False
    shaded = blur(bake(obj, img, 'LIGHT'))
    shadow = np.clip(shaded / np.maximum(bare, 1e-4), 0, 1)
    lamp.hide_render = True; face.hide_render = False
    b = blur(bake(obj, img, 'LIGHT'), 3)
    lamp.hide_render = False; face.hide_render = True
    ao = blur(bake(obj, img, 'AO'), 1)
    if name == 'wall':
        # Directly behind the sleeve the wall stays lit. The site hangs the sleeve a little off
        # the wall, so from the side you glimpse the wall behind it; that must not be a black square.
        xs = (np.arange(SIZE) + 0.5) / SIZE * 2 * W - W
        zs = (np.arange(SIZE) + 0.5) / SIZE * (CEIL - FLOOR) + FLOOR
        behind = np.clip((0.57 - np.abs(xs)) / 0.07, 0, 1)[None, :] * np.clip((0.57 - np.abs(zs)) / 0.07, 0, 1)[:, None]
        shadow = shadow * (1 - behind) + behind
        ao = ao * (1 - behind) + behind
    a = bare * shadow
    peaks[name] = (float(a.max()), float(b.max()))
    print('BAKED', name, 'lamp peak', a.max(), 'bounce peak', b.max(), 'ao range', ao.min(), ao.max())
    packed = np.ones((SIZE, SIZE, 4), dtype=np.float32)
    packed[:, :, 0] = np.sqrt(np.clip(a / a.max(), 0, 1))          # square-root keeps detail in the dark end of 8 bits
    packed[:, :, 1] = np.sqrt(np.clip(b / b.max(), 0, 1))
    packed[:, :, 2] = np.clip(ao, 0, 1)
    out = bpy.data.images.new('gallery-' + name, SIZE, SIZE, alpha=False, is_data=True)
    out.pixels.foreach_set(packed.ravel())
    out.filepath_raw = os.path.join(out_dir, 'gallery-' + name + '.png'); out.file_format = 'PNG'; out.save()
print('PEAKS', peaks)
