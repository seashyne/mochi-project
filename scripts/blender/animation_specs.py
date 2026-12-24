"""Animation specs for the Mochi R6 rig.

Rotations are engine radians on (x, y, z) = (right, up, front). Positions are
engine metres on the same axes. Bones are the shared R6 contract; any model
using these names can play these clips. One source of truth for both the
Blender GLB export and the MochiAnimationClip JSON export.
"""

BONES = ('root', 'torso', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg')


def P(rot=(0, 0, 0), pos=(0, 0, 0)):
    """A pose entry: rotation and optional translation for one bone."""
    return {'r': rot, 'p': pos}


IDLE = {
    'id': 'anim_idle', 'name': 'Idle', 'duration': 2.0, 'loop': True,
    'keys': [
        (0.0, {'torso': P(), 'head': P((0, 0, 0)), 'leftArm': P((0, 0, 0.04)), 'rightArm': P((0, 0, -0.04))}),
        (1.0, {'torso': P((0.02, 0, 0), (0, 0.012, 0)), 'head': P((0, 0.06, 0)),
               'leftArm': P((0, 0, 0.07)), 'rightArm': P((0, 0, -0.07))}),
        (2.0, {'torso': P(), 'head': P(), 'leftArm': P((0, 0, 0.04)), 'rightArm': P((0, 0, -0.04))})
    ]
}

WALK = {
    'id': 'anim_walk', 'name': 'Walk', 'duration': 1.0, 'loop': True,
    'keys': [
        (0.0, {'leftArm': P((-0.56, 0, 0)), 'rightArm': P((0.56, 0, 0)),
               'leftLeg': P((0.56, 0, 0)), 'rightLeg': P((-0.56, 0, 0)), 'torso': P((0, 0, 0), (0, 0.02, 0))}),
        (0.5, {'leftArm': P((0.56, 0, 0)), 'rightArm': P((-0.56, 0, 0)),
               'leftLeg': P((-0.56, 0, 0)), 'rightLeg': P((0.56, 0, 0)), 'torso': P((0, 0, 0), (0, 0, 0))}),
        (1.0, {'leftArm': P((-0.56, 0, 0)), 'rightArm': P((0.56, 0, 0)),
               'leftLeg': P((0.56, 0, 0)), 'rightLeg': P((-0.56, 0, 0)), 'torso': P((0, 0, 0), (0, 0.02, 0))})
    ]
}

RUN = {
    'id': 'anim_run', 'name': 'Run', 'duration': 0.8, 'loop': True,
    'keys': [
        (0.0, {'torso': P((0.2, 0, 0), (0, 0.06, 0)), 'leftArm': P((-0.9, 0, 0)), 'rightArm': P((0.9, 0, 0)),
               'leftLeg': P((0.8, 0, 0)), 'rightLeg': P((-0.8, 0, 0))}),
        (0.4, {'torso': P((0.2, 0, 0), (0, 0, 0)), 'leftArm': P((0.9, 0, 0)), 'rightArm': P((-0.9, 0, 0)),
               'leftLeg': P((-0.8, 0, 0)), 'rightLeg': P((0.8, 0, 0))}),
        (0.8, {'torso': P((0.2, 0, 0), (0, 0.06, 0)), 'leftArm': P((-0.9, 0, 0)), 'rightArm': P((0.9, 0, 0)),
               'leftLeg': P((0.8, 0, 0)), 'rightLeg': P((-0.8, 0, 0))})
    ]
}

JUMP = {
    'id': 'anim_jump', 'name': 'Jump', 'duration': 1.0, 'loop': False,
    'keys': [
        (0.0, {'torso': P((0.05, 0, 0), (0, -0.12, 0)), 'leftArm': P((0.5, 0, 0)), 'rightArm': P((0.5, 0, 0)),
               'leftLeg': P((-0.3, 0, 0)), 'rightLeg': P((-0.3, 0, 0))}),
        (0.25, {'torso': P((-0.08, 0, 0), (0, 0.42, 0)), 'leftArm': P((-2.3, 0, 0)), 'rightArm': P((-2.3, 0, 0)),
                'leftLeg': P((0.55, 0, 0)), 'rightLeg': P((0.55, 0, 0))}),
        (0.55, {'torso': P((0, 0, 0), (0, 0.5, 0)), 'leftArm': P((-2.0, 0, 0)), 'rightArm': P((-2.0, 0, 0)),
                'leftLeg': P((0.2, 0, 0)), 'rightLeg': P((0.2, 0, 0))}),
        (0.8, {'torso': P((0.12, 0, 0), (0, -0.1, 0)), 'leftArm': P((0.4, 0, 0)), 'rightArm': P((0.4, 0, 0)),
               'leftLeg': P((-0.25, 0, 0)), 'rightLeg': P((-0.25, 0, 0))}),
        (1.0, {'torso': P(), 'leftArm': P(), 'rightArm': P(), 'leftLeg': P(), 'rightLeg': P()})
    ]
}

SIT = {
    'id': 'anim_sit', 'name': 'Sit', 'duration': 1.2, 'loop': False,
    'keys': [
        (0.0, {'torso': P(), 'leftLeg': P(), 'rightLeg': P(), 'leftArm': P(), 'rightArm': P()}),
        (0.6, {'torso': P((0.05, 0, 0), (0, -0.5, 0)), 'head': P((-0.08, 0, 0)),
               'leftLeg': P((-1.45, 0, 0)), 'rightLeg': P((-1.45, 0, 0)),
               'leftArm': P((0.3, 0, 0)), 'rightArm': P((0.3, 0, 0))}),
        (1.2, {'torso': P((0.05, 0, 0), (0, -0.5, 0)), 'head': P((-0.08, 0, 0)),
               'leftLeg': P((-1.45, 0, 0)), 'rightLeg': P((-1.45, 0, 0)),
               'leftArm': P((0.3, 0, 0)), 'rightArm': P((0.3, 0, 0))})
    ]
}

CRAWL = {
    'id': 'anim_crawl', 'name': 'Crawl', 'duration': 1.2, 'loop': True,
    'keys': [
        (0.0, {'torso': P((1.25, 0, 0), (0, -0.62, 0)), 'head': P((-0.35, 0, 0)),
               'leftArm': P((-1.1, 0, 0)), 'rightArm': P((0.9, 0, 0)),
               'leftLeg': P((0.8, 0, 0)), 'rightLeg': P((-1.0, 0, 0))}),
        (0.3, {'torso': P((1.25, 0, 0), (0, -0.58, 0)), 'head': P((-0.35, 0, 0)),
               'leftArm': P((0.9, 0, 0)), 'rightArm': P((-1.1, 0, 0)),
               'leftLeg': P((-1.0, 0, 0)), 'rightLeg': P((0.8, 0, 0))}),
        (0.6, {'torso': P((1.25, 0, 0), (0, -0.62, 0)), 'head': P((-0.35, 0, 0)),
               'leftArm': P((-1.1, 0, 0)), 'rightArm': P((0.9, 0, 0)),
               'leftLeg': P((0.8, 0, 0)), 'rightLeg': P((-1.0, 0, 0))}),
        (0.9, {'torso': P((1.25, 0, 0), (0, -0.58, 0)), 'head': P((-0.35, 0, 0)),
               'leftArm': P((0.9, 0, 0)), 'rightArm': P((-1.1, 0, 0)),
               'leftLeg': P((-1.0, 0, 0)), 'rightLeg': P((0.8, 0, 0))}),
        (1.2, {'torso': P((1.25, 0, 0), (0, -0.62, 0)), 'head': P((-0.35, 0, 0)),
               'leftArm': P((-1.1, 0, 0)), 'rightArm': P((0.9, 0, 0)),
               'leftLeg': P((0.8, 0, 0)), 'rightLeg': P((-1.0, 0, 0))})
    ]
}

ANIMATIONS = [IDLE, WALK, RUN, JUMP, SIT, CRAWL]
