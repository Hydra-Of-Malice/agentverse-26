"""
Builds the 3D assets for the Kavach landing page. Run headless:

    blender -b -P landing/blender/build_models.py -- landing/public/models [--preview preview.png] [--poster poster.png]

Writes
  scale.glb   one lamellar armour plate. The site instances ~600 of them on a golden-angle shell.
  emblem.glb  the Kavach shield mark (shield, saffron strap, buckle), extruded and bevelled.

Geometry is exported in Blender's own axes (export_yup=False) so the site sees exactly what is authored here:
the scale's hinge sits on the origin, it hangs along -Y and faces +Z.
"""

import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else ".")
FLAGS = argv[1:]


def flag(name):
    if name in FLAGS:
        i = FLAGS.index(name)
        return os.path.abspath(FLAGS[i + 1]) if i + 1 < len(FLAGS) else None
    return None


GOLDEN_ANGLE = math.pi * (3 - math.sqrt(5))


# ── helpers ─────────────────────────────────────────────────────────────────


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb(hexstr):
    """#rrggbb → linear RGB (Blender colour inputs are linear)."""
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i : i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def material(name, color, metallic, roughness, emission=None, strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        key = "Emission Color" if "Emission Color" in bsdf.inputs else "Emission"
        bsdf.inputs[key].default_value = (*emission, 1)
        bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def assign(obj, mat):
    """Single-material mesh. Booleans leave an empty slot behind, so reset slots and face indices."""
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.material_index = 0


def activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def apply_all(obj):
    activate(obj)
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def smooth(obj, angle_deg=38):
    activate(obj)
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle_deg))
    except Exception:
        bpy.ops.object.shade_smooth()


def export(obj, name):
    activate(obj)
    path = os.path.join(OUT, name)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=False,
        export_texcoords=False,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"[kavach] wrote {path} ({os.path.getsize(path) / 1024:.1f} KB)")


# ── the armour scale ────────────────────────────────────────────────────────


def build_scale():
    """A rounded spade-shaped plate: domed across, a central spine, curling inward toward the tip."""
    length, width = 1.35, 1.0
    rows, cols = 16, 10
    bm = bmesh.new()
    grid = []
    for r in range(rows + 1):
        t = r / rows
        hw = 0.5 * width * math.sqrt(max(0.0, 1.0 - t**2.6)) * (1.0 - 0.22 * t)
        s = hw / (0.5 * width)  # cross-section shrinks to a point at the tip
        row = []
        for c in range(cols + 1):
            u = -1.0 + 2.0 * c / cols
            dome = 0.11 * (1 - u * u)
            spine = 0.045 * math.exp(-((u / 0.15) ** 2)) * (1 - 0.6 * t)
            z = (dome + spine) * s - 0.10 * t * t
            row.append(bm.verts.new((u * hw, -t * length, z)))
        grid.append(row)
    for r in range(rows):
        for c in range(cols):
            bm.faces.new((grid[r][c], grid[r + 1][c], grid[r + 1][c + 1], grid[r][c + 1]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)

    mesh = bpy.data.meshes.new("scale")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("scale", mesh)
    bpy.context.collection.objects.link(obj)

    solid = obj.modifiers.new("solid", "SOLIDIFY")
    solid.thickness = 0.04
    solid.offset = -1.0
    bev = obj.modifiers.new("bevel", "BEVEL")
    bev.width = 0.012
    bev.segments = 2
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(40)
    apply_all(obj)

    # rivet near the hinge
    rivet_mesh = bpy.data.meshes.new("rivet")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=8, radius=0.05)
    bmesh.ops.scale(bm, vec=(1, 1, 0.55), verts=bm.verts)
    t = 0.14
    bmesh.ops.translate(bm, vec=(0, -t * length, 0.155 * (1 - 0.6 * t) - 0.10 * t * t + 0.008), verts=bm.verts)
    bm.to_mesh(rivet_mesh)
    bm.free()
    rivet = bpy.data.objects.new("rivet", rivet_mesh)
    bpy.context.collection.objects.link(rivet)

    activate(obj)
    rivet.select_set(True)
    bpy.ops.object.join()
    smooth(obj, 40)
    assign(obj, material("plate", srgb("#3a2a1c"), 1.0, 0.32))
    return obj


