"""Normalize the two GPT walk trials and explicitly promote a reviewed, complete IL batch."""
import argparse
import hashlib
import shutil
from pathlib import Path
from north_v3_rig import ROOT, OUT, NAMES, old, Image, np

LIVE=ROOT/'public/assets/enemies_v2'

def bounds(im):
    return im.getchannel('A').point(lambda v:255 if v>=128 else 0).getbbox()

def gpt_trial(kind):
    src=Image.open(OUT/f'gpt-{kind}.png').convert('RGBA')
    w,h=src.width//3,src.height//2
    samples=[]
    for i in range(6):
        x,y=i%3*w,i//3*h
        frame=src.crop((x,y,x+w,y+h))
        left,top,right,bottom=bounds(frame)
        assert 0<left<right<w and 0<top<bottom<h
        samples.append((frame,top,bottom))
    scale=(194 if kind=='survivor' else 198)/np.median([b-t for _,t,b in samples])
    folder=OUT/'gpt'/kind/'move'
    folder.mkdir(parents=True,exist_ok=True)
    for i,(frame,t,b) in enumerate(samples):
        # Correct sheet layout drift, not pose or clothing changes.
        head=frame.crop((0,t,w,t+round((b-t)*.35)))
        l,_,r,_=bounds(head)
        canvas=Image.new('RGBA',(256,256))
        canvas.alpha_composite(frame.resize((round(w*scale),round(h*scale)),Image.Resampling.LANCZOS),
                               (round(128-(l+r)*.5*scale),round(242-b*scale)))
        canvas.save(folder/f'move_{i}.png')

def frames():
    for kind in NAMES:
        for act,cfg in old.CREATURE_ACTIONS[kind].items():
            for i in range(len(cfg['poses'])):
                yield kind,act,i,Path(kind)/act/f'{act}_{i}.png'

def backup():
    for _,_,_,rel in frames():
        dest=OUT/'original'/rel
        dest.parent.mkdir(parents=True,exist_ok=True)
        if not dest.exists(): shutil.copyfile(LIVE/rel,dest)

def check(promote):
    seen=set()
    for kind,act,i,rel in frames():
        p=OUT/'il'/rel
        img=Image.open(p)
        assert img.size==(256,256) and img.mode=='RGBA'
        l,t,r,b=bounds(img)
        assert l>1 and r<255 and t>1 and abs(b-242)<=1,(p,bounds(img))
        if act=='idle':
            assert abs(b-t-(194 if kind=='survivor' else 198))<=4,(p,bounds(img))
        digest=hashlib.sha256(img.tobytes()).digest()
        assert digest not in seen,rel
        seen.add(digest)
        assert (LIVE/rel).read_bytes() in ((OUT/'original'/rel).read_bytes(),p.read_bytes()),rel
    print(len(seen),'frames verified')
    if promote:
        for _,_,_,rel in frames():
            shutil.copyfile(OUT/'il'/rel,LIVE/rel)
            assert (LIVE/rel).read_bytes()==(OUT/'il'/rel).read_bytes()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('command',choices=['prepare','check','promote'])
    cmd=parser.parse_args().command
    if cmd=='prepare':
        for kind in NAMES: gpt_trial(kind)
        backup()
    else: check(cmd=='promote')
