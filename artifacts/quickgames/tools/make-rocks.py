"""Generates the faceted 3D rocks and ice crystals in art/rocks.ts.

Each rock is a real 3D shape (a bumpy icosphere), lit from the top left, then
flattened into a handful of SVG paths: one path per shade of grey, plus the
outline and the glowing cracks. Run:  python3 tools/make-rocks.py
"""
import json, math, random, os

def norm(v):
    l = math.sqrt(sum(c*c for c in v)) or 1
    return tuple(c/l for c in v)

def icosphere(sub):
    t = (1+5**0.5)/2
    V = [norm(v) for v in [(-1,t,0),(1,t,0),(-1,-t,0),(1,-t,0),(0,-1,t),(0,1,t),(0,-1,-t),(0,1,-t),(t,0,-1),(t,0,1),(-t,0,-1),(-t,0,1)]]
    F = [(0,11,5),(0,5,1),(0,1,7),(0,7,10),(0,10,11),(1,5,9),(5,11,4),(11,10,2),(10,7,6),(7,1,8),(3,9,4),(3,4,2),(3,2,6),(3,6,8),(3,8,9),(4,9,5),(2,4,11),(6,2,10),(8,6,7),(9,8,1)]
    for _ in range(sub):
        cache = {}; NF = []
        def mid(a,b):
            k=(min(a,b),max(a,b))
            if k not in cache:
                V.append(norm(tuple((V[a][i]+V[b][i])/2 for i in range(3)))); cache[k]=len(V)-1
            return cache[k]
        for a,b,c in F:
            ab,bc,ca = mid(a,b),mid(b,c),mid(c,a)
            NF += [(a,ab,ca),(b,bc,ab),(c,ca,bc),(ab,bc,ca)]
        F = NF
    return V,F

def rot(v,ax,ay):
    x,y,z = v
    y,z = y*math.cos(ax)-z*math.sin(ax), y*math.sin(ax)+z*math.cos(ax)
    x,z = x*math.cos(ay)+z*math.sin(ay), -x*math.sin(ay)+z*math.cos(ay)
    return x,y,z

