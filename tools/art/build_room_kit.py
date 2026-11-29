"""Original modular stonework and readable dungeon props, no external assets."""
from pathlib import Path
import os
SOURCE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SOURCE_DIR.parent.parent
P = Path(os.environ.get("RIFT_ART_OUTPUT") or str(PROJECT_ROOT / "generated-art")).expanduser().resolve()
P.mkdir(parents=True, exist_ok=True)
SKIP_RENDER = os.environ.get("RIFT_SKIP_RENDER", "").lower() in ("1", "true", "yes", "on")
exec((SOURCE_DIR/'build_elf_pilot.py').read_text(encoding='utf-8').split('characters=[]')[0])
M['stone']=material('Stone_Petrol','#284652',.1,.88)
M['stone2']=material('Stone_Slate','#344D59',.08,.9)
M['stone3']=material('Stone_Weathered','#38565D',.08,.9)
M['mortar']=material('Mortar_Shadow','#101D29',0,.95)
M['trim']=material('Carved_Stone_Edge','#5B747A',.15,.85)
M['keygold']=material('Key_Antique_Gold','#EFC15D',.65,.35,.4)
M['heal']=material('Crystal_Healing_Green','#54E896',.08,.28,1.3)
M['flame']=material('Torch_Amber','#FC9A35',.0,.4,3)
M['flamecore']=material('Torch_Core','#FFE294',.0,.4,5)
CURRENT=[]

def brick(name,c,dims,mat='stone',bevel=.025):
    x,y,z=c;dx,dy,dz=[v/2 for v in dims]
    verts=[(x+sx*dx+random.uniform(-.012,.012),y+sy*dy+random.uniform(-.012,.012),z+sz*dz+random.uniform(-.009,.009)) for sz in [-1,1] for sy in [-1,1] for sx in [-1,1]]
    fs=[(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)]
    return add_mesh(name,verts,fs,mat,bevel=bevel)

def finish_asset(name,start):
    objects=CURRENT[start:]
    # Merge static construction pieces by material: the modular kit should not
    # cost a separate draw call for every stone or rune stroke.
    grouped={}
    for ob in objects:
        key=ob.data.materials[0].name
        grouped.setdefault(key,[]).append(ob)
    merged=[]
    for mat_name,parts in grouped.items():
        bpy.ops.object.select_all(action='DESELECT')
        for ob in parts:ob.select_set(True)
        bpy.context.view_layer.objects.active=parts[0]
        if len(parts)>1:bpy.ops.object.join()
        ob=bpy.context.object
        ob.name='Golden_Key' if name=='key_pedestal' and mat_name=='Key_Antique_Gold' else name+'__'+mat_name
        bm=bmesh.new();bm.from_mesh(ob.data)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free()
        merged.append(ob)
    CURRENT[start:]=merged
    objects=merged
    root=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(root)
    for o in objects:o.parent=root
    bpy.ops.object.select_all(action='DESELECT');root.select_set(True)
    for o in objects:o.select_set(True)
    bpy.context.view_layer.objects.active=root
    bpy.ops.export_scene.gltf(filepath=str(P/(name+'.glb')),export_format='GLB',use_selection=True,export_animations=False,export_yup=True)
    return root,objects

def arch_piece(name,r0,r1,a0,a1,zbase,ydepth,mat):
    vs=[]
    for y in [-ydepth/2,ydepth/2]:
        for r,a in [(r0,a0),(r1,a0),(r1,a1),(r0,a1)]:vs.append((r*math.cos(a),y,zbase+r*math.sin(a)))
    return add_mesh(name,vs,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat,bevel=.025)

assets={}
start=len(CURRENT)
for row in range(4):
    count=4 if row%2==0 else 5
    widths=[1.0]*4 if row%2==0 else [.5,1,1,1,.5]
    cursor=-2
    for j,w in enumerate(widths):
        brick('Dressed_Stone',(cursor+w/2,0,.375+row*.75),(w-.035,.42,.715),['stone','stone2','stone3'][(j+row)%3]);cursor+=w
for x in [-1.91,1.91]:brick('Boundary_Carving',(x,-.255,1.5),(.08,.09,2.9),'trim',.01)
assets['stone_wall']=finish_asset('stone_wall',start)

start=len(CURRENT)
for y in range(4):
    for x in range(4):
        brick('Floor_Paver',(-1.5+x,-1.5+y,-.09),(0.965,.965,.18),['stone','stone2','stone3'][(x+2*y)%3],.035)
