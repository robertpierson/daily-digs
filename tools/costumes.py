"""Generates costumes.js: pixel-art animal costumes the groundhog wears.

Every costume is drawn from soft outlined shapes (plush look: each part gets its own
outline, a shade on the lower right and a highlight on the upper left). The groundhog's
buck teeth always poke out under the costume's muzzle: it's a groundhog in a suit.

    python tools/costumes.py            -> writes costumes.js
    python tools/costumes.py --preview  -> also writes costumes-preview.png (needs Pillow)
"""
import json, math, random, sys, os

OY = 7  # headroom above the head for tall ears / horns; trimmed afterwards


class Spr:
    def __init__(s, w, h):
        s.w, s.h = w, h
        s.g = [[None] * w for _ in range(h)]

    def px(s, x, y, c):
        x, y = int(x), int(y)
        if 0 <= x < s.w and 0 <= y < s.h and c:
            s.g[y][x] = c

    def get(s, x, y):
        return s.g[y][x] if 0 <= x < s.w and 0 <= y < s.h else None

    def shape(s, inside, col, line, shade=None, light=None):
        """Fill a shape with its own 1px outline. inside(x, y) uses pixel centers."""
        for y in range(s.h):
            for x in range(s.w):
                X, Y = x + 0.5, y + 0.5
                if inside(X, Y):
                    c = col
                    if shade and not inside(X + 1.3, Y + 1.6):
                        c = shade
                    elif light and not inside(X - 1.1, Y - 1.3):
                        c = light
                    s.g[y][x] = c
                elif line and any(inside(X + dx, Y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    s.g[y][x] = line

    def ell(s, cx, cy, rx, ry, col, line, shade=None, light=None):
        s.shape(lambda X, Y: ((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2 <= 1, col, line, shade, light)

    def tube(s, pts, r0, r1, col, line, shade=None, light=None):
        s.shape(tubef(pts, r0, r1), col, line, shade, light)

    def poly(s, pts, col, line, shade=None, light=None):
        def inside(X, Y):
            n, c = len(pts), False
            for i in range(n):
                (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % n]
                if (y1 > Y) != (y2 > Y) and X < (x2 - x1) * (Y - y1) / (y2 - y1) + x1:
                    c = not c
            return c
        s.shape(inside, col, line, shade, light)

    def paint(s, inside, col, over=None):
        """Recolor existing pixels inside a region (markings). over: only these colors."""
        for y in range(s.h):
            for x in range(s.w):
                if s.g[y][x] and (over is None or s.g[y][x] in over) and inside(x + 0.5, y + 0.5):
                    s.g[y][x] = col

    def trim(s):
        top = next(y for y in range(s.h) if any(s.g[y]))
        bot = max(y for y in range(s.h) if any(s.g[y]))
        s.g = s.g[top:bot + 1]
        s.h = len(s.g)
        return top


def tube_t(pts, X, Y):
    """Distance from (X, Y) to a polyline, and how far along it (0..1) the nearest point is."""
    total = sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))
    acc, best = 0, (1e9, 0)
    for i in range(len(pts) - 1):
        (x1, y1), (x2, y2) = pts[i], pts[i + 1]
        L = math.dist(pts[i], pts[i + 1])
        u = max(0, min(1, ((X - x1) * (x2 - x1) + (Y - y1) * (y2 - y1)) / (L * L)))
        d = math.hypot(X - (x1 + u * (x2 - x1)), Y - (y1 + u * (y2 - y1)))
        if d < best[0]:
            best = (d, (acc + u * L) / total)
        acc += L
    return best


def tubef(pts, r0, r1):
    """A tail: a tube along pts, radius r0 at the start growing to r1 at the tip."""
    def inside(X, Y):
        d, t = tube_t(pts, X, Y)
        return d <= r0 + (r1 - r0) * t
    return inside


def along(pts, lo, hi):
    return lambda X, Y: lo <= tube_t(pts, X, Y)[1] <= hi


def ellf(cx, cy, rx, ry):
    return lambda X, Y: ((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2 <= 1


# ---------------------------------------------------------------- species
# c: main, sh: shade, li: light, be: belly/muzzle, ln: outline, plus extras
SPECIES = {
    'leopard': dict(name='Snow leopard', c='#e9e6de', sh='#bdb8ab', li='#faf9f5', be='#ffffff', ln='#4d4b55',
                    ear='round', inner='#e9b7bd', tail='long', spot='#3f3e48', eye='#3a5a5a', nose='#e39aa6'),
    'polar': dict(name='Polar bear', c='#f6f2e7', sh='#d8cfbb', li='#ffffff', be='#fffaf0', ln='#5f574a',
                  ear='bear', inner='#e8d6c2', tail=None, eye='#1b1612', nose='#2a2420', bigmuzzle=True),
    'arcticfox': dict(name='Arctic fox', c='#f4f7fb', sh='#c9d5e3', li='#ffffff', be='#ffffff', ln='#56607a',
                      ear='pointy', inner='#f2bccb', tail='fluffy', tailtip=None, eye='#2a3040', nose='#3a3a48'),
    'penguin': dict(name='Penguin', c='#323a52', sh='#232a3d', li='#4a5574', be='#ffffff', ln='#151a26',
                    ear=None, tail=None, beak='#f4a23a', feet='#f4a23a', eye='#10131c', face='penguin'),
    'bunny': dict(name='Bunny', c='#f3e3d0', sh='#d9bfa3', li='#fff7ee', be='#ffffff', ln='#6a5040',
                  ear='bunny', inner='#f4a8b4', tail='puff', eye='#2a1a14', nose='#f08a9c'),
    'raccoon': dict(name='Raccoon', c='#a3a4ad', sh='#7d7e89', li='#c2c3cb', be='#e9e8ec', ln='#3a3a44',
                    ear='round', inner='#5a5a66', tail='ringed', ring='#4a4a55', eye='#111111', nose='#222222', mask='#4a4a55'),
    'fox': dict(name='Red fox', c='#ee8a3c', sh='#c9652a', li='#ffad5f', be='#fff6ea', ln='#6b3018',
                ear='pointy', inner='#3a2420', tail='fluffy', tailtip='#ffffff', eye='#2a1610', nose='#2a1610',
                socks='#4a2a20', cheeks=True),
    'redpanda': dict(name='Red panda', c='#cf5e2c', sh='#a7441c', li='#eb8048', be='#3a2620', ln='#4d200e',
                     ear='round', inner='#ffffff', tail='ringed', ring='#8a3412', eye='#1a0d08', nose='#1a0d08',
                     socks='#3a2620', face='redpanda'),
    'dragon': dict(name='Baby dragon', c='#72c66a', sh='#4f9f4c', li='#9be08f', be='#f6e6a6', ln='#2c5a2c',
                   ear='horns', inner='#f6e6a6', tail='dragon', eye='#1b2a14', nose='#4f9f4c', wings='#a8e0f0', spikes='#f2a65a'),
    'unicorn': dict(name='Unicorn', c='#fbf7fb', sh='#ddd2e6', li='#ffffff', be='#ffffff', ln='#6a5a7a',
                    ear='pony', inner='#f6b6c8', tail='mane', eye='#2a1a30', nose='#f0a0b4',
                    horn='#f5cf5a', mane=['#ff9fb5', '#ffd27a', '#9fe0a8', '#9fc8ff', '#c9a6ff']),
    'mouse': dict(name='Mouse', c='#b9b6c4', sh='#9590a3', li='#d8d5e0', be='#f3f0f6', ln='#4a4558',
                  ear='mouse', inner='#f6aebd', tail='thin', tailc='#f2a2b2', eye='#1c1826', nose='#f27f97'),
    'cat': dict(name='House cat', c='#f2a54e', sh='#d27f2c', li='#ffc479', be='#fff3e0', ln='#6e3a14',
                ear='cat', inner='#f7b7a3', tail='cat', stripe='#c86d22', eye='#3c6a2a', nose='#f28a9a', whisk='#ffffff'),
    'husky': dict(name='Husky', c='#8e97aa', sh='#6c7489', li='#aeb6c6', be='#ffffff', ln='#363b4a',
                  ear='pointy', inner='#f0c0c8', tail='fluffy', tailtip='#ffffff', eye='#3d8ee0', nose='#24252c', face='husky'),
    'snowyhusky': dict(name='Snowy husky', c='#d3dce8', sh='#aebbcc', li='#e8eef5', be='#ffffff', ln='#4d5a72',
                       ear='pointy', inner='#d6e7f7', tail='fluffy', tailtip='#ffffff', eye='#5fd0ff', nose='#4d5a72', face='husky',
                       frost=True),
    'beaver': dict(name='Beaver', c='#9b6339', sh='#774826', li='#b98052', be='#d9b28a', ln='#3f2412',
                   ear='bear', inner='#6a3f20', tail='paddle', eye='#1d1009', nose='#2a160b', bigmuzzle=True),
    'hamster': dict(name='Hamster', c='#f0b15c', sh='#d08e3a', li='#ffcf85', be='#fffaf0', ln='#6a4418',
                    ear='bear', inner='#f6aebd', tail=None, eye='#2a1808', nose='#f28a9a', puffs=True),
    'frog': dict(name='Frog', c='#7fcc68', sh='#5aa84c', li='#a6e38c', be='#eaf6c8', ln='#2d5a26',
                 ear='frog', tail=None, eye='#132410', nose='#2d5a26', face='frog'),
    'koala': dict(name='Koala', c='#a9aeb7', sh='#878c97', li='#c8ccd3', be='#eceef1', ln='#43464f',
                  ear='koala', inner='#eef0f3', tail=None, eye='#1c1d22', nose='#2a2b31', face='koala'),
    'royal': dict(name='Royal groundhog', c='#bb8654', sh='#986840', li='#ddb183', be='#f8e8d0', ln='#3e2616',
                  ear='bear', inner='#f4a3a8', tail='stub', eye='#0e0805', nose='#3b2214', crown='#f5cf5a', cape='#c8343c'),
    # mythics (0.5% each): one per box
    'moonbunny': dict(name='Moon bunny', c='#dcd6f7', sh='#b6ace3', li='#f3f0ff', be='#ffffff', ln='#4f4680',
                      ear='bunny', inner='#f7c6e6', tail='puff', eye='#5a4bd0', nose='#f08ac0', frost=True, frostc='#fff3a0', moon='#ffd84a'),
    'yeti': dict(name='Yeti', c='#eef4fa', sh='#c4d3e3', li='#ffffff', be='#a9bfd8', ln='#4a5a72',
                 ear='bear', inner='#a9bfd8', tail=None, eye='#1a2a40', nose='#33445e', bigmuzzle=True, frost=True, horns2='#d8cdb8'),
    'galaxy': dict(name='Galaxy unicorn', c='#2e3275', sh='#1f2154', li='#454c9e', be='#545cb8', ln='#0f1030',
                   ear='pony', inner='#c9a6ff', tail='mane', eye='#ffd36b', nose='#c9a6ff',
                   horn='#fff3a0', mane=['#ff6bd6', '#a06bff', '#5fd0ff', '#7fffd4', '#fff3a0'], stars=True),
    'golden': dict(name='Golden groundhog', c='#f4c542', sh='#c9961c', li='#fff0a0', be='#ffe88a', ln='#7a5410',
                   ear='bear', inner='#e0a828', tail='stub', eye='#3a2808', nose='#7a5410', sparkle=True),
}

TEETH = '#ffffff'
BLUSH = '#f4a3a8'


def front(sp, pose=0):
    """Facing us. 28 wide. pose 0: paws on tummy, 1: paws up (digging), 2: paws scooping low."""
    s = Spr(28, 26 + OY)
    o = OY
    cx = 14
    c, sh, li, be, ln = sp['c'], sp['sh'], sp['li'], sp['be'], sp['ln']
    # tail behind (sticks out to the right)
    t = sp.get('tail')
    P = [(18, o + 23.5), (23, o + 22.6), (25.4, o + 19.2), (25.2, o + 15), (23.2, o + 12.2)]
    if t == 'long':
        s.tube(P, 1.9, 2.6, c, ln, sh, li)
        for lo in (0.42, 0.66, 0.9):
            s.paint(along(P, lo, lo + 0.07), sp['spot'], over={c, sh, li})
    elif t == 'fluffy':
        s.tube(P, 2.2, 3.7, c, ln, sh, li)
        if sp.get('tailtip'):
            s.paint(along(P, 0.8, 1), sp['tailtip'], over={c, sh, li})
    elif t == 'ringed':
        s.tube(P, 2.2, 2.6, c, ln, sh, li)
        for lo in (0.3, 0.55, 0.8):
            s.paint(along(P, lo, lo + 0.1), sp['ring'], over={c, sh, li})
    elif t == 'thin':
        s.tube([(18, o + 24), (23, o + 23.5), (25.5, o + 20), (24, o + 16.5), (25.5, o + 14)], 0.9, 0.7, sp['tailc'], ln)
    elif t == 'cat':
        s.tube(P, 1.4, 1.5, c, ln, sh, li)
        for lo in (0.35, 0.6, 0.85):
            s.paint(along(P, lo, lo + 0.06), sp['stripe'], over={c, sh, li})
    elif t == 'paddle':
        s.ell(22.5, o + 20.5, 3.6, 5, '#5a3a26', ln, '#44291a')
        s.paint(lambda X, Y: X > 19.5 and ((int(X) + int(Y)) % 3 == 0), '#44291a', over={'#5a3a26'})
    elif t == 'puff':
        s.ell(21, o + 22, 2.6, 2.4, '#ffffff', ln, '#e8e0d8')
    elif t == 'dragon':
        s.poly([(17, o + 22), (25.5, o + 20), (27.5, o + 14.5), (24, o + 19), (17, o + 19)], c, ln, sh)
        s.poly([(26, o + 15.5), (27.8, o + 12), (25, o + 13.8)], sp['spikes'], ln)
    elif t == 'mane':
        for k, col in enumerate(sp['mane'][:4]):
            s.ell(21 + k * 0.9, o + 17 + k * 1.6, 2.3, 2.1, col, ln)
    elif t == 'stub':
        s.ell(21, o + 21, 2.5, 2, sh, ln)
    if sp.get('cape'):
        s.poly([(cx - 8, o + 13), (cx + 8, o + 13), (cx + 12.5, o + 26.5), (cx - 12.5, o + 26.5)], sp['cape'], ln, '#9a2228')
        s.paint(lambda X, Y: Y > o + 25 and (int(X) % 2 == 0), '#ffffff', over={sp['cape'], '#9a2228'})  # ermine trim
    # wings behind body
    if sp.get('wings'):
        for side in (-1, 1):
            x0 = cx + side * 7
            s.poly([(x0, o + 15), (x0 + side * 6.5, o + 12), (x0 + side * 5, o + 17.5), (x0 + side * 2, o + 19)], sp['wings'], ln, '#7fbfd8')
    if sp.get('horn'):  # flowing mane behind the head
        for k, col in enumerate(sp['mane']):
            s.ell(cx - 9 + k * 0.3, o + 3 + k * 2.7, 3.1, 2.3, col, ln)
    if sp.get('horns2'):
        for side in (-1, 1):
            b = cx + side * 3.2
            s.poly([(b - 1.6, o + 4), (b + side * 1.6, o - 1.2), (b + 1.6, o + 4)], sp['horns2'], sp['ln'], '#b8ab92')
    # ears behind head
    e = sp.get('ear')
    if e == 'round':
        for x in (cx - 7, cx + 7):
            s.ell(x, o + 3.6, 3, 2.9, c, ln, sh, li)
            s.ell(x, o + 4.1, 1.5, 1.4, sp['inner'], None)
    elif e == 'bear':
        for x in (cx - 7.2, cx + 7.2):
            s.ell(x, o + 3.4, 2.7, 2.6, c, ln, sh, li)
            s.ell(x, o + 3.8, 1.3, 1.2, sp['inner'], None)
    elif e == 'pointy':
        for side in (-1, 1):
            b = cx + side * 6
            s.poly([(b - 3.4, o + 6), (b + side * 1.6, o - 2.5), (b + 3.4, o + 6)], c, ln, sh, li)
            s.poly([(b - 1.6, o + 5), (b + side * 1.1, o + 0.2), (b + 1.6, o + 5)], sp['inner'], None)
    elif e == 'pony':
        for side in (-1, 1):
            b = cx + side * 5.5
            s.poly([(b - 2.2, o + 5), (b + side * 1.2, o - 0.5), (b + 2.2, o + 5)], c, ln, sh, li)
            s.poly([(b - 0.9, o + 4.4), (b + side * 0.7, o + 1.5), (b + 0.9, o + 4.4)], sp['inner'], None)
    elif e == 'mouse':
        for x in (cx - 8, cx + 8):
            s.ell(x, o + 3.5, 4.3, 4, c, ln, sh, li)
            s.ell(x, o + 3.9, 2.6, 2.4, sp['inner'], None)
    elif e == 'cat':
        for side in (-1, 1):
            b = cx + side * 6.2
            s.poly([(b - 3, o + 5.5), (b + side * 1.2, o - 1), (b + 3, o + 5.5)], c, ln, sh, li)
            s.poly([(b - 1.4, o + 4.8), (b + side * 0.8, o + 1), (b + 1.4, o + 4.8)], sp['inner'], None)
    elif e == 'koala':
        for x in (cx - 9, cx + 9):
            s.ell(x, o + 5, 4.4, 4, c, ln, sh, li)
            s.ell(x, o + 5.4, 2.6, 2.4, sp['inner'], None)
    elif e == 'frog':
        for x in (cx - 5, cx + 5):
            s.ell(x, o + 4.6, 3.6, 3.4, c, ln, sh, li)
    elif e == 'bunny':
        for side in (-1, 1):
            b = cx + side * 4.2
            s.ell(b, o - 0.5, 2.6, 6.8, c, ln, sh, li)
            s.ell(b, o, 1.1, 4.8, sp['inner'], None)
    elif e == 'horns':
        for side in (-1, 1):
            b = cx + side * 5.2
            s.poly([(b - 1.8, o + 4), (b + side * 1.8, o - 1.5), (b + 1.8, o + 4)], sp['inner'], ln, '#d9c47c')
    # body + belly
    s.ell(cx, o + 19.5, 8.6, 6, c, ln, sh, li)
    if sp.get('face') == 'penguin':
        s.ell(cx, o + 20.5, 5.6, 5, be, None, '#e4e8f0')
    else:
        s.ell(cx, o + 20.5, 5.2, 4.2, be, None, None if be in ('#3a2620',) else None)
    if sp.get('spot'):  # big rosettes on the body
        for (x, y) in ((cx - 8, o + 19.5), (cx - 7, o + 22.5), (cx + 6, o + 19.5), (cx + 6.5, o + 22.5)):
            for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)):
                if s.get(int(x) + dx, int(y) + dy) in (c, sh, li):
                    s.px(x + dx, y + dy, sp['spot'])
    if sp.get('wings'):  # belly stripes
        for k in range(3):
            s.paint(lambda X, Y, k=k: abs(Y - (o + 18.5 + k * 2.2)) < 0.5, '#e0c878', over={be})
    # feet + arms
    feet = sp.get('feet') or sp.get('socks') or c
    for x in (cx - 4.2, cx + 4.2):
        s.ell(x, o + 25, 2.4 if sp.get('face') == 'penguin' else 2.8, 1.5 if sp.get('face') == 'penguin' else 1.7, feet, ln, None)
    paw = sp['socks'] if sp.get('face') == 'redpanda' else c
    def paws():
        if sp.get('face') == 'penguin':  # tapered flippers: resting, raised, scooping
            for side in (-1, 1):
                pts = (((7.4, 15), (11, 21.5), (9.6, 22.6), (6.6, 19.5)),
                       ((7.4, 17), (11.8, 11.5), (12.4, 13), (7.6, 20)),
                       ((7.2, 17), (10.2, 24.4), (8.6, 24.8), (6.2, 20.5)))[pose]
                s.poly([(cx + side * dx - (side < 0), o + dy) for dx, dy in pts], c, ln, sh)
            return
        for side in (-1, 1):
            x, y = ((cx + side * 3.7, o + 18.2), (cx + side * 8.6, o + 14.6), (cx + side * 6.2, o + 22.3))[pose]
            s.ell(x, y, 2.1, 1.7, paw, ln)
    if pose != 1:
        paws()
    # head
    s.ell(cx, o + 10.5, 10, 8, c, ln, sh, li)
    # face markings
    f = sp.get('face')
    if f == 'husky':
        s.paint(lambda X, Y: ellf(cx, o + 14, 7.8, 4.6)(X, Y) or ellf(cx, o + 11, 1.4, 4)(X, Y), be, over={c, sh, li})
        for x in (cx - 4.5, cx + 4.5):
            s.paint(ellf(x, o + 7, 1.4, 0.9), be, over={c, sh, li})
    elif f == 'koala':
        s.paint(ellf(cx, o + 14.5, 5, 3.2), be, over={c, sh, li})
    if sp.get('stripe'):
        for x in (cx - 2, cx, cx + 2):
            for y in (o + 3, o + 4, o + 5):
                if not (x != cx and y == o + 5):
                    s.px(x, y, sp['stripe'])
        for side in (-1, 1):
            s.px(cx + side * 9, o + 10, sp['stripe']); s.px(cx + side * 8, o + 10, sp['stripe'])
            s.px(cx + side * 9, o + 12, sp['stripe'])
    if sp.get('puffs'):
        for x in (cx - 6.3, cx + 6.3):
            s.ell(x, o + 13.6, 3.1, 2.4, be, None)
    if sp.get('crown'):
        s.poly([(cx - 4.5, o + 4), (cx - 4.5, o - 0.5), (cx - 2.2, o + 1.8), (cx, o - 1.8), (cx + 2.2, o + 1.8), (cx + 4.5, o - 0.5), (cx + 4.5, o + 4)],
               sp['crown'], ln, '#d9a93a')
        s.px(cx, o + 1.5, '#c8343c'); s.px(cx - 3, o + 2.5, '#3d8ee0'); s.px(cx + 3, o + 2.5, '#3d8ee0')
    if f == 'penguin':  # heart-shaped white face with a dark peak between the eyes
        s.paint(lambda X, Y: ellf(cx - 3.4, o + 10.8, 3.6, 3.3)(X, Y) or ellf(cx + 3.4, o + 10.8, 3.6, 3.3)(X, Y)
                or ellf(cx, o + 13.4, 4.4, 2.6)(X, Y), be, over={c, sh, li})
    elif f == 'redpanda':
        s.paint(ellf(cx, o + 14.6, 4.6, 3), '#ffffff', over={c, sh, li})
        for x in (cx - 4.6, cx + 4.6):
            s.paint(ellf(x, o + 8, 1.7, 1.1), '#ffffff', over={c, sh, li})
        s.paint(lambda X, Y: abs(X - cx) > 7.2 and Y > o + 11, '#ffffff', over={c, sh, li})
    if sp.get('cheeks'):
        s.paint(lambda X, Y: o + 12.5 < Y < o + 18.5 and abs(X - cx) > 3, be, over={c, sh, li})
    if sp.get('mask'):
        s.paint(lambda X, Y: abs(Y - (o + 11)) < 1.6 + abs(X - cx) * 0.12 and 3.5 < abs(X - cx) < 8.2 or abs(X - cx) < 0.6 and o + 6 < Y < o + 11, sp['mask'], over={c, sh, li})
    if sp.get('spot'):  # scattered spots on the head: random sizes and places, never a neat pattern
        rnd = random.Random(11)
        shapes = [((0, 0),), ((0, 0), (1, 0)), ((0, 0), (0, 1)), ((0, 0), (1, 0), (0, 1), (1, 1)), ((0, 0), (1, 0), (1, 1)), ((0, 0), (1, 1))]
        placed = []
        while len(placed) < 9:
            x, y = rnd.randint(cx - 9, cx + 8), rnd.randint(o + 3, o + 13)
            if (y > o + 6 and abs(x - cx) < 8) or any(abs(x - a) + abs(y - b) < 4 for a, b in placed):
                continue  # forehead and outer cheeks only: eyes and muzzle stay clear; spots stay apart
            placed.append((x, y))
            for dx, dy in rnd.choice(shapes):
                if s.get(x + dx, y + dy) in (c, sh, li):
                    s.px(x + dx, y + dy, sp['spot'])
    if sp.get('ear') == 'horns' or sp.get('spikes'):
        s.px(cx, o + 2.2, sp['spikes']); s.px(cx - 1, o + 3, sp['spikes']); s.px(cx + 1, o + 3, sp['spikes'])
    if sp.get('horn'):
        s.poly([(cx - 1.6, o + 4.2), (cx, o - 4), (cx + 1.6, o + 4.2)], sp['horn'], ln, '#d9a93a')
        s.px(cx, o + 0, '#fff4c0'); s.px(cx, o + 2, '#d9a93a')
        s.px(cx + 1, o + 3, sp['mane'][0]); s.px(cx + 2, o + 3, sp['mane'][1]); s.px(cx + 2, o + 4, sp['mane'][2])  # forelock
    # muzzle
    if f == 'frog':
        for x in range(cx - 4, cx + 4):
            s.px(x, o + 13 + (1 if x in (cx - 4, cx + 3) else 0) * 0, ln)
        s.px(cx - 5, o + 12, ln); s.px(cx + 4, o + 12, ln)
    elif f == 'koala':
        s.ell(cx - 0.5 + 0.5, o + 12.6, 2.2, 2.8, sp['nose'], None)
        s.px(cx - 1, o + 11, '#5a5c66')
    elif sp.get('beak'):
        s.poly([(cx - 2.2, o + 12), (cx, o + 14.6), (cx + 2.2, o + 12)], sp['beak'], None, '#d9822a')
    else:
        rx, ry = (4.2, 2.9) if sp.get('bigmuzzle') else (3.4, 2.4)
        if f != 'redpanda':
            s.ell(cx, o + 14.2, rx, ry, be if f != 'penguin' else be, None)
        s.px(cx - 1, o + 13, sp['nose']); s.px(cx, o + 13, sp['nose'])
        if sp.get('bigmuzzle'):
            s.px(cx - 1, o + 12, sp['nose']); s.px(cx, o + 12, sp['nose'])
    # the giveaway: groundhog buck teeth
    teeth(s, cx - 1, o + (16 if f == 'koala' else 14 if f == 'frog' else 15), ln)
    if sp.get('whisk'):
        for side in (-1, 1):
            for k in range(3):
                s.px(cx + side * (5 + k), o + 14 + (k == 2) * side * 0, sp['whisk'])
                s.px(cx + side * (5 + k), o + 15 + (k > 0), sp['whisk'])
    # big shiny eyes
    ey = o + 3.5 if f == 'frog' else o + 9
    for x in (cx - 5.5, cx + 4.5) if f == 'frog' else (cx - 5, cx + 4):
        for dy in range(3):
            s.px(x, ey + dy, sp['eye']); s.px(x + 1, ey + dy, sp['eye'])
        s.px(x, ey, '#ffffff')
    if pose == 1:
        paws()  # paws up in front of the cheeks
    # blush
    for x in (cx - 8, cx - 7, cx + 6, cx + 7):
        s.px(x, o + 13, BLUSH)
    if sp.get('sparkle'):
        for (x, y) in ((cx - 7, o + 6), (cx + 6, o + 19), (cx - 3, o + 22)):
            s.px(x, y, '#ffffff')
    if sp.get('frost'):
        for (x, y) in ((cx - 7, o + 5), (cx + 7, o + 7), (cx - 5, o + 21), (cx + 5, o + 23)):
            s.px(x, y, sp.get('frostc', '#9fe6ff'))
    if sp.get('moon'):  # crescent on the forehead
        for (x, y) in ((cx - 1, o + 4), (cx - 2, o + 5), (cx - 2, o + 6), (cx - 1, o + 7), (cx, o + 7)):
            s.px(x, y, sp['moon'])
    if sp.get('stars'):  # a sky full of stars in the fur
        for (x, y) in ((cx - 7, o + 7), (cx + 6, o + 5), (cx - 3, o + 4), (cx + 8, o + 11), (cx - 8, o + 12), (cx - 6, o + 21), (cx + 6, o + 22), (cx + 3, o + 18)):
            if s.get(int(x), int(y)) in (sp['c'], sp['sh'], sp['li']):
                s.px(x, y, '#ffffff')
        for (x, y) in ((cx + 2, o + 6), (cx - 7, o + 18)):
            if s.get(int(x), int(y)) in (sp['c'], sp['sh'], sp['li']):
                s.px(x, y, '#fff3a0')
    return s


def teeth(s, x, y, ln):
    """Two buck teeth with a dark frame, so they show on any muzzle."""
    for dx in (0, 1):
        s.px(x + dx, y, TEETH); s.px(x + dx, y + 1, TEETH); s.px(x + dx, y + 2, ln)
    for dy in (0, 1):
        s.px(x - 1, y + dy, ln); s.px(x + 2, y + dy, ln)


def ring(s, x, y, col):
    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1)):
        s.px(x + dx, y + dy, col)