# ── the emblem ──────────────────────────────────────────────────────────────


def svg_pt(x, y, scale=14.0):
    """Shield artwork lives in a 32×32, y-down viewBox. Centre it and flip y."""
    return Vector(((x - 16) / scale, -(y - 16) / scale, 0))


def shield_curve(name, extrude, bevel):
    # path: M16 2.5 4.5 6.8v8.4c0 7 4.8 12.4 11.5 14.3 6.7-1.9 11.5-7.3 11.5-14.3V6.8L16 2.5Z
    pts = [
        # (point, left handle, right handle)  None = vector handle
        ((16, 2.5), None, None),
        ((4.5, 6.8), None, None),
        ((4.5, 15.2), None, (4.5, 22.2)),
        ((16, 29.5), (9.3, 27.6), (22.7, 27.6)),
        ((27.5, 15.2), (27.5, 22.2), None),
        ((27.5, 6.8), None, None),
    ]
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "2D"
    cu.fill_mode = "BOTH"
    cu.resolution_u = 24
    cu.extrude = extrude
    cu.bevel_depth = bevel
    cu.bevel_resolution = 4
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    sp.use_cyclic_u = True
    for bp, (p, lh, rh) in zip(sp.bezier_points, pts):
        bp.co = svg_pt(*p)
        if lh:
            bp.handle_left_type = "FREE"
            bp.handle_left = svg_pt(*lh)
        else:
            bp.handle_left_type = "VECTOR"
        if rh:
            bp.handle_right_type = "FREE"
            bp.handle_right = svg_pt(*rh)
        else:
            bp.handle_right_type = "VECTOR"
    obj = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(obj)
    activate(obj)
    bpy.ops.object.convert(target="MESH")
    return bpy.context.view_layer.objects.active


def box(name, size, loc=(0, 0, 0), rot_z=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    obj.rotation_euler = (0, 0, rot_z)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return obj


def boolean(target, cutter, op):
    mod = target.modifiers.new(op.lower(), "BOOLEAN")
    mod.operation = op
    mod.object = cutter
    mod.solver = "EXACT"
    apply_all(target)
    bpy.data.objects.remove(cutter, do_unlink=True)


def build_emblem():
    extrude, bevel = 0.10, 0.035
    front = extrude + bevel

    shield = shield_curve("shield", extrude, bevel)
    assign(shield, material("shield", srgb("#26307e"), 0.75, 0.3))

    # saffron strap: SVG line (2,12)→(30,24), stroke 4.2, clipped to the shield outline and raised off its face
    a, b = svg_pt(2, 12), svg_pt(30, 24)
    mid = (a + b) / 2
    ang = math.atan2(b.y - a.y, b.x - a.x)
    strap_h = front + 0.045
    strap = box("strap", (2.6, 4.2 / 14, strap_h + 0.02), (mid.x, mid.y, strap_h / 2 - 0.01), ang)
    clip = shield_curve("clip", 0.5, 0.0)
    boolean(strap, clip, "INTERSECT")
    bev = strap.modifiers.new("bevel", "BEVEL")
    bev.width = 0.008
    bev.segments = 2
    bev.limit_method = "ANGLE"
    apply_all(strap)
    assign(strap, material("strap", srgb("#ff9933"), 0.35, 0.32, srgb("#ff9933"), 0.35))

    # buckle: rounded frame, SVG rect 6×4.6 at (16,17.3) rotated 23°
    c = svg_pt(16, 17.3)
    rot = -math.radians(23)
    buckle = box("buckle", (6 / 14, 4.6 / 14, 0.07), (c.x, c.y, strap_h + 0.03), rot)
    hole = box("hole", (3.6 / 14, 2.2 / 14, 0.3), (c.x, c.y, strap_h + 0.03), rot)
    boolean(buckle, hole, "DIFFERENCE")
    bev = buckle.modifiers.new("bevel", "BEVEL")
    bev.width = 0.022
    bev.segments = 4
    bev.limit_method = "ANGLE"
    apply_all(buckle)
    assign(buckle, material("buckle", srgb("#eef0f6"), 0.9, 0.22))

    for o in (shield, strap, buckle):
        smooth(o, 35)
    activate(shield)
    strap.select_set(True)
    buckle.select_set(True)
    bpy.ops.object.join()
    shield.name = "emblem"
    return shield


# ── renders: a preview for checking the models, and the no-WebGL poster ─────


def phyllotaxis_shell(scale_obj, count=620, radius=1.6, open_angle=0.35):
    """Same placement the site uses: golden-angle points, each plate hanging toward the south pole."""
    size = math.sqrt(1.8 * 4 * math.pi * radius * radius / count / 1.05)
    objs = []
    for i in range(count):
        zc = 1 - 2 * (i + 0.5) / count
        r = math.sqrt(max(0.0, 1 - zc * zc))
        th = i * GOLDEN_ANGLE
        n = Vector((r * math.cos(th), r * math.sin(th), zc))
        down = Vector((0, 0, -1)) + n * n.z
        down = down.normalized() if down.length > 1e-4 else Vector((1, 0, 0))
        y_axis = -down
        x_axis = y_axis.cross(n).normalized()
        basis = Matrix((x_axis, y_axis, n)).transposed().to_4x4()
        lift = Matrix.Rotation(-open_angle * (0.6 + 0.4 * (1 - abs(zc))), 4, "X")
        m = Matrix.Translation(n * radius) @ basis @ lift @ Matrix.Scale(size, 4)
        o = scale_obj.copy()
        o.matrix_world = m
        bpy.context.collection.objects.link(o)
        objs.append(o)
    return objs


def setup_render(path, w, h, samples=64):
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
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.filepath = path
    sc.render.image_settings.file_format = "PNG"
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Punchy" if "AgX - Punchy" in [i.name for i in bpy.types.ColorManagedViewSettings.bl_rna.properties["look"].enum_items] else "None"
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (*srgb("#07070b"), 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    sc.world = world


def area_light(name, loc, target, energy, color, size):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.color = color
    data.size = size
    obj = bpy.data.objects.new(name, data)
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    d = Vector(target) - Vector(loc)
    obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return obj


def camera(loc, target, lens=50):
    data = bpy.data.cameras.new("cam")
    data.lens = lens
    obj = bpy.data.objects.new("cam", data)
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = obj
    return obj


def core(radius):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=radius)
    obj = bpy.context.active_object
    mat = bpy.data.materials.new("core")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*srgb("#ffb15c"), 1)
    em.inputs["Strength"].default_value = 6.0
    nt.links.new(em.outputs[0], out.inputs[0])
    obj.data.materials.append(mat)
    return obj


