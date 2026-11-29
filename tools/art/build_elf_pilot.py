"""Original mesh study for Andarilho da Fenda. Blender 4.3+, no downloaded assets.

Builds two clothed, armoured elven characters from authored mesh profiles, a shared
deformation skeleton, seven demonstration clips and portable glTF files.
This is an art pilot, not an approved final asset or a complete game.
"""
import bpy, bmesh, math, random, json, struct, os
from mathutils import Vector
from pathlib import Path

SOURCE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SOURCE_DIR.parent.parent
OUT = Path(os.environ.get("RIFT_ART_OUTPUT") or str(PROJECT_ROOT / "generated-art")).expanduser().resolve()
OUT.mkdir(parents=True, exist_ok=True)
SKIP_RENDER = os.environ.get("RIFT_SKIP_RENDER", "").lower() in ("1", "true", "yes", "on")
random.seed(23)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for d in list(bpy.data.materials): bpy.data.materials.remove(d)

def rgb(h):
    h=h.lstrip('#'); vals=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(((v+.055)/1.055)**2.4 if v>.04045 else v/12.92 for v in vals)

def material(name, color, metallic=0., rough=.55, emission=0.):
    m=bpy.data.materials.new(name); m.diffuse_color=(*rgb(color),1); m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*rgb(color),1)
    bs.inputs['Metallic'].default_value=metallic; bs.inputs['Roughness'].default_value=rough
    if emission:
        bs.inputs['Emission Color'].default_value=(*rgb(color),1)
        bs.inputs['Emission Strength'].default_value=emission
    return m

M={
 'cloth':material('Cloth_Primary_Eclipse','#122D3E',0,.8),
 'lining':material('Cloth_Lining_Petrol','#20586A',0,.8),
 'leather':material('Leather_Graphite','#152029',0,.8),
 'metal':material('Armor_Obsidian','#273541',.72,.34),
 'metal2':material('Armor_Faceted_Blue','#354B59',.7,.42),
 'edge':material('Engraving_Silver_Teal','#7198A5',.8,.33),
 'dark':material('Ink_Inlays','#080F18',0,.6),
 'rune':material('Runes_Ice_Cyan','#5EEAD4',.1,.3,1.4),
 'hair':material('Hair_Silver','#B9CED5',.1,.65),
 'hairlight':material('Hair_Highlight','#E1E7E5',.08,.65),
 'hairshadow':material('Hair_Shadow','#6B8794',.05,.7),
 'skin':material('Skin_Ashen_Elf','#C2B3AD',0,.72),
 'lip':material('Skin_Lip_Ear','#7A6367',0,.74),
 'blade':material('Blade_Satin_Silver','#A4C6D1',.8,.28),
 'gold':material('Buckle_Antique_Silver','#537384',.82,.35),
}
CURRENT=[]

def add_mesh(name, vs, fs, mat, bone=None, smooth=False, bevel=0):
    mesh=bpy.data.meshes.new(name+'_Mesh'); mesh.from_pydata(vs,[],fs); mesh.update()
    obj=bpy.data.objects.new(name,mesh); bpy.context.collection.objects.link(obj)
    obj.data.materials.append(M[mat] if isinstance(mat,str) else mat)
    if bone:
        g=obj.vertex_groups.new(name=bone); g.add(list(range(len(vs))),1.0,'REPLACE')
    if smooth:
        for f in mesh.polygons: f.use_smooth=True
    if bevel:
        mod=obj.modifiers.new('Crafted_Edge','BEVEL'); mod.width=bevel; mod.segments=2
        bpy.context.view_layer.objects.active=obj; obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier=mod.name); obj.select_set(False)
    CURRENT.append(obj)
    return obj

def loft(name, rows, mat, bone=None, n=12, smooth=False):
    # Rows: z, x radius, depth radius, center x, center y.
    vs=[]
    for z,rx,ry,cx,cy in rows:
        for i in range(n):
            a=2*math.pi*i/n
            vs.append((cx+rx*math.sin(a),cy-ry*math.cos(a),z))
    fs=[]
    for j in range(len(rows)-1):
        for i in range(n): fs.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    fs.append(tuple(reversed(range(n)))); fs.append(tuple((len(rows)-1)*n+i for i in range(n)))
    return add_mesh(name,vs,fs,mat,bone,smooth)

def stroke(name, pts, radius, mat, bone=None, n=6):
    vs=[]; pts=[Vector(p) for p in pts]
    for i,p in enumerate(pts):
        tangent=pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]
        tangent.normalize(); axis=Vector((0,1,0))
        if abs(tangent.dot(axis))>.95: axis=Vector((1,0,0))
        u=tangent.cross(axis).normalized(); v=tangent.cross(u).normalized()
        for k in range(n):
            a=2*math.pi*k/n; vs.append(tuple(p+radius*(u*math.cos(a)+v*math.sin(a))))
    fs=[]
    for j in range(len(pts)-1):
        for k in range(n): fs.append((j*n+k,j*n+(k+1)%n,(j+1)*n+(k+1)%n,(j+1)*n+k))
    fs.append(tuple(reversed(range(n)))); fs.append(tuple((len(pts)-1)*n+k for k in range(n)))
    return add_mesh(name,vs,fs,mat,bone)

