"""All In launch art. Run python design/brand.py with bpy 5.1, then node design/brand.mjs."""
from chips import (b, sc, camera, mat, chip, stack, H, aim, light, render, radians,
                   black, foil, tokens, Vector)
import random, sys, math

draft = 'draft' in sys.argv
sc.cycles.samples = 5 if draft else 32
sc.world.color = (.016, .018, .025)
sc.render.film_transparent = True
gold = mat('Satin gold', (1, .59, .18), .83, .25)
champagne = mat('Engraving', (1, .69, .32), .74, .24)
ruby = mat('Oxblood', (.41, .005, .012), .21, .33)
charcoal = mat('Obsidian', (.008, .009, .014), .28, .34)
paper = mat('Ivory', (.92,.88,.79), .02, .55)
red = mat('Pip red', (.60,.005,.019), 0, .48)
ink = mat('Pip black', (.004,.005,.008), 0, .47)

# Closed Bezier contours, in the same coordinates as the spade in mark.svg.
def badge(name, paths, material, scale, depth, bevel):
    curve = b.data.curves.new(name, 'CURVE')
    curve.dimensions = '2D'
    curve.fill_mode = 'BOTH'
    curve.resolution_u = 12
    curve.extrude, curve.bevel_depth = depth, bevel
    curve.bevel_resolution = 4
    curve.materials.append(material)
    for path in paths:
        def point(p):
            return Vector(((p[0]-50)*scale, (50-p[1])*scale, 0))
        spline = curve.splines.new('BEZIER')
        spline.bezier_points.add(len(path)-2)
        spline.use_cyclic_u = True
        pts = spline.bezier_points
        for i, segment in enumerate(path[:-1]):
            pts[i].co = point(segment[-2:])
        for i, segment in enumerate(path[1:]):
            start, end = pts[i], pts[(i+1)%len(pts)]
            if len(segment) == 2:
                start.handle_right = start.co
                end.handle_left = end.co
            elif len(segment) == 4:
                start.handle_right = start.co.lerp(point(segment), 2/3)
                end.handle_left = end.co.lerp(point(segment), 2/3)
            else:
                start.handle_right = point(segment)
                end.handle_left = point(segment[2:])
    return curve

outline = [(42,6),(58,6),(65,6,67,12),(98,91),(99,94,96,94),(76,94),(73,94,72,91),
           (67,78),(33,78),(28,91),(27,94,24,94),(4,94),(1,94,2,91),(33,12),(35,6,42,6)]
spade = [(50,20),(46,31,28,39,28,52),(28,63,40,66,47.5,58),(47.5,67,42,72),
         (58,72),(52.5,67,52.5,58),(60,66,72,63,72,52),(72,39,54,31,50,20)]
heart = [(50,73),(45,63,26,51,26,39),(26,25,42,22,50,34),(58,22,74,25,74,39),(74,51,55,63,50,73)]
logo = badge('Spade monogram',[outline,spade],gold,.0083,.016,.009)

def child(parent, mesh, pos):
    obj = b.data.objects.new(mesh.name,mesh)
    sc.collection.objects.link(obj)
    obj.parent = parent
    obj.location = pos
    return obj

def signature():
    coin = chip(2,0,0,0,stamp=False)
    coin.data = coin.data.copy()
    coin.data.materials[0] = charcoal
    coin.data.materials[1] = gold
    coin.data.materials[2] = champagne
    child(coin,logo,(0,.046,H-.009))
    return coin

# Lights reflected in the bevels read at small launcher sizes.
def studio():
    light(-3,-4,7,260,(1,.92,.82),4,3)
    light(4,-3,3,140,(1,.81,.57),1,5)
    light(-5,2,3,300,(.38,.52,1),1.2,2)
    light(.5,4,5,700,(1,.59,.22),4,.55)

