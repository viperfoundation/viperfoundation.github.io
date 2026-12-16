# Generic laptop + phone for the Viper Browser 3D showcase (no logos, no brand marks).
# Run: nice -n 19 /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P 3d/devices.py
# Writes 3d/devices.glb next to this file.
#
# Node contract for js/devices3d.js (names survive the glTF export):
#   Laptop > LidHinge (empty on the hinge line; rotate X negative to open, 0 = closed) > Lid, Bezel, Screen
#   Phone > PhoneBody, PhoneBezel, PhoneScreen, Island, Camera*, Buttons
#   Screen / PhoneScreen: flat rounded rectangles, after glTF's Y-up conversion they lie in their local XY plane,
#   face local +Z, top = +Y (what CSS3DObject expects), sizes 0.282 x 0.17625 m (16:10) and 0.0665 x 0.1439 m (390:844).
import bpy, bmesh, math, os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "devices.glb")

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)


def mat(name, rgb, metal=0.0, rough=0.5):
    m = bpy.data.materials.new(name)
    b = m.node_tree.nodes["Principled BSDF"] if m.node_tree else None
    if b is None:
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    return m


ALU = mat("Aluminium", (0.56, 0.58, 0.61), 1.0, 0.32)
KEY = mat("Keys", (0.025, 0.026, 0.028), 0.0, 0.65)
WELL = mat("KeyWell", (0.30, 0.31, 0.33), 1.0, 0.45)
PAD = mat("Trackpad", (0.48, 0.50, 0.53), 1.0, 0.22)
GLASS = mat("Bezel", (0.008, 0.008, 0.009), 0.0, 0.12)
SCREEN = mat("Screen", (0.0, 0.0, 0.0), 0.0, 0.2)
GRAPH = mat("Graphite", (0.16, 0.17, 0.18), 0.85, 0.38)
LENS = mat("Lens", (0.01, 0.01, 0.012), 0.2, 0.08)


def rrect(w, h, r, seg=8):
    """Corner points of a w x h rounded rectangle (counter-clockwise), centred at 0."""
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def obj(name, me, parent=None, loc=(0, 0, 0), m=None):
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.location = loc
    if parent:
        o.parent = parent
    if m:
        o.data.materials.append(m)
    return o


def empty(name, parent=None, loc=(0, 0, 0)):
    return obj(name, None, parent, loc)


def flat(name, w, h, r, m, parent=None, loc=(0, 0, 0), seg=8):
    """A rounded-rect face in local XZ, facing -Y, top +Z, UV 0..1 over the rectangle."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [bm.verts.new((x, 0, z)) for x, z in rrect(w, h, r, seg)]
    f = bm.faces.new(vs)
    if f.normal.y > 0:
        f.normal_flip()
    uv = bm.loops.layers.uv.new()
    for l in f.loops:
        l[uv].uv = ((l.vert.co.x + w / 2) / w, (l.vert.co.z + h / 2) / h)
    bm.to_mesh(me)
    bm.free()
    return obj(name, me, parent, loc, m)


def slab(name, w, h, t, r, m, parent=None, loc=(0, 0, 0), bevel=0.0006, seg=8):
    """Rounded-rect slab: outline w x h in XZ, thickness t along Y (from -t/2 to t/2), soft rims."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [bm.verts.new((x, -t / 2, z)) for x, z in rrect(w, h, r, seg)]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, t, 0), verts=[e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = obj(name, me, parent, loc, m)
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL")
        b.width, b.segments, b.limit_method, b.angle_limit = bevel, 3, "ANGLE", math.radians(50)
    for p in me.polygons:
        p.use_smooth = True
    return o


def lay_flat(o):
    """Turn an XZ-built part so it lies flat (its -Y face looks down, its top +Z points to -Y)."""
    o.rotation_euler = (math.radians(90), 0, 0)


# ---------- laptop: base 304 x 214 x 11.5 mm, lid 5 mm, hinge on the back edge ----------
W, D, T, LT = 0.304, 0.214, 0.0115, 0.0052
laptop = empty("Laptop")
base = slab("LaptopBase", W, D, T, 0.012, ALU, laptop, (0, 0, T / 2), bevel=0.0016)
lay_flat(base)
# keyboard well + keys + trackpad on the top face (z = T)
well = flat("KeyWell", 0.272, 0.108, 0.006, WELL, laptop, (0, 0.032, T + 0.00015))
well.rotation_euler = (math.radians(-90), 0, 0)  # face up
kme = bpy.data.meshes.new("Keys")
bm = bmesh.new()
# rows of key widths (in key pitches) and key height; every row spans 14.5 pitches
P = 0.0175
rows = [([14.5 / 14] * 14, 0.0055), ([1] * 13 + [1.5], 0.0128), ([1.5] + [1] * 13, 0.0128), ([1.75] + [1] * 11 + [1.75], 0.0128),
        ([2.25] + [1] * 10 + [2.25], 0.0128), ([1] * 3 + [1.25, 5.0, 1.25] + [1] * 3, 0.0128)]
