"""Build an original Mochi R6-style avatar in Blender (5.x, headless).

The body is authored from scratch: our own proportions, bevelled toy-like
blocks, a rounded head and a cyan visor. Nothing is imported from third-party
model files. The exported GLB carries a six-bone armature plus idle and walk
actions, so the same rig can be animated by the engine's clip runtime.

Run:
  blender --background --factory-startup --python scripts/blender/build_r6_body.py -- OUT_DIR

Outputs: OUT_DIR/mochi_r6_v1.glb, OUT_DIR/mochi_r6_v1_idle.png,
OUT_DIR/mochi_r6_v1_walk.png
"""

import math
import os
import sys

import bpy
from mathutils import Quaternion, Vector

# Mochi's own palette (engine avatarBuilder.ts defaults), converted to linear.
COLORS = {
    'head': '#fcd34d', 'torso': '#0284c7', 'leftArm': '#fcd34d',
    'rightArm': '#fcd34d', 'leftLeg': '#1e293b', 'rightLeg': '#1e293b',
    'visor': '#00e5ff'
}

# The clothing template layout lives in a sibling module to stay under 300 lines.
HERE = os.path.dirname(os.path.abspath(globals().get('__file__', os.getcwd())))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
from r6_template import SIZES, apply_template_uv, build_layout


def out_dir():
    argv = sys.argv
    if '--' in argv:
        return os.path.abspath(argv[argv.index('--') + 1])
    return os.path.abspath('mochi_r6_out')


