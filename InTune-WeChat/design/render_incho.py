"""Rasterize the two hand-drawn poses of each incho. Build with Pillow and ReportLab."""
from pathlib import Path
from math import sin, cos, pi
from PIL import Image, ImageDraw
from reportlab.graphics.svgpath import SvgPath

OUT = Path(__file__).resolve().parents[1] / 'incho'
INK = '#32413e'
S = 6

class Drawing:
    def __init__(self):
        self.image = Image.new('RGBA', (120*S,120*S))
        self.pen = ImageDraw.Draw(self.image)

    def oval(self,x,y,rx,ry,color,tilt=0):
        angle = tilt*pi/180
        pts=[]
        for i in range(96):
            a=i*pi/48
            u,v=rx*cos(a),ry*sin(a)
            pts.append(((x+u*cos(angle)-v*sin(angle))*S,(y+u*sin(angle)+v*cos(angle))*S))
        self.pen.polygon(pts,fill=color)

    def path(self,commands,color,width=0):
        path=SvgPath(commands)
        coords=iter(zip(path.points[::2],path.points[1::2]))
        pts=[]
        for op in path.operators:
            if op==0: pts=[next(coords)]
            elif op==1: pts.append(next(coords))
            elif op==2:
                a,b,c,d=pts[-1],next(coords),next(coords),next(coords)
                for n in range(1,25):
                    t=n/24;u=1-t
                    pts.append(tuple(u**3*a[j]+3*u*u*t*b[j]+3*u*t*t*c[j]+t**3*d[j] for j in (0,1)))
            elif op==3: pts.append(pts[0])
        scaled=[(round(x*S),round(y*S)) for x,y in pts]
        if width:
            self.pen.line(scaled,fill=color,width=round(width*S),joint='curve')
            for x,y in [pts[0],pts[-1]]: self.oval(x,y,width/2,width/2,color)
        else: self.pen.polygon(scaled,fill=color)

    def eyes(self,x,y,gap=11,blink=False,tilt=0):
        for n in (0,1):
            cx=x+n*gap;cy=y+n*tilt
            if blink:self.path(f'M{cx-1.8} {cy} q1.8 -2 3.6 0',INK,1.8)
            else:self.oval(cx,cy,1.9,2.9,INK)

