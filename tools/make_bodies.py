import torch,anny,numpy as np,json,sys,trimesh,warp as wp
from scipy.spatial import ConvexHull
from PIL import Image
wp.config.quiet=True; wp.init()
seed0,n,out=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]
torch.set_num_threads(1)
m=anny.Anny(local_changes="default",triangulate_faces=True).to(dtype=torch.float32) if 'triangulate_faces' in anny.Anny.__init__.__code__.co_varnames else anny.Anny(local_changes="default").to(dtype=torch.float32)
F=np.asarray(m.faces.cpu() if hasattr(m.faces,'cpu') else m.faces)
if F.shape[1]==4: F=np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]])
B=m.bone_labels
def rot(ax,a):
    c,s=np.cos(a),np.sin(a); R=np.eye(4)
    i,j={'x':(1,2),'y':(2,0),'z':(0,1)}[ax]; R[i,i]=c;R[j,j]=c;R[i,j]=-s;R[j,i]=s; return R

def body(ph,lc,world):
    I=torch.eye(4)[None,None].repeat(1,m.bone_count,1,1)
    r=m(pose_parameters=I,phenotype_kwargs=ph,local_changes_kwargs=lc)
    rp=r['rest_bone_poses'][0].detach().numpy(); P=I.clone()
    for b,R in world.items():
        k=B.index(b); Q=np.eye(4); Q[:3,:3]=rp[k][:3,:3].T@R[:3,:3]@rp[k][:3,:3]; P[0,k]=torch.tensor(Q,dtype=torch.float32)
    o=m(pose_parameters=P,phenotype_kwargs=ph,local_changes_kwargs=lc)
    bp=o['bone_poses'][0].detach().numpy()
    return o['vertices'][0].detach().numpy().astype(np.float64),{b:bp[i][:3,3].astype(np.float64) for i,b in enumerate(B)}
def armpose(drop,spread,fwd=0):  # degrees
    d=np.radians(drop);s=np.radians(spread);w={}
    w['upperarm01.L']=rot('y',d); w['upperarm01.R']=rot('y',-d)
    if fwd: 
        X=rot('x',np.radians(fwd)); w['upperarm01.L']=X@w['upperarm01.L']; w['upperarm01.R']=X@w['upperarm01.R']
    w['upperleg01.L']=rot('y',-s); w['upperleg01.R']=rot('y',s)
    return w
def loops(v,origin,normal):
    t=trimesh.Trimesh(v,F,process=False); sec=t.section(plane_origin=origin,plane_normal=normal)
    return [] if sec is None else [np.asarray(d) for d in sec.discrete]
def hullper(p,n):
    a=np.array([1,0,0.]) if abs(n[0])<.9 else np.array([0,1,0.]); u=np.cross(n,a);u/=np.linalg.norm(u);w=np.cross(n,u)
    q=np.c_[p@u,p@w]
    try: h=q[ConvexHull(q).vertices]
    except Exception: return 0
    return np.linalg.norm(h-np.roll(h,1,0),axis=1).sum()
def girth(v,o,n,maxd=.12):
    n=np.asarray(n,float);n/=np.linalg.norm(n); best=None
    for l in loops(v,o,n):
        c=(l.max(0)+l.min(0))/2; d=np.linalg.norm(c-o); p=hullper(l,n)
        if p>.05 and d<maxd and (best is None or p>best): best=p
    return best or 0.
