"""Decontaminate the outer RGB rim without modifying player alpha or animation geometry."""
from pathlib import Path
import argparse
import hashlib
import json
import shutil
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
LIVE = ROOT/'public/assets/characters/frostleaf_v2'
LAB = ROOT/'public/compare/player-edges'
ORIGINAL = LAB/'original'
STAGED = ROOT/'assets_raw/player-edges'
MANIFEST = LAB/'original-hashes.json'


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def repair(im):
    rgba = np.array(im)
    a = rgba[:,:,3]
    # A 3x3 erosion identifies solid interior donors. Never change the silhouette.
    low = np.asarray(im.getchannel('A').filter(ImageFilter.MinFilter(3)))
    rgb = rgba[:,:,:3].astype(np.float32)
    lum = rgb @ np.array([.299,.587,.114],dtype=np.float32)
    outer = np.asarray(im.getchannel('A').filter(ImageFilter.MinFilter(5)))
    rim = (low<136) | ((outer<48) & (lum>160))
    y,x = np.where((a>0) & rim & (lum>65) & (np.ptp(rgb,axis=2)<82))
    if not len(y):
        return im.copy()
    dy,dx = np.mgrid[-3:4,-3:4].reshape(2,-1)
    yy = (y[:,None]+dy).clip(0,a.shape[0]-1)
    xx = (x[:,None]+dx).clip(0,a.shape[1]-1)
    d2 = dx*dx+dy*dy
    solid = (low[yy,xx]>=200) & (d2<=10)
    # Prefer deeper donors for thick rims, but retain one-pixel ink lines on thin parts.
    deep = solid & (outer[yy,xx]>=100)
    solid = np.where(((deep.sum(axis=1)>=2) & (low[y,x]>=136))[:,None],deep,solid)
    rank = np.where(solid,d2,100)
    # Include ties to keep diagonals and mirrored sprites symmetric.
    near = solid & (rank<=np.partition(rank,2,axis=1)[:,2,None])
    count = near.sum(axis=1)
    weights = near/np.maximum(1,d2)
    ref = (rgb[yy,xx]*weights[:,:,None]).sum(axis=1)/np.maximum(.01,weights.sum(axis=1))[:,None]
    inside = ref @ [.299,.587,.114]
    # Suppress only neutral upward spikes. A pale interior (hair, fur, metal)
    # vetoes the change, even on a partially transparent boundary.
    strength = np.clip((lum[y,x]-inside-32)/58,0,1)*np.clip((155-inside)/70,0,1)
    strength *= (count>=2) & (np.max(lum[yy,xx]*near,axis=1)<182)
    strength *= np.where(low[y,x]<136,1,.80)
    result = np.rint(rgb[y,x]+strength[:,None]*(ref-rgb[y,x]))
    darker = result.sum(axis=1)<rgb[y,x].sum(axis=1)
    rgba[y[darker],x[darker],:3] = result[darker].astype('uint8')
    return Image.fromarray(rgba)


def main(mode):
    files = sorted(p.relative_to(LIVE) for p in LIVE.glob('*/*/*.png'))
    assert len(files)==212
    LAB.mkdir(exist_ok=True,parents=True)
    if not MANIFEST.exists():
        if mode!='preview': raise RuntimeError('Run preview first')
        for f in files:
            (ORIGINAL/f).parent.mkdir(exist_ok=True,parents=True)
            if not (ORIGINAL/f).exists(): shutil.copyfile(LIVE/f,ORIGINAL/f)
            assert digest(ORIGINAL/f)==digest(LIVE/f)
        MANIFEST.write_text(json.dumps({f.as_posix():digest(ORIGINAL/f) for f in files},indent=2))
    hashes = json.loads(MANIFEST.read_text())
    total = np.zeros(4,dtype=np.int64)
    for f in files:
        assert digest(ORIGINAL/f)==hashes[f.as_posix()]
        if mode=='preview':
            im=Image.open(ORIGINAL/f)
            assert im.mode=='RGBA' and im.size==(256,256)
            out=repair(im)
            old,new=np.asarray(im),np.asarray(out)
            assert np.array_equal(old[:,:,3],new[:,:,3])
            low=np.asarray(im.getchannel('A').filter(ImageFilter.MinFilter(3)))
            def bright(arr):
                return ((arr[:,:,3]>=48)&(low<48)&(arr[:,:,:3].min(axis=2)>=195)).sum()
            total += [np.any(old!=new,axis=2).sum(),(old[:,:,3]>0).sum(),bright(old),bright(new)]
            (STAGED/f).parent.mkdir(exist_ok=True,parents=True)
            out.save(STAGED/f)
        else:
            assert digest(LIVE/f) in (digest(ORIGINAL/f),digest(STAGED/f)),f
    if mode!='preview':
        for f in files: shutil.copyfile((STAGED if mode=='apply' else ORIGINAL)/f,LIVE/f)
    else:
        print('changed, nonzero, bright rim before/after',total)
    print(mode,len(files))

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('mode',choices=['preview','apply','restore'])
    main(parser.parse_args().mode)