def icon():
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 2.1
    camera.location = (0,-4.4,10)
    aim(camera,(0,0,H/2))
    light(-4,3,4,600,(1,.89,.7),1.8,4)
    light(3,-4,4,175,(1,.86,.63),.9,4)
    light(-2,-4,1,120,(1,.78,.51),2,1)
    light(-2.5,4,6,330,(1,.91,.8),1.12,4)
    light(3.5,4,1,420,(1,.74,.41),1,3)
    light(-3,-2,5,200,(.6,.75,1),1,5)
    charcoal.node_tree.nodes.get("Principled BSDF").inputs["Coat Weight"].default_value = .035
    coin = signature()
    coin.scale.z = 1.32
    # Align edge markings symmetrically without rotating the monogram.
    coin.rotation_euler.z = radians(-9)
    coin.children[0].rotation_euler.z = radians(9)
    size = 480 if draft else 1280
    render('seal',size,size)
    for ob in list(sc.objects):
        if ob != camera:
            b.data.objects.remove(ob,do_unlink=True)

def ace(x,y,z,angle,suit,material):
    for shader in (ink,red,paper):
        surface = shader.node_tree.nodes.get('Principled BSDF')
        surface.inputs['Coat Weight'].default_value = 0
        surface.inputs['Specular IOR Level'].default_value = .13
    # Rounded corners and a bevel catch a fine ribbon of light along the paper.
    path = [(6,-15),(94,-15),(100,-15,100,-9),(100,109),(100,115,94,115),
            (6,115),(0,115,0,109),(0,-9),(0,-15,6,-15)]
    card = child(None,badge('Card',[path],paper,.026,.007,.006),(x,y,z))
    card.rotation_euler = (radians(72),radians(angle),radians(-angle*.35))
    rank = [(49,3),(56,3),(88,91),(98,94),(98,98),(61,98),(61,94),(71,92),
            (63,69),(32,69),(24,91),(35,94),(35,98),(3,98),(3,94),(14,91),(49,3)]
    hole = [(35,61),(60,61),(48,25),(35,61)]
    child(card,badge('Ace',[rank,hole],material,.0044,0,0),(-.955,1.29,.014))
    child(card,badge('Suit',[suit],material,.0072,0,0),(-.955,.85,.014))
    child(card,badge('Centre',[suit],material,.021,0,0),(0,0,.014))
    return card

def hero():
    camera.data.type = 'PERSP'
    camera.location = (0,-15,5.65)
    camera.data.lens = 54
    aim(camera,(0,0,1.5))
    sc.render.film_transparent = False
    sc.world.color = (.005,.006,.011)
    studio()
    light(-4,-1,6,160,(1,.97,1),1,3)
    light(4,3,4,610,(1,.29,.065),1,2.7)
    light(-2.9,-6,2.2,110,(1,.85,.65),1,4)
    charcoal.node_tree.nodes.get("Principled BSDF").inputs["Coat Weight"].default_value = .03
    b.ops.mesh.primitive_plane_add(size=1000)
    b.context.object.data.materials.append(mat('Black lacquer',(.003,.003,.005),.44,.36))
    ace(-1.33,1.78,2.42,-16,spade,ink)
    ace(.5,1.25,2.5,10,heart,red)
    def tower(x,y,count,material,insert):
        for j, item in enumerate(stack(2,x,y,count,5)):
            item.data=item.data.copy() if j==count-1 else item.data
            for k, shader in enumerate([material,insert,champagne]):
                item.material_slots[k].link = 'OBJECT'
                item.material_slots[k].material = shader
            item.location.x += random.uniform(-.025,.025)
            item.location.y += random.uniform(-.025,.025)
    tower(1.99,.58,16,charcoal,gold)
    tower(-1.92,-.02,10,ruby,champagne)
    tower(.0,-.34,5,charcoal,gold)
    tower(2.0,-1.44,4,ruby,champagne)
    tower(-2.8,-1.91,2,charcoal,gold)
    chip(4,-1.21,-2.65,0,-24)
    chip(4,2.92,-2.85,0,20)
    coin = signature()
    coin.scale = (1.31,)*3
    coin.location = (.05,-2.34,1.32)
    coin.rotation_euler = (radians(64),radians(-12),radians(-14))
    render('opening',800 if draft else 1800,560 if draft else 1260)

icon()
hero()