def side(sp, frame):
    """Digging, facing right. frame: 0 rest, 1/2 paddle."""
    s = Spr(36, 22 + OY)
    o = OY
    c, sh, li, be, ln = sp['c'], sp['sh'], sp['li'], sp['be'], sp['ln']
    lx = (0, 2, -2)[frame]
    t = sp.get('tail')
    P = [(9, o + 11), (5, o + 10.2), (2.6, o + 7.4), (2.8, o + 3.8)]
    if t == 'long':
        s.tube(P, 1.9, 2.4, c, ln, sh, li)
        for lo in (0.45, 0.7, 0.92):
            s.paint(along(P, lo, lo + 0.07), sp['spot'], over={c, sh, li})
    elif t == 'fluffy':
        s.tube(P, 2.2, 3.6, c, ln, sh, li)
        if sp.get('tailtip'):
            s.paint(along(P, 0.8, 1), sp['tailtip'], over={c, sh, li})
    elif t == 'ringed':
        s.tube(P, 2.1, 2.5, c, ln, sh, li)
        for lo in (0.3, 0.55, 0.8):
            s.paint(along(P, lo, lo + 0.1), sp['ring'], over={c, sh, li})
    elif t == 'puff':
        s.ell(5, o + 11, 2.6, 2.6, '#ffffff', ln, '#e8e0d8')
    elif t == 'dragon':
        s.poly([(9, o + 10), (1, o + 7), (0.5, o + 3.5), (3, o + 6.5), (9, o + 13)], c, ln, sh)
        s.poly([(1.5, o + 4.5), (0, o + 1), (3.2, o + 3)], sp['spikes'], ln)
    elif t == 'mane':
        for k, col in enumerate(sp['mane'][:4]):
            s.ell(5 - k * 0.6, o + 7 + k * 1.8, 2.6, 1.6, col, ln)
    elif t == 'stub':
        s.ell(6, o + 9, 2.2, 1.8, sh, ln)
    # back legs, body, front legs
    feet = sp.get('feet') or sp.get('socks') or c
    s.ell(10 - lx, o + 17.6, 2.7, 2.2, feet, ln, None if sp.get('feet') else sh)
    if sp.get('wings'):
        s.poly([(12, o + 7), (9, o + 1.5), (17, o + 4), (19, o + 7)], sp['wings'], ln, '#7fbfd8')
    s.ell(15, o + 12, 10, 6.2, c, ln, sh, li)
    if sp.get('face') == 'penguin':
        s.paint(ellf(17, o + 14.5, 8, 3.8), be, over={c, sh, li})
    else:
        s.paint(ellf(17, o + 16.2, 7, 2.2), be, over={c, sh, li})
    if sp.get('wings'):
        s.poly([(13, o + 8), (12, o + 2.5), (19, o + 5.5), (20, o + 8)], sp['wings'], ln, '#7fbfd8')
        for x in (11, 15, 19):
            s.px(x, o + 5.6, sp['spikes'])
    if sp.get('spot'):
        for (x, y) in ((10, o + 10), (15, o + 9), (13, o + 13.5), (19.5, o + 11.5), (8, o + 14)):
            ring(s, x, y, sp['spot'])
    s.ell(21 + lx, o + 17.8, 2.7, 2.2, feet, ln, None if sp.get('feet') else sh)
    # head
    hx, hy = 26, o + 8.5
    if sp.get('horn'):
        for k, col in enumerate(sp['mane']):
            s.ell(hx - 5.8 - k * 0.5, hy - 4 + k * 2.1, 2.3, 1.8, col, ln)
    e = sp.get('ear')
    if e == 'round':
        s.ell(hx - 3, hy - 6, 2.8, 2.6, c, ln, sh, li); s.ell(hx - 3, hy - 5.6, 1.3, 1.2, sp['inner'], None)
    elif e == 'bear':
        s.ell(hx - 3.5, hy - 5.8, 2.5, 2.4, c, ln, sh, li); s.ell(hx - 3.5, hy - 5.5, 1.1, 1, sp['inner'], None)
    elif e == 'pointy':
        s.poly([(hx - 6, hy - 3), (hx - 3.5, hy - 10.5), (hx - 0.5, hy - 3.5)], c, ln, sh, li)
        s.poly([(hx - 4.6, hy - 3.6), (hx - 3.5, hy - 8), (hx - 2, hy - 3.8)], sp['inner'], None)
    elif e == 'pony':
        s.poly([(hx - 4.5, hy - 4), (hx - 3, hy - 8.5), (hx - 1, hy - 4.6)], c, ln, sh, li)
        s.poly([(hx - 3.6, hy - 4.4), (hx - 3, hy - 7), (hx - 2.1, hy - 4.6)], sp['inner'], None)
    elif e == 'bunny':
        s.ell(hx - 5.5, hy - 8, 2.4, 6, c, ln, sh, li); s.ell(hx - 5.5, hy - 8, 1, 4.2, sp['inner'], None)
        s.ell(hx - 2.5, hy - 8.5, 2.4, 6, c, ln, sh, li); s.ell(hx - 2.5, hy - 8.3, 1, 4.2, sp['inner'], None)
    elif e == 'horns':
        s.poly([(hx - 5, hy - 3.5), (hx - 6.5, hy - 9), (hx - 2.5, hy - 4.5)], sp['inner'], ln, '#d9c47c')
    s.ell(hx, hy, 7.2, 6.6, c, ln, sh, li)
    f = sp.get('face')
    if f == 'penguin':
        s.paint(ellf(hx + 2.5, hy + 1, 4.6, 4.4), be, over={c, sh, li})
    elif f == 'redpanda':
        s.paint(ellf(hx + 3.5, hy + 2.6, 3.6, 2.6), '#ffffff', over={c, sh, li})
        s.paint(ellf(hx + 1, hy - 2.8, 1.5, 1), '#ffffff', over={c, sh, li})
    if sp.get('cheeks'):
        s.paint(lambda X, Y: Y > hy + 1.5 and X > hx - 4, be, over={c, sh, li})
    if sp.get('mask'):
        s.paint(lambda X, Y: abs(Y - hy) < 1.8 and hx - 4 < X < hx + 4.5, sp['mask'], over={c, sh, li})
    if sp.get('spot'):
        for (x, y) in ((hx - 3, hy - 3.5), (hx - 4.5, hy + 0.5), (hx, hy - 4.5)):
            s.px(x, y, sp['spot'])
    if sp.get('horn'):
        s.poly([(hx - 1.4, hy - 5.2), (hx + 2.8, hy - 12), (hx + 1.6, hy - 4.6)], sp['horn'], ln, '#d9a93a')
    if sp.get('spikes') and not sp.get('horn'):
        for (x, y) in ((hx - 2, hy - 6.4), (hx - 5, hy - 4.6)):
            s.px(x, y, sp['spikes'])
    # muzzle / beak, nose, teeth
    mx, my = hx + 5.2, hy + 2.4
    if sp.get('beak'):
        s.poly([(mx - 1.5, my - 2.2), (mx + 4.2, my - 0.6), (mx - 1.5, my + 0.8)], sp['beak'], ln, '#d9822a')
        ty = my + 1.5
    else:
        rx = 3.6 if sp.get('bigmuzzle') else 3
        if f != 'redpanda':
            s.ell(mx, my, rx, 2.3, be, ln if not sp.get('bigmuzzle') else ln)
        s.px(mx + rx - 0.6, my - 1.5, sp['nose']); s.px(mx + rx - 1.6, my - 1.5, sp['nose'])
        ty = my + 2
    teeth(s, int(mx - 0.5), int(ty), ln)
    # eye + blush
    ex, ey = hx + 1.5, hy - 2
    for dy in range(3):
        s.px(ex, ey + dy, sp['eye']); s.px(ex + 1, ey + dy, sp['eye'])
    s.px(ex, ey, '#ffffff')
    s.px(hx - 1, hy + 2.5, BLUSH); s.px(hx, hy + 2.5, BLUSH)
    if sp.get('sparkle'):
        for (x, y) in ((hx - 3, hy - 3), (12, o + 9), (18, o + 15)):
            s.px(x, y, '#ffffff')
    return s