Z=np.array([0,0,1.])
WR=None;SGN=1
def truth(v,J):
    fl=v[:,2].min(); H=v[:,2].max()-fl; t={'height':H}
    g=lambda z:girth(v,np.array([0,(J['upperleg01.L'][1]),z]),Z)
    hipz=J['upperleg01.L'][2]; shz=J['upperarm01.L'][2]; T=shz-hipz
    # crotch: highest z at which slice has two separate leg loops
    z=hipz
    while z>fl+.3*H:
        ls=[l for l in loops(v,[0,0,z],Z) if abs((l[:,0].max()+l[:,0].min())/2)<.3*H/1.7 and hullper(l,Z)>.25]
        if not any(l[:,0].min()<0<l[:,0].max() for l in ls): break
        z-=.004
    cz=z; t['crotch_h']=cz-fl
    zs=np.arange(cz+.02,hipz+.45*T,.008); gs=np.array([g(z) for z in zs]); low=zs<hipz+.22*T
    i=np.argmax(np.where(low,gs,0)); t['hip']=gs[i]; t['hip_h']=zs[i]-fl
    from anny.anthropometry import BASE_MESH_WAIST_VERTICES as W
    global WR
    if WR is None:
        b=m.base_mesh_vertex_indices.tolist(); WR=[b.index(i) for i in W]
    wz=v[WR][:,2].mean(); t['waist']=g(wz); t['waist_h']=wz-fl
    t['highhip']=g((wz+zs[i])/2)
    # bust: most forward chest level
    zz=np.arange(wz+.25*(shz-wz),wz+.78*(shz-wz),.008)
    tor=v[np.abs(v[:,0])<.16*H/1.7]
    fr=[tor[np.abs(tor[:,2]-q)<.012][:,1].min() for q in zz]
    k=int(np.argmin(fr)); bz=zz[k]
    if k==0 or k==len(zz)-1: bz=wz+.55*(shz-wz)
    t['bust']=girth(v,np.array([0,J['upperleg01.L'][1],bz]),Z,.2); t['bust_h']=bz-fl; t['underbust']=g(bz-.045*H)
    for s in 'L':
        a=lambda z:girth(v,np.array([np.interp(z,[J['foot.L'][2],J['lowerleg01.L'][2],J['upperleg01.L'][2]],[J['foot.L'][0],J['lowerleg01.L'][0],J['upperleg01.L'][0]]),np.interp(z,[J['foot.L'][2],J['lowerleg01.L'][2],J['upperleg01.L'][2]],[J['foot.L'][1],J['lowerleg01.L'][1],J['upperleg01.L'][1]]),z]),Z)
        kz=J['lowerleg01.L'][2]
        t['thigh']=a(cz-.02); t['knee']=a(kz); t['knee_h']=kz-fl
        t['calf']=max(a(z) for z in np.arange(kz-.17*H/1.7,kz-.05,.012)); t['ankle']=min(a(z) for z in np.arange(fl+.06,fl+.13,.008))
        ua,el,wr=J['upperarm01.L'],J['lowerarm01.L'],J['wrist.L']
        t['bicep']=max(girth(v,ua+(el-ua)*f,el-ua,.06) for f in (.45,.5,.55,.6)); t['wrist']=min(girth(v,el+(wr-el)*f,wr-el,.05) for f in (.86,.9,.94,.98))
        t['forearm']=max(girth(v,el+(wr-el)*f,wr-el,.06) for f in (.1,.2,.3))
        sp=v[(np.abs(v[:,0]-ua[0])<.012)&(np.abs(v[:,1]-ua[1])<.03)]; top=sp[np.argmax(sp[:,2])]
        t['shoulder']=2*top[0]; t['shoulder_h']=top[2]-fl
        t['sleeve']=np.linalg.norm(el-top)+np.linalg.norm(wr-el)
    nb,hd=J['neck01'],J['head']
    t['neck']=min(girth(v,nb+(hd-nb)*f,hd-nb,.08) or 9 for f in (.2,.35,.5,.65,.8))
    t['neck_h']=nb[2]-fl
    return {k:round(float(x)*100,2) for k,x in t.items()}
def render(v,cam_h,dist,pitch,vfov,rng,w=540,h=960,hair=0,yaw=0):
    fl=v[:,2].min(); mesh=wp.Mesh(points=wp.array(v.astype(np.float32),dtype=wp.vec3),indices=wp.array(F.flatten().astype(np.int32)))
    o=np.array([0,-dist,fl+cam_h]); f=h/2/np.tan(np.radians(vfov)/2)
    # image from real (unmirrored) camera facing +y : right = +x of world
    x,y=np.meshgrid(np.arange(w)+.5-w/2,np.arange(h)+.5-h/2); d=np.stack([x/f,np.ones_like(x),-y/f],-1)
    c,s=np.cos(np.radians(pitch)),np.sin(np.radians(pitch)); R=np.array([[1,0,0],[0,c,-s],[0,s,c]])
    d=d@R.T; d/=np.linalg.norm(d,axis=-1,keepdims=True); D=d.reshape(-1,3).astype(np.float32)
    n=len(D); hit=wp.zeros(n,dtype=wp.float32); nor=wp.zeros(n,dtype=wp.vec3)
    wp.launch(cast,dim=n,inputs=[mesh.id,wp.vec3(*o.astype(np.float32).tolist()),wp.array(D,dtype=wp.vec3),hit,nor],device='cpu')
    T=hit.numpy().reshape(h,w);N=nor.numpy().reshape(h,w,3); P=o+d*T[...,None]
    img=np.zeros((h,w,3)); up=d[...,2]; floor=up<0
    img[:]=np.array(rng.choice([[205,200,190],[170,185,190],[215,210,205]]))*(.92+.08*(y/h)[...,None])
    ft=(-(cam_h)/np.where(up<-1e-6,up,-1e-6)); fp=o+d*ft[...,None]; fm=(up<0)&(fp[...,1]<1.2); img[fm]=np.array([125,100,80])*(.9+.1*np.sin(fp[...,0]*20))[fm][:,None]
    b=T>0; H=v[:,2].max()-fl; zr=(P[...,2]-fl)/H
    skin=np.array(rng.choice([[92,58,42],[120,78,56],[70,45,35],[160,112,84]])); shirt=np.array([60,75,110]);pants=np.array([35,35,42])
    col=np.where((zr>.53)[...,None],shirt,pants)*1.; ax=np.abs(P[...,0]) 
    col[(zr>.82)|(zr<.05)]=skin
    if render.lat is not None: pass
    L=np.array([-.3,-.8,.5]);L/=np.linalg.norm(L); sh=.45+.6*np.clip((N*np.sign(-(N*d).sum(-1))[...,None])@L,0,1)
    img[b]=(col*sh[...,None])[b]
    face=b&(zr>.93); 
    img[face&(zr>.945)]=np.array([22,18,18])*(sh[face&(zr>.945)][:,None]) if hair else img[face&(zr>.945)]
    img+=rng.normal(0,3,img.shape)
    return Image.fromarray(np.clip(img,0,255).astype(np.uint8)),b