def plate(name, outline, mat, bone=None, ridge=.025, edge=True, thickness=.012):
    vs=[tuple(p) for p in outline]; c=sum((Vector(p) for p in outline),Vector())/len(outline)
    c.y-=ridge; vs.append(tuple(c)); n=len(outline)
    fs=[(i,(i+1)%n,n) for i in range(n)]
    back=len(vs); vs.extend([(p[0],p[1]+thickness,p[2]) for p in outline])
    fs.append(tuple(back+i for i in reversed(range(n))))
    fs.extend([(i,back+i,back+(i+1)%n,(i+1)%n) for i in range(n)])
    ob=add_mesh(name,vs,fs,mat,bone)
    if edge:
        stroke(name+'_Inlaid_Edge',[(p[0],p[1]-.005,p[2]) for p in outline]+[(outline[0][0],outline[0][1]-.005,outline[0][2])],.0045,'edge',bone)
    return ob

def lock(name, points, widths, depth, mat, bone='Head'):
    orig=[Vector(p) for p in points]; ps=[]; ws=[]
    # Subdivided Catmull-Rom ribbon profiles keep hair swept rather than saw-toothed.
    for j in range(len(orig)-1):
        p0=orig[max(0,j-1)];p1=orig[j];p2=orig[j+1];p3=orig[min(len(orig)-1,j+2)]
        for k in range(4):
            t=k/4
            ps.append(.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t))
            ws.append(widths[j]*(1-t)+widths[j+1]*t)
    ps.append(orig[-1]);ws.append(widths[-1]);widths=ws
    vs=[]; n=6
    for i,p in enumerate(ps):
        t=(ps[min(i+1,len(ps)-1)]-ps[max(i-1,0)]).normalized()
        u=t.cross(Vector((0,1,0))).normalized()
        if u.length<.1: u=Vector((1,0,0))
        v=t.cross(u).normalized()
        for k in range(n):
            a=2*math.pi*k/n
            vs.append(tuple(p+u*widths[i]*math.cos(a)+v*depth*(max(widths[i],.001)/max(widths))*math.sin(a)))
    fs=[]
    for j in range(len(ps)-1):
        for k in range(n): fs.append((j*n+k,j*n+(k+1)%n,(j+1)*n+(k+1)%n,(j+1)*n+k))
    fs+=[tuple(reversed(range(n))),tuple((len(ps)-1)*n+k for k in range(n))]
    return add_mesh(name,vs,fs,mat,bone,smooth=name.startswith(('Swept_Hair','Temple_Lock','Nape_Hair','Fringe','Long_Hair')))

def glyph(name, center, size, bone='Spine', mat='rune'):
    x,y,z=center
    stroke(name,[(x-size,y,z),(x,y,z+size*.65),(x+size,y,z),(x,y,z-size*1.1),(x-size,y,z)],.0027,mat,bone,n=5)
    stroke(name+'_Stem',[(x,y,z+size*.65),(x,y,z-size*1.5)],.002,mat,bone,n=5)