assets['stone_floor']=finish_asset('stone_floor',start)

start=len(CURRENT)
for z,rx in [(0,.42),(.14,.43),(.28,.32),(2.55,.30),(2.70,.41),(2.85,.41)]:
    if z==0:continue
loft('Pillar_Plinth',[(0,.45,.45,0,0),(.10,.45,.45,0,0),(.18,.36,.36,0,0),(.28,.32,.32,0,0)],'stone2',n=8)
for j in range(5):
    loft('Pillar_Stone',[(.28+j*.45,.30,.30,0,0),(.28+j*.45+.425,.305,.305,0,0)],['stone','stone2'][j%2],n=8)
loft('Pillar_Capital',[(2.53,.31,.31,0,0),(2.66,.39,.39,0,0),(2.78,.43,.43,0,0),(2.86,.43,.43,0,0)],'stone2',n=8)
for z in [.75,1.1,1.45,1.8,2.15]:glyph('Pillar_Rune',(0,-.31,z),.07,None)
assets['runic_pillar']=finish_asset('runic_pillar',start)

start=len(CURRENT)
for sign in [-1,1]:
    for j in range(4):brick('Arch_Jamb',(sign*1.60,0,.26+j*.53),(.50,.65,.49),['stone','stone2'][j%2],.035)
    brick('Arch_Foot',(sign*1.60,0,.105),(.71,.85,.21),'stone2',.03)
for j in range(11):
    a0=j*math.pi/11+.01;a1=(j+1)*math.pi/11-.01
    arch_piece('Arch_Voussoir',1.34,1.88,a0,a1,2.10,.64,['stone','stone2','stone3'][j%3])
    a=(a0+a1)/2;x=1.62*math.cos(a);z=2.10+1.62*math.sin(a)
    glyph('Arch_Rune',(x,-.34,z),.065,None)
assets['portal_arch']=finish_asset('portal_arch',start)

start=len(CURRENT)
loft('Pedestal_Foot',[(0,.40,.40,0,0),(.12,.40,.40,0,0),(.20,.30,.30,0,0)],'stone2',n=8)
loft('Pedestal_Fluted_Shaft',[(.20,.25,.25,0,0),(.78,.22,.22,0,0),(.86,.32,.32,0,0)],'stone',n=10)
loft('Pedestal_Table',[(.86,.39,.39,0,0),(.96,.40,.40,0,0),(1.02,.34,.34,0,0)],'stone2',n=8)
for z in [.37,.61]:glyph('Pedestal_Seal',(0,-.25,z),.06,None,'edge')
# A distinct key silhouette floats over the carved pedestal.
stroke('Golden_Key_Bow',[(.12*math.cos(i*2*math.pi/24),0,1.38+.12*math.sin(i*2*math.pi/24)) for i in range(25)],.022,'keygold',None,n=8)
plate('Golden_Key_Blade',[(.08,-.017,1.31),(.34,-.017,1.08),(.38,-.017,1.11),(.34,-.017,1.15),(.38,-.017,1.19),(.34,-.017,1.23),(.30,-.017,1.19),(.12,-.017,1.36)],'keygold',None,ridge=.003,edge=False,thickness=.04)
assets['key_pedestal']=finish_asset('key_pedestal',start)

start=len(CURRENT)
loft('Crystal_Base',[(0,.38,.30,0,0),(.12,.33,.25,0,0),(.20,.25,.20,0,0)],'stone',n=8)
for i,(x,y,h,w) in enumerate([(0,0,1.3,.21),(-.23,.06,.65,.13),(.20,.09,.8,.14)]):
    vs=[];n=5
    for z,r in [(.16,w*.7),(.30,w),(.16+h*.70,w*.75)]:
        for k in range(n):a=k*2*math.pi/n;vs.append((x+r*math.cos(a),y+r*math.sin(a),z))
    vs.append((x+.025,y,.16+h));fs=[]
    for j in range(2):
        for k in range(n):fs.append((j*n+k,j*n+(k+1)%n,(j+1)*n+(k+1)%n,(j+1)*n+k))
    fs.extend((10+k,10+(k+1)%n,15) for k in range(n))
    add_mesh('Healing_Crystal',vs,fs,'heal')
assets['heal_crystal']=finish_asset('heal_crystal',start)

