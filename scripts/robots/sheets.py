# The two sheets every robot's cut from: lines to engrave, and markings to paint. Four by four cells each.
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import glob, math
N = 512
def engraving(path):
    im = Image.new('L', (N * 4, N * 4), 200); d = ImageDraw.Draw(im)
    def cell(i): return (i % 4 * N, i // 4 * N)
    def line(i, pts, w=7, c=60): x, y = cell(i); d.line([(x + a * N, y + b * N) for a, b in pts], fill=c, width=w, joint='curve')
    def screw(i, a, b, r=12):
        x, y = cell(i); x += a * N; y += b * N
        d.ellipse((x - r, y - r, x + r, y + r), fill=70); d.ellipse((x - r + 4, y - r + 4, x + r - 4, y + r - 4), fill=215); d.line((x - r * .5, y - r * .5, x + r * .5, y + r * .5), fill=90, width=4)
    def slot(i, a, b, w, h, c=30): x, y = cell(i); d.rounded_rectangle((x + a * N, y + b * N, x + (a + w) * N, y + (b + h) * N), radius=min(w, h) * N * .5, fill=c)
    def rect(i, a, b, w, h, c=None, r=14, o=60, wd=7): x, y = cell(i); d.rounded_rectangle((x + a * N, y + b * N, x + (a + w) * N, y + (b + h) * N), radius=r, outline=o, width=wd, fill=c)
    line(1, [(.0, .2), (.3, .2), (.36, .27), (.36, .8), (.42, .87), (1, .87)]); rect(1, .58, .36, .22, .26, 185); [screw(1, a, b, 9) for a, b in ((.1, .1), (.9, .1), (.12, .92), (.62, .4), (.76, .58))]; line(1, [(.36, .5), (.58, .5)], 5)
    for k in range(5): slot(2, .25, .3 + k * .09, .5, .045)
    rect(2, .16, .2, .68, .6)
    line(3, [(.5, 0), (.5, .3), (.44, .38), (.44, .7), (.5, .78), (.5, 1)]); line(3, [(0, .55), (.2, .55), (.28, .62), (.44, .62)], 5); [screw(3, a, b, 9) for a, b in ((.14, .12), (.86, .12), (.14, .88), (.86, .88))]; [slot(3, .64, .36 + k * .06, .18, .028) for k in range(4)]
    line(4, [(0, .62), (.34, .62), (.46, .74), (1, .74)]); line(4, [(.72, 0), (.72, .22), (.82, .32), (1, .32)], 6); [screw(4, a, b, 10) for a, b in ((.08, .12), (.92, .1), (.08, .88), (.92, .88))]; [slot(4, .12, .68 + k * .06, .2, .028) for k in range(3)]
    rect(5, .14, .14, .72, .72); rect(5, .3, .36, .4, .28, 180, o=90, wd=5); [screw(5, a, b, 9) for a, b in ((.08, .08), (.92, .08), (.08, .92), (.92, .92))]
    [screw(6, a, b, 10) for a, b in ((.09, .18), (.91, .18), (.09, .82), (.91, .82))]; line(6, [(.2, 1), (.2, .8), (.3, .68), (.7, .68), (.8, .8), (.8, 1)], 6)
    for k in range(12): slot(7, .1, .07 + k * .075, .8, .03, 90)
    line(8, [(0, .3), (.3, .36), (.5, .6), (.7, .36), (1, .3)]); line(8, [(.5, .6), (.5, 1)]); [screw(8, a, b, 9) for a, b in ((.1, .14), (.9, .14))]
    line(9, [(1, .62), (.66, .62), (.54, .74), (0, .74)]); rect(9, .14, .18, .34, .3, 180); [screw(9, a, b, 8) for a, b in ((.18, .23), (.44, .43), (.08, .88), (.92, .88), (.92, .1))]; line(9, [(.48, .33), (1, .33)], 5)
    line(10, [(.0, .3), (.2, .34), (.3, .62), (.38, 1)]); line(10, [(1, .3), (.8, .34), (.7, .62), (.62, 1)]); line(10, [(.5, .0), (.5, .42)], 5); [slot(10, .2, .48 + k * .07, .07, .03) for k in range(4)]; [slot(10, .73, .48 + k * .07, .07, .03) for k in range(4)]
    for k in range(4): line(11, [(0, .2 + k * .2), (1, .2 + k * .2)], 6)
    line(11, [(.35, .2), (.35, .6)], 6); line(11, [(.7, .4), (.7, .8)], 6); [screw(11, a, b, 9) for a, b in ((.1, .1), (.5, .3), (.9, .5), (.5, .9))]
    line(12, [(0, .16), (.18, .16), (.24, .2), (.76, .2), (.82, .16), (1, .16)], 4); line(12, [(.13, .16), (.13, 1)], 4); line(12, [(.87, .16), (.87, 1)], 4); [screw(12, a, b, 6) for a in (.06, .94) for b in (.08, .3, .5, .7, .92)]; line(12, [(0, .62), (.13, .62)], 4); line(12, [(.87, .4), (1, .4)], 4)
    rect(13, .06, .06, .88, .88, None, 20, 80, 8); [slot(13, .16, .14 + k * .1, .68, .045, 110) for k in range(8)]
    line(14, [(.3, 0), (.3, .4), (.5, .56), (.5, 1)], 5); line(14, [(0, .7), (.5, .7)], 5); rect(14, .62, .2, .24, .3, 182, wd=5); [screw(14, a, b, 8) for a, b in ((.1, .1), (.9, .1), (.1, .9), (.9, .9))]
    d.ellipse((3 * N + .2 * N, 3 * N + .2 * N, 3 * N + .8 * N, 3 * N + .8 * N), outline=60, width=8); [screw(15, .5 + .4 * math.cos(a), .5 + .4 * math.sin(a), 10) for a in (.78, 2.35, 3.92, 5.5)]
    im.filter(ImageFilter.GaussianBlur(1.3)).save(path)
def marking(path, font):
    im = Image.new('RGBA', (N * 4, N * 4), (0, 0, 0, 0)); d = ImageDraw.Draw(im); navy, red, white = (22, 40, 60, 255), (150, 34, 22, 255), (214, 209, 196, 255)
    def badge(i, c):
        x, y = i % 4 * N, i // 4 * N; d.ellipse((x + 70, y + 70, x + N - 70, y + N - 70), outline=c, width=46); d.rectangle((x + 20, y + N * .44, x + N - 20, y + N * .56), fill=c)
    def word(i, lines, size, c):
        f = ImageFont.truetype(font, size); x, y = i % 4 * N + N / 2, i // 4 * N + N / 2
        for j, s in enumerate(lines): d.text((x, y + (j - (len(lines) - 1) / 2) * size * .95), s, font=f, fill=c, anchor='mm')
    badge(0, navy); badge(8, white)
    for i, s, c in ((2, '44', navy), (5, '07', navy), (6, '19', navy), (3, '19', white), (9, '07', white)): word(i, [s], 430, c)
    word(4, ['MIND', 'ABOARD'], 150, red); word(7, ['KEEP', 'CLEAR'], 160, red); word(10, ['MIND', 'ABOARD'], 150, white); word(11, ['DO NOT', 'WAKE'], 140, white)
    x, y = N, 0
    for k in range(-4, 12, 2): d.polygon([(max(x, min(x + N, x + k * 64)), y + N), (max(x, min(x + N, x + k * 64 + 64)), y + N), (max(x, min(x + N, x + k * 64 + 320)), y), (max(x, min(x + N, x + k * 64 + 256)), y)], fill=(20, 20, 20, 255))
    im.save(path)
