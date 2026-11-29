"""Deterministic animation refinement for existing authored elf assets.

Blender 4.3.2. No models are regenerated, no remote service is used. Two-bone
analytic posing keeps weapon hands in deliberate positions outside the torso.
The earlier GLBs remain untouched. This script writes *_animated.glb instead.
"""
import bpy, math, json, struct, random
from pathlib import Path
import os
from mathutils import Vector, Quaternion, Matrix

SOURCE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SOURCE_DIR.parent.parent
P = Path(os.environ.get("RIFT_ART_OUTPUT") or str(PROJECT_ROOT / "generated-art")).expanduser().resolve()
P.mkdir(parents=True, exist_ok=True)
SKIP_RENDER = os.environ.get("RIFT_SKIP_RENDER", "").lower() in ("1", "true", "yes", "on")
SEED=23
random.seed(SEED)
bpy.ops.wm.open_mainfile(filepath=str(P/'equipamentos_bestiario_piloto.blend'))
scene=bpy.context.scene
FPS=scene.render.fps
scene.render.fps=FPS

CLIPS={
 'attack_02':{'frames':27,'loop':False,'impact_frame':13,'description':'Horizontal backhand sweep, clear lateral silhouette.'},
 'attack_03':{'frames':34,'loop':False,'impact_frame':18,'description':'Overhead wind-up followed by descending heavy strike.'},
 'block':{'frames':40,'loop':True,'description':'Sustained shield guard in front of the chest.'},
 'parry':{'frames':20,'loop':False,'impact_frame':7,'description':'Short shield-arm outward counter with fast recovery.'},
 'cast':{'frames':32,'loop':False,'impact_frame':18,'description':'Staff raised while the free hand channels forward.'},
 'bow_shot':{'frames':34,'loop':False,'impact_frame':22,'description':'Raise bow, draw hand towards cheek, release and lower.'},
 'plunge':{'frames':30,'loop':False,'impact_frame':17,'description':'Airborne compact knees and downward weapon strike; no root motion.'},
 'ladder':{'frames':40,'loop':True,'description':'Alternating hands and feet in place; hide weapons during traversal.'},
}
for info in CLIPS.values():
    info['duration_seconds']=info['frames']/FPS
    if 'impact_frame' in info:info['impact_seconds']=info['impact_frame']/FPS

def lerp(a,b,t):
    return Vector(a).lerp(Vector(b),t)

def smooth(t):
    t=max(0,min(1,t));return t*t*(3-2*t)

def envelope(t,up=.25,hold=.45,down=.9):
    if t<up:return smooth(t/up)
    if t<hold:return 1.
    return 1-smooth((t-hold)/(down-hold))

def reset(rig):
    for pb in rig.pose.bones:
        pb.rotation_mode='QUATERNION';pb.rotation_quaternion=(1,0,0,0)
        pb.location=(0,0,0);pb.scale=(1,1,1)

def rotate(rig,bone,axis,angle):
    rig.pose.bones[bone].rotation_quaternion=Quaternion(Vector(axis),angle)

def set_axis_pose(pb,head,direction):
    rest=pb.bone.matrix_local.to_3x3().col[1].normalized()
    q=rest.rotation_difference(Vector(direction).normalized())
    rot=q @ pb.bone.matrix_local.to_quaternion()
    pb.matrix=Matrix.LocRotScale(Vector(head),rot,Vector((1,1,1)))
    bpy.context.view_layer.update()

