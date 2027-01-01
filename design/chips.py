"""Render original clay chip models. Run with Python + bpy (5.1), then node design/pack.mjs."""
import bpy as b, math, random, sys, os
from mathutils import Vector
from math import sin,cos,pi,radians
b.ops.wm.read_factory_settings(use_empty=True)
sc=b.context.scene
sc.world=b.data.worlds.new("Night")
sc.world.color=(.18,.20,.28)
sc.render.engine="CYCLES"
sc.cycles.samples=12
sc.cycles.max_bounces=4
sc.cycles.use_denoising=True
sc.render.threads_mode='FIXED'
sc.render.threads=9
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGBA'
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
os.makedirs('.qa/renders',exist_ok=True)
def mat(name,rgb,metal=.1,rough=.3):
 m=b.data.materials.new(name)
 m.use_nodes=True
 bs=m.node_tree.nodes.get("Principled BSDF")
 bs.inputs['Base Color'].default_value=(*rgb,1)
 bs.inputs['Metallic'].default_value=metal
 bs.inputs['Roughness'].default_value=rough
 bs.inputs['Coat Weight'].default_value=.2
 return m
white=mat('Porcelain',(.96,.96,.91),.05,.25)
foil=mat('Brass',(1,.55,.16),.8,.23)
black=mat('Jet',(.009,.01,.016),.35,.31)
ink=mat('Enamel',(.024,.014,.01))
tokens=[mat('Vermilion',(.67,.012,.032)),mat('Jade',(.004,.386,.216)),black,mat('Violet',(.24,.037,.62)),mat('Honey',(.91,.422,.054),.35)]
H=.175
def make(i,stamp):
 verts=[];faces=[];colors=[]
 def v(r,a,z):
  verts.append((r*cos(a),r*sin(a),z))
  return len(verts)-1
 def f(coords,color):
  faces.append(coords);colors.append(color)
 N=320
 def ring(profile):
  last=None
  for r,z,shade in profile:
   row=[v(r,a*2*pi/N,z) for a in range(N)]
   if last is not None:
    for n in range(N):
     j=(n+1)%N
     k=n%40
     c=shade if shade>=0 else (1 if k<7 or 9<=k<16 else 0) if shade==-1 else (1 if k%5==0 else 0)
     f([last[n],last[j],row[j],row[n]],c)
   last=row
 ring([(.001,0,0),(.975,0,0),(.988,.006,3),(1,.02,-1),(1,H-.021,-1),(.995,H-.009,-1),(.98,H,-1),(.79,H,-1),
       (.773,H,0),(.765,H-.006,2),(.756,H-.01,2),(.743,H,2),(.703,H,0),(.66,H,-2),(.646,H,0),(.631,H-.009,2),
       (.61,H-.012,2),(.602,H-.013,3),(.589,H-.014,2),(.55,H-.014,0),(.542,H-.014,2),(.001,H-.014,0)])
 for a in range(8):
  theta=(a+0.7)*pi/4
  f([v(.8,theta,H+.001),v(.88,theta-.071,H+.001),v(.956,theta,H+.001),v(.88,theta+.071,H+.001)],2)
 if stamp:
  coords=[(0,.393)]
  def bez(ctrl1,ctrl2,end):
   p=coords[-1]
   for n in range(1,20):
    t=n/19; q=1-t
    coords.append(tuple(p[k]*q**3+3*ctrl1[k]*q*q*t+3*ctrl2[k]*t*t*q+end[k]*t**3 for k in (0,1)))
  bez((-.06,.25),(-.34,.127),(-.34,-.043))
  bez((-.34,-.235),(-.117,-.25),(-.035,-.14))
  bez((-.035,-.244),(-.079,-.293),(-.147,-.324))
  coords+= [(-x,y) for x,y in reversed(coords[1:])]
  poly=[]
  for x,y in coords:
   poly.append(len(verts)); verts.append((x,y,H-.012))
  f(poly,2 if i==2 else 1)
 mesh=b.data.meshes.new('chip')
 mesh.from_pydata(verts,[],faces)
 for m in [tokens[i],white if i!=4 else ink,foil,black]: mesh.materials.append(m)
 for p,c in zip(mesh.polygons,colors):p.material_index=c
 mesh.update()
 return mesh
