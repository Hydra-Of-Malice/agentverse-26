"""
Renders the chrome icons for the "nine plates" cards. Run headless:

    blender -b -P landing/blender/build_icons.py -- landing/public/icons [name ...]

Each icon is modelled from primitives, lit like a product shot (studio HDRI plus three softboxes and a saffron kicker),
rendered with Cycles on a transparent film with a shadow catcher, and written as <name>.png. `npm run icons`
converts them to WebP.
"""

import math
import os
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Euler, Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else ".")
ONLY = set(argv[1:])
SIZE = 640
FONT_PATH = "/System/Library/Fonts/SFNS.ttf"  # has ₹ and Cyrillic а
HDRI = "/Applications/Blender.app/Contents/Resources/5.2/datafiles/studiolights/world/studio.exr"


def srgb(hexstr):
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i : i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


# ── materials ───────────────────────────────────────────────────────────────

MATS = {}


def mat(name):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    spec = {
        "chrome": ("#e4e7ec", 1.0, 0.12, 0.0),
        "titanium": ("#b7bcc4", 1.0, 0.3, 0.55),
        "gunmetal": ("#3a3d44", 1.0, 0.34, 0.3),
        "saffron": ("#ff7410", 0.3, 0.22, 0.0),
    }[name]
    b.inputs["Base Color"].default_value = (*srgb(spec[0]), 1)
    b.inputs["Metallic"].default_value = spec[1]
    b.inputs["Roughness"].default_value = spec[2]
    if "Anisotropic" in b.inputs:
        b.inputs["Anisotropic"].default_value = spec[3]
    if name == "saffron" and "Coat Weight" in b.inputs:
        b.inputs["Coat Weight"].default_value = 1.0
        b.inputs["Coat Roughness"].default_value = 0.08
    MATS[name] = m
    return m


def glass():
    if "glass" in MATS:
        return MATS["glass"]
    m = bpy.data.materials.new("glass")
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*srgb("#dfe8ff"), 1)
    b.inputs["Roughness"].default_value = 0.04
    b.inputs["IOR"].default_value = 1.45
    key = "Transmission Weight" if "Transmission Weight" in b.inputs else "Transmission"
    b.inputs[key].default_value = 1.0
    MATS["glass"] = m
    return m


# ── geometry helpers ────────────────────────────────────────────────────────


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


def activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def finish(obj, material, bevel=0.0, segments=5, angle=40):
    activate(obj)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = "ANGLE"
        mod.harden_normals = False
        bpy.ops.object.modifier_apply(modifier=mod.name)
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    except Exception:
        bpy.ops.object.shade_smooth()
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return obj


def box(size, loc=(0, 0, 0), rot=(0, 0, 0), material=None, bevel=0.06, segments=5):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = size
    return finish(o, material or mat("titanium"), bevel, segments)


def cyl(r, depth, loc=(0, 0, 0), rot=(0, 0, 0), material=None, bevel=0.02, verts=128):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    return finish(bpy.context.active_object, material or mat("titanium"), bevel, 4)


def cone(r1, r2, depth, loc=(0, 0, 0), rot=(0, 0, 0), material=None, verts=96):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    return finish(bpy.context.active_object, material or mat("chrome"), 0.0)


def torus(R, r, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), material=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=128, minor_segments=40, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    return finish(o, material or mat("chrome"), 0.0, angle=80)


def text(body, size, depth, loc=(0, 0, 0), rot=(0, 0, 0), material=None, bevel=0.012):
    font = bpy.data.fonts.load(FONT_PATH, check_existing=True)
    cu = bpy.data.curves.new("txt", "FONT")
    cu.body = body
    cu.font = font
    cu.size = size
    cu.extrude = depth
    cu.bevel_depth = bevel
    cu.bevel_resolution = 3
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    o = bpy.data.objects.new("txt", cu)
    bpy.context.collection.objects.link(o)
    activate(o)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.active_object
    # centre the glyph's bounds on its origin
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    o.location = loc
    o.rotation_euler = rot
    o.data.materials.clear()
    o.data.materials.append(material or mat("chrome"))
    return o


