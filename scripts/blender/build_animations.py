"""Build the Mochi R6 animation library as separate, retargetable files.

Each animation is exported twice: a mesh-free GLB (armature + one action, for
Blender and glTF consumers) and a MochiAnimationClip JSON (for the engine
runtime). Both use the shared bone names in animation_specs.py, so any model
with those bones can play them.

Run:
  blender --background --factory-startup --python scripts/blender/build_animations.py -- OUT_DIR
"""

import json
import os
import sys

import bpy
from mathutils import Quaternion

HERE = os.path.dirname(os.path.abspath(globals().get('__file__', os.getcwd())))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
from animation_specs import ANIMATIONS, BONES  # noqa: E402

FPS = 24
BONE_SPECS = {
    'root': ((0, 0, 0.0), (0, 0, 0.8), None),
    'torso': ((0, 0, 0.9), (0, 0, 1.9), 'root'),
    'head': ((0, 0, 1.95), (0, 0, 2.5), 'torso'),
    'leftArm': ((-0.62, 0, 1.84), (-0.62, 0, 1.0), 'torso'),
    'rightArm': ((0.62, 0, 1.84), (0.62, 0, 1.0), 'torso'),
    'leftLeg': ((-0.22, 0, 0.92), (-0.22, 0, 0.02), 'root'),
    'rightLeg': ((0.22, 0, 0.92), (0.22, 0, 0.02), 'root')
}


def out_dir():
    argv = sys.argv
    if '--' in argv:
        return os.path.abspath(argv[argv.index('--') + 1])
    return os.path.abspath('mochi_animations_out')


def make_armature():
    bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
    arm = bpy.context.object
    arm.name = 'MochiR6Rig'
    edit = arm.data.edit_bones
    edit.remove(edit[0])
    for name, (head, tail, parent) in BONE_SPECS.items():
        bone = edit.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = edit[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm


def pose_quaternion(bone, rotation):
    """Engine (x right, y up, z front) euler into a bone-local quaternion."""
    ex, ey, ez = rotation
    world = Quaternion((0, 0, 1), ey) @ Quaternion((1, 0, 0), ex) @ Quaternion((0, 1, 0), -ez)
    basis = bone.bone.matrix_local.to_quaternion()
    return basis.inverted() @ world @ basis


def engine_position(position):
    x, y, z = position
    return (x, z, -y)


def write_clip(anim):
    """MochiAnimationClip JSON: tracks target bone names, rotations in radians."""
    tracks = []
    for name in BONES:
        keyframes = []
        for time, pose in anim['keys']:
            entry = pose.get(name)
            if not entry:
                continue
            keyframe = {
                'time': round(time, 4),
                'rotation': {axis: round(value, 5) for axis, value in zip('xyz', entry['r'])}
            }
            if any(entry['p']):
                keyframe['position'] = {axis: round(value, 5) for axis, value in zip('xyz', entry['p'])}
            keyframes.append(keyframe)
        if keyframes:
            tracks.append({'target': name, 'keyframes': keyframes})
    return {
        'id': anim['id'],
        'name': anim['name'],
        'duration': anim['duration'],
        'loop': anim['loop'],
        'tracks': tracks
    }


def export_glb(anim, target):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm = make_armature()
    arm.animation_data_create()
    action = bpy.data.actions.new(anim['name'])
    arm.animation_data.action = action
    scene = bpy.context.scene
    scene.render.fps = FPS
    for time, pose in anim['keys']:
        frame = 1 + round(time * FPS)
        scene.frame_set(frame)
        for name, entry in pose.items():
            bone = arm.pose.bones[name]
            bone.rotation_mode = 'QUATERNION'
            bone.rotation_quaternion = pose_quaternion(bone, entry['r'])
            bone.location = engine_position(entry['p'])
            bone.keyframe_insert(data_path='rotation_quaternion', frame=frame, group=name)
            bone.keyframe_insert(data_path='location', frame=frame, group=name)
    kwargs = dict(
        filepath=os.path.join(target, anim['id'] + '.glb'),
        export_format='GLB', export_animations=True, export_apply=True
    )
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    if 'export_animation_mode' in props:
        kwargs['export_animation_mode'] = 'ACTIONS'
    bpy.ops.export_scene.gltf(**kwargs)


def main():
    target = out_dir()
    os.makedirs(target, exist_ok=True)
    library = {}
    for anim in ANIMATIONS:
        export_glb(anim, target)
        clip = write_clip(anim)
        library[anim['id']] = clip
        with open(os.path.join(target, anim['id'] + '.json'), 'w', encoding='utf-8') as handle:
            json.dump(clip, handle, ensure_ascii=False, indent=2)
    with open(os.path.join(target, 'mochi-animations.json'), 'w', encoding='utf-8') as handle:
        json.dump(library, handle, ensure_ascii=False, indent=2)
    print('Animation library exported to', target, ':', ', '.join(library))


if __name__ == '__main__':
    main()
