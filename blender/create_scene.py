import bpy
import math
import os
import random
from mathutils import Vector

# SWORD OF ASCENSION
# Procedural, fully editable Blender animation. No external assets required.
# Blender 3.6+ compatible; Eevee scene, 24 fps, 15 seconds.

random.seed(19)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
    pass

def mat_principled(name, color, metallic=0.0, roughness=0.35, emission=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1.0)
    m.use_nodes = True
    bs = m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*color, 1.0)
    bs.inputs["Metallic"].default_value = metallic
    bs.inputs["Roughness"].default_value = roughness
    if emission:
        socket = bs.inputs.get("Emission Color") or bs.inputs.get("Emission")
        if socket:
            socket.default_value = (*emission, 1.0)
        strength_socket = bs.inputs.get("Emission Strength")
        if strength_socket:
            strength_socket.default_value = strength
    return m

def mat_emission(name, color, strength=3.0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1.0)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1.0)
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return m

def set_emission_strength(material, values):
    if not material or not material.use_nodes:
        return
    node = next((n for n in material.node_tree.nodes if n.type == "EMISSION"), None)
    if node:
        socket = node.inputs.get("Strength")
        if socket:
            for frame, value in values:
                socket.default_value = value
                socket.keyframe_insert(data_path="default_value", frame=frame)

def link_obj(obj, parent=None, loc=(0,0,0), rot=(0,0,0), scale=(1,1,1)):
    if parent:
        obj.parent = parent
    obj.location = loc
    obj.rotation_euler = rot
    obj.scale = scale
    return obj

def empty(name, parent=None, loc=(0,0,0), rot=(0,0,0)):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.empty_display_type = "SPHERE"
    o.empty_display_size = 0.08
    return link_obj(o, parent, loc, rot)