def tube(points, radius, material=None):
    cu = bpy.data.curves.new("tube", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 8
    cu.use_fill_caps = True
    sp = cu.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for p, xyz in zip(sp.points, points):
        p.co = (*xyz, 1)
    o = bpy.data.objects.new("tube", cu)
    bpy.context.collection.objects.link(o)
    activate(o)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.active_object
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(50))
    except Exception:
        bpy.ops.object.shade_smooth()
    o.data.materials.clear()
    o.data.materials.append(material or mat("chrome"))
    return o


# ── the icons ───────────────────────────────────────────────────────────────
# Each builder models the icon upright in the XZ plane, front facing -Y, and returns (objects, euler for the 3/4 pose).


def icon_mandate():
    """A sealed brief: a titanium card with engraved lines and a saffron seal."""
    objs = [box((1.5, 0.09, 1.95), material=mat("titanium"), bevel=0.04)]
    for i, w in enumerate((1.05, 0.9, 1.0, 0.6)):
        objs.append(box((w, 0.03, 0.09), loc=(-0.12 - (1.05 - w) / 2, -0.055, 0.62 - i * 0.26), material=mat("gunmetal"), bevel=0.02))
    objs.append(cyl(0.36, 0.12, loc=(0.42, -0.1, -0.6), rot=(math.pi / 2, 0, 0), material=mat("saffron"), bevel=0.03))
    objs.append(torus(0.25, 0.028, loc=(0.42, -0.165, -0.6), rot=(math.pi / 2, 0, 0), material=mat("saffron")))
    objs.append(tube([(0.3, -0.175, -0.6), (0.39, -0.175, -0.69), (0.55, -0.175, -0.5)], 0.035, material=mat("chrome")))
    return objs, (math.radians(14), 0, math.radians(-24))


def icon_provenance():
    """A magnifier: chrome ring, glass lens, gunmetal grip with a saffron cap."""
    objs = [
        torus(0.6, 0.11, rot=(math.pi / 2, 0, 0), material=mat("chrome")),
        cyl(0.56, 0.05, rot=(math.pi / 2, 0, 0), material=glass(), bevel=0.0),
    ]
    a = math.radians(-45)
    d = Vector((math.cos(a), 0, math.sin(a)))
    def along(t):
        return tuple(d * t)
    objs.append(cyl(0.085, 0.4, loc=along(0.86), rot=(0, math.pi / 2 - a, 0), material=mat("chrome"), bevel=0.01))
    objs.append(cyl(0.14, 0.62, loc=along(1.34), rot=(0, math.pi / 2 - a, 0), material=mat("gunmetal"), bevel=0.04))
    objs.append(cyl(0.145, 0.1, loc=along(1.69), rot=(0, math.pi / 2 - a, 0), material=mat("saffron"), bevel=0.035))
    return objs, (math.radians(10), 0, math.radians(-28))


def icon_vault():
    """A titanium vault cube with a chrome dial and a saffron handle."""
    objs = [box((1.4, 1.4, 1.4), material=mat("titanium"), bevel=0.2, segments=8)]
    objs.append(cyl(0.5, 0.08, loc=(0, -0.72, 0.05), rot=(math.pi / 2, 0, 0), material=mat("gunmetal"), bevel=0.02))
    objs.append(cyl(0.4, 0.1, loc=(0, -0.77, 0.05), rot=(math.pi / 2, 0, 0), material=mat("chrome"), bevel=0.03))
    for k in range(12):
        t = k / 12 * math.tau
        objs.append(box((0.035, 0.03, 0.09 if k % 3 else 0.14), loc=(0.31 * math.sin(t), -0.83, 0.05 + 0.31 * math.cos(t)), rot=(0, t, 0), material=mat("gunmetal"), bevel=0.008))
    objs.append(cyl(0.11, 0.16, loc=(0, -0.86, 0.05), rot=(math.pi / 2, 0, 0), material=mat("saffron"), bevel=0.03))
    objs.append(box((0.08, 0.12, 0.42), loc=(0, -0.95, 0.05), material=mat("saffron"), bevel=0.035))
    return objs, (math.radians(16), 0, math.radians(-32))