cache={}
def chip(i,x,y,z,rot=0,stamp=True):
 key=(i,stamp)
 if key not in cache:cache[key]=make(i,stamp)
 obj=b.data.objects.new('Chip',cache[key])
 sc.collection.objects.link(obj);obj.location=(x,y,z)
 obj.rotation_euler=(0,0,radians(rot))
 return obj
def aim(obj,target):
 obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
def light(x,y,z,power,col,size,h=None):
 d=b.data.lights.new('Softbox','AREA')
 d.energy=power; d.shape='RECTANGLE';d.size=size;d.size_y=h or size;d.color=col
 obj=b.data.objects.new('Light',d);obj.location=(x,y,z);sc.collection.objects.link(obj)
 aim(obj,(0,0,.6))
b.ops.object.camera_add()
camera=sc.camera=b.context.object
def render(file,w,h):
 sc.render.resolution_x=w;sc.render.resolution_y=h
 sc.render.filepath=os.path.abspath('.qa/renders/'+file+'.png')
 b.ops.render.render(write_still=True)
def stack(i,x,y,n,rot=0,stamp=True):
 return [chip(i,x,y,j*H,rot if j==n-1 else random.uniform(0,360),stamp and j==n-1) for j in range(n)]
random.seed(26)
if __name__ == '__main__' and 'hero' in sys.argv:
 sc.world.color=(.014,.016,.023)
 sc.cycles.samples=28
 light(-4,-4,7,650,(.99,.94,1),4,3)
 light(-6,2,4,850,(.15,.38,1),2,4)
 light(5,2,3.3,1000,(1,.2,.07),2,3)
 light(1,-6,2.5,160,(1,.82,.66),1,5)
 light(4.6,5,7,780,(1,.73,.45),2.4,1.4)
 camera.location=(0,-16,7.2);camera.data.lens=58
 aim(camera,(0,0,1.58))
 b.ops.mesh.primitive_plane_add(size=150)
 b.context.object.data.materials.append(mat('Smoked mirror',(.005,.006,.013),.62,.26))
 stack(3,-2.32,.39,9,-22)
 stack(2,-.38,1.05,20,5)
 stack(4,1.75,.69,13,12)
 stack(0,-1.05,-.93,6,14)
 stack(1,1.3,-1.17,3,-19)
 chip(3,-2.83,-1.45,0,-34)
 chip(4,-.54,-2.7,0,24)
 chip(0,2.97,-.98,.68).rotation_euler=(radians(44),radians(2),radians(-25))
 chip(2,.10,-1.91,.86).rotation_euler=(radians(58),radians(6),radians(-12))
 chip(0,-1.92,.1,2.95).rotation_euler=(radians(28),radians(-38),radians(-18))
 chip(4,1.82,.26,3.68).rotation_euler=(radians(14),radians(33),radians(12))
 render("hero",1440,1080)
elif __name__ == '__main__':
 sc.render.film_transparent=True
 camera.data.type='ORTHO';camera.data.ortho_scale=2.04
 light(-3,-4,6,310,(.97,.98,1),3.6)
 light(3.2,-2.8,4,165,(1,.83,.69),1,5)
 light(-3.1,4.5,3.5,490,(1,.92,.77),2,2)
 light(-4,.3,.75,100,(.55,.71,1),.75,2.5)
 # Single clay chips at four rim orientations, for live stacks of arbitrary height.
 layers='layers' in sys.argv
 if layers:
  os.makedirs('.qa/renders/layers',exist_ok=True)
  a=radians(42)
  camera.location=(0,-10*cos(a),H/2+10*sin(a))
  aim(camera,(0,0,H/2))
  for i in range(5):
   item=chip(i,0,0,0,stamp=False)
   for j,turn in enumerate([0,13,-9,21]):
    item.rotation_euler.z=radians(9*i+turn)
    render('layers/'+str(i)+'-'+str(j),256,192)
   b.data.objects.remove(item,do_unlink=True)
 for group,angle in ([] if layers else [('pot',26),('rack',42)]):
  for i in range(5):
   n=1 if group=='pot' else [5,7,5,6,8][i]
   a=radians(angle);mid=n*H*.5
   camera.location=(0,-10*cos(a),mid+10*sin(a));aim(camera,(0,0,mid))
   camera.data.ortho_scale=2.04*(392/320 if group=='rack' else 1)
   items=stack(i,0,0,n,0 if group=='pot' else 9*i,group=='pot')
   render(group+str(i),320,168 if group=='pot' else 392)
   for o in items:b.data.objects.remove(o,do_unlink=True)