def add_cube(name, loc, dims, material, parent=None, bevel=0.06, rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0,0,0))
    o = bpy.context.object
    o.name = name
    link_obj(o, parent, loc, rot, dims)
    if material:
        o.data.materials.append(material)
    if bevel:
        mod = o.modifiers.new("Machined edge bevels", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.limit_method = "ANGLE"
        o.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    return o

def add_uv(name, loc, scale, material, parent=None, segments=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=16, radius=1, location=(0,0,0))
    o = bpy.context.object
    o.name = name
    link_obj(o, parent, loc, (0,0,0), scale)
    if material:
        o.data.materials.append(material)
    for p in o.data.polygons:
        p.use_smooth = True
    return o

def add_cylinder(name, loc, radius, depth, material, parent=None, vertices=48, rot=(0,0,0), bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=1, depth=1, location=(0,0,0))
    o = bpy.context.object
    o.name = name
    link_obj(o, parent, loc, rot, (radius, radius, depth))
    if material:
        o.data.materials.append(material)
    if bevel:
        mod = o.modifiers.new("Edge glints", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        o.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return o

def add_torus(name, loc, major, minor, material, rot=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=80, minor_segments=12, location=loc,
                                     major_radius=major, minor_radius=minor)
    o = bpy.context.object
    o.name = name
    o.rotation_euler = rot
    if material:
        o.data.materials.append(material)
    for p in o.data.polygons:
        p.use_smooth = True
    return o

def add_cone(name, loc, radius, depth, material, rot=(0,0,0), parent=None):
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=radius, radius2=0, depth=depth, location=(0,0,0))
    o = bpy.context.object
    o.name = name
    link_obj(o, parent, loc, rot)
    if material:
        o.data.materials.append(material)
    return o

def animate(obj, frame, loc=None, rot=None, scale=None):
    if loc is not None:
        obj.location = loc
        obj.keyframe_insert(data_path="location", frame=frame)
    if rot is not None:
        obj.rotation_euler = rot
        obj.keyframe_insert(data_path="rotation_euler", frame=frame)
    if scale is not None:
        obj.scale = scale
        obj.keyframe_insert(data_path="scale", frame=frame)

def set_interpolation(obj, mode="BEZIER"):
    ad = obj.animation_data
    if ad and ad.action:
        for fc in ad.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = mode

# Palette
obsidian = mat_principled("Obsidian ceramic armour", (0.022,0.035,0.065), 0.78, 0.24)
steel = mat_principled("Brushed titanium", (0.30,0.39,0.48), 0.82, 0.22)
darksteel = mat_principled("Blackened steel", (0.055,0.075,0.11), 0.85, 0.28)
cyan = mat_emission("Ion cyan", (0.06,0.88,1.0), 4.5)
cyan_soft = mat_emission("Cyan edge light", (0.02,0.34,0.55), 1.8)
amber = mat_emission("Solar amber", (1.0,0.27,0.045), 4.0)
gold = mat_principled("Champions gold alloy", (0.48,0.21,0.055), 0.78, 0.23)
magenta = mat_emission("Rift magenta", (1.0,0.05,0.48), 4.0)
whitehot = mat_emission("White hot sparks", (0.85,0.98,1.0), 7.0)
floor_mat = mat_principled("Arena basalt", (0.012,0.019,0.035), 0.35, 0.42)
floor_edge = mat_principled("Arena edge metal", (0.08,0.12,0.18), 0.8, 0.24)
beam_cols = [
    mat_emission("Beam red", (1.0,0.04,0.12), 5.5),
    mat_emission("Beam orange", (1.0,0.34,0.035), 5.5),
    mat_emission("Beam gold", (1.0,0.88,0.08), 5.5),
    mat_emission("Beam green", (0.12,1.0,0.28), 5.5),
    mat_emission("Beam cyan", (0.04,0.85,1.0), 5.5),
    mat_emission("Beam blue", (0.10,0.24,1.0), 5.5),
    mat_emission("Beam violet", (0.72,0.10,1.0), 5.5),
]

# Arena
add_cylinder("Arena foundation", (0,0,-0.30), 7.6, 0.55, floor_edge, bevel=0.08)
add_cylinder("Arena combat deck", (0,0,-0.015), 7.15, 0.18, floor_mat, bevel=0.06)
for radius, minor, material in [(6.9,0.055,steel),(5.8,0.035,cyan_soft),(4.1,0.028,steel),(2.15,0.025,cyan_soft)]:
    add_torus("Concentric arena inlay", (0,0,0.085), radius, minor, material)
for i in range(16):
    a = (math.pi*2*i)/16
    r = 5.35
    x,y = math.cos(a)*r, math.sin(a)*r
    add_cube("Radial floor marker", (x,y,0.09), (0.08,0.52,0.025), cyan_soft,
             rot=(0,0,a), bevel=0.018)
# Raised outer pylons
for i in range(8):
    a = (math.pi*2*i)/8
    x,y = math.cos(a)*6.5, math.sin(a)*6.5
    add_cylinder("Arena perimeter pylon", (x,y,1.3), 0.18, 2.5, darksteel, bevel=0.035)
    add_cylinder("Pylon light collar", (x,y,2.3), 0.205, 0.08, cyan, bevel=0.015)
    add_uv("Pylon cap", (x,y,2.62), (0.23,0.23,0.18), steel)
# Portal rings behind action
add_torus("Monumental vertical halo", (0,2.0,3.2), 3.4, 0.075, steel, rot=(math.pi/2,0,0))
add_torus("Inner cyan halo", (0,1.92,3.2), 2.95, 0.035, cyan, rot=(math.pi/2,0,0))
add_torus("Outer amber halo", (0,2.08,3.2), 3.75, 0.025, amber, rot=(math.pi/2,0,0))
# Decorative rear monoliths
for x in (-5.3,-3.7,3.7,5.3):
    add_cube("Rear monolith", (x,3.0,1.9), (0.38,0.42,3.8), darksteel, bevel=0.09)
    add_cube("Monolith light slit", (x,2.77,2.0), (0.055,0.035,2.2), cyan_soft, bevel=0.018)
# Ground plane
add_cube("Infinite dark stage floor", (0,0,-0.68), (200,200,0.25), floor_mat, bevel=0)

# Characters - articulated stylised hard-surface mannequins.
def make_fighter(name, armor, trim, glow, x, facing):
    root = empty(name + " root")
    root.location = (x,0,0)
    root.rotation_euler.z = facing
    body = empty(name + " torso pivot", root, (0,0,0))
    add_cube(name+" chest cuirass", (0,0,1.72), (0.88,0.55,0.91), armor, body, 0.13)
    add_cube(name+" chest centre plate", (0,-0.29,1.79), (0.47,0.075,0.58), trim, body, 0.055)
    add_cube(name+" abdomen plate", (0,-0.29,1.28), (0.52,0.08,0.25), darksteel, body, 0.045)
    add_uv(name+" core reactor", (0,-0.35,1.72), (0.13,0.045,0.19), glow, body)
    add_cube(name+" back spine", (0,0.31,1.69), (0.26,0.12,0.72), darksteel, body, 0.05)
    pelvis = add_cube(name+" hip armour", (0,0,1.06), (0.72,0.50,0.40), armor, body, 0.09)
    add_cube(name+" front waist plate", (0,-0.275,1.04), (0.46,0.06,0.28), trim, body, 0.04)
    neck = add_cylinder(name+" neck", (0,0,2.24), 0.16, 0.22, darksteel, body)
    head = empty(name+" helmet pivot", body, (0,0,2.43))
    add_uv(name+" helmet shell", (0,0,0), (0.34,0.32,0.40), armor, head)
    add_cube(name+" face visor", (0,-0.285,-0.035), (0.42,0.055,0.13), glow, head, 0.045)
    add_cube(name+" helmet crest", (0,0,0.34), (0.15,0.16,0.22), trim, head, 0.035)
    add_cube(name+" left temple", (-0.30,-0.03,-0.03), (0.10,0.25,0.27), trim, head, 0.035)
    add_cube(name+" right temple", (0.30,-0.03,-0.03), (0.10,0.25,0.27), trim, head, 0.035)
    shoulders=[]; elbows=[]; hips=[]; knees=[]
    for side in (-1,1):
        sh = empty(name+(" left shoulder" if side<0 else " right shoulder"), body, (side*0.55,0,2.02))
        shoulders.append(sh)
        add_uv(name+" shoulder joint", (0,0,0), (0.22,0.22,0.22), steel, sh)
        add_cube(name+" shoulder pauldron", (side*0.03,-0.015,0.03), (0.43,0.50,0.28), trim, sh, 0.10, rot=(0,0,side*-0.12))
        add_cube(name+" upper arm", (0,0,-0.29), (0.29,0.36,0.52), armor, sh, 0.09)
        el = empty(name+(" left elbow" if side<0 else " right elbow"), sh, (0,0,-0.54))
        elbows.append(el)
        add_uv(name+" elbow bearing", (0,0,0), (0.16,0.17,0.16), steel, el)
        add_cube(name+" forearm vambrace", (0,-0.015,-0.25), (0.24,0.34,0.49), trim, el, 0.085)
        hand = empty(name+(" left hand" if side<0 else " right hand"), el, (0,0,-0.50))
        add_uv(name+" gauntlet", (0,-0.015,0), (0.16,0.15,0.19), armor, hand)
        # Wrist rings and forearm light
        add_cube(name+" vambrace light", (0,-0.195,-0.23), (0.09,0.025,0.22), glow, el, 0.02)
        hip = empty(name+(" left hip" if side<0 else " right hip"), root, (side*0.22,0,1.02))
        hips.append(hip)
        add_cube(name+" thigh", (0,0,-0.27), (0.34,0.42,0.57), armor, hip, 0.075)
        add_cube(name+" thigh trim", (0,-0.215,-0.20), (0.22,0.025,0.28), trim, hip, 0.025)
        kn = empty(name+(" left knee" if side<0 else " right knee"), hip, (0,0,-0.55))
        knees.append(kn)
        add_uv(name+" knee joint", (0,-0.01,0), (0.20,0.22,0.18), steel, kn)
        add_cube(name+" shin guard", (0,-0.03,-0.25), (0.28,0.42,0.50), trim, kn, 0.07)
        add_cube(name+" shin light", (0,-0.245,-0.25), (0.08,0.025,0.23), glow, kn, 0.015)
        add_cube(name+" boot", (0,-0.18,-0.52), (0.32,0.58,0.19), darksteel, kn, 0.07)
    return {"root":root,"body":body,"head":head,"shoulders":shoulders,"elbows":elbows,"hips":hips,"knees":knees}

vanguard = make_fighter("VANGUARD - the returning blade", obsidian, steel, cyan, -3.25, math.pi/2)
sentinel = make_fighter("SENTINEL - the fallen rival", gold, darksteel, amber, 3.25, -math.pi/2)

# Articulated sword prop. Root is deliberately independent so the weapon can
# remain embedded in the defeated rival after the victor releases it.
def make_sword(name, accent):
    r = empty(name+" transform root")
    add_uv(name+" pommel", (0,0,-0.12), (0.09,0.09,0.09), gold, r)
    add_cube(name+" grip", (0,0,0.08), (0.11,0.11,0.42), darksteel, r, 0.035)
    add_cube(name+" grip wrap", (0,-0.06,0.09), (0.035,0.025,0.34), steel, r, 0.012)
    add_cube(name+" crossguard", (0,0,0.34), (0.56,0.11,0.12), gold, r, 0.035)
    add_cube(name+" guard jewel", (0,-0.07,0.34), (0.12,0.035,0.12), accent, r, 0.018)
    add_cube(name+" forged blade", (0,0,0.91), (0.17,0.075,1.06), steel, r, 0.035)
    add_cube(name+" blade fuller", (0,-0.043,0.91), (0.045,0.018,0.90), darksteel, r, 0.01)
    add_cone(name+" blade point", (0,0,1.49), 0.105, 0.22, steel, parent=r)
    core = add_cube(name+" transformed energy blade", (0,-0.055,0.94), (0.095,0.035,1.12), accent, r, 0.018)
    core.scale = (0.001,0.001,0.001)
    fins=[]
    for s in (-1,1):
        f=add_cube(name+" morphing side blade", (s*0.12,0,0.91), (0.065,0.055,0.72), accent, r, 0.025, rot=(0,s*0.12,0))
        f.scale=(0.001,0.001,0.001)
        fins.append(f)
    return {"root":r,"core":core,"fins":fins}

sword_a = make_sword("ASCENSION - morphing blade", cyan)
sword_b = make_sword("RIVAL - standard blade", amber)
sword_b["root"].location=(2.2,-0.22,1.65)
sword_b["root"].rotation_euler=(0,-math.pi/2,0)
sword_a["root"].location=(-2.2,-0.22,1.65)
sword_a["root"].rotation_euler=(0,math.pi/2,0)

# Fighter blocking and choreography.
A=vanguard["root"]; B=sentinel["root"]
animate(A,1,(-3.25,0,0),(0,0,math.pi/2))
animate(A,28,(-1.55,0,0),(0,0,math.pi/2))
animate(A,58,(-1.15,0,0),(0,0,math.pi/2))
animate(A,86,(-1.95,0,0),(0,0,math.pi/2))
animate(A,104,(-2.05,0,0.10),(0,0.08,math.pi/2))
animate(A,116,(-2.08,0,0.10),(0,0.10,math.pi/2))
animate(A,126,(-1.82,0,0.72),(math.pi,0,math.pi/2))
animate(A,140,(-1.48,0,0.78),(2*math.pi,0,math.pi/2))
animate(A,150,(-1.35,0,0.0),(2*math.pi,0,math.pi/2))
animate(A,184,(-1.35,0,0.0),(2*math.pi,0,math.pi/2))
animate(A,214,(-1.35,0,0.0),(2*math.pi,0,math.pi/2))
animate(A,284,(-1.45,0,0.0),(2*math.pi,0,math.pi/2))
animate(A,360,(-1.45,0,5.75),(2*math.pi,0,math.pi/2))

animate(B,1,(3.25,0,0),(0,0,-math.pi/2))
animate(B,28,(1.55,0,0),(0,0,-math.pi/2))
animate(B,58,(1.15,0,0),(0,0,-math.pi/2))
animate(B,86,(1.0,0,0),(0,0,-math.pi/2))
animate(B,205,(1.0,0,0),(0,0,-math.pi/2))
animate(B,220,(1.12,0,0.0),(0,0.02,-math.pi/2))
animate(B,242,(1.30,0,0.62),(0,-math.pi/2,-math.pi/2))
animate(B,360,(1.30,0,0.62),(0,-math.pi/2,-math.pi/2))

# Pose details: weapon guards, parries, fall, backflip tuck and victory cheer.
for f, rz in [(1,0.0),(28,-0.55),(36,0.9),(44,-0.7),(58,0.8),(72,-0.6),(86,0.4),(104,0.9),(116,0.8),(126,0.2),(140,-0.7),(150,0.0),(214,-0.2),(250,0.0),(284,-0.2),(360,-0.2)]:
    animate(vanguard["shoulders"][1],f,rot=(rz,0,0))
for f, rz in [(1,0.1),(28,-0.85),(36,0.7),(44,-0.5),(58,0.6),(72,-0.4),(86,0.8),(104,1.2),(116,1.2),(126,0.7),(140,-0.4),(150,0.0),(214,-0.25),(250,-0.8),(284,-1.5),(360,-1.5)]:
    animate(vanguard["elbows"][1],f,rot=(rz,0,0))
# Left arm counterbalances the spin and later rises in triumph.
for f, rz in [(1,0.0),(28,0.45),(36,-0.6),(58,0.65),(86,-0.7),(104,-0.8),(116,-0.8),(126,-0.9),(140,0.65),(150,0.0),(214,0.0),(250,0.2),(284,1.2),(360,1.2)]:
    animate(vanguard["shoulders"][0],f,rot=(rz,0,0))
for f, rz in [(1,0.1),(28,0.6),(36,-0.8),(58,0.4),(86,0.7),(104,0.4),(116,0.4),(126,0.2),(140,-0.7),(150,0.0),(214,0.0),(250,0.0),(284,-1.0),(360,-1.0)]:
    animate(vanguard["elbows"][0],f,rot=(rz,0,0))
# Tuck knees during the backflip, then straighten for the landing.
for f, val in [(1,0),(104,0.4),(116,0.85),(126,1.15),(140,0.65),(150,0),(360,0)]:
    animate(vanguard["hips"][0],f,rot=(val,0,0))
    animate(vanguard["hips"][1],f,rot=(val,0,0))
for f, val in [(1,0),(104,-0.2),(116,-1.0),(126,-1.4),(140,-0.7),(150,0),(360,0)]:
    animate(vanguard["knees"][0],f,rot=(val,0,0))
    animate(vanguard["knees"][1],f,rot=(val,0,0))

for f, rz in [(1,0),(28,-0.2),(36,0.8),(44,-0.5),(58,0.75),(72,-0.7),(86,0.0),(205,0.0),(220,-0.4),(242,0.6),(360,0.6)]:
    animate(sentinel["shoulders"][1],f,rot=(rz,0,0))
for f, rz in [(1,0),(28,-0.5),(36,0.5),(44,-0.45),(58,0.45),(72,-0.6),(86,0),(205,0),(220,0.7),(242,0.4),(360,0.4)]:
    animate(sentinel["elbows"][1],f,rot=(rz,0,0))
for f, rz in [(1,0),(28,0.35),(36,-0.55),(44,0.45),(58,-0.5),(72,0.55),(86,0),(205,0),(220,0.8),(242,-0.2),(360,-0.2)]:
    animate(sentinel["shoulders"][0],f,rot=(rz,0,0))
for f, rz in [(1,0),(28,0.45),(36,-0.5),(44,0.4),(58,-0.35),(72,0.55),(86,0),(205,0),(220,-0.6),(242,0.5),(360,0.5)]:
    animate(sentinel["elbows"][0],f,rot=(rz,0,0))

# Sword A: rapid exchanges, loss of footing, recovery, ground strike,
# metamorphosis, decisive lunge, then release.
SA=sword_a["root"]
animate(SA,1,(-2.2,-0.28,1.55),(0,0.20,0))
animate(SA,28,(-0.72,-0.28,1.55),(0,0.75,0))
animate(SA,36,(-0.20,-0.28,1.70),(0,math.pi/2,0))
animate(SA,44,(-0.85,-0.28,1.48),(0,0.85,0))
animate(SA,58,(-0.20,-0.28,1.52),(0,math.pi/2,0))
animate(SA,72,(-0.9,-0.28,1.25),(0,0.45,0))
animate(SA,92,(-1.65,-0.30,0.42),(0,0.15,0))
animate(SA,112,(-2.10,-0.30,0.16),(0,0,0))
animate(SA,140,(-1.48,-0.28,1.48),(0,0.05,0))
animate(SA,154,(-1.30,-0.28,2.35),(0,0.05,-0.12))
animate(SA,168,(-1.08,-0.26,0.82),(0,math.pi,0))
animate(SA,174,(-1.08,-0.26,0.24),(0,math.pi,0))
animate(SA,182,(-1.08,-0.26,1.40),(0,0,0))
animate(SA,198,(-0.88,-0.28,1.53),(0,0.18,0))
animate(SA,214,(-0.22,-0.28,1.56),(0,math.pi/2,0))
animate(SA,360,(-0.22,-0.28,1.56),(0,math.pi/2,0))
# Rival sword is knocked from line and falls to floor.
SB=sword_b["root"]
animate(SB,1,(2.2,-0.28,1.55),(0,-math.pi/2,0))
animate(SB,28,(0.72,-0.28,1.55),(0,-math.pi/2,0))
animate(SB,36,(0.20,-0.28,1.68),(0,-math.pi/2,0))
animate(SB,44,(0.82,-0.28,1.52),(0,-1.0,0))
animate(SB,58,(0.15,-0.28,1.48),(0,-math.pi/2,0))
animate(SB,86,(0.9,-0.28,0.55),(0,-0.2,0))
animate(SB,110,(1.7,-0.25,0.15),(0,0,0))
animate(SB,360,(1.7,-0.25,0.15),(0,0,0))

# Morphing weapon: the blade's energy core and twin fins unfold after the ground strike.
for f, sc in [(1,(0.001,0.001,0.001)),(173,(0.001,0.001,0.001)),(180,(0.18,0.18,0.45)),(188,(1.0,1.0,1.0)),(360,(1.0,1.0,1.0))]:
    animate(sword_a["core"],f,scale=sc)
for f, sc, offset in [(1,(0.001,0.001,0.001),0.12),(178,(0.001,0.001,0.001),0.12),(184,(0.15,0.5,0.65),0.18),(192,(1.0,1.0,1.0),0.28),(360,(1.0,1.0,1.0),0.28)]:
    for idx, fin in enumerate(sword_a["fins"]):
        sign=-1 if idx==0 else 1
        animate(fin,f,loc=(sign*offset,0,0.91),scale=sc)
set_emission_strength(cyan,[(1,1.0),(174,1.0),(184,4.0),(360,4.0)])

# Impact sparks and ground-strike ring particles, animated individually.
def spark_burst(name, center, start, colour, count=18, spread=0.8):
    for i in range(count):
        ang=random.random()*math.tau
        elev=random.uniform(-0.8,0.9)
        d=random.uniform(0.25,spread)
        end=(center[0]+math.cos(ang)*d, center[1]+math.sin(ang)*d*0.45, center[2]+elev*d)
        p=add_uv(name+" particle", center, (0.025,0.025,0.025), colour, segments=12)
        animate(p,start,loc=center,scale=(0.001,0.001,0.001))
        animate(p,start+1,loc=center,scale=(0.04,0.04,0.04))
        animate(p,start+8,loc=end,scale=(0.012,0.012,0.012))
        animate(p,start+15,loc=end,scale=(0.001,0.001,0.001))
    # central flash
    flash=add_uv(name+" flash core",center,(0.12,0.12,0.12),whitehot)
    animate(flash,start,scale=(0.001,0.001,0.001))
    animate(flash,start+1,scale=(0.48,0.48,0.48))
    animate(flash,start+4,scale=(0.10,0.10,0.10))
    animate(flash,start+9,scale=(0.001,0.001,0.001))

spark_burst("First sword clash", (0,-0.35,1.80), 35, whitehot, 20, 0.85)
spark_burst("Second sword clash", (0,-0.35,1.65), 57, amber, 18, 0.72)
spark_burst("Ground strike energy burst", (-1.08,-0.26,0.28), 174, cyan, 26, 1.20)
spark_burst("Chest impact energy burst", (0.95,-0.32,1.62), 214, whitehot, 34, 0.90)

# Circular ground shockwave when sword meets the arena.
shock = add_torus("Ground strike shockwave",(-1.08,-0.26,0.13),0.65,0.045,cyan)
animate(shock,168,scale=(0.02,0.02,0.02))
animate(shock,174,scale=(0.55,0.55,0.55))
animate(shock,184,scale=(2.8,2.8,2.8))
animate(shock,194,scale=(3.8,3.8,3.8))
animate(shock,202,scale=(0.001,0.001,0.001))
shock2 = add_torus("Second energy ripple",(-1.08,-0.26,0.15),0.42,0.025,whitehot)
animate(shock2,174,scale=(0.001,0.001,0.001))
animate(shock2,180,scale=(0.55,0.55,0.55))
animate(shock2,190,scale=(2.4,2.4,2.4))
animate(shock2,197,scale=(0.001,0.001,0.001))

# Victory extraction beam, constructed from separate coloured light columns
# so the multichrome effect remains visible in Eevee without external assets.
beam_x=-1.45
beam_y=0.0
beam_objs=[]
for i, material in enumerate(beam_cols):
    a=(math.tau*i)/len(beam_cols)
    x=beam_x+math.cos(a)*0.40
    y=beam_y+math.sin(a)*0.40
    rod=add_cylinder("Multichrome extraction ray", (x,y,2.95), 0.065, 5.9, material, vertices=24)
    rod.scale=(0.001,0.001,0.001)
    beam_objs.append(rod)
    animate(rod,286,scale=(0.001,0.001,0.001))
    animate(rod,302,scale=(1,1,5.9))
    animate(rod,360,scale=(1,1,5.9))
beam_crown=add_torus("Extraction beam crown", (beam_x,beam_y,5.82),0.68,0.055,whitehot)
animate(beam_crown,286,scale=(0.001,0.001,0.001))
animate(beam_crown,302,scale=(0.7,0.7,0.7))
animate(beam_crown,360,scale=(1.1,1.1,1.1))
beam_base=add_torus("Extraction floor ring",(beam_x,beam_y,0.13),0.7,0.06,cyan)
animate(beam_base,286,scale=(0.001,0.001,0.001))
animate(beam_base,302,scale=(1,1,1))
animate(beam_base,360,scale=(1.8,1.8,1.8))

# Floating multicolour motes rise around the champion during extraction.
for i in range(48):
    a=random.random()*math.tau
    r=random.uniform(0.35,1.15)
    x=beam_x+math.cos(a)*r
    y=beam_y+math.sin(a)*r
    z=random.uniform(0.15,3.8)
    p=add_uv("Ascending prism mote",(x,y,z),(0.035,0.035,0.035),beam_cols[i%len(beam_cols)],segments=12)
    animate(p,286,loc=(x,y,z),scale=(0.001,0.001,0.001))
    animate(p,300,loc=(x,y,z),scale=(0.045,0.045,0.045))
    animate(p,360,loc=(beam_x+math.cos(a)*0.16,beam_y+math.sin(a)*0.16,7.4),scale=(0.008,0.008,0.008))

# Victory pose: both arms lifted before the extraction carries the hero away.
for f, angle in [(1,0),(250,0),(264,-1.25),(284,-1.45),(360,-1.45)]:
    animate(vanguard["shoulders"][0],f,rot=(angle,0,0))
for f, angle in [(1,0),(250,0),(264,1.25),(284,1.45),(360,1.45)]:
    animate(vanguard["shoulders"][1],f,rot=(angle,0,0))
for f, angle in [(1,0),(250,0),(264,-0.45),(284,-0.55),(360,-0.55)]:
    animate(vanguard["elbows"][0],f,rot=(angle,0,0))
for f, angle in [(1,0),(250,0),(264,0.45),(284,0.55),(360,0.55)]:
    animate(vanguard["elbows"][1],f,rot=(angle,0,0))

# Dramatic lighting.
def area_light(name, loc, target, color, power, size):
    data=bpy.data.lights.new(name,"AREA")
    data.energy=power
    data.shape="DISK"
    data.size=size
    data.color=color
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    obj.location=loc
    direction=Vector(target)-obj.location
    obj.rotation_euler=direction.to_track_quat("-Z","Y").to_euler()
    return obj

area_light("Cool key light",(-4,-6,9),(0,0,1.2),(0.30,0.72,1.0),1800,7)
area_light("Warm rim light",(5,2,7),(0,0,1.5),(1.0,0.26,0.08),2200,5)
area_light("Top arena light",(0,1,10),(0,0,0),(0.45,0.65,1.0),1500,6)
area_light("Front softbox",(0,-8,4),(0,0,1.4),(0.55,0.75,1.0),900,8)

# Camera
cam_data=bpy.data.cameras.new("SWORD OF ASCENSION - cinematic camera")
cam=bpy.data.objects.new("SWORD OF ASCENSION - cinematic camera",cam_data)
bpy.context.collection.objects.link(cam)
cam.location=(0,-16.8,6.4)
target=Vector((0,0,2.45))
cam.rotation_euler=(target-Vector(cam.location)).to_track_quat("-Z","Y").to_euler()
cam_data.lens=52
bpy.context.scene.camera=cam
animate(cam,1,loc=(0,-16.8,6.4))
animate(cam,174,loc=(0,-15.7,6.0))
animate(cam,214,loc=(0,-14.7,5.9))
animate(cam,286,loc=(0,-16.0,6.5))
animate(cam,360,loc=(0,-16.5,7.0))
for f in (1,174,214,286,360):
    cam.rotation_euler=(Vector((0,0,2.5))-cam.location).to_track_quat("-Z","Y").to_euler()
    cam.keyframe_insert(data_path="rotation_euler",frame=f)

# World and render setup
scene=bpy.context.scene
world=bpy.data.worlds.new("Deep void world") if not bpy.data.worlds else bpy.data.worlds[0]
scene.world=world
world.use_nodes=True
world.node_tree.nodes["Background"].inputs["Color"].default_value=(0.004,0.008,0.025,1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value=0.22
scene.render.engine="BLENDER_EEVEE_NEXT" if bpy.app.version >= (4,2,0) else "BLENDER_EEVEE"
scene.eevee.taa_render_samples=32 if hasattr(scene,"eevee") else 32
scene.render.resolution_x=1280
scene.render.resolution_y=720
scene.render.resolution_percentage=100
scene.render.fps=24
scene.frame_start=1
scene.frame_end=360
scene.render.image_settings.file_format="PNG"
scene.render.filepath="//renders/sword_of_ascension_"
scene.render.film_transparent=False
scene.view_settings.view_transform="AgX"
# Compositor bloom/glow for emissive blades and beam.
scene.use_nodes=True
nt=scene.node_tree
nt.nodes.clear()
rl=nt.nodes.new("CompositorNodeRLayers")
gl=nt.nodes.new("CompositorNodeGlare")
gl.glare_type="FOG_GLOW"
gl.quality="HIGH"
gl.threshold=1.25
comp=nt.nodes.new("CompositorNodeComposite")
nt.links.new(rl.outputs["Image"],gl.inputs["Image"])
nt.links.new(gl.outputs["Image"],comp.inputs["Image"])

# Timeline markers explain the choreography in Blender's timeline.
for frame,label in [(1,"01 - Approach"),(28,"02 - First clash"),(58,"03 - Counterstrike"),(104,"04 - Knockdown"),(126,"05 - Backflip recovery"),(168,"06 - Sword strikes arena"),(184,"07 - Blade transforms"),(214,"08 - Chest impact / energy burst"),(242,"09 - Rival falls"),(264,"10 - Victory cheer"),(302,"11 - Multichrome extraction"),(360,"12 - Ascension")]:
    scene.timeline_markers.new(label,frame=frame)

# Make the hero sword and key rig controls easy to find in the Outliner.
scene.frame_set(1)
bpy.ops.object.select_all(action="DESELECT")
A.select_set(True)
bpy.context.view_layer.objects.active=A

# Save editable project.
out_dir=os.path.join(os.getcwd(),"output")
os.makedirs(out_dir,exist_ok=True)
blend_path=os.path.join(out_dir,"SWORD-OF-ASCENSION.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
print("BUILT_BLEND=" + blend_path)
print("BLENDER_VERSION=" + bpy.app.version_string)
print("FRAME_COUNT=" + str(scene.frame_end-scene.frame_start+1))