def solve_chain(rig,upper_name,lower_name,end_name,target,pole,end_rotation=None):
    """Position a two-bone chain analytically; rotations are baked into keys."""
    upper=rig.pose.bones[upper_name];lower=rig.pose.bones[lower_name]
    end=rig.pose.bones[end_name]
    bpy.context.view_layer.update()
    shoulder=upper.head.copy();target=Vector(target)
    length_a=upper.bone.length;length_b=lower.bone.length
    delta=target-shoulder;distance=delta.length
    if distance<1e-5:delta=Vector((0,-1,0));distance=.01
    direction=delta.normalized()
    distance=min(distance,(length_a+length_b)*.985)
    distance=max(distance,abs(length_a-length_b)+.008)
    target=shoulder+direction*distance
    a=(length_a*length_a-length_b*length_b+distance*distance)/(2*distance)
    h=math.sqrt(max(0,length_a*length_a-a*a))
    bend=Vector(pole)-shoulder
    bend=(bend-direction*bend.dot(direction)).normalized()
    if bend.length<.01:bend=direction.cross(Vector((1,0,0))).normalized()
    elbow=shoulder+direction*a+bend*h
    set_axis_pose(upper,shoulder,elbow-shoulder)
    set_axis_pose(lower,elbow,target-elbow)
    if end_rotation is None:end_rotation=end.bone.matrix_local.to_quaternion()
    end.matrix=Matrix.LocRotScale(target,end_rotation,Vector((1,1,1)))
    bpy.context.view_layer.update()

def arm(rig,side,target,blade=(0,0,-1),twist=0,pole=None):
    sign=1 if side=='L' else -1
    if pole is None:pole=(sign*.62,-.03,1.25)
    q=Vector((0,0,-1)).rotation_difference(Vector(blade).normalized())
    if twist:q=Quaternion(Vector(blade).normalized(),twist) @ q
    end=rig.pose.bones['Hand.'+side]
    rot=q @ end.bone.matrix_local.to_quaternion()
    solve_chain(rig,'UpperArm.'+side,'Forearm.'+side,'Hand.'+side,target,pole,rot)

def leg(rig,side,target,pole=None):
    sign=1 if side=='L' else -1
    solve_chain(rig,'Thigh.'+side,'Shin.'+side,'Foot.'+side,target,pole or (sign*.18,-.65,.68))

def neutral_hand(rig,side):
    return rig.data.bones['Hand.'+side].head_local.copy()

