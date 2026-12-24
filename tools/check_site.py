#!/usr/bin/env python3
"""Static checks for the redesigned site.

Usage:  python3 tools/check_site.py [group ...] [--release]
Groups: fonts photos css index blog post projects explainer   (none given = all)
--release adds the go-live gate: photographs must be full size.
"""
import html
import json
import os
import re
import subprocess
import sys
from html.parser import HTMLParser

try:
    from PIL import Image
except ImportError:
    sys.exit('Pillow is needed: run with /opt/anaconda3/bin/python3 or pip install Pillow')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OLD_REV = '18c05a4'  # last commit of the old design; source of truth for paper text
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}
FONTS = [
    'instrument-serif-latin-400-normal.woff2',
    'instrument-serif-latin-400-italic.woff2',
    'instrument-sans-latin-400-normal.woff2',
    'instrument-sans-latin-400-italic.woff2',
    'instrument-sans-latin-600-normal.woff2',
    'ibm-plex-mono-latin-400-normal.woff2',
]
PRINTS = ['road', 'branches', 'leaves', 'valley', 'tree', 'sculpture', 'court', 'wall', 'doors', 'clouds']
HERO = 'clouds'
ROOMS = ['rhythms', 'networks', 'sleep', 'stroke', 'writing', 'projects', 'photographs', 'info']
OLD_ANCHORS = ['about', 'research', 'publications', 'contact']
PAPER_ROOMS = {'rhythms': 4, 'networks': 5, 'sleep': 4, 'stroke': 5}
OLD_GROUPS = ['Tracking rhythms in real time', 'Inferring brain networks',
              'Sleep rhythms and epilepsy', 'Stroke injury and recovery']
ALLOWED_HOSTS = {'projects.html': {'player.vimeo.com'}}
EXPLAINER = 'spikes-to-rhythms'  # an unedited copy of explainer/site in the SpikesToRhythms repository
PROJECT_LINKS = ['https://www.anirudhwodeyar.com/parkinsons-beta-stimulation/',
                 'https://www.anirudhwodeyar.com/spikes-to-rhythms/',
                 'https://www.anirudhwodeyar.com/seizure-stimulation/',
                 'https://www.anirudhwodeyar.com/fertilityAcrossWorld/',
                 'https://vimeo.com/559961383']

failures = []


def check(ok, msg):
    if not ok:
        failures.append(msg)
    return bool(ok)


def path(*parts):
    return os.path.join(ROOT, *parts)


def read(name):
    with open(path(name), encoding='utf-8') as f:
        return f.read()


def norm(s):
    return re.sub(r'\s+', ' ', html.unescape(s)).strip()


def strip_tags(s):
    return norm(re.sub(r'<[^>]+>', '', s))


class Page(HTMLParser):
    """Parsed page: every element with its attributes and the ids of its ancestors."""

    def __init__(self, name):
        super().__init__(convert_charrefs=True)
        self.name = name
        self.els = []     # (tag, attrs, ids of enclosing elements)
        self.ids = set()
        self.chunks = []
        self.stack = []   # (tag, id or None)
        self.feed(read(name))
        self.text = norm(''.join(self.chunks))

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        inside = tuple(i for _, i in self.stack if i)
        self.els.append((tag, a, inside))
        if a.get('id'):
            self.ids.add(a['id'])
        if tag not in VOID:
            self.stack.append((tag, a.get('id')))

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        tags = [t for t, _ in self.stack]
        if tag in tags:
            while self.stack.pop()[0] != tag:
                pass

    def handle_data(self, data):
        if not self.stack or self.stack[-1][0] not in ('script', 'style'):
            self.chunks.append(data)

    def find(self, tag):
        return [(a, inside) for t, a, inside in self.els if t == tag]


_pages = {}


def page(name):
    if name not in _pages:
        _pages[name] = Page(name)
    return _pages[name]


def slugs():
    return [p['slug'] for p in json.loads(read('posts/posts.json'))]


