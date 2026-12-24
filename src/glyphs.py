"""把页面上用到的字转成矢量轮廓，这样生成的 PDF 不用嵌入字体。
用法: python3 src/glyphs.py NotoSansSC[wght].ttf   （需要 pip install fonttools）
字体：Noto Sans SC，SIL OFL 许可"""
import io, json, sys
from pathlib import Path
from fontTools import subset
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

CHARS = "0123456789:/月日年主题期线索笔记总结周一二三四五六备注今重点时间待办清单要且紧急不其他"

class Pen(BasePen):
    def __init__(s, g): super().__init__(g); s.o = []
    def _moveTo(s, p): s.o += ["M", *map(round, p)]
    def _lineTo(s, p): s.o += ["L", *map(round, p)]
    def _curveToOne(s, a, b, c): s.o += ["C", *(round(v) for p in (a, b, c) for v in p)]
    def _closePath(s): s.o.append("Z")

f = TTFont(sys.argv[1])
sub = subset.Subsetter(); sub.populate(text=CHARS); sub.subset(f)
b = io.BytesIO(); f.save(b); f = instancer.instantiateVariableFont(TTFont(b), {"wght": 400})
gs, cmap, out = f.getGlyphSet(), f.getBestCmap(), {}
for ch in sorted(set(CHARS)):
    p = Pen(gs); gs[cmap[ord(ch)]].draw(p); out[ch] = [gs[cmap[ord(ch)]].width, p.o]
Path(__file__).with_name("glyphs.js").write_text("// 由 glyphs.py 生成。字形来自 Noto Sans SC（SIL OFL）\nconst GLYPHS=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
