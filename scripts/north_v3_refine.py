"""Low-denoise pass. Requires the isolated local ComfyUI and north_v3_rig drafts."""
from north_v3_rig import WORK, OUT, old, Image, ImageFilter, np, sheet, save_frame, NAMES
import hashlib
import argparse

STYLE='pixel art, 2D side scrolling game sprite, 2.8 head tall chibi proportions, chunky pixel edges, flat shading, dark outline, full body, right facing, solid pure green background, '
DESC={
 'survivor':'lone weary railway clerk, navy peaked cap with gold badge, dark hair, burgundy scarf, double breasted navy blue patched short coat, four brass buttons, small tan satchel, dark boots',
 'zombie':'menacing infected with torn white hood, one tiny orange eye slit in black face, black ice shards, dark tactical vest, charcoal trousers, snow boots, rusty orange short blade'
}
NEG='blurry, watercolor, realistic, photorealistic, gradient, cast shadow, outline glow, text, watermark, floor, grass, cute smile, blush, extra limbs, multiple people, stray details'
def refine(kind,act,i,legacy):
    name=f'{act}_{i}.png'
    path=WORK/kind/name
    im=Image.open(path).convert('RGBA')
    head=Image.open(WORK/kind/('head_'+name)).convert('L')
    seed=73404 if kind=='survivor' else 73101
    desc=STYLE+DESC[kind]+', '+{'idle':'idle breathing','move':'alternating walking stride','attack':'defensive shove' if kind=='survivor' else 'lunge with blade','death':'falling and collapsing'}[act]
    # AKchibi's SD1.x cross-attention is 768-wide. NoobAI XL expects 2048.
    loras=old.LORAS if legacy else [entry for entry in old.LORAS if 'pixel-Illustrius' in entry[0]]
    tag=hashlib.sha256(path.read_bytes()+desc.encode()+(b'' if legacy else b'pixel-xl')).hexdigest()[:12]
    cache=WORK/kind/f'refined-{tag}.png'
    if not cache.exists():
        bg=Image.new('RGB',im.size,(0,255,0))
        bg.paste(im,mask=im.getchannel('A'))
        key=old.il.comfy_upload_image(bg,f'north-{tag}.png')
        wf=old.il.build_img2img_workflow(key,old.CKPT,loras,desc,NEG,seed,24,5.5,.30)
        wf['9']={'class_type':'PreviewImage','inputs':{'images':['8',0]}}
        result,elapsed=old.il.comfy_run_prompt(wf,timeout_sec=300)
        result.save(cache)
        print(kind,act,i,elapsed,flush=True)
    # Preserve silhouette, head, dark contours and small identifying colour accents.
    ai=np.asarray(Image.open(cache).convert('RGB'),dtype='float32')
    orig=np.asarray(im,dtype='float32')
    base=orig[:,:,:3]
    safe=np.asarray(im.getchannel('A').filter(ImageFilter.MinFilter(7)))>128
    fixed=np.asarray(head.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(3)))/255
    err=np.max(abs(ai-base),axis=2)
    w=.76*safe*(1-fixed)*np.clip(1-(err-24)/65,0,1)
    w[np.array(head)==255]=0
    # Reuse the sprite's own chroma to prevent colour cycling on patches, buttons and straps.
    light=np.clip((ai-base) @ np.array([.299,.587,.114]),-30,30)
    rgb=np.clip(base+light[:,:,None]*w[:,:,None],0,255)
    out=Image.fromarray(np.dstack((np.rint(rgb),orig[:,:,3])).astype('uint8'))
    assert np.array_equal(np.array(out)[np.array(head)==255,:3],base[np.array(head)==255])
    save_frame(out,OUT/('legacy' if legacy else 'il')/kind/act/name,194 if kind=='survivor' else 198,act,i)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--legacy-test',action='store_true')
    legacy=parser.parse_args().legacy_test
    for act in ('move','idle','attack','death'):
        for kind in NAMES:
            if legacy and (act!='move' or kind!='survivor'): continue
            for i in range(len(old.CREATURE_ACTIONS[kind][act]['poses'])):
                refine(kind,act,i,legacy)
            sheet(OUT/('legacy' if legacy else 'il'),kind)