def resource(p, value):
    """A file the browser fetches while rendering page p."""
    if value.startswith('data:'):
        return
    m = re.match(r'(?:https?:)?//([^/]+)', value)
    if m:
        check(m.group(1) in ALLOWED_HOSTS.get(p.name, set()),
              f'{p.name}: loads from another site: {value}')
    else:
        check(os.path.exists(path(re.split(r'[?#]', value)[0])),
              f'{p.name}: missing file {value}')


def aspect(p, a):
    src = a.get('src') or ''
    if not src or src.startswith('data:') or not os.path.exists(path(src)):
        return
    try:
        w, h = int(a.get('width')), int(a.get('height'))
    except (TypeError, ValueError):
        return
    fw, fh = Image.open(path(src)).size
    check(abs(w / h - fw / fh) < 0.02 * (fw / fh),
          f'{p.name}: {src} is {fw}x{fh} but the tag says {w}x{h}')


def common(p):
    n = p.name
    check(len(p.find('h1')) == 1, f'{n}: expected exactly one <h1>, found {len(p.find("h1"))}')
    root = p.find('html')
    check(root and root[0][0].get('lang') == 'en', f'{n}: <html lang="en"> missing')
    links = p.find('link')
    check(any(a.get('rel') == 'stylesheet' and a.get('href') == 'style.css' for a, _ in links),
          f'{n}: style.css is not linked')
    check(any(a.get('src') == 'site.js' for a, _ in p.find('script')), f'{n}: site.js is not loaded')
    icon = [a.get('href') or '' for a, _ in links if a.get('rel') == 'icon']
    check(icon and '151513' in icon[0] and '2f6fb0' not in icon[0], f'{n}: tab icon is not the charcoal one')
    check('nav-toggle' not in read(n), f'{n}: old template markup (nav-toggle) is still there')

    anchors = p.find('a')
    first = anchors[0][0] if anchors else {}
    check('skip' in (first.get('class') or '').split(), f'{n}: the first link is not the skip link')
    check((first.get('href') or '').startswith('#') and (first.get('href') or '')[1:] in p.ids,
          f'{n}: the skip link points at a missing id')
    rail = [(a.get('href') or '').split('#')[-1] for a, inside in anchors if 'index' in inside]
    for room in ROOMS:
        check(room in rail, f'{n}: the index has no link to #{room}')

    for tag, attr in (('img', 'src'), ('script', 'src'), ('iframe', 'src'), ('link', 'href'), ('source', 'src')):
        for a, _ in p.find(tag):
            if a.get(attr):
                resource(p, a[attr])
    for a, _ in p.find('img'):
        for part in (a.get('srcset') or '').split(','):
            if part.strip():
                resource(p, part.strip().split()[0])
        for k in ('alt', 'width', 'height'):
            check(k in a, f'{n}: <img src="{a.get("src")}"> has no {k}')
        aspect(p, a)

    for a, _ in anchors:
        h = a.get('href')
        if h is None:
            check(False, f'{n}: an <a> has no href')
            continue
        if re.match(r'(https?:|mailto:)', h):
            continue
        target, _, frag = h.partition('#')
        target, _, query = target.partition('?')
        tname = target or n
        if not check(os.path.exists(path(tname)), f'{n}: link to missing file: {h}'):
            continue
        if frag and tname.endswith('.html'):
            check(frag in page(tname).ids, f'{n}: link {h} points at a missing id')
        if tname == 'post.html' and query.startswith('p='):
            check(query[2:] in slugs(), f'{n}: link {h} names a post that does not exist')


def old_papers():
    src = subprocess.run(['git', 'show', OLD_REV + ':index.html'], cwd=ROOT,
                         capture_output=True, text=True, check=True).stdout
    out = []
    for group in re.findall(r'<div class="pub-group">(.*?)</ol>', src, re.S):
        if strip_tags(re.search(r'<h3>(.*?)</h3>', group, re.S).group(1)) not in OLD_GROUPS:
            continue
        for li in re.findall(r'<li>(.*?)</li>', group, re.S):
            def span(cls):
                return strip_tags(re.search(r'<span class="pub-%s">(.*?)</span>' % cls, li, re.S).group(1))
            out.append((span('title').rstrip('.'), span('authors'), span('summary')))
    return out