y = 0.032 + 0.054 - 0.006
for ws, kh in rows:
    x = -sum(ws) * P / 2
    for kw in ws:
        r = bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=(kw * P - 0.0028, kh, 0.0009), verts=r["verts"])
        bmesh.ops.translate(bm, vec=(x + kw * P / 2, y - kh / 2, T + 0.0006), verts=r["verts"])
        x += kw * P
    y -= kh + 0.0028
bm.to_mesh(kme)
bm.free()
obj("Keys", kme, laptop, m=KEY)
pad = flat("Trackpad", 0.118, 0.074, 0.006, PAD, laptop, (0, -0.06, T + 0.0001))
pad.rotation_euler = (math.radians(-90), 0, 0)

hinge = empty("LidHinge", laptop, (0, D / 2, T + 0.0012))  # lifted so the closed screen clears the keys
# Lid closed: lies on the base, from the hinge (y = 0 local) to the front (y = -D); outer face up.
lid = slab("Lid", W, D - 0.002, LT, 0.012, ALU, hinge, (0, -(D - 0.002) / 2, LT / 2 + 0.0004), bevel=0.0012)
lay_flat(lid)
bez = flat("Bezel", W - 0.003, D - 0.005, 0.0105, GLASS, hinge, (0, -(D - 0.002) / 2, 0.00035))
bez.rotation_euler = (math.radians(90), 0, 0)  # faces down (toward the keyboard) when closed
SW, SH = 0.282, 0.282 * 10 / 16
scr = flat("Screen", SW, SH, 0.0035, SCREEN, hinge, (0, -(D - 0.002) / 2 + 0.0035, 0.0002), seg=4)
scr.rotation_euler = (math.radians(90), 0, 0)  # local -Y (its face) -> world -Z; local top +Z -> world -Y (front)

# ---------- phone: 71.6 x 147.6 x 7.8 mm, standing up, screen toward -Y ----------
PW, PH, PT = 0.0716, 0.1476, 0.0078
phone = empty("Phone", None, (0.25, -0.07, 0.085))
slab("PhoneBody", PW, PH, PT, 0.0115, GRAPH, phone, bevel=0.0012)
flat("PhoneBezel", PW - 0.0022, PH - 0.0022, 0.0105, GLASS, phone, (0, -PT / 2 - 0.0001, 0))
flat("PhoneScreen", 0.0665, 0.0665 * 844 / 390, 0.0092, SCREEN, phone, (0, -PT / 2 - 0.0002, 0))
flat("Island", 0.0122, 0.0036, 0.0018, GLASS, phone, (0, -PT / 2 - 0.0003, PH / 2 - 0.0082))
bump = slab("CameraBump", 0.03, 0.03, 0.0016, 0.0075, GRAPH, phone, (-PW / 2 + 0.0205, PT / 2 + 0.0008, PH / 2 - 0.0205), bevel=0.0005)
for i, (dx, dz) in enumerate(((-0.0065, 0.0065), (0.0065, -0.0065))):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.0052, depth=0.0016)
    c = bpy.context.active_object
    c.name = "CameraLens%d" % i
    c.rotation_euler = (math.radians(90), 0, 0)
    c.location = (-PW / 2 + 0.0205 + dx, PT / 2 + 0.0022, PH / 2 - 0.0205 + dz)
    c.parent = phone
    c.data.materials.append(LENS)
for i, (z, h) in enumerate(((0.028, 0.009), (0.012, 0.016), (-0.008, 0.016))):
    b = slab("Button%d" % i, 0.0016, h, 0.0024, 0.0008, GRAPH, phone, (-PW / 2 - 0.0004, 0, z), bevel=0)
b = slab("ButtonPower", 0.0016, 0.024, 0.0024, 0.0008, GRAPH, phone, (PW / 2 + 0.0004, 0, 0.016), bevel=0)
phone.rotation_euler = (0, 0, math.radians(-14))

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_apply=True, export_yup=True,
                          export_cameras=False, export_lights=False, export_texcoords=True, export_normals=True)
print("wrote", OUT, os.path.getsize(OUT), "bytes")
