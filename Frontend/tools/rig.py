"""Blender 4.4, background mode. Arguments after -- are source FBX and output folder."""
import bpy, sys, os
from mathutils import Vector, Euler, Matrix
from math import sin, cos, pi, radians
source, dest = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=source,use_image_search=False)
scene=bpy.context.scene
scene.render.fps=30
objects=[o for o in scene.objects if o.type=='MESH']
for o in objects:
    transform=o.matrix_world.copy()
    o.parent=None
    o.data.transform(transform)
    o.matrix_world=Matrix.Identity(4)
# Use the original pigment maps with a simplified roughness/metal response.
for m in bpy.data.materials:
    if not m.use_nodes: continue
    nodes=m.node_tree.nodes
    for n in list(nodes):
        if n.type=='TEX_IMAGE' and n.image:
            if 'BaseColor' in n.image.name:
                n.image.scale(1024,1024)
                n.image.pack()
            else:
                nodes.remove(n)
        elif n.type=='NORMAL_MAP': nodes.remove(n)
    bs=next((n for n in nodes if n.type=='BSDF_PRINCIPLED'),None)
    if bs:
        bs.inputs['Metallic'].default_value=.33 if m.name in ('corona_mat','collar_mat','guante_mat') else .05
        bs.inputs['Roughness'].default_value=.52
rig=bpy.data.armatures.new('Kukulcan')
arm=bpy.data.objects.new('Kukulcan',rig)
scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active=arm
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,head,tail,parent=None):
    b=rig.edit_bones.new(name)
    b.head=head
    b.tail=tail
    if parent: b.parent=rig.edit_bones[parent]
bone('hip',(0,-3,23),(0,-3,29))
bone('chest',(0,-3,29),(0,-3,42),'hip')
bone('head',(0,-3,42),(0,-3,51),'chest')
for side,s in [('L',1),('R',-1)]:
    bone('upper'+side,(s*6.2,-2.4,40),(s*12,-2.7,35),'chest')
    bone('lower'+side,(s*12,-2.7,35),(s*18,-5.2,30),'upper'+side)
    bone('leg'+side,(s*3.6,-3.3,23.5),(s*4.1,-3.8,14.4),'hip')
    bone('shin'+side,(s*4.1,-3.8,14.4),(s*4.6,-3,3.3),'leg'+side)
    bone('foot'+side,(s*4.6,-3,3.3),(s*4.8,-7,1.6),'shin'+side)
for i in range(4):
    bone('tail'+str(i),(0,5*i,29-5*i),(0,5*i+5,24-5*i),'hip' if not i else 'tail'+str(i-1))
bpy.ops.object.mode_set(mode='OBJECT')
def ramp(t):return min(1,max(0,t))
def blend(a,b,w):return {a:1-ramp(w),b:ramp(w)}
for o in objects:
    groups={b.name:o.vertex_groups.new(name=b.name) for b in rig.bones}
    for v in o.data.vertices:
        x,y,z=v.co
        side='L' if x>0 else 'R'
        x=abs(x)
        if o.name.startswith('cola'):
            k=min(2.999,max(0,(y-2)/5))
            w=blend('tail'+str(int(k)),'tail'+str(1+int(k)),k%1)
        elif o.name.startswith(('plumas','corona','Dientes','Lengua','Ojo')):
            w={'head':1}
        elif o.name.startswith('collar'): w={'chest':1}
        elif o.name.startswith(('brazo','banda')) or (x>6 and 25<z<43 and o.name.startswith('cuerpo')):
            a=ramp((x-6)/2.3) if o.name.startswith('cuerpo') else 1
            w=blend('upper'+side,'lower'+side,(x-10.5)/2.6)
            w={k:p*a for k,p in w.items()}
            w['chest']=1-a
        elif z>40: w=blend('chest','head',(z-40)/3)
        elif z>25: w=blend('hip','chest',(z-27)/8)
        elif z>17:
            f=ramp((25-z)/5)
            if o.name.startswith('ropa'): f*=.55*ramp((x-1.2)/2)
            w=blend('hip','leg'+side,f)
        elif z>6: w=blend('leg'+side,'shin'+side,(16.5-z)/4.2)
        else: w=blend('shin'+side,'foot'+side,(5-z)/2.5)
        for key,weight in w.items():
            if weight>0:groups[key].add([v.index],weight,'REPLACE')
    o.parent=arm
    o.modifiers.new('Kukulcan','ARMATURE').object=arm
# Center on feet and normalize to two scene units.
for o in objects:
    o.data.transform(Matrix.Scale(.036,4)@Matrix.Translation((0,3,0)))
rig.transform(Matrix.Scale(.036,4)@Matrix.Translation((0,3,0)))
def rotate(name,x=0,y=0,z=0):
    p=arm.pose.bones[name]
    basis=p.bone.matrix_local.to_3x3()
    p.rotation_quaternion=(basis.inverted()@Euler(tuple(radians(v) for v in (x,y,z)),'XYZ').to_matrix()@basis).to_quaternion()
    p.keyframe_insert(data_path='rotation_quaternion',frame=frame)
arm.animation_data_create()
for name,length,pace in [('Idle',90,0),('Walk',30,1),('Run',22,1.55),('Interact',24,0)]:
    action=bpy.data.actions.new(name)
    action.use_fake_user=True
    arm.animation_data.action=action
    for frame in range(0,length+1,2):
        t=frame/length*pi*2
        reach=(1-cos(t))/2 if name=='Interact' else 0
        p=arm.pose.bones['hip']
        p.location=p.bone.matrix_local.to_3x3().inverted()@Vector((.018*pace*sin(t),0,.012*sin(t) if not pace else pace*(.022*cos(2*t)-.01)))
        p.keyframe_insert(data_path='location',frame=frame)
        rotate('hip',0,1.6*pace*sin(t),3*pace*sin(t))
        rotate('chest',6*pace+reach*12+1.3*sin(t),0,-7*pace*sin(t))
        rotate('head',-4*pace-6*reach,0,3*sin(t))
        for side,s in [('L',1),('R',-1)]:
            swing=s*sin(t)*pace
            lift=max(0,s*cos(t))*pace
            use=reach if s==-1 else 0
            rotate('leg'+side,-25*swing-13*lift)
            rotate('shin'+side,4+36*lift)
            rotate('foot'+side,16*swing-9*lift-4)
            rotate('upper'+side,22*swing-58*use,s*(32-18*use),0)
            rotate('lower'+side,-13-14*pace-18*use)
        for i in range(4):rotate('tail'+str(i),-1+1.8*sin(t-i*.5),0,9+5*sin(t-i*.65))
scene.frame_start=0
scene.frame_end=90
arm.animation_data.action=bpy.data.actions['Idle']
scene.frame_set(0)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(dest,'Kukulcan.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=os.path.join(dest,'hero.glb'),export_format='GLB',export_animation_mode='ACTIONS',export_image_format='JPEG',export_jpeg_quality=88,export_yup=True)