def create_rig(female):
    bpy.ops.object.armature_add(enter_editmode=True,location=(0,0,0))
    rig=bpy.context.object; rig.name='Rift_Elf_Female' if female else 'Rift_Elf_Male'
    eb=rig.data.edit_bones
    for b in list(eb): eb.remove(b)
    shoulder=.255 if female else .285
    bones={
      'Root':((0,0,0),(0,0,.20),None),
      'Hips':((0,0,.94),(0,0,1.12),'Root'),
      'Spine':((0,0,1.12),(0,0,1.45),'Hips'),
      'Chest':((0,0,1.45),(0,0,1.64),'Spine'),
      'Neck':((0,0,1.64),(0,0,1.76),'Chest'),
      'Head':((0,0,1.76),(0,0,2.04),'Neck'),
      'Cape':((0,.14,1.62),(0,.26,.65),'Chest'),
    }
    for s,sign in [('L',1),('R',-1)]:
        bones.update({
          'UpperArm.'+s:((sign*shoulder,0,1.58),(sign*(shoulder+.115),-.015,1.31),'Chest'),
          'Forearm.'+s:((sign*(shoulder+.115),-.015,1.31),(sign*(shoulder+.17),-.055,1.10),'UpperArm.'+s),
          'Hand.'+s:((sign*(shoulder+.17),-.055,1.10),(sign*(shoulder+.18),-.075,.98),'Forearm.'+s),
          'Thigh.'+s:((sign*.125,0,1.03),(sign*.145,-.012,.58),'Hips'),
          'Shin.'+s:((sign*.145,-.012,.58),(sign*.16,.005,.15),'Thigh.'+s),
          'Foot.'+s:((sign*.16,.005,.15),(sign*.16,-.18,.055),'Shin.'+s),
        })
    for name,(h,t,parent) in bones.items():
        b=eb.new(name); b.head=h; b.tail=t
        if parent: b.parent=eb[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    rig.show_in_front=True
    return rig,shoulder

def build_elf(female=False):
    global CURRENT
    CURRENT=[]
    rig,shoulder=create_rig(female)
    waist=.165 if female else .185; chest=.232 if female else .255
    # Sculpted cloth under armour: all profiles are authored meshes.
    torso=loft('Tailored_Undercoat',[
      (.99,.19,.115,0,0),(1.08,.205,.125,0,0),(1.18,waist,.115,0,0),
      (1.32,waist+.015,.135,0,0),(1.46,chest,.14,0,0),(1.56,chest+.015,.13,0,0),
      (1.64,.17,.105,0,.005)],'leather','Spine',n=16,smooth=True)
    loft('Neck',[(1.62,.074,.066,0,.005),(1.78,.075,.065,0,0)],'skin','Neck',n=12)
    # Trousers and articulated greaves.
    for side,sign in [('L',1),('R',-1)]:
        x=lambda v:sign*v
        loft('Trousers_'+side,[(1.06,.105,.11,x(.12),0),(.94,.113,.109,x(.132),0),(.78,.087,.089,x(.143),0),(.6,.072,.075,x(.145),-.012)],'leather','Thigh.'+side,n=12,smooth=True)
        loft('Boot_Cuff_'+side,[(.62,.08,.08,x(.145),-.012),(.53,.083,.077,x(.15),0),(.29,.061,.065,x(.16),.005),(.12,.061,.071,x(.16),-.005)],'metal','Shin.'+side,n=12)
        loft('Shaped_Boot_'+side,[(.035,.078,.15,x(.16),-.09),(.085,.08,.15,x(.16),-.09),(.15,.063,.10,x(.16),-.03),(.21,.058,.071,x(.16),.005)],'leather','Foot.'+side,n=12)
        # Pointed sabatons and shin shield.
        plate('Sabatons_'+side,[(x(.08),-.235,.07),(x(.16),-.275,.055),(x(.24),-.235,.07),(x(.22),-.13,.15),(x(.16),-.09,.20),(x(.1),-.13,.15)],'metal2','Foot.'+side,ridge=.009)
        plate('Greave_'+side,[(x(.075),-.077,.50),(x(.145),-.10,.60),(x(.225),-.077,.50),(x(.205),-.073,.29),(x(.16),-.09,.19),(x(.115),-.073,.29)],'metal','Shin.'+side,ridge=.023)
        stroke('Greave_Ridge_'+side,[(x(.145),-.125,.56),(x(.153),-.103,.36),(x(.16),-.103,.22)],.004,'edge','Shin.'+side)
        plate('Knee_'+side,[(x(.068),-.087,.6),(x(.145),-.12,.67),(x(.225),-.087,.6),(x(.145),-.125,.53)],'metal2','Thigh.'+side,ridge=.02)
        # Thigh overlap armour forms long pointed elven plates.
        plate('Tasset_'+side,[(x(.03),-.13,1.08),(x(.19),-.133,1.115),(x(.27),-.10,.95),(x(.19),-.13,.77),(x(.08),-.14,.93)],'metal','Hips',ridge=.025)
        stroke('Tasset_Engraving_'+side,[(x(.07),-.164,1.045),(x(.17),-.167,1.065),(x(.22),-.145,.95),(x(.18),-.155,.85)],.003,'edge','Hips')
    # Long split coat panels, layered with sculpted folds.
    for side,sign in [('L',1),('R',-1)]:
        outline=[(sign*.02,-.128,1.13),(sign*.19,-.114,1.13),(sign*.23,-.112,.98),(sign*.30,-.095,.57),(sign*.14,-.15,.72),(sign*.08,-.16,.59),(sign*.015,-.155,.9)]
        plate('Coat_Tail_'+side,outline,'cloth','Hips',ridge=.01,edge=False,thickness=.007)
        stroke('Coat_Tail_Hem_'+side,[outline[i] for i in [1,2,3,4,5,6]],.006,'lining','Hips')
    # Breastplate: central raised keel and layered upper segment.
    plate('Cuirass_Lower',[(-.18,-.13,1.36),(0,-.185,1.40),(.18,-.13,1.36),(.16,-.14,1.19),(0,-.165,1.105),(-.16,-.14,1.19)],'metal','Spine',ridge=.033)
    plate('Cuirass_Upper',[(-chest,-.105,1.55),(-.11,-.147,1.61),(0,-.157,1.55),(.11,-.147,1.61),(chest,-.105,1.55),(.185,-.158,1.41),(0,-.19,1.35),(-.185,-.158,1.41)],'metal2','Chest',ridge=.04)
    # Inlaid raised flowing filigree.
    for sign in [-1,1]:
        stroke('Breastplate_Leaf',[(sign*.03,-.205,1.46),(sign*.09,-.20,1.52),(sign*.17,-.159,1.53),(sign*.205,-.137,1.48),(sign*.15,-.181,1.44),(sign*.09,-.206,1.46)],.0032,'edge','Chest')
        stroke('Abdominal_Filigree',[(sign*.035,-.199,1.34),(sign*.10,-.185,1.28),(sign*.115,-.178,1.21),(sign*.06,-.192,1.24),(sign*.035,-.199,1.34)],.003,'edge','Spine')
    glyph('Chest_Seal',(0,-.235,1.48),.024,'Chest')
    # Broad leather belt, buckle and straps.
    loft('Belt',[(1.08,.207,.14,0,0),(1.135,.20,.141,0,0)],'dark','Hips',n=16)
    plate('Belt_Clasp',[(-.047,-.154,1.139),(.047,-.154,1.139),(.058,-.158,1.10),(0,-.174,1.058),(-.058,-.158,1.10)],'gold','Hips',ridge=.015)
    glyph('Buckle_Sigil',(0,-.192,1.103),.018,'Hips')
    # Arms, gauntlets, asymmetrical shoulders.
    for side,sign in [('L',1),('R',-1)]:
        sx=sign*shoulder; ex=sign*(shoulder+.115); wx=sign*(shoulder+.17)
        loft('Sleeve_Upper_'+side,[(1.61,.085,.09,sx,0),(1.49,.087,.087,sign*(shoulder+.04),0),(1.36,.066,.066,ex,-.01),(1.30,.062,.062,ex,-.015)],'cloth','UpperArm.'+side,n=12,smooth=True)
        loft('Sleeve_Lower_'+side,[(1.31,.063,.064,ex,-.015),(1.20,.060,.062,sign*(shoulder+.14),-.035),(1.10,.043,.044,wx,-.055)],'leather','Forearm.'+side,n=10)
        # Bracers have elongated shield faces, ridged knuckle protection.
        plate('Elven_Vambrace_'+side,[(ex-sign*.07,-.077,1.30),(ex+sign*.065,-.077,1.32),(wx+sign*.052,-.107,1.12),(wx,-.124,1.06),(wx-sign*.047,-.107,1.12)],'metal2','Forearm.'+side,ridge=.026)
        for j in [-1,1]:
            stroke('Vambrace_Filigree_'+side,[(wx+j*.021,-.139,1.12),(wx+j*.027,-.137,1.20),(ex+j*.035,-.108,1.27)],.0029,'edge','Forearm.'+side)
        glyph('Vambrace_Rune_'+side,(sign*(shoulder+.148),-.139,1.21),.016,'Forearm.'+side)
        loft('Glove_'+side,[(1.12,.041,.045,wx,-.055),(1.075,.045,.049,wx,-.064),(.998,.039,.038,wx+sign*.01,-.068)],'leather','Hand.'+side,n=10)
        for finger in range(4):
            fx=wx+sign*((finger-1.5)*.018)
            lock('Finger_'+side+str(finger),[(fx,-.083,1.045),(fx,-.10,1.006),(fx,-.08,.982)],[.010,.010,.004],.009,'metal','Hand.'+side)
        # Layered articulated pauldrons; heavier on left.
        rows=3 if side=='L' else 2
        for j in range(rows):
            x0=sx+sign*(.025+j*.022); z0=1.635-j*.063; w=.13-j*.008
            plate('Pauldron_'+side+str(j),[(x0-sign*w,-.06,z0),(x0-sign*.05,-.115,z0+.045),(x0+sign*.105,-.09,z0+.012),(x0+sign*(w+.035),-.05,z0-.085),(x0+sign*.04,-.13,z0-.105),(x0-sign*.07,-.12,z0-.055)],'metal' if j%2 else 'metal2','UpperArm.'+side,ridge=.015)
        glyph('Shoulder_Insignia_'+side,(sx,-.151,1.615),.021,'UpperArm.'+side,mat='edge')
    # Collar: irregular rings give a wrapped, folded fabric silhouette.
    n=20; vs=[]
    for j,(z,rx,ry) in enumerate([(1.595,.16,.13),(1.625,.20,.15),(1.675,.175,.13),(1.735,.135,.105)]):
        for i in range(n):
            a=2*math.pi*i/n
            vs.append((rx*math.sin(a),-.008-ry*math.cos(a),z+.009*math.sin(3*a+j)))
    fs=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(3) for i in range(n)]
    add_mesh('Wrapped_High_Scarf',vs,fs,'cloth','Chest')
    for z,rx,ry in [(1.625,.195,.15),(1.664,.172,.137)]:
        stroke('Scarf_Fold',[(rx*math.sin(i*2*math.pi/26),-.012-ry*math.cos(i*2*math.pi/26),z+.009*math.sin(i*.7)) for i in range(27)],.006,'lining','Chest')
    plate('Scarf_Front_Tail',[(-.16,-.135,1.645),(-.20,-.15,1.56),(-.11,-.194,1.33),(-.04,-.212,1.23),(-.06,-.192,1.45),(-.10,-.172,1.62)],'cloth','Chest',ridge=.009,edge=False)
    # One continuous cloak surface, animated by Cape bone, with jagged hem.
    cols=16; rows=10; vs=[]
    for j in range(rows):
        t=j/(rows-1)
        for i in range(cols):
            u=i/(cols-1); a=(u-.5)*1.95
            width=.255+.26*t; xx=math.sin(a)*width-.08*t
            yy=.11+.23*t+.065*math.cos(a)+.035*math.sin(u*math.pi*7)*(0.3+t)
            zz=1.63-1.13*t
            if j==rows-1: zz+= [0,.06,-.025,.09,.025,-.05,.04,.1,.02,-.07,.07,0,.08,-.03,.035,0][i]
            vs.append((xx,yy,zz))
    fs=[(j*cols+i,j*cols+i+1,(j+1)*cols+i+1,(j+1)*cols+i) for j in range(rows-1) for i in range(cols-1)]
    cape=add_mesh('Asymmetric_Tattered_Cape',vs,fs,'cloth',None,smooth=True)
    # Weighted upper seam anchored to chest, lower cloth follows cape motion.
    g0=cape.vertex_groups.new(name='Chest'); g1=cape.vertex_groups.new(name='Cape')
    for vi in range(len(vs)):
        t=(vi//cols)/(rows-1); w=min(1,t*2)
        if w<1:g0.add([vi],1-w,'REPLACE')
        if w>0:g1.add([vi],w,'REPLACE')
    sol=cape.modifiers.new('Cloth_Thickness','SOLIDIFY');sol.thickness=.006
    bpy.context.view_layer.objects.active=cape;bpy.ops.object.modifier_apply(modifier=sol.name)
    stroke('Cape_Hem',[vs[(rows-1)*cols+i] for i in range(cols)],.005,'lining','Cape')
    # Head with authored angular jaw/cheek topology.
    fw=.93 if female else 1.0
    loft('Elven_Face',[(1.755,.041*fw,.043,0,-.016),(1.78,.075*fw,.074,0,-.01),(1.825,.104*fw,.09,0,.003),(1.865,.126*fw,.112,0,.005),(1.91,.123*fw,.108,0,.003),(1.96,.117*fw,.095,0,.005),(2.004,.091*fw,.077,0,.01),(2.025,.04,.045,0,.012)],'skin','Head',n=16)
    # Brow, cheek, angular elongated nose and subtle lip mesh.
    add_mesh('Nose',[(-.018,-.102,1.918),(.018,-.102,1.918),(-.017,-.137,1.852),(.017,-.137,1.852),(0,-.161,1.852),(0,-.136,1.925),(0,-.13,1.84)],[(0,1,5),(0,5,4,2),(1,3,4,5),(2,4,6),(3,6,4),(2,6,3)],'skin','Head')
    plate('Mouth',[(-.032,-.098,1.818),(0,-.112,1.821),(.032,-.098,1.818),(0,-.111,1.812)],'lip','Head',ridge=.001,edge=False,thickness=.001)
    for side,sign in [('L',1),('R',-1)]:
        # Long elf ear with inner recessed triangular anatomy.
        vv=[(sign*.105,.005,1.88),(sign*.135,.015,1.945),(sign*.29,.034,2.005),(sign*.207,.019,1.885),(sign*.135,.014,1.854),(sign*.17,-.014,1.912),(sign*.17,.045,1.912)]
        ff=[(0,1,5),(1,2,5),(2,3,5),(3,4,5),(4,0,5),(0,6,1),(1,6,2),(2,6,3),(3,6,4),(4,6,0)]
        add_mesh('Pointed_Ear_'+side,vv,ff,'skin','Head')
        add_mesh('Ear_Inner_'+side,[(sign*.139,-.009,1.894),(sign*.154,-.004,1.935),(sign*.253,.018,1.98),(sign*.193,-.001,1.902)],[(0,1,2,3)],'lip','Head')
        # Slender dark eye shapes, pale iris highlights, brows and cheek rune.
        eye=[(sign*.028,-.104,1.903),(sign*.052,-.113,1.915),(sign*.091,-.09,1.914),(sign*.099,-.086,1.907),(sign*.07,-.108,1.895),(sign*.044,-.114,1.895)]
        add_mesh('Ink_Eye_'+side,eye,[tuple(range(6))],'dark','Head')
        iris=[(sign*.049,-.116,1.906),(sign*.062,-.116,1.91),(sign*.076,-.109,1.906),(sign*.063,-.116,1.899)]
        add_mesh('Cyan_Eye_'+side,iris,[(0,1,2,3)],'rune','Head')
        stroke('Brow_'+side,[(sign*.027,-.109,1.928),(sign*.061,-.113,1.931),(sign*.102,-.083,1.933)],.006,'hairshadow','Head')
        stroke('Cheek_Rune_'+side,[(sign*.073,-.112,1.887),(sign*.067,-.116,1.874),(sign*.085,-.108,1.858),(sign*.075,-.116,1.845)],.0032,'rune','Head',n=5)
    glyph('Forehead_Mark',(0,-.098,1.956),.019,'Head')
    # Hair scalp is custom loft, covered with designed swept locks.
    loft('Hair_Base',[(1.945,.122,.102,0,.006),(1.985,.123,.11,0,.011),(2.04,.093,.092,0,.028),(2.064,.042,.056,-.015,.032)],'hairshadow','Head',n=16)
    for i in range(14):
        a=-1.4+i*.19; x=.105*math.sin(a); yy=-.075*math.cos(a)+.024
        root=(x+.035,yy,2.003+.019*math.cos(a))
        top=(x-.005,yy+.005,2.062+.009*math.cos(i))
        mid=(x-.071,yy+.052,2.052)
        tip=(x-.140,yy+.105,1.995-.016*math.sin(i*.8))
        if female:
            top=(x-.005,yy+.005,2.045+.007*math.cos(i));mid=(x-.049,yy+.055,2.033)
        lock('Swept_Hair_'+str(i),[root,top,mid,tip],[.030,.033,.022,.001],.016,['hair','hairlight','hairshadow'][i%3])
    # Framing locks: swept over brow, around ears, and down nape.
    for sign in [-1,1]:
        for k in range(4):
            root=(sign*(.078+.014*k),-.035+k*.021,1.998)
            mid=(sign*(.126+.009*k),-.032+k*.023,1.936)
            tip=(sign*(.128+.016*k),.01+k*.024,1.83-(.12 if female else .0)-.014*k)
            lock('Temple_Lock', [root,mid,tip],[.029,.025,.001],.015,'hairlight' if k%2 else 'hair')
    for i in range(7):
        x=(i-3)*.034
        lock('Fringe',[(x+.055,-.058,2.028),(x+.012,-.107,1.994),(x-.032,-.116,1.945+.015*math.sin(i))],[.026,.027,.001],.014,'hairlight' if i%3==0 else 'hair')
    for i in range(10):
        a=-1.2+i*.26; x=.105*math.sin(a)
        length=.42 if female else .14
        lock('Nape_Hair',[(x,.085,1.98),(x*1.3,.126,1.88),(x*1.7,.155,1.85-length)],[.029,.032,.001],.019,'hair' if i%2 else 'hairshadow')
    if female:
        for sign in [-1,1]:
            for k in range(4):
                lock('Long_Hair',[(sign*.103,.018+k*.025,1.985),(sign*(.147+k*.012),.04+k*.02,1.86),(sign*(.18+k*.018),.08+k*.019,1.69),(sign*(.16+k*.018),.11+k*.022,1.55)],
                   [.026,.030,.027,.001],.015,'hairlight' if k%2 else 'hair')
    # Embossed cloak clasp below the right collarbone.
    plate('Cloak_Clasp',[(-.15,-.155,1.60),(-.10,-.175,1.615),(-.075,-.183,1.57),(-.11,-.177,1.54)],'gold','Chest',ridge=.014)
    # Sword held point-down. Its profile has a raised fuller, dark inlay and rune strip.
    sword_x=-(shoulder+.18); sy=-.094; hand='Hand.R'
    loft('Sword_Grip',[(1.03,.019,.017,sword_x,sy),(1.16,.021,.018,sword_x,sy),(1.20,.015,.015,sword_x,sy)],'dark',hand,n=8)
    for z in [1.05,1.075,1.10,1.125,1.15]:
        stroke('Grip_Wrap',[(sword_x-.019,sy-.018,z),(sword_x+.019,sy-.018,z+.012)],.003,'edge',hand)
    plate('Sword_Guard',[(sword_x-.14,sy-.01,1.05),(sword_x-.09,sy-.015,1.083),(sword_x-.04,sy-.02,1.054),(sword_x,sy-.025,1.066),(sword_x+.04,sy-.02,1.054),(sword_x+.09,sy-.015,1.083),(sword_x+.14,sy-.01,1.05),(sword_x+.07,sy-.015,1.018),(sword_x,sy-.02,1.031),(sword_x-.07,sy-.015,1.018)],'edge',hand,ridge=.012,edge=False)
    plate('Runic_Blade',[(sword_x-.043,sy,1.03),(sword_x+.043,sy,1.03),(sword_x+.052,sy,.96),(sword_x+.031,sy,.40),(sword_x,sy,.245),(sword_x-.031,sy,.40),(sword_x-.052,sy,.96)],'blade',hand,ridge=.027,edge=False,thickness=.022)
    plate('Blade_Fuller',[(sword_x-.018,sy-.029,1.01),(sword_x+.018,sy-.029,1.01),(sword_x+.012,sy-.029,.45),(sword_x,sy-.029,.34),(sword_x-.012,sy-.029,.45)],'metal',hand,ridge=.001,edge=False,thickness=.002)
    for z in [.91,.82,.73,.64,.55]: glyph('Blade_Rune',(sword_x,sy-.035,z),.010,hand)
    glyph('Pommel_Gem',(sword_x,sy-.022,1.19),.018,hand)
    # Weapon stays separate so runtime can change class equipment without hiding a hand.
    weapon_prefixes=('Sword_','Runic_Blade','Blade_','Pommel_','Grip_')
    weapon_parts=[o for o in CURRENT if o.name.startswith(weapon_prefixes)]
    body_parts=[o for o in CURRENT if o not in weapon_parts]
    bpy.ops.object.select_all(action='DESELECT')
    for o in weapon_parts:o.select_set(True)
    bpy.context.view_layer.objects.active=weapon_parts[0]
    bpy.ops.object.join();weapon=bpy.context.object;weapon.name='Weapon_Sword_Runic'
    weapon.parent=rig; wm=weapon.modifiers.new('Weapon_Rig','ARMATURE');wm.object=rig
    # Consolidate costume and anatomy to one skinned mesh: material slots remain named.
    bpy.ops.object.select_all(action='DESELECT')
    for o in body_parts:o.select_set(True)
    bpy.context.view_layer.objects.active=body_parts[0]
    bpy.ops.object.join(); body=bpy.context.object
    body.name='Elf_Female_AuthoredMesh' if female else 'Elf_Male_AuthoredMesh'
    bm=bmesh.new();bm.from_mesh(body.data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(body.data);bm.free()
    body.parent=rig
    mod=body.modifiers.new('Deformation_Rig','ARMATURE');mod.object=rig
    # Bone and clipping quality remains subject to in-engine review.
    return rig,body,weapon

def animate(rig):
    rig.animation_data_create()
    clips=[('idle',60),('run',24),('attack_01',24),('dash',18),('jump',30),('hit',18),('death',44)]
    created=[]
    for clip,frames in clips:
        act=bpy.data.actions.new(rig.name+'__'+clip);rig.animation_data.action=act
        for f in range(1,frames+1,2):
            t=(f-1)/(frames-1); ph=2*math.pi*t
            for pb in rig.pose.bones:pb.rotation_mode='XYZ';pb.rotation_euler=(0,0,0);pb.location=(0,0,0)
            p=rig.pose.bones
            p['Cape'].rotation_euler.x=.025*math.sin(ph)
            if clip=='idle':
                p['Spine'].rotation_euler.x=.012*math.sin(ph)
                p['Chest'].rotation_euler.x=.01*math.sin(ph+.5)
                p['Head'].rotation_euler.z=.025*math.sin(ph*.5)
            elif clip=='run':
                for side,sgn in [('L',1),('R',-1)]:
                    a=math.sin(ph)*sgn
                    p['Thigh.'+side].rotation_euler.x=.48*a
                    p['Shin.'+side].rotation_euler.x=.62*max(0,-a)
                    p['UpperArm.'+side].rotation_euler.x=-.40*a
                    p['Forearm.'+side].rotation_euler.x=-.22
                p['Hips'].location.y=.025*math.sin(ph*2)
                p['Spine'].rotation_euler.x=.10
                p['Cape'].rotation_euler.x=-.12+.045*math.sin(ph)
            elif clip=='attack_01':
                sweep=math.sin(math.pi*t)
                p['Chest'].rotation_euler.y=.43*math.sin(ph)
                p['UpperArm.R'].rotation_euler.x=-1.0*sweep
                p['UpperArm.R'].rotation_euler.z=-.50*math.sin(ph)
                p['Forearm.R'].rotation_euler.x=-.5*sweep
                p['Hand.R'].rotation_euler.x=.25*sweep
                p['UpperArm.L'].rotation_euler.x=.23*sweep
                p['Thigh.L'].rotation_euler.x=-.15*sweep
            elif clip=='dash':
                k=math.sin(math.pi*t)
                p['Spine'].rotation_euler.x=.36*k;p['Chest'].rotation_euler.x=.16*k
                p['Thigh.L'].rotation_euler.x=-.43*k;p['Shin.L'].rotation_euler.x=.6*k
                p['Thigh.R'].rotation_euler.x=.35*k;p['UpperArm.R'].rotation_euler.x=.30*k
                p['Cape'].rotation_euler.x=-.30*k
            elif clip=='jump':
                k=math.sin(math.pi*t)
                p['Thigh.L'].rotation_euler.x=-.30*k;p['Shin.L'].rotation_euler.x=.55*k
                p['Thigh.R'].rotation_euler.x=-.18*k;p['Shin.R'].rotation_euler.x=.38*k
                p['UpperArm.L'].rotation_euler.z=-.24*k;p['UpperArm.R'].rotation_euler.z=.24*k
                p['Cape'].rotation_euler.x=.12*k
            elif clip=='hit':
                k=math.sin(math.pi*t);p['Spine'].rotation_euler.x=-.19*k;p['Head'].rotation_euler.x=-.12*k
                p['UpperArm.L'].rotation_euler.x=-.18*k
            elif clip=='death':
                k=min(1,t*1.5);p['Hips'].location.y=-.27*k
                p['Spine'].rotation_euler.x=.85*k;p['Head'].rotation_euler.x=.33*k
                p['Thigh.L'].rotation_euler.x=-.7*k;p['Shin.L'].rotation_euler.x=1.2*k
                p['Thigh.R'].rotation_euler.x=-.6*k;p['Shin.R'].rotation_euler.x=1.1*k
                p['UpperArm.R'].rotation_euler.x=.25*k;p['Cape'].rotation_euler.x=.45*k
            for pb in rig.pose.bones:
                pb.keyframe_insert(data_path='rotation_euler',frame=f,group=pb.name)
                pb.keyframe_insert(data_path='location',frame=f,group=pb.name)
        act.use_fake_user=True;created.append(act)
    rig.animation_data.action=created[0]
    bpy.context.scene.frame_set(1)
    return created

characters=[]
for female in [False,True]:
    rig,body,weapon=build_elf(female);actions=animate(rig)
    # Export only the selected character at origin; common axes are transformed by glTF.
    bpy.ops.object.select_all(action='DESELECT');rig.select_set(True);body.select_set(True);weapon.select_set(True)
    bpy.context.view_layer.objects.active=rig
    name='elfa_eclipse' if female else 'elfo_eclipse'
    # Blender -Y facing is +Z in glTF. Turn around to deliver Godot -Z forward.
    rig.rotation_euler.z=math.pi;rig.scale=(.90,.90,.90)
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',use_selection=True,
      export_animations=True,export_skins=True,export_morph=False,export_animation_mode='ACTIONS',
      export_anim_single_armature=True,export_materials='EXPORT',export_yup=True)
    # Single-armature action export also discovers compatible actions from the other
    # character. Retain exactly this character's seven clips and stable runtime names.
    path=OUT/(name+'.glb');raw=path.read_bytes(); jl,jt=struct.unpack_from('<II',raw,12)
    data=json.loads(raw[20:20+jl]);prefix=rig.name+'__'
    data['animations']=[a for a in data.get('animations',[]) if a.get('name','').startswith(prefix)]
    for a in data['animations']:a['name']=a['name'][len(prefix):]
    js=json.dumps(data,separators=(',',':')).encode();js+=b' '*((-len(js))%4)
    remaining=raw[20+jl:]
    path.write_bytes(struct.pack('<III',0x46546C67,2,20+len(js)+len(remaining))+struct.pack('<II',len(js),0x4E4F534A)+js+remaining)
    rig.rotation_euler.z=0;rig.scale=(1,1,1)
    characters.append((rig,body,weapon,actions))

# Studio presentation: objects in GLBs are unaffected by these display transforms.
for i,(rig,body,weapon,acts) in enumerate(characters):
    rig.location.x=(-.67 if i==0 else .67)
    rig.rotation_euler.z=(-.08 if i==0 else .08)
    rig.animation_data.action=acts[0]

stone=material('Stage_Basalt','#132430',.25,.58)
trim=material('Stage_Silver','#365366',.65,.4)
floor=material('Studio_Charcoal','#0C1720',.15,.65)
CURRENT=[]
for x in [-.67,.67]:
    loft('Exhibition_Plinth',[(-.10,.44,.44,x,0),(-.04,.46,.46,x,0),(-.012,.43,.43,x,0)],stone,None,n=12)
    loft('Plinth_Trim',[(-.048,.46,.46,x,0),(-.037,.46,.46,x,0)],trim,None,n=12)
add_mesh('Floor',[(-200,-200,-.10),(200,-200,-.10),(200,200,-.10),(-200,200,-.10)],[(0,1,2,3)],floor)

world=bpy.data.worlds.new('Studio_World');bpy.context.scene.world=world;world.use_nodes=True
world.node_tree.nodes['Background'].inputs[0].default_value=(.055,.08,.12,1)
world.node_tree.nodes['Background'].inputs[1].default_value=.55
def area(name,pos,power,col,size,target=(0,0,1)):
    dat=bpy.data.lights.new(name,'AREA');dat.energy=power;dat.color=col;dat.shape='DISK';dat.size=size
    ob=bpy.data.objects.new(name,dat);bpy.context.collection.objects.link(ob);ob.location=pos
    ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
area('Cool_Softbox',(-3,-4,5),800,(.72,.85,1),4)
area('Warm_Softbox',(3,-1,3),650,(1,.78,.60),3)
area('Cyan_Rim',(0,3,3.5),1000,(.27,.8,1),3)
area('Face_Fill',(0,-4,2),150,(.85,.94,1),2)
camd=bpy.data.cameras.new('Presentation_Camera');cam=bpy.data.objects.new('Presentation_Camera',camd);bpy.context.collection.objects.link(cam)
cam.location=(3.2,-8.2,3.0);target=Vector((0,0,1.03));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
camd.type='ORTHO';camd.ortho_scale=3.40;bpy.context.scene.camera=cam
s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=64;s.cycles.use_denoising=False
s.render.resolution_x=1600;s.render.resolution_y=1200;s.render.resolution_percentage=100
s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
s.render.image_settings.file_format='PNG';s.render.filepath=str(OUT/'elfos_eclipse_piloto.png')
s.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'elfos_eclipse_piloto.blend'))
if not SKIP_RENDER: bpy.ops.render.render(write_still=True)
# Close view for genuine face / silhouette review.
cam.location=(1.8,-6,2.8);target=Vector((0,0,1.75));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
camd.ortho_scale=2.20;s.render.resolution_x=1600;s.render.resolution_y=900
s.render.filepath=str(OUT/'elfos_detalhe_piloto.png')
if not SKIP_RENDER: bpy.ops.render.render(write_still=True)
report=[]
for rig,body,weapon,actions in characters:
    body.data.calc_loop_triangles()
    report.append({'name':rig.name,'vertices':len(body.data.vertices),'triangles':len(body.data.loop_triangles),
       'materials':len(body.data.materials),'bones':len(rig.data.bones),'clips':[a.name for a in actions],
       'status':'Authored art pilot; silhouette/rig needs in-engine review; no claim of final reference fidelity.'})
(OUT/'asset_report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
print('ART_PILOT_COMPLETE',json.dumps(report))
