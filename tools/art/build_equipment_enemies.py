"""Incremental original equipment and enemy silhouettes for the 3D art pilot."""
from pathlib import Path
import os
SOURCE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SOURCE_DIR.parent.parent
P = Path(os.environ.get("RIFT_ART_OUTPUT") or str(PROJECT_ROOT / "generated-art")).expanduser().resolve()
P.mkdir(parents=True, exist_ok=True)
SKIP_RENDER = os.environ.get("RIFT_SKIP_RENDER", "").lower() in ("1", "true", "yes", "on")
# Reuse mesh construction functions, not presentation/export side effects.
exec((SOURCE_DIR/'build_elf_pilot.py').read_text(encoding='utf-8').split('characters=[]')[0])
original_material_names={k:v.name for k,v in M.items()}
bpy.ops.wm.open_mainfile(filepath=str(P/'elfos_eclipse_piloto.blend'))
M={k:bpy.data.materials[n] for k,n in original_material_names.items()}
M['pages']=material('Book_Aged_Pages','#B1A99D',0,.9)
CURRENT=[]

def join_parts(name,parts,rig=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join()
    ob=bpy.context.object;ob.name=name
    bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free()
    if rig:
        ob.parent=rig;m=ob.modifiers.new('Equipment_Rig','ARMATURE');m.object=rig
    return ob

def crystal(name,c,rx,h,mat,bone=None):
    x,y,z=c;vs=[];n=6
    for zz,rr in [(z-h*.35,rx*.6),(z,rx),(z+h*.30,rx*.85)]:
        for i in range(n):
            a=i*2*math.pi/n;vs.append((x+rr*math.cos(a),y+rr*.65*math.sin(a),zz))
    vs.append((x+.012,y,z+h*.7));vs.append((x,y,z-h*.55))
    fs=[]
    for j in range(2):
        for i in range(n):fs.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    for i in range(n):fs.append((12+i,12+(i+1)%n,18));fs.append((i,19,(i+1)%n))
    return add_mesh(name,vs,fs,mat,bone)

def equipment(rig,female=False):
    global CURRENT
    wx=.425 if female else .455;sy=-.094;out=[]
    def collect(name,start):
        ob=join_parts(name,CURRENT[start:],rig);out.append(ob);return ob
    start=len(CURRENT)
    # A drawn, recurved elven bow, not a scaled sword.
    bow=[(wx-.11,sy,.63),(wx+.055,sy,.78),(wx+.065,sy,.93),(wx,sy,1.10),(wx+.065,sy,1.27),(wx+.055,sy,1.43),(wx-.11,sy,1.58)]
    stroke('Bow_Limb',bow,.022,'metal','Hand.L',n=8)
    stroke('Bow_Edge',[(x,y-.024,z) for x,y,z in bow],.006,'edge','Hand.L')
    stroke('Energy_Bowstring',[bow[0],(wx-.10,sy-.004,1.105),bow[-1]],.0025,'rune','Hand.L',n=5)
    for z in [.77,1.43]:crystal('Bow_Rune',(wx+.035,sy-.015,z),.027,.095,'rune','Hand.L')
    collect('Weapon_Bow',start)
    start=len(CURRENT)
    # Long staff with a forked crescent head and a suspended crystal.
    sx=-wx
    stroke('Staff_Core',[(sx,sy,.13),(sx,sy,1.60)],.019,'metal','Hand.R',n=8)
    for zz in [.5,.80,1.2,1.52]:
        loft('Staff_Collar',[(zz-.013,.029,.029,sx,sy),(zz+.013,.029,.029,sx,sy)],'edge','Hand.R',n=8)
    for sign in [-1,1]:
        stroke('Staff_Crown',[(sx,sy,1.55),(sx+sign*.08,sy,1.68),(sx+sign*.09,sy,1.84),(sx+sign*.045,sy,1.91)],.018,'edge','Hand.R',n=6)
    crystal('Staff_Crystal',(sx,sy,1.76),.061,.22,'rune','Hand.R')
    collect('Weapon_Staff',start)
    start=len(CURRENT)
    # Open grimoire: two sloping covers, separated pages, central spine.
    for sign in [-1,1]:
        xx=wx+sign*.065
        plate('Grimoire_Cover',[(wx,sy-.09,1.22),(wx+sign*.15,sy-.035,1.23),(wx+sign*.15,sy-.035,.98),(wx,sy-.09,.96)],'metal','Hand.L',ridge=.006,thickness=.018)
        plate('Book_Pages',[(wx+sign*.015,sy-.106,1.20),(wx+sign*.13,sy-.055,1.21),(wx+sign*.13,sy-.055,1.00),(wx+sign*.015,sy-.106,.985)],'pages','Hand.L',ridge=.002,edge=False,thickness=.008)
        for j in range(5):
            zz=1.04+j*.025
            stroke('Book_Inscription',[(wx+sign*.03,sy-.115,zz),(wx+sign*.09,sy-.09,zz+.006)],.0015,'dark','Hand.L',n=4)
        glyph('Grimoire_Sigil',(wx+sign*.075,sy-.095,1.13),.024,'Hand.L','rune')
    stroke('Book_Spine',[(wx,sy-.097,.96),(wx,sy-.097,1.23)],.011,'gold','Hand.L')
    collect('Weapon_Grimoire',start)
    start=len(CURRENT)
    for i in range(9):
        z=1.03-i*.043;x=-wx+.025*math.sin(i*.8);y=sy+.01*math.sin(i*.6)
        pts=[]
        for k in range(13):
            a=k*2*math.pi/12
            pts.append((x+.015*math.cos(a),y+.009*math.cos(a+(i%2)*math.pi/2),z+.025*math.sin(a)))
        stroke('Shadow_Chain_Link',pts,.0035,'edge','Hand.R',n=5)
    crystal('Chain_End',(-wx+.025*math.sin(8*.8),sy,.60),.031,.10,'rune','Hand.R')
    collect('Weapon_Chains',start)
    start=len(CURRENT)
    # Shield-tower with a pronounced curved keel and border, plus geometric embossing.
    outline=[(wx-.19,sy-.06,1.48),(wx,sy-.13,1.56),(wx+.19,sy-.06,1.48),(wx+.17,sy-.065,.91),(wx,sy-.14,.73),(wx-.17,sy-.065,.91)]
    plate('Tower_Shield',outline,'metal','Hand.L',ridge=.075,thickness=.045)
    stroke('Shield_Ridge',[(wx,sy-.245,1.48),(wx,sy-.25,1.06),(wx,sy-.21,.81)],.008,'edge','Hand.L')
    for sign in [-1,1]:
        stroke('Shield_Leaf',[(wx,sy-.255,1.31),(wx+sign*.11,sy-.17,1.36),(wx+sign*.13,sy-.151,1.09),(wx+sign*.04,sy-.235,1.17)],.005,'edge','Hand.L')
    glyph('Shield_Seal',(wx,sy-.263,1.19),.043,'Hand.L')
    collect('Weapon_Shield',start)
    start=len(CURRENT)
    stroke('Mace_Grip',[(-wx,sy,1.18),(-wx,sy,.67)],.021,'dark','Hand.R',n=8)
    for z in [.98,1.03,1.08,1.13]:
        loft('Mace_Wrap',[(z-.008,.028,.027,-wx,sy),(z+.008,.028,.027,-wx,sy)],'edge','Hand.R',n=8)
    loft('Mace_Head',[(.60,.045,.045,-wx,sy),(.65,.10,.10,-wx,sy),(.79,.10,.10,-wx,sy),(.84,.045,.045,-wx,sy)],'metal2','Hand.R',n=8)
    for k in range(6):
        a=2*math.pi*k/6;x=-wx+.1*math.cos(a);y=sy+.1*math.sin(a)
        crystal('Mace_Flange',(x,y,.72),.035,.14,'edge','Hand.R')
    collect('Weapon_Mace',start)
    for side,sign in [('L',1),('R',-1)]:
        start=len(CURRENT);x=sign*wx;bone='Hand.'+side
        for j in [-1,0,1]:
            xx=x+j*.021
            lock('Claw_Blade',[(xx,sy-.03,1.075),(xx,sy-.045,.98),(xx+sign*.02,sy-.09,.87),(xx+sign*.045,sy-.13,.80)],[.017,.016,.012,.001],.010,'blade',bone)
            stroke('Claw_Rune',[(xx,sy-.056,1.04),(xx,sy-.066,.96),(xx+sign*.02,sy-.108,.88)],.0025,'rune',bone)
        collect('Weapon_Claws_'+side,start)
    return out

def export(rig,objects,path,scale=(.9,.9,.9)):
    rig.location=(0,0,0);rig.rotation_euler=(0,0,math.pi);rig.scale=scale
    bpy.ops.object.select_all(action='DESELECT');rig.select_set(True)
    for o in objects:o.select_set(True)
    bpy.context.view_layer.objects.active=rig;bpy.context.scene.frame_set(1)
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,
        export_animations=True,export_skins=True,export_morph=False,export_animation_mode='ACTIONS',
        export_anim_single_armature=True,export_materials='EXPORT',export_yup=True)
    raw=path.read_bytes();n,typ=struct.unpack_from('<II',raw,12);data=json.loads(raw[20:20+n]);prefix=rig.name+'__'
    data['animations']=[a for a in data.get('animations',[]) if a.get('name','').startswith(prefix)]
    for a in data['animations']:a['name']=a['name'][len(prefix):]
    js=json.dumps(data,separators=(',',':')).encode();js+=b' '*((-len(js))%4);rest=raw[20+n:]
    path.write_bytes(struct.pack('<III',0x46546C67,2,20+len(js)+len(rest))+struct.pack('<II',len(js),0x4E4F534A)+js+rest)
    rig.rotation_euler=(0,0,0);rig.scale=(1,1,1)

