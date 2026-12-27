"""Run with python tests/player_edges_test.py. Full audit uses the local original archive."""
import sys
import unittest
from pathlib import Path
import hashlib
import json
import numpy as np
from PIL import Image,ImageFilter
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from player_edges import LIVE,ORIGINAL,MANIFEST,repair


class PlayerEdges(unittest.TestCase):
    def test_white_tail_and_internal_glint(self):
        sprite=np.zeros((24,24,4),dtype=np.uint8)
        sprite[3:20,4:20]=[210,205,202,255]
        sprite[2,5:19]=[255,255,255,99]
        sprite[10:20,4:20]=[20,20,30,255]
        sprite[15,10]=255
        sprite[20,5:19]=[245,245,245,170]
        fixed=np.array(repair(Image.fromarray(sprite)))
        np.testing.assert_array_equal(fixed[:9],sprite[:9])
        np.testing.assert_array_equal(fixed[15,10],sprite[15,10])
        np.testing.assert_array_equal(fixed[:,:,3],sprite[:,:,3])
        self.assertLess(fixed[20,10,0],50)

    @unittest.skipUnless(MANIFEST.exists(),'Requires local player-edges archive')
    def test_shipping_sprites(self):
        hashes=json.loads(MANIFEST.read_text())
        self.assertEqual(len(hashes),212)
        metrics={}
        for name,sha in hashes.items():
            self.assertEqual(hashlib.sha256((ORIGINAL/name).read_bytes()).hexdigest(),sha)
            im=Image.open(ORIGINAL/name)
            fixed=Image.open(LIVE/name)
            self.assertEqual(fixed.mode,'RGBA')
            self.assertEqual(fixed.size,(256,256))
            a,b=np.asarray(im),np.asarray(fixed)
            np.testing.assert_array_equal(a[:,:,3],b[:,:,3],err_msg=name)
            np.testing.assert_array_equal(b,np.asarray(repair(im)),err_msg=name)
            alpha=im.getchannel('A')
            inner=np.asarray(alpha.filter(ImageFilter.MinFilter(5)))>=136
            np.testing.assert_array_equal(a[inner],b[inner],err_msg=name)
            diff=np.any(a!=b,axis=2)
            self.assertTrue(np.all(b[diff,:3].sum(axis=1)<a[diff,:3].sum(axis=1)))
            rim=(np.asarray(alpha.filter(ImageFilter.MinFilter(3)))<48)&(a[:,:,3]>=48)
            bright=lambda arr:int((rim&(arr[:,:,:3].min(axis=2)>=195)).sum())
            key=name.rsplit('/',1)[0]
            m=metrics.setdefault(key,[0,0,0,0])
            for j,val in enumerate([bright(a),bright(b),int(diff.sum()),int(inner.sum())]):m[j]+=val
        self.assertEqual(len(metrics),36)
        self.assertTrue(all(v[0]>v[1] for v in metrics.values()))
        print('bright before / after, changed RGB, protected interior',np.sum(list(metrics.values()),axis=0))
        print('actions',len(metrics),'frames',len(hashes))

if __name__=='__main__': unittest.main()