def check_fonts():
    for f in FONTS:
        if check(os.path.exists(path('fonts', f)), f'fonts/{f} is missing'):
            with open(path('fonts', f), 'rb') as fh:
                check(fh.read(4) == b'wOF2', f'fonts/{f} is not a woff2 file')
    if check(os.path.exists(path('style.css')), 'style.css is missing'):
        css = read('style.css')
        for f in FONTS:
            check(f'fonts/{f}' in css, f'style.css has no @font-face for fonts/{f}')


def check_photos(release):
    need = [f'{s}-{n}.jpg' for s in PRINTS for n in (800, 1600)]
    need += [f'{HERO}-1400.jpg', f'{HERO}-2000.jpg', 'portrait-800.jpg', 'og.jpg']
    for f in need:
        if not check(os.path.exists(path('photos', f)), f'photos/{f} is missing'):
            continue
        w, h = Image.open(path('photos', f)).size
        kb = os.path.getsize(path('photos', f)) / 1024
        if f == 'og.jpg':
            check((w, h) == (1200, 630), f'photos/og.jpg is {w}x{h}, expected 1200x630')
        if not release:
            continue
        if f.endswith('-2000.jpg'):
            check(w >= 2000, f'photos/{f} is only {w}px wide: an original is still needed')
            check(kb <= 500, f'photos/{f} is {kb:.0f} KB, over the 500 KB budget')
        elif f.endswith('-1600.jpg'):
            check(max(w, h) >= 1600, f'photos/{f} is only {max(w, h)}px on its long edge: an original is still needed')
            check(kb <= 400, f'photos/{f} is {kb:.0f} KB, over the 400 KB budget')


def check_css():
    if not check(os.path.exists(path('style.css')), 'style.css is missing'):
        return
    css = read('style.css')
    for token in ('--wall: #151513', '--ink: #ece8df', '--muted: #9a958a', '--clay: #e08355', '--rule: #34322c'):
        check(token in css, f'style.css: colour token "{token}" missing')
    check('#2f6fb0' not in css, 'style.css still contains the old blue #2f6fb0')
    check(not re.search(r'url\(\s*["\']?(https?:)?//', css) and '@import' not in css,
          'style.css loads something from another site')
    check('prefers-reduced-motion' in css, 'style.css has no reduced-motion rules')
    check(':focus-visible' in css, 'style.css has no visible focus style')
    check(os.path.exists(path('site.js')), 'site.js is missing')


def check_index():
    if not check(os.path.exists(path('index.html')), 'index.html is missing'):
        return
    p = page('index.html')
    common(p)
    for i in ['top', 'index', 'main', 'post-rows'] + ROOMS + OLD_ANCHORS:
        check(i in p.ids, f'index.html: no element with id="{i}"')
    for room, n in PAPER_ROOMS.items():
        got = sum(1 for _, inside in p.find('details') if room in inside)
        check(got == n, f'index.html: room #{room} has {got} expandable papers, expected {n}')
    check(len(p.find('details')) == 18, f'index.html: {len(p.find("details"))} <details>, expected 18')
    old = old_papers()
    check(len(old) == 18, f'parsed {len(old)} papers from the old homepage, expected 18')
    for title, authors, summary in old:
        for label, s in (('title', title), ('authors', authors), ('summary', summary)):
            check(s in p.text, f'index.html: paper {label} missing or changed: "{s[:70]}"')
    og = [a.get('content') for a, _ in p.find('meta') if a.get('property') == 'og:image']
    check(og == ['https://www.anirudhwodeyar.com/photos/og.jpg'], 'index.html: og:image is missing or wrong')
    hero = [a for a, inside in p.find('img') if 'top' in inside]
    check(len(hero) == 1, 'index.html: expected one image in the opening screen')
    for a, inside in p.find('img'):
        lazy = a.get('loading') == 'lazy'
        check(lazy != ('top' in inside), f'index.html: {a.get("src")} has the wrong loading attribute')