def clone_colors(objects,role):
    colors={
     'sentinel':{'cloth':'#193C3B','lining':'#355F5B','hair':'#292629','hairlight':'#51434C','hairshadow':'#171C26','rune':'#F45B65','skin':'#8A848D','edge':'#A88C62','metal':'#263A3D','metal2':'#38514F'},
     'archer':{'cloth':'#35223F','lining':'#56336B','hair':'#292136','hairlight':'#5F4B70','hairshadow':'#1C162B','rune':'#C68BFA','skin':'#A28FAD','edge':'#9476AE','metal':'#332F43','metal2':'#49415B'},
     'veteran':{'cloth':'#302B2A','lining':'#5F5143','hair':'#292725','hairlight':'#48423D','hairshadow':'#211E1D','rune':'#E2B160','skin':'#8C817A','edge':'#BA9660','metal':'#3F3E3C','metal2':'#56534B'},
     'guardian':{'cloth':'#251637','lining':'#573076','hair':'#B5ACCF','hairlight':'#DAD3E8','hairshadow':'#6B5D8B','rune':'#CA80F7','skin':'#A493B5','edge':'#9F83BA','metal':'#342941','metal2':'#4F3D62'},
     'architect':{'cloth':'#121D2F','lining':'#184563','hair':'#141E2E','hairlight':'#29364D','hairshadow':'#101626','rune':'#65E9EF','skin':'#556779','edge':'#6A9EAE','metal':'#25394A','metal2':'#344E5D'},
    }[role]
    by_name={original_material_names[k]:v for k,v in colors.items()}
    cache={}
    for ob in objects:
        for slot in ob.material_slots:
            old=slot.material
            if not old:continue
            if old.name not in cache:
                m=old.copy();m.name=role+'__'+old.name
                if old.name in by_name:
                    c=rgb(by_name[old.name]);m.diffuse_color=(*c,1)
                    bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*c,1)
                    if 'Runes' in old.name:bs.inputs['Emission Color'].default_value=(*c,1)
                cache[old.name]=m
            slot.material=cache[old.name]