def encode(s, ax, ay):
    top = s.trim()
    cols = sorted({c for r in s.g for c in r if c})
    keys = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    pal = {keys[i]: c for i, c in enumerate(cols)}
    inv = {c: k for k, c in pal.items()}
    rows = [''.join(inv[c] if c else '.' for c in r) for r in s.g]
    # ax, ay: the art pixel that sits on the anchor point (feet center / body center)
    return {'pal': pal, 'rows': rows, 'ax': ax, 'ay': ay - top}


def build():
    out = {}
    for k, sp in SPECIES.items():
        poses = {}
        for name, pose in (('sit', 0), ('digA', 1), ('digB', 2)):
            spr = front(sp, pose)
            e = encode(spr, 14, 26 + OY)
            e['hb'] = OY + 18 - (26 + OY - e['ay'])  # head bottom row in this sprite (peek reveal)
            poses[name] = e
        out[k] = {'name': sp['name'], 'eye': sp['eye'], **poses}
    return out


if __name__ == '__main__':
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    art = build()
    with open(os.path.join(root, 'costumes.js'), 'w', encoding='utf-8') as f:
        f.write('// Generated by tools/costumes.py. Do not edit by hand.\n')
        f.write('const COSTUME_ART = ' + json.dumps(art, separators=(',', ':')) + ';\n')
    if '--preview' in sys.argv:
        from PIL import Image
        Z = 8
        keys = list(art)
        img = Image.new('RGB', (len(keys) * 40 * Z // 2 + 10, 3 * 40 * Z // 2 + 10), '#2a1a10')
        for i, k in enumerate(keys):
            for j, pose in enumerate(('sit', 'side', 'sideA')):
                a = art[k][pose]
                for y, r in enumerate(a['rows']):
                    for x, ch in enumerate(r):
                        if ch != '.':
                            col = a['pal'][ch]
                            for yy in range(Z // 2):
                                for xx in range(Z // 2):
                                    img.putpixel((i * 20 * Z // 1 // 1 // 1 * 0 + i * 40 * Z // 2 + x * Z // 2 + xx + 5,
                                                  j * 40 * Z // 2 + y * Z // 2 + yy + 5), tuple(int(col[n:n + 2], 16) for n in (1, 3, 5)))
        img.save(os.path.join(sys.argv[2] if len(sys.argv) > 2 else root, 'costumes-preview.png'))