start=len(CURRENT)
stroke('Torch_Bracket',[(0,.03,.15),(0,-.24,.22),(0,-.29,.48)],.035,'metal',None,n=8)
plate('Torch_Backplate',[(-.11,.04,.05),(-.14,.04,.42),(0,.04,.52),(.14,.04,.42),(.11,.04,.05)],'metal',None,ridge=.01)
loft('Torch_Bowl',[(.40,.06,.06,0,-.29),(.52,.14,.14,0,-.29),(.60,.14,.14,0,-.29)],'metal',n=8)
for k in range(5):
    a=k*2*math.pi/5;x=.07*math.cos(a);y=-.29+.07*math.sin(a)
    lock('Flame_Tongue',[(x,y,.56),(x*.6,y,.76),(x+.04,y+.025,.98+random.uniform(-.08,.08))],[.065,.06,.001],.04,'flamecore' if k==2 else 'flame',None)
assets['torch_sconce']=finish_asset('torch_sconce',start)

# Room assembled from the actual exported meshes for honest visual inspection.
def duplicate_asset(key,pos,rot=0,scale=(1,1,1)):
    root,parts=assets[key];new=bpy.data.objects.new(key+'_placed',None);bpy.context.collection.objects.link(new)
    for part in parts:
        cp=part.copy();cp.data=part.data;cp.parent=new;cp.hide_render=False;bpy.context.collection.objects.link(cp)
    new.location=pos;new.rotation_euler.z=rot;new.scale=scale;return new
for root,parts in assets.values():
    root.hide_render=True
    for o in parts:o.hide_render=True
    # Duplicates explicitly re-enable visibility below.
floor=duplicate_asset('stone_floor',(0,0,0),scale=(1.8,1.5,1))
arch=duplicate_asset('portal_arch',(0,2.7,0))
duplicate_asset('runic_pillar',(-2.7,2.6,0));duplicate_asset('runic_pillar',(2.7,2.6,0))
duplicate_asset('stone_wall',(-3.6,.7,0),math.pi/2)
duplicate_asset('stone_wall',(3.6,2.2,0),math.pi/2)
duplicate_asset('key_pedestal',(-2.35,.25,0));duplicate_asset('heal_crystal',(2.35,.55,0))
duplicate_asset('torch_sconce',(-3.35,1.4,1.2),math.pi/2)
duplicate_asset('torch_sconce',(3.35,1.4,1.2),-math.pi/2)
for ob in bpy.data.objects:
    if ob.parent and '_placed' in ob.parent.name:ob.hide_render=False

world=bpy.data.worlds.new('Dungeon_World');bpy.context.scene.world=world;world.use_nodes=True
world.node_tree.nodes['Background'].inputs[0].default_value=(.03,.07,.11,1)
world.node_tree.nodes['Background'].inputs[1].default_value=.5
def area(name,pos,power,col,size,target):
    dat=bpy.data.lights.new(name,'AREA');dat.energy=power;dat.color=col;dat.size=size
    ob=bpy.data.objects.new(name,dat);bpy.context.collection.objects.link(ob);ob.location=pos
    ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
area('Dungeon_Key',(0,-3,6),900,(.47,.75,1),5,(0,1,1))
area('Torch_Left',(-3,1,2.2),400,(1,.40,.10),2,(0,0,1))
area('Torch_Right',(3,1,2.2),400,(1,.55,.20),2,(0,0,1))
area('Portal_Rim',(0,4,2.8),800,(.15,1,.85),3,(0,0,1))
camd=bpy.data.cameras.new('Kit_Camera');cam=bpy.data.objects.new('Kit_Camera',camd);bpy.context.collection.objects.link(cam)
cam.location=(8,-11,8);cam.rotation_euler=(Vector((0,1,1.1))-cam.location).to_track_quat('-Z','Y').to_euler();camd.type='ORTHO';camd.ortho_scale=11.5
s=bpy.context.scene;s.camera=cam;s.render.engine='CYCLES';s.cycles.samples=48;s.cycles.use_denoising=False
s.render.resolution_x=1600;s.render.resolution_y=1100;s.render.resolution_percentage=100;s.render.image_settings.file_format='PNG'
s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
s.render.filepath=str(P/'santuario_kit_piloto.png')
bpy.ops.wm.save_as_mainfile(filepath=str(P/'santuario_kit_piloto.blend'))
if not SKIP_RENDER: bpy.ops.render.render(write_still=True)
print('ROOM_KIT_COMPLETE')