def remove_hair(body):
    indices={i for i,m in enumerate(body.data.materials) if m and m.name.startswith('Hair_')}
    bm=bmesh.new();bm.from_mesh(body.data)
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index in indices],context='FACES')
    bm.to_mesh(body.data);bm.free()

def hood(rig,body,role):
    start=len(CURRENT);n=22;vs=[]
    rows=[(1.61,.235,.17),(1.77,.18,.15),(1.97,.15,.14),(2.085,.075,.085)]
    for z,rx,ry in rows:
        for i in range(n):
            a=.55+(2*math.pi-1.1)*i/(n-1);vs.append((rx*math.sin(a),.012-ry*math.cos(a),z))
    fs=[(j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i) for j in range(len(rows)-1) for i in range(n-1)]
    add_mesh('Shadow_Hood',vs,fs,'cloth','Head')
    for side in [0,n-1]:stroke('Hood_Seam',[vs[j*n+side] for j in range(4)],.008,'edge','Head')
    # A narrow forehead point leaves the face and gaze visible.
    plate('Hood_Peak',[(-.075,-.065,2.075),(0,-.15,2.115),(.075,-.065,2.075),(0,-.125,1.965)],'cloth','Head',ridge=.008)
    return join_parts('Costume_Hood',CURRENT[start:],rig)

heroes=[]
for female in [False,True]:
    rig=bpy.data.objects['Rift_Elf_Female' if female else 'Rift_Elf_Male']
    rig.location=(0,0,0);rig.rotation_euler=(0,0,0)
    body=next(o for o in rig.children if o.name.startswith('Elf_'))
    sword=next(o for o in rig.children if o.name.startswith('Weapon_Sword'))
    gear=equipment(rig,female)
    export(rig,[body,sword]+gear,P/('elfa_eclipse_equipped.glb' if female else 'elfo_eclipse_equipped.glb'))
    heroes.append((rig,body,sword,gear))
    rig.hide_render=True
    for ob in [body,sword]+gear:ob.hide_render=True

# Discard presentation meshes so enemy output preview is independent.
for ob in list(bpy.data.objects):
    if ob.type=='MESH' and ob.parent is None:bpy.data.objects.remove(ob,do_unlink=True)