def linear(hex_color):
    value = hex_color.lstrip('#')
    channels = [int(value[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels) + (1.0,)


def material(name, hex_color, roughness=0.45, emission=None, strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = linear(hex_color)
    bsdf.inputs['Roughness'].default_value = roughness
    if emission:
        bsdf.inputs['Emission Color'].default_value = linear(emission)
        bsdf.inputs['Emission Strength'].default_value = strength
    mat.diffuse_color = linear(hex_color)
    return mat


def cube(name, center, size, mat, regions=None, part=None, bevel=0.0, segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=center)
    ob = bpy.context.object
    ob.name = name
    ob.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    ob.data.materials.append(mat)
    # UVs go on before the bevel, which then interpolates them over the softened edges.
    if regions and part:
        apply_template_uv(ob, part, regions)
    if bevel:
        modifier = ob.modifiers.new('soft_edges', 'BEVEL')
        modifier.width = bevel
        modifier.segments = segments
        modifier.affect = 'EDGES'
    return ob


def make_body():
    mats = {
        part: material('mochi_' + part, color, 0.42 if part != 'visor' else 0.2,
                       emission=color if part == 'visor' else None, strength=1.6 if part == 'visor' else 0.0)
        for part, color in COLORS.items()
    }
    # Blender is Z-up; engine +Y maps to Blender +Z and engine front +Z to -Y.
    parts = {
        'head': ((0, 0, 2.22), 0.13),
        'torso': ((0, 0, 1.4), 0.06),
        'leftArm': ((-0.62, 0, 1.415), 0.07),
        'rightArm': ((0.62, 0, 1.415), 0.07),
        'leftLeg': ((-0.22, 0, 0.47), 0.05),
        'rightLeg': ((0.22, 0, 0.47), 0.05),
    }
    regions = build_layout()
    objects = {}
    for part, (center, bevel) in parts.items():
        objects[part] = cube('avatar_' + part, center, SIZES[part], mats[part], regions, part, bevel, 4 if part == 'head' else 2)
    # An original face: a single cyan visor band, not a copied decal or smile.
    objects['visor'] = cube('avatar_visor', (0, -0.275, 2.27), (0.5, 0.06, 0.14), mats['visor'], None, None, 0.025, 2)
    return objects


def make_armature(objects):
    bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
    arm = bpy.context.object
    arm.name = 'MochiR6Rig'
    edit = arm.data.edit_bones
    edit.remove(edit[0])
    specs = {
        'root': ((0, 0, 0.0), (0, 0, 0.8), None),
        'torso': ((0, 0, 0.9), (0, 0, 1.9), 'root'),
        'head': ((0, 0, 1.95), (0, 0, 2.5), 'torso'),
        'leftArm': ((-0.62, 0, 1.84), (-0.62, 0, 1.0), 'torso'),
        'rightArm': ((0.62, 0, 1.84), (0.62, 0, 1.0), 'torso'),
        'leftLeg': ((-0.22, 0, 0.92), (-0.22, 0, 0.02), 'root'),
        'rightLeg': ((0.22, 0, 0.92), (0.22, 0, 0.02), 'root'),
    }
    for name, (head, tail, parent) in specs.items():
        bone = edit.new(name)
        bone.head = head
        bone.tail = tail
        if parent:
            bone.parent = edit[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for part, ob in objects.items():
        bone_name = part if part in specs else 'head'
        group = ob.vertex_groups.new(name=bone_name)
        group.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')
        # glTF exporters expect the armature to be the parent of skinned nodes.
        ob.parent = arm
        ob.matrix_parent_inverse = arm.matrix_world.inverted()
        modifier = ob.modifiers.new('skin', 'ARMATURE')
        modifier.object = arm
    return arm


def key_pose(arm, frame, values):
    for name, (rotation, location) in values.items():
        bone = arm.pose.bones[name]
        bone.rotation_mode = 'XYZ'
        bone.rotation_euler = rotation
        bone.location = location
        bone.keyframe_insert(data_path='rotation_euler', frame=frame, group=name)
        bone.keyframe_insert(data_path='location', frame=frame, group=name)


def key_swing(arm, frame, name, angle):
    """Swing a limb about world X so it moves forward/back, never sideways."""
    bone = arm.pose.bones[name]
    local_axis = bone.bone.matrix_local.to_3x3().inverted() @ Vector((1, 0, 0))
    bone.rotation_mode = 'QUATERNION'
    bone.rotation_quaternion = Quaternion(local_axis, angle)
    bone.keyframe_insert(data_path='rotation_quaternion', frame=frame, group=name)


def make_actions(arm):
    scene = bpy.context.scene
    scene.render.fps = 24
    arm.animation_data_create()

    idle = bpy.data.actions.new('idle')
    arm.animation_data.action = idle
    key_pose(arm, 1, {'torso': ((0, 0, 0), (0, 0, 0)), 'head': ((0, 0, 0), (0, 0, 0))})
    key_pose(arm, 25, {'torso': ((0.025, 0, 0), (0, 0, 0.012)), 'head': ((0, 0, 0.06), (0, 0, 0))})
    key_pose(arm, 49, {'torso': ((0, 0, 0), (0, 0, 0)), 'head': ((0, 0, 0), (0, 0, 0))})
    for frame in (1, 25, 49):
        for name in ('leftArm', 'rightArm', 'leftLeg', 'rightLeg'):
            key_swing(arm, frame, name, 0.0)

    walk = bpy.data.actions.new('walk')
    arm.animation_data.action = walk
    swing = math.radians(32)
    for frame, sign in ((1, 1), (13, -1), (25, 1)):
        key_pose(arm, frame, {'torso': ((0, 0, 0), (0, 0, 0.02 if sign > 0 else 0))})
        key_swing(arm, frame, 'leftArm', -swing * sign)
        key_swing(arm, frame, 'rightArm', swing * sign)
        key_swing(arm, frame, 'leftLeg', swing * sign)
        key_swing(arm, frame, 'rightLeg', -swing * sign)
    for action in (idle, walk):
        track = arm.animation_data.nla_tracks.new()
        track.name = action.name
        track.strips.new(action.name, 0, action)
    arm.animation_data.action = walk
    return idle, walk


def setup_preview():
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_shadows = True
    scene.display.shading.show_cavity = True
    scene.render.resolution_x = 800
    scene.render.resolution_y = 1000
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    bpy.ops.object.camera_add(location=(2.8, -5.6, 3.1))
    camera = bpy.context.object
    camera.rotation_euler = (Vector((0, 0, 1.3)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = camera
    return scene


def main():
    target = out_dir()
    os.makedirs(target, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects = make_body()
    arm = make_armature(objects)
    idle, walk = make_actions(arm)
    scene = setup_preview()

    gltf_kwargs = dict(filepath=os.path.join(target, 'mochi_r6_v1.glb'), export_format='GLB', export_apply=True, export_animations=True)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    if 'export_animation_mode' in props:
        gltf_kwargs['export_animation_mode'] = 'ACTIONS'
    bpy.ops.export_scene.gltf(**gltf_kwargs)

    for action, frame, name in ((idle, 25, 'mochi_r6_v1_idle.png'), (walk, 13, 'mochi_r6_v1_walk.png')):
        arm.animation_data.action = action
        scene.frame_set(frame)
        scene.render.filepath = os.path.join(target, name)
        bpy.ops.render.render(write_still=True)
    print('R6 body exported to', target)


if __name__ == '__main__':
    main()