def pose(rig,clip,t):
    reset(rig)
    R=neutral_hand(rig,'R');L=neutral_hand(rig,'L')
    phase=2*math.pi*t
    rotate(rig,'Cape',(1,0,0),-.045)
    if clip=='attack_02':
        # Arc passes in front of the torso, not through the head.
        wind=envelope(t,.22,.30,.88)
        strike=smooth((t-.28)/.22)
        recover=smooth((t-.65)/.35)
        wrist=lerp((-.34,-.19,1.47),(.02,-.37,1.28),strike)
        direction=lerp((-.83,-.50,.22),(.92,-.35,-.16),strike).normalized()
        wrist=lerp(R,wrist,wind*(1-recover))
        direction=lerp((0,0,-1),direction,wind*(1-recover)).normalized()
        rotate(rig,'Chest',(0,1,0),.18*wind*(1-2*strike))
        rotate(rig,'Head',(0,1,0),-.07*wind)
        arm(rig,'R',wrist,direction,pole=(-.60,-.20,1.43))
        arm(rig,'L',lerp(L,(.35,-.21,1.38),wind),(.2,-.2,-.96))
        rotate(rig,'Cape',(1,0,0),-.09*wind)
    elif clip=='attack_03':
        raise_k=smooth(t/.24);strike=smooth((t-.36)/.20);recover=smooth((t-.70)/.30)
        wrist=lerp((-.29,-.08,1.94),(-.20,-.39,1.27),strike)
        blade=lerp((-.12,.10,.99),(.08,-.32,-.95),strike)
        amount=raise_k*(1-recover)
        rotate(rig,'Spine',(1,0,0),.035*amount)
        rotate(rig,'Chest',(1,0,0),.08*strike*amount)
        arm(rig,'R',lerp(R,wrist,amount),lerp((0,0,-1),blade,amount),pole=(-.60,-.03,1.72))
        arm(rig,'L',lerp(L,(.31,-.19,1.33),amount),(.15,-.15,-.98))
        rotate(rig,'Cape',(1,0,0),-.13*amount)
    elif clip=='block':
        breath=.008*math.sin(phase)
        arm(rig,'L',(.12,-.40,1.43+breath),(0,0,-1),twist=-.12,pole=(.49,-.17,1.39))
        arm(rig,'R',(-.33,-.23,1.20),(-.40,-.10,-.91))
        rotate(rig,'Head',(1,0,0),.04)
        rotate(rig,'Cape',(1,0,0),-.04+.01*math.sin(phase))
    elif clip=='parry':
        k=envelope(t,.28,.38,.95)
        arm(rig,'L',lerp(L,(.27,-.43,1.49),k),(0,0,-1),twist=.30*k,pole=(.57,-.18,1.36))
        arm(rig,'R',lerp(R,(-.35,-.20,1.35),k),lerp((0,0,-1),(-.45,-.65,-.61),k))
        rotate(rig,'Chest',(0,1,0),-.12*k)
        rotate(rig,'Cape',(1,0,0),-.09*k)
    elif clip=='cast':
        k=envelope(t,.28,.62,.96)
        gesture=.04*math.sin(t*math.pi)
        arm(rig,'R',lerp(R,(-.34,-.22,1.42),k),lerp((0,0,-1),(-.22,.04,-.98),k))
        arm(rig,'L',lerp(L,(.27,-.38,1.43+gesture),k),(0,0,-1),twist=.22*k,pole=(.49,-.05,1.24))
        rotate(rig,'Head',(1,0,0),-.04*k)
        rotate(rig,'Cape',(1,0,0),-.12*k)
    elif clip=='bow_shot':
        raise_k=smooth(t/.24);draw=smooth((t-.21)/.35)
        release=smooth((t-.63)/.08);recover=smooth((t-.78)/.22)
        k=raise_k*(1-recover)
        arm(rig,'L',lerp(L,(.24,-.43,1.57),k),(0,0,-1),twist=math.pi*.37*k,pole=(.51,-.13,1.49))
        draw_target=lerp((.17,-.38,1.55),(.015,-.16,1.64),draw)
        draw_target+=Vector((-.09,.04,.025))*release
        arm(rig,'R',lerp(R,draw_target,k),(0,0,-1),twist=-.8*k,pole=(-.45,.03,1.71))
        rotate(rig,'Head',(0,1,0),-.09*k)
        rotate(rig,'Cape',(1,0,0),-.055*k)
    elif clip=='plunge':
        k=envelope(t,.16,.72,1.0);drop=smooth((t-.34)/.22)
        rotate(rig,'Spine',(1,0,0),.12*k)
        rotate(rig,'Chest',(1,0,0),.06*k)
        wrist=lerp((-.23,-.14,1.72),(-.13,-.35,1.06),drop)
        blade=lerp((-.10,.0,.99),(.0,-.15,-.99),drop)
        arm(rig,'R',lerp(R,wrist,k),lerp((0,0,-1),blade,k),pole=(-.56,-.12,1.53))
        arm(rig,'L',lerp(L,(.31,-.19,1.36),k),(.15,-.1,-.98))
        leg(rig,'L',lerp((.16,.005,.15),(.18,.04,.35),k),(.20,-.45,.77))
        leg(rig,'R',lerp((-.16,.005,.15),(-.18,.15,.47),k),(-.20,-.38,.81))
        rotate(rig,'Cape',(1,0,0),-.26*k)
    elif clip=='ladder':
        for side,sign in [('L',1),('R',-1)]:
            lift=.5+.5*math.sin(phase+(0 if side=='L' else math.pi))
            arm(rig,side,(sign*.235,-.25,1.60+.39*lift),(0,0,-1),pole=(sign*.48,-.05,1.65))
            leg(rig,side,(sign*.16,-.20,.20+.31*(1-lift)),(sign*.20,-.57,.80))
        rotate(rig,'Head',(1,0,0),-.06)
        rotate(rig,'Cape',(1,0,0),-.12+.025*math.sin(phase))
    bpy.context.view_layer.update()

def animate_refined(rig):
    acts={}
    for clip,info in CLIPS.items():
        name=rig.name+'__'+clip
        old=bpy.data.actions.get(name)
        if old:bpy.data.actions.remove(old)
        act=bpy.data.actions.new(name);rig.animation_data_create();rig.animation_data.action=act
        total=info['frames']
        for f in range(1,total+1):
            pose(rig,clip,(f-1)/(total-1))
            for pb in rig.pose.bones:
                pb.keyframe_insert(data_path='rotation_quaternion',frame=f,group=pb.name)
                pb.keyframe_insert(data_path='location',frame=f,group=pb.name)
        for fc in act.fcurves:
            for key in fc.keyframe_points:key.interpolation='LINEAR'
        act.use_fake_user=True
        act['loop']=info['loop']
        act['description']=info['description']
        acts[clip]=act
    return acts

