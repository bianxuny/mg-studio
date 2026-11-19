import re, math
def cubic_ext(p0,p1,p2,p3):
    ts=[0,1]
    a=-p0+3*p1-3*p2+p3; b=2*(p0-2*p1+p2); c=p1-p0
    if abs(a)<1e-12:
        if abs(b)>1e-12: ts.append(-c/b)
    else:
        disc=b*b-4*a*c
        if disc>=0:
            r=math.sqrt(disc); ts+= [(-b+r)/(2*a),(-b-r)/(2*a)]
    out=[]
    for t in ts:
        if 0<=t<=1:
            mt=1-t; out.append(mt**3*p0+3*mt*mt*t*p1+3*mt*t*t*p2+t**3*p3)
    return out
def path_bounds(d):
    toks=re.findall(r'[MLCHVZmlchvz]|-?\d*\.?\d+(?:e-?\d+)?',d)
    xs=[];ys=[];i=0;cmd=None;cx=cy=0
    def num():
        nonlocal i; v=float(toks[i]); i+=1; return v
    while i<len(toks):
        if re.match('[A-Za-z]',toks[i]): cmd=toks[i]; i+=1
        if cmd=='M' or cmd=='L': cx,cy=num(),num(); xs.append(cx); ys.append(cy)
        elif cmd=='H': cx=num(); xs.append(cx); ys.append(cy)
        elif cmd=='V': cy=num(); xs.append(cx); ys.append(cy)
        elif cmd=='C':
            x1,y1,x2,y2,x,y=[num() for _ in range(6)]
            xs+=cubic_ext(cx,x1,x2,x); ys+=cubic_ext(cy,y1,y2,y); cx,cy=x,y
        elif cmd in 'Zz': pass
        else: raise ValueError(cmd)
    return min(xs),min(ys),max(xs),max(ys)