def render_scene(scale_obj, emblem_obj, path, w, h, poster=False):
    setup_render(path, w, h, samples=128 if poster else 48)
    shell = phyllotaxis_shell(scale_obj, open_angle=0.42)
    core(1.35)
    gold = material("gold", srgb("#6b4a26"), 1.0, 0.28)
    for o in shell:
        o.data.materials.clear()
        o.data.materials.append(gold)
        break  # meshes are linked copies: one assignment covers all
    if poster:
        emblem_obj.hide_render = True
        camera((0, -10.5, 0.9), (0, 0, 0), lens=58)
    else:
        emblem_obj.location = (-3.0, 0.2, 0)
        emblem_obj.rotation_euler = (math.radians(90), 0, math.radians(20))
        camera((0, -10, 1.2), (-0.7, 0, 0), lens=50)
    area_light("key", (-4, -5, 5), (0, 0, 0), 1600, srgb("#ffd2a1"), 4)
    area_light("rim", (5, 4, 2), (0, 0, 0), 1400, srgb("#6f7cff"), 5)
    area_light("fill", (0, -6, -3), (0, 0, 0), 250, srgb("#ffffff"), 6)
    for o in (scale_obj,):
        o.hide_render = True
    bpy.ops.render.render(write_still=True)
    print(f"[kavach] rendered {path}")


def main():
    os.makedirs(OUT, exist_ok=True)
    reset()
    scale_obj = build_scale()
    export(scale_obj, "scale.glb")
    emblem_obj = build_emblem()
    activate(emblem_obj)
    export(emblem_obj, "emblem.glb")

    preview, poster = flag("--preview"), flag("--poster")
    if preview:
        render_scene(scale_obj, emblem_obj, preview, 1280, 720)
    if poster:
        reset()
        scale_obj = build_scale()
        emblem_obj = build_emblem()
        render_scene(scale_obj, emblem_obj, poster, 1600, 1000, poster=True)


main()