def export_animated(rig,objects,path):
    rig.location=(0,0,0);rig.rotation_euler=(0,0,math.pi);rig.scale=(.9,.9,.9)
    # Old actions use Euler rotations, so restore the mode for their exporter.
    # Bake the new quaternion clips to Euler curves to keep both families valid.
    for pb in rig.pose.bones:pb.rotation_mode='XYZ'
    rig.animation_data.action=bpy.data.actions[rig.name+'__idle'];scene.frame_set(1)
    bpy.ops.object.select_all(action='DESELECT');rig.select_set(True)
    for ob in objects:ob.select_set(True)
    bpy.context.view_layer.objects.active=rig
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,
        export_animations=True,export_skins=True,export_morph=False,export_animation_mode='ACTIONS',
        export_anim_single_armature=True,export_materials='EXPORT',export_yup=True)
    raw=path.read_bytes();n,_=struct.unpack_from('<II',raw,12);data=json.loads(raw[20:20+n])
    prefix=rig.name+'__';data['animations']=[a for a in data.get('animations',[]) if a.get('name','').startswith(prefix)]
    for a in data['animations']:
        a['name']=a['name'][len(prefix):]
        if a['name'] in CLIPS:
            info=CLIPS[a['name']];a['extras']={'loop':info['loop'],'description':info['description']}
            if 'impact_frame' in info:a['extras']['impact_seconds']=info['impact_seconds']
    js=json.dumps(data,separators=(',',':')).encode();js+=b' '*((-len(js))%4);tail=raw[20+n:]
    path.write_bytes(struct.pack('<III',0x46546C67,2,20+len(js)+len(tail))+struct.pack('<II',len(js),0x4E4F534A)+js+tail)
    rig.rotation_euler=(0,0,0);rig.scale=(1,1,1)
    print('EXPORTED',path.name,len(data['animations']),len(raw))

heroes=[]
for female in [False,True]:
    rig=bpy.data.objects['Rift_Elf_Female' if female else 'Rift_Elf_Male']
    rig.location=(0,0,0);rig.rotation_euler=(0,0,0);rig.scale=(1,1,1)
    rig.animation_data.action=None
    objects=[ob for ob in rig.children if ob.type=='MESH']
    acts=animate_refined(rig)
    # Exact conversion of dense quaternion samples to Euler keys. This avoids
    # conflicting per-object rotation modes when playing the legacy clips.
    for clip,act in acts.items():
        rig.animation_data.action=act
        sampled=[]
        for f in range(1,CLIPS[clip]['frames']+1):
            scene.frame_set(f)
            sampled.append((f,{pb.name:pb.rotation_quaternion.copy() for pb in rig.pose.bones}))
        for fc in list(act.fcurves):
            if 'rotation_quaternion' in fc.data_path:act.fcurves.remove(fc)
        prev={}
        for f,quats in sampled:
            for name,q in quats.items():
                pb=rig.pose.bones[name];pb.rotation_mode='XYZ'
                e=q.to_euler('XYZ',prev[name]) if name in prev else q.to_euler('XYZ')
                prev[name]=e.copy();pb.rotation_euler=e
                pb.keyframe_insert(data_path='rotation_euler',frame=f,group=name)
        for fc in act.fcurves:
            for key in fc.keyframe_points:key.interpolation='LINEAR'
    export_animated(rig,objects,P/('elfa_eclipse_animated.glb' if female else 'elfo_eclipse_animated.glb'))
    heroes.append((rig,objects,acts))

# Show actual deformed meshes at named moments in a single coherent studio.
for ob in bpy.data.objects:ob.hide_render=True
for ob in bpy.data.objects:
    if ob.type=='LIGHT':ob.hide_render=False