def draw(i,active):
    d=Drawing();p,o,eyes=d.path,d.oval,d.eyes
    sage='#91afa1'; teal='#6d9890'; cream='#f4dfae'; lilac='#b4a9cb'; plum='#8a789f'
    amber='#e8ae69'; coral='#ce8979'; blue='#91aabb'; navy='#637d93'
    if i==0:  # Axis: folded fox, tilts one ear toward a sound
        p('M17 25 Q31 27 46 41 Q60 35 73 40 L100 20 L97 66 Q95 89 59 101 Q24 92 22 70Z',amber)
        p('M22 30 L41 44 L25 57Z','#bc7e5c')
        p('M79 42 L96 25 L94 53Z' if not active else 'M78 43 L105 43 L93 57Z',coral)
        p('M22 66 Q39 64 58 84 Q77 66 97 63 Q93 88 59 101 Q32 91 22 73Z',cream)
        eyes(42,64,32,active,-2);o(59,81,3.6,2.6,INK)
    elif i==1: # Orbit: a ring with a travelling satellite
        o(59,60,30,31,lilac)
        p('M32 55 C6 60 9 72 35 73 C58 75 97 64 104 52 Q108 43 90 46',plum,5)
        o(95 if active else 20,47 if active else 69,6,6,cream);eyes(60,52,12)
    elif i==2: # Flux: two-pronged fins and a switching tail
        p('M43 57 Q28 43 15 43 Q18 55 21 60 Q15 69 14 78 Q31 77 45 66Z' if not active else 'M43 57 L19 32 Q12 53 27 68 L15 76 Q32 78 44 65Z',teal)
        p('M31 60 Q60 21 94 48 Q111 60 96 72 Q63 97 31 64Z',sage)
        p('M53 43 Q59 27 75 27 L71 42Z',teal);p('M59 65 Q53 77 44 76 Q47 65 59 65Z',teal);eyes(78,55,12)
    elif i==3: # Pip: chick on two legs
        p('M48 77 L47 94 L40 95',INK,3);p('M66 79 L72 90 L79 88' if active else 'M67 78 L70 95 L76 95',INK,3)
        p('M21 53 L36 59 Q38 29 63 28 Q90 24 93 49 Q99 77 73 85 Q40 95 25 71Z','#ead086')
        p('M92 48 L105 54 L93 59Z',coral);o(79,46,2.5,3,INK)
        o(51,62 if not active else 51,14,7,amber,-25 if not active else -49)
        p('M60 29 Q54 24 57 17 Q64 18 67 29Z',amber)
    elif i==4: # Still: low sleeping cat and a curled upright tail
        p('M88 77 C110 72 104 45 95 47 C89 48 91 57 98 57' if not active else 'M88 77 Q109 64 101 36 Q99 27 92 29',teal,8)
        p('M14 73 L18 48 L32 54 L44 44 L49 58 Q66 47 84 59 Q97 68 93 80 Q86 88 51 86 L26 86 Q12 87 14 73Z',sage)
        eyes(22,70,12,not active);o(59,83,11,4,'#b1c5ae')
    elif i==5: # Haze: bell and drifting tentacles
        for x,n in [(29,0),(45,1),(60,2),(77,3),(90,4)]:
            y=84+9*(n%2);tail=x+(10 if active else -4)
            p(f'M{x} 62 C{x-9} 76 {tail+10} {y-7} {tail} {y}',plum,5)
        p('M19 62 Q23 23 59 22 Q91 19 101 59 Q101 67 90 65 Q81 73 73 66 Q61 75 50 67 Q36 73 29 65 Q19 68 19 62Z',lilac)
        eyes(55,51,13,active);o(43,37,8,3,'#d9d0df',-23)
    elif i==6: # Iris: faceted seven-petal flower
        for n in range(7):
            a=2*pi*n/7+(0.18 if active else 0)
            o(60+24*cos(a),59+24*sin(a),20,12,lilac if n%2 else '#c5b9d3',180*a/pi)
        o(60,59,19,19,cream);eyes(54,58,11,active)
    elif i==7: # Ray: long sun rays
        for n in range(9):
            a=2*pi*n/9-.12
            r=39+(5 if active else 0)
            p(f'M{60+30*cos(a)} {59+30*sin(a)} L{60+r*cos(a)} {59+r*sin(a)}',amber,5)
        o(60,59,26,26,'#eacc86');eyes(53,58,13,active)
    elif i==8: # Drift: paper glider, folded wing
        p('M9 51 L108 24 L75 94 L53 70 L38 84 L39 63Z',blue)
        p('M39 63 L108 24 L53 70 L38 84Z',navy)
        p('M53 70 L108 24 L72 87Z','#b9ccd1');eyes(65,53,10,False,-3)
    elif i==9: # Cove: snail withdraws its feelers
        p('M19 81 Q32 79 48 72 L72 71 Q82 70 86 58 Q97 56 101 65 Q105 78 91 85 Q53 97 20 91 Q9 89 19 81Z',sage)
        for x,y in [(89,47),(101,51)]:
            y=y+8 if active else y
            p(f'M{x-2} 65 L{x} {y}',teal,2.5);o(x,y,3.5,4,INK)
        o(50,65,26,27,amber);p('M31 73 C17 42 63 29 70 57 C77 81 42 87 40 68 Q39 54 52 56 Q60 57 56 65','#ac7954',3)
    elif i==10: # Muse: opening wings
        for side in (-1,1):
            w=13 if active else 23
            o(60+side*(w-2),49,w,25,lilac,side*33);o(60+side*15,73,w-3,13,plum,-side*32)
        p('M55 49 Q55 39 49 35',INK,2);p('M63 48 Q66 38 72 37',INK,2)
        o(60,62,8,17,'#dbbd93');eyes(57,55,6)
    elif i==11: # Dusk: deep crescent
        p('M83 21 C39 11 15 42 23 74 C32 107 75 112 98 82 C67 89 46 63 61 38 Q68 26 83 21Z',blue)
        eyes(35,68,10,active,3);o(85,44 if active else 50,3,3,cream)
    elif i==12: # Wave: manta with long swept wings and tail
        p('M67 70 Q83 85 103 90 Q82 91 65 80',navy,3)
        p('M12 28 Q40 45 52 40 Q60 34 69 42 Q81 51 108 42 Q104 64 83 71 Q69 72 60 84 Q52 80 46 71 Q26 69 12 28Z' if not active else 'M14 46 Q41 44 52 40 Q61 35 69 42 Q84 49 105 25 Q105 63 83 70 Q67 74 60 84 Q53 82 45 71 Q23 69 14 46Z',blue)
        eyes(48,54,15);p('M53 76 Q59 78 66 73','#c5d4d8',2)
    elif i==13: # Loop: continuous double loop, with visible negative space
        p('M60 61 C38 13 4 49 22 74 C38 94 52 70 62 54 C80 20 107 40 97 64 C90 83 70 86 57 61',plum,14)
        o(59,59,10,9,lilac);eyes(55,57,7,active)
    elif i==14: # Ember: forked flame
        p('M57 101 C24 101 16 76 31 56 Q35 69 41 68 Q36 43 61 16 Q58 44 73 47 Q80 42 83 31 C87 48 111 68 88 91 Q78 101 57 101Z',coral)
        p('M47 92 Q35 79 48 66 Q50 75 57 71 L64 52 Q69 68 77 73 Q87 92 62 97Z',amber)
        eyes(52,82,14,active)
    else: # Fig: plump pear with a large leaf
        p('M56 37 Q54 25 65 19',INK,3)
        p('M60 32 Q65 9 89 14 Q87 35 60 32Z' if not active else 'M60 32 Q76 15 96 24 Q81 40 60 32Z',teal)
        p('M55 34 Q67 30 73 45 Q75 57 89 67 C111 93 82 105 56 101 C24 102 15 83 34 63 Q45 52 46 42 Q47 35 55 34Z','#a9b98b')
        eyes(47,75,16,active);o(72,84,4,2,'#c9c798',-8)
    return d.image.resize((400,400),Image.Resampling.LANCZOS)

if __name__=='__main__':
    for i in range(16):
        for active in (False,True):
            draw(i,active).save(OUT/f'{"tap" if active else "p"}{i}.png',optimize=True)
