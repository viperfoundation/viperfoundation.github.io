# Ecosystem scene for the home page: the Viper eye at the centre and one stylised object per product.
# Run: nice -n 19 /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P 3d/ecosystem.py [-- poster]
# Writes 3d/ecosystem.glb; with "poster" it also renders img/ecosystem/poster-wide.webp and poster-tall.webp (Cycles).
#
# Node contract for the hero Lottie generator (vf-rebuild/tools/eco-lottie/export.js, which also holds the orbit maths): top-level empties named core, messenger, ai, vipergram, browser, sandbox,
# games, proxy; each model is centred on its empty, about 1 m across, front = glTF +Z. The ring and the light links
# are drawn by the page itself. Only the car comes from elsewhere: Ora Blu's Strada 87, decimated.
import bpy, bmesh, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "ecosystem.glb")
# Ora Blu's game car as the game draws it (OraBlu models/car.glb: livery, stripes, "87" boards, lamps are geometry).
CAR = os.environ.get("ECO_CAR", os.path.expanduser("~/Desktop/ora-blu-context/OraBlu/models/car.glb"))
POSTER = "poster" in sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else False

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)


def lin(h):
    """sRGB hex -> linear RGB (Blender colours are linear)."""
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def mat(name, hexc, metal=0.0, rough=0.5, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*lin(hexc), 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*lin(hexc), 1)
        b.inputs["Emission Strength"].default_value = emit
    return m


# Site palette (index.html :root, dark theme) + one TON blue for the TON emblem.
BODY = mat("Graphite", "#18211d", 0.6, 0.35)
SHELL = mat("Shell", "#2a3631", 0.3, 0.45)
INK = mat("Ink", "#050807", 0.0, 0.25)
GLOW = mat("Accent", "#3ed9a4", 0.0, 0.3, 1.0)
SOFT = mat("AccentSoft", "#1aaa7e", 0.2, 0.4, 0.6)
PAPER = mat("Paper", "#e8f1ec", 0.0, 0.4)
LIGHT = mat("Light", "#e8f1ec", 0.0, 0.4, 1.2)
TON = mat("Ton", "#0098ea", 0.2, 0.3, 1.2)
IRIS = mat("Iris", "#2bd46a", 0.0, 0.25, 0.9)


def rrect(w, h, r, seg=6):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def obj(name, me, parent=None, loc=(0, 0, 0), m=None, rot=None):
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.location = loc
    if rot:
        o.rotation_euler = [math.radians(a) for a in rot]
    if parent:
        o.parent = parent
    if m:
        o.data.materials.append(m)
    return o


def empty(name):
    return obj(name, None)