enemies=[]
for role in ['sentinel','archer','veteran','guardian','architect']:
    rig,body,sword=build_elf(False);rig.name='Enemy_'+role
    acts=animate(rig);gear=equipment(rig,False)
    extras=[]
    if role in ['archer','architect']:
        remove_hair(body);extras.append(hood(rig,body,role))
    if role in ['guardian','veteran']:
        start=len(CURRENT)
        # A face-framing crown / visor is geometry, not only a recolour.
        plate('Crown_Forehead',[(-.12,-.085,1.98),(-.06,-.13,2.035),(0,-.155,1.99),(.06,-.13,2.035),(.12,-.085,1.98),(.10,-.11,1.93),(0,-.16,1.96),(-.10,-.11,1.93)],'metal','Head',ridge=.02)
        plate('Nasal_Guard',[(-.022,-.14,1.985),(.022,-.14,1.985),(.015,-.181,1.865),(0,-.185,1.83),(-.015,-.181,1.865)],'metal2','Head',ridge=.015)
        if role=='guardian':
            for sign in [-1,1]:
                lock('Crown_Horn',[(sign*.10,-.015,1.98),(sign*.15,.015,2.12),(sign*.14,.07,2.26)],[.043,.029,.001],.025,'metal','Head')
                glyph('Crown_Rune',(sign*.065,-.139,1.986),.015,'Head')
        extras.append(join_parts('Costume_Corrupted_Helm',CURRENT[start:],rig))
    if role=='architect':
        start=len(CURRENT)
        plate('Architect_Stone_Mask',[(-.10,-.118,1.95),(0,-.15,1.99),(.10,-.118,1.95),(.085,-.134,1.82),(0,-.16,1.77),(-.085,-.134,1.82)],'metal2','Head',ridge=.015,thickness=.015)
        for x in [-.047,.047]:glyph('Mask_Sigil',(x,-.167,1.907),.018,'Head')
        extras.append(join_parts('Costume_Architect_Mask',CURRENT[start:],rig))
    if role=='sentinel':
        start=len(CURRENT)
        for sign in [-1,1]:
            lock('Fallen_Shoulder_Spike',[(sign*.34,.02,1.60),(sign*.40,.02,1.77),(sign*.45,.025,1.85)],[.034,.020,.001],.025,'metal','UpperArm.'+('L' if sign==1 else 'R'))
        extras.append(join_parts('Costume_Fallen_Spurs',CURRENT[start:],rig))
    chosen={
      'sentinel':['Weapon_Sword_Runic'],
      'archer':['Weapon_Bow'],
      'veteran':['Weapon_Shield','Weapon_Mace'],
      'guardian':['Weapon_Sword_Runic'],
      'architect':['Weapon_Staff','Weapon_Grimoire'],
    }[role]
    # Blender uniquifies object names with suffixes, so compare base prefixes.
    selected=[o for o in [sword]+gear if any(o.name.startswith(n) for n in chosen)]
    dropped=[o for o in [sword]+gear if o not in selected]
    for ob in dropped:bpy.data.objects.remove(ob,do_unlink=True)
    objects=[body]+selected+extras
    clone_colors(objects,role)
    scales={'sentinel':(.88,.88,.92),'archer':(.86,.86,.92),'veteran':(1.18,1.05,.96),'guardian':(1.3,1.3,1.42),'architect':(.99,.99,1.12)}
    export(rig,objects,P/('enemy_'+role+'.glb'),scales[role])
    enemies.append((role,rig,objects,scales[role]))

# Contact sheet of the actual enemy meshes, neutral studio lighting retained.
for i,(role,rig,objects,scale) in enumerate(enemies):
    rig.location=((i-2)*1.18,0,0);rig.scale=tuple(s*.72 for s in scale)
    rig.rotation_euler.z=.1
    rig.animation_data.action=next(a for a in bpy.data.actions if a.name==rig.name+'__idle')
floor=material('Preview_Floor','#101B25',.15,.7)
add_mesh('Floor',[(-100,-100,-.015),(100,-100,-.015),(100,100,-.015),(-100,100,-.015)],[(0,1,2,3)],floor)
cam=bpy.context.scene.camera;cam.location=(3.1,-10,3.0)
cam.rotation_euler=(Vector((0,0,.95))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=6.7
s=bpy.context.scene;s.render.resolution_x=1800;s.render.resolution_y=900;s.render.resolution_percentage=100
s.cycles.samples=48;s.cycles.use_denoising=False;s.render.filepath=str(P/'bestiario_piloto.png')
s.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(P/'equipamentos_bestiario_piloto.blend'))
if not SKIP_RENDER: bpy.ops.render.render(write_still=True)
print('EQUIPMENT_AND_ENEMIES_COMPLETE')