def icon_lookalike():
    """Two keycaps: a Latin a and a Cyrillic а. The impostor is saffron."""
    objs = []
    for x, letter, m, rz in ((-0.62, "a", mat("chrome"), 0.06), (0.62, "а", mat("saffron"), -0.1)):
        objs.append(box((1.0, 1.0, 0.42), loc=(x, 0, 0), rot=(0, 0, rz), material=mat("gunmetal"), bevel=0.16, segments=8))
        objs.append(text(letter, 0.78, 0.05, loc=(x, 0, 0.27), rot=(0, 0, rz), material=m, bevel=0.012))
    return objs, (math.radians(52), 0, math.radians(-18))


def icon_spend():
    """A standing coin with ₹ in saffron, in front of a flat stack."""
    objs = []
    for i in range(3):
        objs.append(cyl(0.62, 0.13, loc=(0.38, 0.55, -0.62 + i * 0.145), material=mat("gunmetal"), bevel=0.03))
    objs.append(cyl(0.78, 0.16, rot=(math.pi / 2, 0, 0), material=mat("titanium"), bevel=0.04))
    objs.append(torus(0.68, 0.03, loc=(0, -0.085, 0), rot=(math.pi / 2, 0, 0), material=mat("chrome")))
    objs.append(text("₹", 0.95, 0.05, loc=(0, -0.1, 0), rot=(math.pi / 2, 0, 0), material=mat("saffron"), bevel=0.012))
    return objs, (math.radians(12), 0, math.radians(-26))


def icon_consent():
    """A key whose bit is cut like a hash, with a saffron collar."""
    objs = [torus(0.36, 0.1, loc=(-0.95, 0, 0), rot=(math.pi / 2, 0, 0), material=mat("chrome"))]
    objs.append(cyl(0.13, 0.14, loc=(-0.5, 0, 0), rot=(0, math.pi / 2, 0), material=mat("saffron"), bevel=0.035))
    objs.append(cyl(0.08, 1.45, loc=(0.27, 0, 0), rot=(0, math.pi / 2, 0), material=mat("chrome"), bevel=0.02))
    for i, h in enumerate((0.34, 0.22, 0.4, 0.28, 0.18)):
        objs.append(box((0.11, 0.1, h), loc=(0.42 + i * 0.12, 0, -h / 2 - 0.02), material=mat("chrome"), bevel=0.018))
    return objs, (math.radians(8), math.radians(-28), math.radians(-30))


def icon_verifier():
    """A titanium seal tile carrying a saffron check."""
    objs = [cyl(0.85, 0.26, rot=(math.pi / 2, 0, 0), material=mat("titanium"), bevel=0.07, verts=10)]
    objs.append(cyl(0.68, 0.06, loc=(0, -0.14, 0), rot=(math.pi / 2, 0, 0), material=mat("gunmetal"), bevel=0.02))
    objs.append(tube([(-0.3, -0.21, 0.02), (-0.07, -0.21, -0.22), (0.33, -0.21, 0.24)], 0.085, material=mat("saffron")))
    return objs, (math.radians(14), 0, math.radians(-24))


def icon_recorder():
    """Three chain links; the middle one is saffron."""
    objs = []
    for i in range(3):
        objs.append(
            torus(
                0.42,
                0.085,
                loc=(-0.72 + i * 0.72, 0, 0),
                rot=(math.pi / 2 if i % 2 == 0 else 0, 0, 0),
                scale=(1.45, 1, 1) if i % 2 == 0 else (1.45, 1, 1),
                material=mat("saffron") if i == 1 else mat("chrome"),
            )
        )
    return objs, (math.radians(18), math.radians(-24), math.radians(-30))


def icon_supply():
    """A pushpin: tool schemas pinned on first sight."""
    objs = [
        cyl(0.46, 0.16, loc=(0, 0, 0.62), material=mat("saffron"), bevel=0.05),
        cone(0.17, 0.3, 0.5, loc=(0, 0, 0.3), material=mat("titanium")),
        cyl(0.36, 0.09, loc=(0, 0, 0.03), material=mat("saffron"), bevel=0.035),
        cyl(0.03, 0.62, loc=(0, 0, -0.32), material=mat("chrome"), bevel=0.0, verts=48),
        cone(0.03, 0.0, 0.14, loc=(0, 0, -0.7), rot=(0, 0, 0), material=mat("chrome"), verts=48),
    ]
    return objs, (math.radians(-30), math.radians(28), math.radians(-20))