render.lat=None
@wp.kernel
def cast(mid:wp.uint64,o:wp.vec3,D:wp.array(dtype=wp.vec3),T:wp.array(dtype=wp.float32),N:wp.array(dtype=wp.vec3)):
    i=wp.tid(); q=wp.mesh_query_ray(mid,o,D[i],100.0)
    if q.result: T[i]=q.t; N[i]=q.normal
if __name__=='__main__':
    import os; os.makedirs(out,exist_ok=True)
    for i in range(seed0,seed0+n):
        rng=np.random.default_rng(i); g=float(i%2)*.9+.05  # both sexes
        ph=dict(gender=g,age=float(rng.uniform(.55,.8)),muscle=float(rng.uniform(.3,.8)),weight=float(rng.uniform(.25,.95)),height=float(rng.uniform(.3,.75)),proportions=float(rng.uniform(.3,.8)))
        u=lambda a:float(rng.uniform(-a,a))
        lc={}
        for k,a in {'buttocks-volume-incr':.8,'breast-point-incr':.3,'hip-scale-horiz-incr':.4,'hip-scale-depth-incr':.4,'measure-thigh-circ-incr':.4,'measure-upperarm-circ-incr':.4,'measure-waist-circ-incr':.5,'measure-bust-circ-incr':.4,'measure-shoulder-dist-incr':.4,'measure-hips-circ-incr':.4,'stomach-tone-incr':.5}.items():
            if k in m.local_change_labels: lc[k]=u(a)
        vA,JA=body(ph,lc,armpose(rng.uniform(-6,8),rng.uniform(1,4)))
        vS,JS=body(ph,lc,armpose(rng.uniform(34,40),0,SGN*rng.uniform(48,68)))
        target=(rng.uniform(1.62,1.92) if g<.5 else rng.uniform(1.50,1.80)); k0=target/np.ptp(vA[:,2]); vA*=k0; vS*=k0; JA={b:p*k0 for b,p in JA.items()}
        t=truth(vA,JA)
        cam=dict(cam_h=float(rng.uniform(.7,1.1)),dist=float(rng.uniform(1.9,2.6)),pitch=float(rng.uniform(0,10)),vfov=float(rng.uniform(60,70)))
        def place(v,yaw):
            c=v.copy(); c[:,1]-=JA['upperleg01.L'][1]; a=np.radians(yaw); R=np.array([[np.cos(a),-np.sin(a),0],[np.sin(a),np.cos(a),0],[0,0,1]]); return c@R.T
        f,b1=render(place(vA,rng.uniform(-4,4)),**cam,rng=rng); sd,b2=render(place(vS,90+rng.uniform(-6,6)),**cam,rng=rng)
        ok=all(not(b[0].any() or b[-1].any() or b[:,0].any() or b[:,-1].any()) for b in(b1,b2))
        f.save(f'{out}/{i}_f.png'); sd.save(f'{out}/{i}_s.png'); json.dump(dict(truth=t,cam=cam,ph=ph,ok=bool(ok)),open(f'{out}/{i}.json','w'))
        print(i,ok,t,flush=True)