def duplicate_pose(source,objects,clip,t,index,gear):
    rig=source.copy();rig.data=source.data.copy();bpy.context.collection.objects.link(rig)
    rig.animation_data_clear();rig.name='Pose_'+clip
    rig.hide_render=False;rig.location=((index%4-1.5)*1.72,0 if index<4 else -3.25,0)
    rig.rotation_euler=(0,0,0);rig.scale=(1,1,1)
    for ob in objects:
        cp=ob.copy();cp.data=ob.data;bpy.context.collection.objects.link(cp);cp.parent=rig
        cp.hide_render=not(ob.name.startswith('Elf_') or any(ob.name.startswith(g) for g in gear))
        for mod in cp.modifiers:
            if mod.type=='ARMATURE':mod.object=rig
    pose(rig,clip,t)
    return rig

poses=[
 ('attack_02',.47,['Weapon_Sword_Runic']),
 ('attack_03',.30,['Weapon_Sword_Runic']),
 ('block',.25,['Weapon_Shield','Weapon_Mace']),
 ('parry',.32,['Weapon_Shield','Weapon_Mace']),
 ('cast',.50,['Weapon_Staff']),
 ('bow_shot',.58,['Weapon_Bow']),
 ('plunge',.60,['Weapon_Sword_Runic']),
 ('ladder',.20,[]),
]
for i,(clip,t,gear) in enumerate(poses):
    source,objects,acts=heroes[i%2]
    duplicate_pose(source,objects,clip,t,i,gear)

# Named floor labels are geometry in the scene, making the inspection unambiguous.
mat=bpy.data.materials.new('Inspection_Label');mat.diffuse_color=(.52,.79,.83,1)
mat.use_nodes=True;bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(.52,.79,.83,1)
bs.inputs['Emission Color'].default_value=(.16,.36,.40,1);bs.inputs['Emission Strength'].default_value=.6
for i,(clip,t,gear) in enumerate(poses):
    curve=bpy.data.curves.new('Label_'+clip,'FONT');curve.body=clip;curve.align_x='CENTER';curve.size=.17;curve.extrude=0
    ob=bpy.data.objects.new('Label_'+clip,curve);bpy.context.collection.objects.link(ob);ob.data.materials.append(mat)
    ob.location=((i%4-1.5)*1.72,-.54 if i<4 else -3.79,.01)
    ob.rotation_euler=(0,0,0)

mesh=bpy.data.meshes.new('Inspection_Stage');mesh.from_pydata([(-100,-100,-.035),(100,-100,-.035),(100,100,-.035),(-100,100,-.035)],[],[(0,1,2,3)])
floor=bpy.data.objects.new('Inspection_Stage',mesh);bpy.context.collection.objects.link(floor)
fm=bpy.data.materials.new('Inspection_Stage_Charcoal');fm.diffuse_color=(.011,.023,.034,1);fm.use_nodes=True
fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.011,.023,.034,1)
fm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.8;floor.data.materials.append(fm)
cam=scene.camera;cam.hide_render=False;cam.location=(3.3,-14.4,9.6)
cam.rotation_euler=(Vector((0,-1.5,1.0))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO';cam.data.ortho_scale=8.5
scene.render.engine='CYCLES';scene.cycles.samples=40;scene.cycles.use_denoising=False
scene.render.resolution_x=2000;scene.render.resolution_y=1500;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.filepath=str(P/'animacoes_poses_v2.png')
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
bpy.ops.wm.save_as_mainfile(filepath=str(P/'elfos_animacoes_v2.blend'))
if not SKIP_RENDER: bpy.ops.render.render(write_still=True)
report={'seed':SEED,'fps':FPS,'files':['elfo_eclipse_animated.glb','elfa_eclipse_animated.glb'],
 'new_clips':CLIPS,'preserved':['idle','run','attack_01','dash','jump','hit','death'],
 'notes':['No root motion; controller owns displacement.','Hide all equipment during ladder.','Bow string is rigid; no arrow mesh or release VFX is included.','Animations use analytic two-bone posing baked into existing 19-bone rig.']}
(P/'animation_manifest_v2.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
print('ANIMATION_REFINEMENT_COMPLETE')