ICONS = {
    "mandate": icon_mandate,
    "provenance": icon_provenance,
    "vault": icon_vault,
    "lookalike": icon_lookalike,
    "spend": icon_spend,
    "consent": icon_consent,
    "verifier": icon_verifier,
    "recorder": icon_recorder,
    "supply": icon_supply,
}


# ── stage ───────────────────────────────────────────────────────────────────


def area(name, loc, energy, color, size, size_y=None):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.color = color
    if size_y:
        data.shape = "RECTANGLE"
        data.size = size
        data.size_y = size_y
    else:
        data.size = size
    o = bpy.data.objects.new(name, data)
    o.location = loc
    bpy.context.collection.objects.link(o)
    o.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o


def stage(objs, pose, path):
    root = bpy.data.objects.new("root", None)
    bpy.context.collection.objects.link(root)
    for o in objs:
        o.parent = root
    root.rotation_euler = Euler(pose)
    bpy.context.view_layer.update()

    # fit: centre the posed icon and scale its largest extent to 2 units
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    ext = max(hi - lo)
    s = 2.0 / ext
    root.scale = (s, s, s)
    root.location = -(lo + hi) / 2 * s
    bpy.context.view_layer.update()
    floor = (lo.z - (lo + hi).z / 2) * s

    # shadow catcher just under the icon
    bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, floor - 0.002))
    plane = bpy.context.active_object
    plane.is_shadow_catcher = True

    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception:
        pass
    sc.cycles.samples = 160
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 10
    sc.cycles.transmission_bounces = 8
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    sc.render.filepath = path
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    # Khronos PBR Neutral keeps the saffron's hue (AgX pushes saturated orange toward salmon)
    transforms = [i.identifier for i in bpy.types.ColorManagedViewSettings.bl_rna.properties["view_transform"].enum_items]
    sc.view_settings.view_transform = "Khronos PBR Neutral" if "Khronos PBR Neutral" in transforms else "AgX"

    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    nt = world.node_tree
    env = nt.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(HDRI, check_existing=True)
    mapping = nt.nodes.new("ShaderNodeMapping")
    coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping.inputs["Rotation"].default_value = (0, 0, math.radians(120))
    nt.links.new(coord.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], env.inputs["Vector"])
    bg = nt.nodes["Background"]
    bg.inputs[1].default_value = 0.55
    nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    sc.world = world

    area("key", (-3.2, -3.4, 4.6), 900, (1, 0.97, 0.93), 3.5)
    area("rim", (3.4, 3.2, 3.0), 700, (0.86, 0.9, 1.0), 2.5)
    area("strip", (4.2, -2.4, 0.6), 320, (1, 1, 1), 0.6, 5.0)
    area("kick", (-3.6, 2.6, -0.4), 260, srgb("#ff8a1f"), 2.0)

    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 85
    cam = bpy.data.objects.new("cam", cam_data)
    cam.location = (0, -9.2, 3.0)
    bpy.context.collection.objects.link(cam)
    cam.rotation_euler = (Vector((0, 0, -0.05)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam

    # frame the icon in screen space: centre its projected bounds and fill ~72% of the frame
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    xs, ys = [], []
    for o in objs:
        ev = o.evaluated_get(deps)
        me = ev.to_mesh()
        for v in me.vertices:
            p = world_to_camera_view(sc, cam, ev.matrix_world @ v.co)
            xs.append(p.x)
            ys.append(p.y)
        ev.to_mesh_clear()
    w, h = max(xs) - min(xs), max(ys) - min(ys)
    k = 0.72 / max(w, h)
    cam_data.lens *= k
    cam_data.shift_x = ((max(xs) + min(xs)) / 2 - 0.5) * k
    cam_data.shift_y = ((max(ys) + min(ys)) / 2 - 0.5) * k

    bpy.ops.render.render(write_still=True)
    print(f"[kavach] wrote {path}")


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, build in ICONS.items():
        if ONLY and name not in ONLY:
            continue
        reset()
        objs, pose = build()
        stage(objs, pose, os.path.join(OUT, f"{name}.png"))


main()
