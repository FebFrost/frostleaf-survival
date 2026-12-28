"""S10/Z9 articulated originals, compatible with run_creatures_anim_v1. No full-directory staging."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import run_creatures_anim_v1 as old

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'public/compare/north-v3'
WORK = ROOT / 'assets_raw/north_v3'
OUT = SRC / 'sequences'
NAMES = {'survivor':'S10', 'zombie':'Z9'}
S = .5

def build(kind):
    human = kind == 'survivor'
    im = Image.open(SRC / ('s2.png' if human else 'z2.png')).convert('RGBA')
    im = im.crop((580,0,1130,887) if human else (0,0,595,887))
    def piece(poly, pivot, under=None):
        mask = Image.new('L',im.size)
        ImageDraw.Draw(mask).polygon(poly,255)
        p = Image.new('RGBA',im.size)
        if under:
            d = ImageDraw.Draw(p)
            for col, points in under: d.polygon(points,col)
        p.alpha_composite(Image.composite(im,Image.new('RGBA',im.size),mask))
        l,t,r,b = p.getbbox()
        return p.crop((l,t,r,b)).resize((round((r-l)*S),round((b-t)*S)),Image.Resampling.LANCZOS), ((pivot[0]-l)*S,(pivot[1]-t)*S)
    if human:
        hip=(295,688)
        neck=(295,374)
        sh=(211,462)
        far=(385,467)
        nleg=(239,685)
        fleg=(342,685)
        head=piece([(100,50),(510,50),(510,346),(450,360),(385,350),(335,361),(235,370),(110,343)],neck)
        sleeve=[(163,467),(187,437),(227,436),(261,465),(251,605),(234,650),(172,650),(152,609)]
        near_arm=piece(sleeve,sh)
        far_arm=near_arm
        cloth=[('#14141e',[(165,402),(290,386),(423,431),(419,698),(177,701)]),
               ('#2d2e42',[(175,408),(390,410),(388,683),(190,687)]),
               ('#161623',[(185,590),(274,561),(275,698),(184,699)])]
        torso=piece([(163,350),(457,347),(446,675),(408,703),(260,704),(253,737),(110,740),(124,632),(247,597),(248,483),(215,442),(155,429)],hip,cloth)
        near_leg=piece([(194,716),(256,703),(293,700),(298,852),(181,851)],nleg,[('#242333',[(200,674),(285,674),(280,750),(200,751)])])
        far_leg=piece([(294,703),(413,703),(413,853),(300,853)],fleg,[('#242333',[(304,671),(370,671),(370,750),(305,750)])])
    else:
        hip=(242,649)
        neck=(283,370)
        sh=(164,453)
        far=(327,457)
        nleg=(186,654)
        fleg=(309,654)
        head=piece([(32,58),(529,55),(530,415),(395,425),(326,378),(241,372),(120,339),(36,329)],neck)
        near_arm=piece([(51,411),(173,409),(217,443),(196,536),(205,566),(181,566),(197,625),(178,672),(109,666),(70,626)],sh)
        far_arm=piece([(378,558),(596,450),(587,649),(379,657)],far,
          [('#131416',[(311,424),(358,430),(427,596),(389,631),(306,531)]),('#535156',[(323,448),(348,445),(402,569),(378,582)])])
        torso=piece([(102,331),(244,356),(388,371),(399,454),(385,547),(370,613),(365,647),(170,682),(196,601),(205,453),(126,411)],hip,
          [('#19191c',[(114,395),(277,370),(356,428),(354,642),(132,651)]),('#363638',[(136,428),(248,413),(228,624),(154,628)])])
        near_leg=piece([(94,674),(185,669),(252,673),(263,852),(91,853)],nleg,[('#242326',[(132,628),(230,630),(228,695),(152,709)])])
        far_leg=piece([(260,655),(367,648),(399,859),(258,859)],fleg,[('#202124',[(276,625),(356,631),(355,719),(280,719)])])
    offsets={name:((x-hip[0])*S,(y-hip[1])*S) for name,(x,y) in
             zip(('neck','sh_near','sh_far','hip_near','hip_far'),(neck,sh,far,nleg,fleg))}
    return dict(type='biped',head=head,torso=torso,near_arm=near_arm,far_arm=far_arm,
                near_leg=near_leg,far_leg=far_leg,leg_len=(845-hip[1])*S,offsets=offsets)

def pose_for(kind,act,i,source):
    p=source.copy()
    if act=='idle':
        p.update(lean=[0,-1,-2,-1][i],head=[0,-1,-1,0][i],n_leg=0,f_leg=0)
    if act=='move':
        p['lean']+=4
        p['n_leg']=[-32,-20,7,33,20,-7][i]
        p['f_leg']=[33,20,-7,-32,-20,7][i]
        if kind=='zombie': p['f_arm']*=.36
    if act=='attack':
        if kind=='zombie':
            p.update(f_arm=[-14,-25,-32,19,10,0][i],n_arm=[-15,-29,-40,68,47,8][i])
        else:
            p.update(lean=[8,13,-16,-4][i],head=[3,5,-7,0][i],n_arm=[-25,-39,78,21][i],f_arm=[8,22,66,14][i])
    if act=='death':
        p.update(lean=[20,-29,-62,-87][i],head=[16,-24,-55,-84][i],
                 n_arm=[38,24,28,73][i],f_arm=[-15,8,17,44][i] if kind=='zombie' else [-30,12,37,68][i])
    return p

def save_frame(im,path,height,act,i):
    # Original source is doubled by the old renderer. Keep scale constant for all poses.
    scale=height/(767 if height==194 else 758)
    box = im.getchannel('A').point(lambda v:255 if v>=128 else 0).getbbox()
    l,t,r,b=box
    dx=128-512*scale
    if act=='death' and i>=2: dx=128-(l+r)*scale/2
    dx=min(max(dx,4-l*scale),252-r*scale)
    dy=242-b*scale
    dst=Image.new('RGBA',(256,256))
    dst.alpha_composite(im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.LANCZOS),(round(dx),round(dy)))
    path.parent.mkdir(parents=True,exist_ok=True)
    dst.save(path)

def sheet(root,kind):
    dest=Image.new('RGBA',(6*256,4*256),'#293441')
    for row,(act,cfg) in enumerate(old.CREATURE_ACTIONS[kind].items()):
        for i in range(len(cfg['poses'])):
            path=root/kind/act/f'{act}_{i}.png'
            if path.exists():dest.alpha_composite(Image.open(path),(i*256,row*256))
    dest.save(root/f'{kind}.png')

def draft(kind):
    rig=build(kind)
    for act,cfg in old.CREATURE_ACTIONS[kind].items():
        for i,src in enumerate(cfg['poses']):
            offsets=rig['offsets'].copy()
            if act=='move':
                # Both legs swing through a common sagittal plane instead of crossing at the hip.
                offsets['hip_near']=(-4, [0,-13,-6,0,0,0][i])
                offsets['hip_far']=(4, [0,0,0,0,-13,-6][i])
            elif act=='attack':
                offsets.update(hip_near=(-6,0),hip_far=(6,0))
            im,mask=old.render_creature_frame(dict(rig,offsets=offsets),pose_for(kind,act,i,src),1024,
                                              ground_y=730 if act=='death' and i>=2 else 875)
            l,t,r,b=im.getbbox()
            assert min(l,t)>1 and max(r,b)<1023, (kind,act,i,im.getbbox())
            frame=f'{act}_{i}.png'
            work=WORK/kind
            work.mkdir(exist_ok=True,parents=True)
            im.save(work/frame)
            Image.fromarray(mask.astype('uint8')*255).save(work/('head_'+frame))
            save_frame(im,OUT/'rig'/kind/act/frame,194 if kind=='survivor' else 198,act,i)
    sheet(OUT/'rig',kind)

if __name__=='__main__':
    for k in NAMES: draft(k)