def slab(name, w, h, t, r, m, parent, loc=(0, 0, 0), rot=None, bevel=0.012, seg=6):
    """Rounded-rect slab: outline w x h in XZ, thickness t along Y, front face at -Y."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, -t / 2, z)) for x, z in rrect(w, h, r, seg)])
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, t, 0), verts=[e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = obj(name, me, parent, loc, m, rot)
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL")
        b.width, b.segments, b.limit_method, b.angle_limit = bevel, 2, "ANGLE", math.radians(50)
    for p in me.polygons:
        p.use_smooth = True
    return o


def prim(kind, name, m, parent, loc=(0, 0, 0), scale=(1, 1, 1), rot=None, **kw):
    getattr(bpy.ops.mesh, "primitive_%s_add" % kind)(**kw)
    o = bpy.context.active_object
    o.name = name
    o.location, o.scale = loc, scale
    if rot:
        o.rotation_euler = [math.radians(a) for a in rot]
    o.parent = parent
    o.data.materials.append(m)
    if kind in ("uv_sphere", "torus", "cylinder", "cone"):
        bpy.ops.object.shade_smooth()
    return o


def sphere(name, m, parent, r, loc=(0, 0, 0), scale=(1, 1, 1), seg=24, rings=12):
    o = prim("uv_sphere", name, m, parent, loc, scale, segments=seg, ring_count=rings, radius=r)
    return o


def cyl(name, m, parent, r, d, loc=(0, 0, 0), rot=None, v=24, scale=(1, 1, 1)):
    return prim("cylinder", name, m, parent, loc, scale, rot, vertices=v, radius=r, depth=d)


def torus(name, m, parent, R, r, loc=(0, 0, 0), rot=None, maj=32, mn=8):
    return prim("torus", name, m, parent, loc, (1, 1, 1), rot, major_radius=R, minor_radius=r, major_segments=maj, minor_segments=mn)


def bubble(name, w, h, m, parent, loc):
    slab(name, w, h, 0.05, h / 2, m, parent, loc, bevel=0.015)


# ---------- core: the viper eye (sclera, green iris, slit pupil) in a glowing rim ----------
core = empty("core")
sphere("Eyeball", INK, core, 0.55, seg=32, rings=16)
sphere("Iris", IRIS, core, 0.4, (0, -0.43, 0), (1, 0.33, 1), seg=32, rings=12)
sphere("Pupil", INK, core, 0.3, (0, -0.555, 0), (0.16, 0.1, 0.92), seg=16, rings=10)
torus("Rim", GLOW, core, 0.6, 0.018, rot=(90, 0, 0), maj=48)
# TON emblem: a downward triangle (the TON gem), its own node so the eye can turn without it.
tonnode = empty("ton")
ton = bpy.data.meshes.new("TonGem")
bm = bmesh.new()
tri = [(0, -0.03, -0.19), (0.22, -0.03, 0.19), (-0.22, -0.03, 0.19)]
f = bm.faces.new([bm.verts.new(p) for p in tri])
ext = bmesh.ops.extrude_face_region(bm, geom=[f])
bmesh.ops.translate(bm, vec=(0, 0.06, 0), verts=[e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(ton)
bm.free()
g = obj("TonGem", ton, tonnode, (0, 0, 0), TON)
b = g.modifiers.new("bevel", "BEVEL")
b.width, b.segments = 0.03, 2

# ---------- messenger: a phone with two chat bubbles ----------
p = empty("messenger")
slab("Body", 0.5, 0.98, 0.07, 0.08, BODY, p)
slab("Screen", 0.44, 0.9, 0.01, 0.06, INK, p, (0, -0.037, 0), bevel=0)
bubble("BubbleIn", 0.3, 0.12, PAPER, p, (-0.05, -0.07, 0.2))
bubble("BubbleOut", 0.32, 0.12, GLOW, p, (0.06, -0.07, 0.02))
bubble("BubbleIn2", 0.22, 0.12, PAPER, p, (-0.09, -0.07, -0.16))
slab("Island", 0.12, 0.03, 0.012, 0.015, INK, p, (0, -0.045, 0.41), bevel=0)

# ---------- ai: a chip with a spark on top ----------
p = empty("ai")
slab("Chip", 0.62, 0.62, 0.1, 0.06, BODY, p)
slab("Die", 0.4, 0.4, 0.02, 0.04, SHELL, p, (0, -0.055, 0))
for i in range(5):
    o = -0.24 + i * 0.12
    for x, z in ((o, 0.36), (o, -0.36), (0.36, o), (-0.36, o)):
        slab("Pin", 0.05 if abs(x) < 0.3 else 0.1, 0.1 if abs(x) < 0.3 else 0.05, 0.03, 0.01, SOFT, p, (x, 0, z), bevel=0)
star = bpy.data.meshes.new("Spark")
bm = bmesh.new()
pts = []
for i in range(8):
    a = math.radians(90 + i * 45)
    r = 0.2 if i % 2 == 0 else 0.055
    pts.append(bm.verts.new((r * math.cos(a), -0.08, r * math.sin(a))))
f = bm.faces.new(pts)
ext = bmesh.ops.extrude_face_region(bm, geom=[f])
bmesh.ops.translate(bm, vec=(0, 0.03, 0), verts=[e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(star)
bm.free()
obj("Spark", star, p, (0, -0.02, 0), GLOW)

# ---------- vipergram: a camera with a photo coming out ----------
p = empty("vipergram")
slab("Camera", 0.86, 0.56, 0.3, 0.1, BODY, p, bevel=0.03)
cyl("LensBarrel", SHELL, p, 0.2, 0.16, (0, -0.19, -0.02), rot=(90, 0, 0), v=32)
cyl("LensGlass", INK, p, 0.15, 0.02, (0, -0.27, -0.02), rot=(90, 0, 0), v=32)
torus("LensRing", GLOW, p, 0.17, 0.015, (0, -0.275, -0.02), rot=(90, 0, 0))
slab("Flash", 0.14, 0.07, 0.02, 0.02, LIGHT, p, (0.27, -0.16, 0.17), bevel=0)
slab("Shutter", 0.12, 0.06, 0.05, 0.02, SOFT, p, (-0.26, 0, 0.3), bevel=0)
slab("Photo", 0.36, 0.42, 0.012, 0.015, PAPER, p, (0.05, 0.1, 0.42), rot=(0, -8, 0), bevel=0)
slab("PhotoPic", 0.3, 0.28, 0.004, 0.01, SOFT, p, (0.053, 0.092, 0.46), rot=(0, -8, 0), bevel=0)

# ---------- browser: a window with tabs and a TON site ----------
p = empty("browser")
slab("Window", 1.0, 0.7, 0.05, 0.06, BODY, p)
slab("Page", 0.92, 0.5, 0.01, 0.03, SHELL, p, (0, -0.027, -0.06), bevel=0)
for i, m in enumerate((GLOW, PAPER, PAPER)):
    slab("Dot%d" % i, 0.035, 0.035, 0.01, 0.0175, m, p, (-0.43 + i * 0.05, -0.03, 0.29), bevel=0)
slab("Tab", 0.22, 0.07, 0.012, 0.02, SOFT, p, (-0.16, -0.03, 0.29), bevel=0)
slab("Tab2", 0.18, 0.07, 0.012, 0.02, SHELL, p, (0.06, -0.03, 0.29), bevel=0)
slab("Address", 0.6, 0.05, 0.012, 0.025, INK, p, (0.08, -0.033, 0.13), bevel=0)
sphere("Globe", GLOW, p, 0.13, (-0.24, -0.06, -0.08), (1, 0.4, 1), seg=16, rings=8)
for i, w in enumerate((0.42, 0.34, 0.38)):
    slab("Line%d" % i, w, 0.035, 0.01, 0.017, PAPER, p, (0.13 + (w - 0.42) / 2, -0.035, 0.0 - i * 0.08), bevel=0)

# ---------- sandbox: an open box holding a wallet card and a plugin cube ----------
p = empty("sandbox")
W, H, T = 0.74, 0.46, 0.05
slab("Floor", W, W, T, 0.03, SHELL, p, (0, 0, -H / 2), rot=(90, 0, 0))
for i, (x, y, rz) in enumerate(((0, -W / 2, 0), (0, W / 2, 0), (-W / 2, 0, 90), (W / 2, 0, 90))):
    slab("Wall%d" % i, W, H, T, 0.02, BODY, p, (x, y, 0), rot=(0, 0, rz))
slab("Wallet", 0.46, 0.3, 0.05, 0.04, GLOW, p, (-0.05, 0.02, 0.2), rot=(0, 12, 0))
slab("WalletStrap", 0.12, 0.08, 0.02, 0.02, INK, p, (0.1, -0.012, 0.22), rot=(0, 12, 0), bevel=0)
slab("Plugin", 0.2, 0.2, 0.2, 0.03, PAPER, p, (0.18, 0.08, 0.2), rot=(0, 20, 30))
slab("PluginNub", 0.08, 0.08, 0.06, 0.04, PAPER, p, (0.18, 0.08, 0.34), rot=(0, 20, 30), bevel=0)
torus("Rim", GLOW, p, 0.5, 0.012, (0, 0, H / 2 + 0.01), maj=4, mn=4, rot=(0, 0, 45))

# ---------- proxy: two relays with a light arc between them ----------
p = empty("proxy")
for i, x in enumerate((-0.3, 0.3)):
    cyl("Base%d" % i, BODY, p, 0.17, 0.08, (x, 0, -0.4))
    cyl("Mast%d" % i, SHELL, p, 0.05, 0.6, (x, 0, -0.08))
    for k, z in enumerate((-0.05, 0.1)):
        torus("Wave%d%d" % (i, k), SOFT, p, 0.12 + k * 0.05, 0.012, (x, 0, z + 0.15), rot=(0, 0, 0), maj=24, mn=6)
    sphere("Beacon%d" % i, GLOW, p, 0.07, (x, 0, 0.26), seg=16, rings=8)
arc = bpy.data.curves.new("Arc", "CURVE")
arc.dimensions, arc.bevel_depth, arc.bevel_resolution = "3D", 0.014, 2
sp = arc.splines.new("BEZIER")
sp.bezier_points.add(1)
a0, a1 = sp.bezier_points
a0.co, a0.handle_left, a0.handle_right = (-0.3, 0, 0.26), (-0.4, 0, 0.1), (-0.15, 0, 0.6)
a1.co, a1.handle_left, a1.handle_right = (0.3, 0, 0.26), (0.15, 0, 0.6), (0.4, 0, 0.1)
ao = obj("Arc", arc, p, m=GLOW)

# ---------- games: Ora Blu's Strada 87 in its own livery, on a glowing plate ----------
p = empty("games")
if os.path.exists(CAR):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=CAR)
    new = {o.name.split(".")[0]: o for o in bpy.data.objects if o not in before}
    bpy.context.view_layer.update()
    # the game mounts one wheel + caliper per hub and mirrors the right-hand side (OraBlu web/js/car.js); do the same
    protos = [new[n] for n in ("wheel_f", "wheel_r", "caliper")]
    for hub in [o for n, o in new.items() if n.startswith("hub_")]:
        for proto in (new["wheel_" + hub.name[4]], new["caliper"]):
            w = proto.copy()
            bpy.context.collection.objects.link(w)
            w.parent = None
            w.matrix_world = hub.matrix_world @ proto.matrix_world
            if hub.name[5] == "r":  # baked into the mesh: the glTF export drops a negative node scale
                w.data = proto.data.copy()
                w.data.transform(__import__("mathutils").Matrix.Scale(-1, 4, (1, 0, 0)))
                w.data.flip_normals()
    for o in protos:
        bpy.data.objects.remove(o, do_unlink=True)
    parts = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    for o in parts:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
        if not o.name.startswith("wheel"):  # the 16-spoke wheels stay whole; half the rest keeps wing and light guides
            o.modifiers.new("dec", "DECIMATE").ratio = 0.5
    for o in [o for o in bpy.data.objects if o not in before and o.type != "MESH"]:
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.context.view_layer.update()
    lo = [min((o.matrix_world @ v.co)[i] for o in parts for v in o.data.vertices) for i in range(3)]
    hi = [max((o.matrix_world @ v.co)[i] for o in parts for v in o.data.vertices) for i in range(3)]
    s = 1.1 / max(hi[0] - lo[0], hi[1] - lo[1])
    c = [(lo[i] + hi[i]) / 2 for i in range(3)]
    for o in parts:
        o.location -= __import__("mathutils").Vector((c[0], c[1], lo[2]))
    for o in parts:
        mw = o.matrix_world.copy()
        o.parent = p
        o.matrix_parent_inverse.identity()
        o.matrix_world = mw
    p.scale = (s, s, s)
    long_y = (hi[1] - lo[1]) > (hi[0] - lo[0])
    p.rotation_euler = (0, 0, math.radians(90 - 35 if long_y else -35))  # nose three-quarters to the viewer: light guides, grille, wing
    p.location.z = -0.18
    plate = empty("gamesPlate")
    cyl("Plate", SHELL, plate, 0.62, 0.04, (0, 0, -0.22), v=40)
    torus("PlateRing", GLOW, plate, 0.62, 0.012, (0, 0, -0.2), maj=48)
    # one node for the page: wrap car + plate under a clean "games" empty
    g = empty("gamesNode")
    p.parent = g
    plate.parent = g
    p.name, g.name = "car", "games"
else:
    print("WARN: car not found, games node is empty:", CAR)

NODES = ["messenger", "ai", "vipergram", "browser", "sandbox", "games", "proxy"]

bpy.context.view_layer.update()
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_apply=True, export_yup=True,
                          export_cameras=False, export_lights=False, export_texcoords=False, export_normals=True)
print("wrote", OUT, os.path.getsize(OUT), "bytes")

if POSTER:
    from mathutils import Vector
    R = 2.9
    for i, n in enumerate(NODES):
        a = math.radians(-90 + i * 360 / len(NODES))
        o = bpy.data.objects[n]
        o.location = (R * math.cos(a), R * math.sin(a), 0.25 * math.sin(i * 1.7))
    eye = bpy.data.objects["core"]
    eye.location.z = 0.2
    eye.scale = (1.3, 1.3, 1.3)
    bpy.data.objects["ton"].location = (0, -1.05, -0.45)
    torus("TonRingMesh", TON, None, R, 0.012, (0, 0, -0.35), maj=128, mn=6)
    torus("TonRingInner", SOFT, None, R * 0.55, 0.008, (0, 0, -0.35), maj=96, mn=6)
    for i, n in enumerate(NODES):
        o = bpy.data.objects[n]
        cu = bpy.data.curves.new("Link%d" % i, "CURVE")
        cu.dimensions, cu.bevel_depth = "3D", 0.008
        sp = cu.splines.new("POLY")
        sp.points.add(1)
        sp.points[0].co = (0, 0, 0.2, 1)
        sp.points[1].co = (*o.location, 1)
        obj("Link%d" % i, cu, m=GLOW)
    w = bpy.data.worlds.new("W")
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (*lin("#0b0f0d"), 1)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
    for loc, e in (((4, -5, 6), 900), ((-6, -2, 3), 300), ((0, 6, 4), 500)):
        L = bpy.data.lights.new("L", "AREA")
        L.energy, L.size = e, 4
        lo = obj("L", L, loc=loc)
        lo.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 64
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = "Standard"
    sc.render.image_settings.file_format = "WEBP"
    sc.render.image_settings.quality = 82
    sc.render.resolution_percentage = 100
    cam = bpy.data.cameras.new("Cam")
    cam.lens = 40
    cam.sensor_fit = "HORIZONTAL"  # the page fits the same lens to the width (vf-rebuild/tools/eco-lottie/export.js)
    co = obj("Cam", cam)
    sc.camera = co
    out = os.path.join(os.path.dirname(HERE), "img", "ecosystem")
    os.makedirs(out, exist_ok=True)
    for name, (rx, ry), loc in (("poster-wide", (1600, 900), (0, -9.3, 4.7)), ("poster-tall", (900, 1000), (0, -5.3, 6.3))):
        sc.render.resolution_x, sc.render.resolution_y = rx, ry
        co.location = loc
        co.rotation_euler = (Vector((0, 0, -0.35)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        eye.rotation_euler = (Vector(loc) - eye.location).to_track_quat("-Y", "Z").to_euler()
        for n in NODES:  # lean the products toward the camera, like the page does
            bpy.data.objects[n].rotation_euler.x = -0.5 * math.atan2(loc[2], -loc[1])
        sc.render.filepath = os.path.join(out, name + ".webp")
        bpy.ops.render.render(write_still=True)
        print("wrote", sc.render.filepath)