def check_blog():
    if not check(os.path.exists(path('blog.html')), 'blog.html is missing'):
        return
    p = page('blog.html')
    common(p)
    check('main' in p.ids and 'post-list' in p.ids, 'blog.html: #main or #post-list missing')
    for s in slugs():
        check(os.path.exists(path('posts', s + '.md')), f'posts/{s}.md is listed in posts.json but missing')


def check_post():
    if not check(os.path.exists(path('post.html')), 'post.html is missing'):
        return
    p = page('post.html')
    common(p)
    for i in ('main', 'post', 'post-title', 'post-date'):
        check(i in p.ids, f'post.html: no element with id="{i}"')
    check(any(a.get('src') == 'marked.min.js' for a, _ in p.find('script')), 'post.html: marked.min.js is not loaded')


def check_projects():
    if not check(os.path.exists(path('projects.html')), 'projects.html is missing'):
        return
    p = page('projects.html')
    common(p)
    hrefs = [a.get('href') for a, _ in p.find('a')]
    for link in PROJECT_LINKS:
        check(link in hrefs, f'projects.html: no link to {link}')
    frames = [a.get('src') or '' for a, _ in p.find('iframe')]
    check(frames == ['https://player.vimeo.com/video/559961383'], 'projects.html: the Vimeo embed is missing or wrong')
    check(all(a.get('title') for a, _ in p.find('iframe')), 'projects.html: the iframe needs a title')


def spelled(rel):
    """True if rel names a file with exactly this spelling: GitHub Pages tells a from A, a Mac does not."""
    d = ROOT
    for part in os.path.normpath(rel).split(os.sep):
        if not os.path.isdir(d) or part not in os.listdir(d):
            return False
        d = os.path.join(d, part)
    return os.path.isfile(d)


def check_explainer():
    """The explainer page keeps its own look, so only this: it is whole, and it loads nothing from elsewhere."""
    for name in ('index.html', 'film/index.html'):
        rel = f'{EXPLAINER}/{name}'
        if not check(os.path.exists(path(rel)), f'{rel} is missing'):
            continue
        p = Page(rel)
        for tag, attr in (('script', 'src'), ('link', 'href'), ('source', 'src'), ('video', 'poster'),
                          ('img', 'src'), ('iframe', 'src'), ('a', 'href')):
            for a, _ in p.find(tag):
                v = a.get(attr) or ''
                if not v or v.startswith(('#', 'data:', 'mailto:')):
                    continue
                if re.match(r'(https?:)?//', v):
                    # A link may lead away, and the canonical address is only named: neither is fetched.
                    fetched = tag != 'a' and a.get('rel') != 'canonical'
                    check(not fetched, f'{rel}: loads from another site: {v}')
                    continue
                target = os.path.join(os.path.dirname(rel), re.split(r'[?#]', v)[0])
                check(spelled(target), f'{rel}: missing file, or capitals differ: {v}')
    for sheet in ('css/site.css', 'film/film.css', 'fonts/fonts.css'):
        rel = f'{EXPLAINER}/{sheet}'
        if not check(os.path.exists(path(rel)), f'{rel} is missing'):
            continue
        css = read(rel)
        check(not re.search(r'url\(\s*["\']?(https?:)?//', css) and '@import' not in css,
              f'{rel} loads something from another site')
        for u in sorted(set(re.findall(r'url\(\s*["\']?([^"\')]+)', css))):
            if not re.match(r'data:|(https?:)?//', u):
                check(spelled(os.path.join(os.path.dirname(rel), u)), f'{rel}: missing file, or capitals differ: {u}')


def main():
    release = '--release' in sys.argv
    groups = {
        'fonts': check_fonts,
        'photos': lambda: check_photos(release),
        'css': check_css,
        'index': check_index,
        'blog': check_blog,
        'post': check_post,
        'projects': check_projects,
        'explainer': check_explainer,
    }
    chosen = [a for a in sys.argv[1:] if not a.startswith('--')] or list(groups)
    for g in chosen:
        if g not in groups:
            sys.exit(f'unknown group "{g}"; choose from: {" ".join(groups)}')
        groups[g]()
    if failures:
        print('\n'.join(failures))
        print(f'\n{len(failures)} problem(s)')
        sys.exit(1)
    print('OK')


if __name__ == '__main__':
    main()
