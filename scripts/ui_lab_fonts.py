"""Build offline UI samples from local TTF + OFL files. See public/ui-lab/fonts/README.md."""
from hashlib import sha256
from pathlib import Path
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/ui-lab/fonts'
SOURCES = {
    'Sans': ('NotoSansSC', 'a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da'),
    'Serif': ('NotoSerifSC', '050080d9255a86808f2945bffac582b31ef32bc36411ce29563b4961670c66f9'),
    'Kai': ('LXGWWenKai', '9fe0868ce1910bfab748506c4d01015f257a1bcbc4ef08658b1744a6548ddc90'),
}


def repertoire():
    # GB 2312 rows 16–55 (last five positions unassigned).
    chars = {bytes([a, b]).decode('gb2312', 'ignore')
             for a in range(0xb0, 0xd8) for b in range(0xa1, 0xff)} - {''}
    assert len(chars) == 3755
    for path in [*ROOT.glob('src/**/*.ts'), ROOT / 'ui-lab.html']:
        if path.exists():
            chars.update(c for c in path.read_text('utf-8') if '㐀' <= c <= '鿿')
    required = set(map(ord, chars)) | set(range(32, 127))
    extra = set(map(ord, '·—…“”‘’℃°±×÷→←↑↓↵−•‧‰～★☆△▲▽▼◆◇○●□■✓✕'))
    for lo, hi in [(0x2010, 0x2027), (0x3000, 0x303f), (0xff01, 0xff5e)]:
        extra.update(range(lo, hi + 1))
    # Keep the comparison set stable while the event panels are being edited.
    required.update(map(ord, '─′º‹›低血受击瞄准顶部通知电源接通 · 门锁打开鸣灯蛾'))
    for path in [*ROOT.glob('src/uiLab/**/*.ts'), *ROOT.glob('src/uiLab/**/*.css'),
                 ROOT / 'ui-lab.html']:
        required.update(ord(c) for c in path.read_text('utf-8') if ord(c) > 127)
    return required, extra


def build(folder):
    required, extra = repertoire()
    for style, (source, digest) in SOURCES.items():
        path = folder / (source + '.ttf')
        if sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError(f'Unexpected font revision: {path}')
        font = TTFont(path, recalcTimestamp=False)
        options = subset.Options()
        options.hinting = False
        options.name_IDs += [13, 14]
        sub = subset.Subsetter(options)
        sub.populate(unicodes=required | extra)
        sub.subset(font)
        if 'fvar' in font:
            instantiateVariableFont(font, {'wght': 400}, inplace=True)
        family = 'FL ' + style
        names = font['name']
        for key, value in {1: family, 2: 'Regular', 3: family + ' UI subset',
                           4: family, 6: 'FL' + style + '-Regular'}.items():
            names.removeNames(nameID=key)
            names.setName(value, key, 3, 1, 0x409)
        font.flavor = 'woff2'
        out = OUT / (style.lower() + '.woff2')
        font.save(out)
        check = TTFont(out)
        cmap = check.getBestCmap()
        if missing := required - cmap.keys():
            raise ValueError(f'{family} missing {sorted(missing)}')
        assert check['OS/2'].usWeightClass == 400 and 'fvar' not in check
        license_bytes = (folder / (source + '.txt')).read_bytes()
        cleaned = re.sub(rb'[ \t]+(?=\r?$)', b'', license_bytes, flags=re.MULTILINE)
        (OUT / (style.lower() + '-OFL.txt')).write_bytes(cleaned)
        print(family, len(cmap), out.stat().st_size, flush=True)


if __name__ == '__main__':
    build(Path(sys.argv[1]))