def cross(a,b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
def sub(a,b): return tuple(a[i]-b[i] for i in range(3))

def hull(pts):
    pts = sorted(set(pts))
    def half(p):
        h=[]
        for q in p:
            while len(h)>1 and (h[-1][0]-h[-2][0])*(q[1]-h[-2][1])-(h[-1][1]-h[-2][1])*(q[0]-h[-2][0])<=0: h.pop()
            h.append(q)
        return h
    return half(pts)[:-1]+half(pts[::-1])[:-1]

LIGHT = norm((-0.55,-0.72,0.62))
TONES = 8

def rock(seed, squash=(1,1,1), rough=0.17, R=44, C=60, cracks=2, cuts=5):
    rnd = random.Random(seed)
    V,F = icosphere(1)
    ax,ay = rnd.uniform(0,6.28), rnd.uniform(0,6.28)
    # flat "chips" cut off the ball make it craggy rather than round
    planes = [norm((rnd.uniform(-1,1),rnd.uniform(-1,1),rnd.uniform(-.2,1))) for _ in range(cuts)]
    P=[]
    for v in V:
        r = 1+rnd.uniform(-rough,rough)
        v = tuple(c*r for c in rot(v,ax,ay))
        for p in planes:
            d = sum(v[i]*p[i] for i in range(3))
            lim = 0.8
            if d>lim: v = tuple(v[i]-(d-lim)*0.85*p[i] for i in range(3))
        P.append(tuple(v[i]*squash[i] for i in range(3)))
    m = max(math.hypot(p[0],p[1]) for p in P)
    P = [tuple(c/m for c in p) for p in P]
    XY = [(round(C+p[0]*R,1), round(C+p[1]*R,1)) for p in P]
    groups = {i:[] for i in range(TONES)}
    edges = {}
    for a,b,c in F:
        n = norm(cross(sub(P[b],P[a]),sub(P[c],P[a])))
        cen = tuple((P[a][i]+P[b][i]+P[c][i])/3 for i in range(3))
        if sum(n[i]*cen[i] for i in range(3))<0: n = tuple(-q for q in n)
        if n[2]<=0.02: continue
        lit = max(0,sum(n[i]*LIGHT[i] for i in range(3)))
        rim = max(0, n[0]*0.8+n[1]*0.55-0.35)*0.35      # bounce light, bottom right
        s = 0.10+0.86*lit**1.15+rim
        t = min(TONES-1,max(0,int(s*TONES)))
        groups[t].append((a,b,c))
        for e in ((a,b),(b,c),(c,a)):
            edges.setdefault((min(e),max(e)),0)
            edges[(min(e),max(e))]+=1
    tones=[]
    for t in range(TONES):
        d=''.join('M%g %gL%g %gL%g %gZ'%(*XY[a],*XY[b],*XY[c]) for a,b,c in groups[t])
        tones.append(d)
    # outline = edges used by one visible face only, chained
    border=[e for e,c in edges.items() if c==1]
    adj={}
    for a,b in border: adj.setdefault(a,[]).append(b); adj.setdefault(b,[]).append(a)
    start=border[0][0]; chain=[start]; prev=None; cur=start
    while True:
        nx=[q for q in adj[cur] if q!=prev]
        if not nx: break
        prev,cur=cur,nx[0]
        if cur==start or len(chain)>200: break
        chain.append(cur)
    outline='M'+'L'.join('%g %g'%XY[i] for i in chain)+'Z'
    # cracks: jagged lightning-like splits that start off-centre, fork, and stop before the edge
    hub=(C+rnd.uniform(-9,9), C+rnd.uniform(-9,9))
    def jag(x,y,ang,length,step):
        pts=[(x,y)]; side=rnd.choice((-1,1))
        while length>0:
            ang+=rnd.uniform(-.28,.28); d=min(length,step*rnd.uniform(.7,1.2)); length-=d
            x+=math.cos(ang)*d; y+=math.sin(ang)*d
            if math.hypot(x-C,y-C)>R*0.78: break
            k=rnd.uniform(1.5,4)*side; side=-side
            pts.append((x-math.sin(ang)*k,y+math.cos(ang)*k))
        return pts,ang
    ck=[]; ang0=rnd.uniform(0,6.28)
    for k in range(cracks+1):
        ang=ang0+k*6.283/(cracks+1)+rnd.uniform(-.55,.55)
        pts,_=jag(*hub,ang,R*rnd.uniform(.55,.95),8.5)
        ck.append(pts)
        if len(pts)>3:
            q=pts[len(pts)//2]
            br,_=jag(*q,ang+rnd.choice((-1,1))*rnd.uniform(.7,1.1),R*rnd.uniform(.22,.38),7)
            if len(br)>1: ck.append(br)
    ck=['M'+'L'.join('%.1f %.1f'%q for q in pts) for pts in ck if len(pts)>1]
    return dict(tones=tones,outline=outline,cracks=''.join(ck),hub=[round(hub[0],1),round(hub[1],1)])

rocks=[rock(7,(1.08,.9,1),cuts=6,cracks=1), rock(23,(1,1,1),rough=.2,cuts=5,cracks=3), rock(64,(.95,1.06,1),rough=.19,cuts=7,cracks=2)]
snow=[rock(5,(1,.97,1),rough=.06,cuts=1,cracks=1), rock(12,(1,1,1),rough=.08,cuts=2,cracks=1)]

out=['// Made by tools/make-rocks.py. Do not edit by hand.',
'export type RockShape = { tones: string[]; outline: string; cracks: string; hub: number[] };',
'export const ROCKS: RockShape[] = '+json.dumps(rocks,separators=(',',':'))+';',
'export const SNOW: RockShape[] = '+json.dumps(snow,separators=(',',':'))+';','']
p=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','art','rocks.ts')
open(p,'w').write('\n'.join(out)); print('wrote',os.path.normpath(p),len('\n'.join(out)),'bytes')
