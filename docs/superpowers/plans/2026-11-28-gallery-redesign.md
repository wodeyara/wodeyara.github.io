# Gallery Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the four pages of www.anirudhwodeyar.com in the approved "index and wall" design: a full-screen photograph, a monospace index, and research themes hung as rooms on a charcoal wall.

**Architecture:** Plain HTML, one shared `style.css`, one shared `site.js`, no build step. `mockup/index.html` is the approved visual reference; the homepage is made from it by a fixed list of edits. A Python check script (`tools/check_site.py`) is written first and acts as the test suite for every later task.

**Tech Stack:** HTML, CSS, vanilla JS. Python 3 with Pillow for the check script and photo resizing (`/opt/anaconda3/bin/python3` has Pillow 10.4). Local preview: `python3 -m http.server 8123` (launch config `site` in `.claude/launch.json`), pages at `http://localhost:8123/`.

**Spec:** `docs/superpowers/specs/2026-11-28-gallery-redesign-design.md`

## Global Constraints

- All work on branch `redesign`. Never commit to, merge into, or push `main`: pushing `main` publishes the live site. Going live is Ani's decision.
- No build step, no framework, no package manager.
- No request may leave the site's own domain, except the Vimeo iframe on `projects.html`. No Google Fonts, no CDN.
- Dark only. Colours, exactly: wall `#151513`, ink `#ece8df`, muted `#9a958a`, clay `#e08355`, rule `#34322c`, mat `#ece8df`, text on photograph `#f4f0e8`.
- Type: Instrument Serif 400 (name, opening line, headings, post titles), Instrument Sans 400/600 (body), IBM Plex Mono 400 at 12px (index, years, venues, captions).
- One layout breakpoint: `max-width: 880px`.
- Do not modify: `seizure-stimulation/`, `cv.pdf`, `posts/*.md`, `posts/posts.json`, `marked.min.js`, `CNAME`, `profile.jpg`, `README.md`.
- Paper titles, links, authors and summaries come from the old homepage (`git show 18c05a4:index.html`) unchanged.
- Footer text on every page: `© <year> Anirudh Wodeyar · Built with plain HTML & CSS, hosted on GitHub Pages.`
- Downloading the font files (Task 2) needs Ani's explicit go-ahead before the `curl` commands run.

## File Structure

| File | Responsibility |
|---|---|
| `tools/check_site.py` | Static test suite: files, links, anchors, images, paper content, no outside requests |
| `tools/make_photos.py` | Resize `photos-src/*` into `photos/*` |
| `fonts/*.woff2` | Six self-hosted font files |
| `photos/*.jpg` | Resized photographs (committed) |
| `photos-src/` | Source photographs (not committed) |
| `style.css` | All styling for all four pages |
| `site.js` | Index colour switch, current-room marking, print reveal, footer year |
| `index.html` | Opening photograph and eight rooms |
| `blog.html` | Post list |
| `post.html` | Single post |
| `projects.html` | Three side projects |
| `.gitignore`, `_config.yml` | Keep working files out of git and out of the published site |

---

### Task 1: Branch, housekeeping and the check script

**Files:**
- Create: `.gitignore`, `_config.yml`, `tools/check_site.py`
- Commit as-is: `docs/superpowers/specs/2026-11-28-gallery-redesign-design.md`, `docs/superpowers/plans/2026-11-28-gallery-redesign.md`

**Interfaces:**
- Produces: `python3 tools/check_site.py [fonts|photos|css|index|blog|post|projects ...] [--release]`. Exit code 0 and the line `OK` when the named groups pass; otherwise one line per failure and exit code 1. With no group, all groups run.
- Produces constants later tasks must match: photo slugs `road branches leaves valley tree sculpture court wall doors clouds`, hero slug `clouds`, room ids `rhythms networks sleep stroke writing projects photographs info`, old anchors `about research publications contact`.

- [ ] **Step 1: Create the branch**

```bash
git switch -c redesign
```

Expected: `Switched to a new branch 'redesign'`

- [ ] **Step 2: Write `.gitignore`**

```gitignore
.DS_Store
.claude/
photos-src/
```

- [ ] **Step 3: Write `_config.yml`**

GitHub Pages builds this repository with Jekyll (the live site serves `posts/cascade-pnas.html`, which only Jekyll could have made). This file keeps working folders out of the published site and changes nothing else.

```yaml
# Keep working files out of the published site.
exclude:
  - docs
  - tools
```

- [ ] **Step 4: Write `tools/check_site.py`**

```python
#!/usr/bin/env python3
"""Static checks for the redesigned site.

Usage:  python3 tools/check_site.py [group ...] [--release]
Groups: fonts photos css index blog post projects   (none given = all)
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
PROJECT_LINKS = ['https://www.anirudhwodeyar.com/seizure-stimulation/',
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
    need += [f'{HERO}-1400.jpg', f'{HERO}-2400.jpg', 'portrait-800.jpg', 'og.jpg']
    for f in need:
        if not check(os.path.exists(path('photos', f)), f'photos/{f} is missing'):
            continue
        w, h = Image.open(path('photos', f)).size
        kb = os.path.getsize(path('photos', f)) / 1024
        if f == 'og.jpg':
            check((w, h) == (1200, 630), f'photos/og.jpg is {w}x{h}, expected 1200x630')
        if not release:
            continue
        if f.endswith('-2400.jpg'):
            check(w >= 2400, f'photos/{f} is only {w}px wide: an original is still needed')
            check(kb <= 350, f'photos/{f} is {kb:.0f} KB, over the 350 KB budget')
        elif f.endswith('-1600.jpg'):
            check(max(w, h) >= 1600, f'photos/{f} is only {max(w, h)}px on its long edge: an original is still needed')
            check(kb <= 200, f'photos/{f} is {kb:.0f} KB, over the 200 KB budget')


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
```

- [ ] **Step 5: Run it and confirm it fails for the right reasons**

Run: `python3 tools/check_site.py`

Expected: exit code 1. The output includes `fonts/instrument-serif-latin-400-normal.woff2 is missing`, `photos/road-800.jpg is missing`, `style.css: colour token "--wall: #151513" missing`, `index.html: site.js is not loaded`, and `index.html: 0 <details>, expected 18`. It must NOT include `parsed 0 papers from the old homepage` (if it does, the parser in `old_papers` is broken; fix it before going on).

- [ ] **Step 6: Commit**

```bash
git add .gitignore _config.yml tools/check_site.py docs/superpowers
git commit -m "Redesign: check script, housekeeping, spec and plan"
```

---

### Task 2: Self-hosted fonts

**Files:**
- Create: `fonts/` with six `.woff2` files

**Interfaces:**
- Produces: the six file names listed in `FONTS` in `tools/check_site.py`. Task 4's `@font-face` rules reference exactly these paths.

- [ ] **Step 1: Ask Ani for the go-ahead to download**

Say: "The next step downloads six open-licence font files (about 110 KB in total) from cdn.jsdelivr.net, the Fontsource packages for Instrument Serif, Instrument Sans and IBM Plex Mono, into `fonts/`. OK to download?" Do not run Step 2 without a yes.

- [ ] **Step 2: Download**

```bash
mkdir -p fonts && cd fonts && for f in \
  instrument-serif/files/instrument-serif-latin-400-normal \
  instrument-serif/files/instrument-serif-latin-400-italic \
  instrument-sans/files/instrument-sans-latin-400-normal \
  instrument-sans/files/instrument-sans-latin-400-italic \
  instrument-sans/files/instrument-sans-latin-600-normal \
  ibm-plex-mono/files/ibm-plex-mono-latin-400-normal; do
  curl -fsSLO "https://cdn.jsdelivr.net/npm/@fontsource/$f.woff2"; done; cd ..
ls -l fonts
```

Expected: six files, each between 14 KB and 23 KB.

- [ ] **Step 3: Run the font check**

Run: `python3 tools/check_site.py fonts`

Expected: no "is missing" or "is not a woff2 file" lines for `fonts/`. The remaining failures are the six `style.css has no @font-face for …` lines; Task 4 fixes those.

- [ ] **Step 4: Commit**

```bash
git add fonts
git commit -m "Redesign: self-hosted Instrument Serif, Instrument Sans, IBM Plex Mono"
```

---

### Task 3: Photographs

**Files:**
- Create: `tools/make_photos.py`, `photos/*.jpg` (24 files)
- Create (not committed): `photos-src/*.jpg`

**Interfaces:**
- Produces: for each print slug, `photos/<slug>-800.jpg` and `photos/<slug>-1600.jpg`; for the hero, `photos/clouds-1400.jpg` and `photos/clouds-2400.jpg`; `photos/portrait-800.jpg`; `photos/og.jpg` (1200x630).
- Produces: a printed table of pixel sizes. Task 5 uses those numbers for `width`/`height` attributes.

- [ ] **Step 1: Seed `photos-src/` with the placeholders**

These are the 640px Instagram copies from the mock-up, renamed to their slugs.

```bash
mkdir -p photos-src
cp mockup/img/c/p12.jpg          photos-src/road.jpg
cp mockup/img/c/branches.jpg     photos-src/branches.jpg
cp mockup/img/c/leaves.jpg       photos-src/leaves.jpg
cp mockup/img/c/valley.jpg       photos-src/valley.jpg
cp mockup/img/c/p11.jpg          photos-src/tree.jpg
cp mockup/img/c/sculpture.jpg    photos-src/sculpture.jpg
cp mockup/img/c/court.jpg        photos-src/court.jpg
cp mockup/img/c/architecture.jpg photos-src/wall.jpg
cp mockup/img/c/p10.jpg          photos-src/doors.jpg
cp mockup/img/c/clouds.jpg       photos-src/clouds.jpg
```

- [ ] **Step 2: Write `tools/make_photos.py`**

```python
#!/usr/bin/env python3
"""Resize photographs from photos-src/ into photos/.

Put one file per photograph in photos-src/, named by slug: road.jpg, court.tif, ...
Images are never enlarged. Run from anywhere:  python3 tools/make_photos.py
"""
import os
import sys

from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'photos-src')
OUT = os.path.join(ROOT, 'photos')
PRINTS = ['road', 'branches', 'leaves', 'valley', 'tree', 'sculpture', 'court', 'wall', 'doors', 'clouds']
HERO = 'clouds'  # keep in step with HERO in tools/check_site.py
EXTS = ('.jpg', '.jpeg', '.png', '.tif', '.tiff')


def source(slug):
    for name in os.listdir(SRC):
        stem, ext = os.path.splitext(name)
        if stem == slug and ext.lower() in EXTS:
            return os.path.join(SRC, name)
    sys.exit(f'photos-src/{slug}.* not found')


def load(p):
    return ImageOps.exif_transpose(Image.open(p)).convert('RGB')


def long_edge(im, n):
    c = im.copy()
    c.thumbnail((n, n), Image.LANCZOS)
    return c


def by_width(im, w):
    if im.width <= w:
        return im.copy()
    return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)


def save(im, name, budget_kb):
    out = os.path.join(OUT, name)
    for q in (84, 80, 76, 72, 68, 64, 60):
        im.save(out, 'JPEG', quality=q, optimize=True, progressive=True)
        if os.path.getsize(out) <= budget_kb * 1024:
            break
    print(f'{name:22} {im.width:>5} x {im.height:<5} {os.path.getsize(out) / 1024:5.0f} KB  q{q}')


os.makedirs(OUT, exist_ok=True)
for slug in PRINTS:
    im = load(source(slug))
    save(long_edge(im, 1600), f'{slug}-1600.jpg', 200)
    save(long_edge(im, 800), f'{slug}-800.jpg', 90)
hero = load(source(HERO))
save(by_width(hero, 2400), f'{HERO}-2400.jpg', 350)
save(by_width(hero, 1400), f'{HERO}-1400.jpg', 160)
save(ImageOps.fit(hero, (1200, 630), Image.LANCZOS, centering=(0.5, 0.45)), 'og.jpg', 200)
save(long_edge(load(os.path.join(ROOT, 'profile.jpg')), 800), 'portrait-800.jpg', 120)
```

- [ ] **Step 3: Run it**

Run: `python3 tools/make_photos.py`

Expected: 24 lines. With the placeholders the sizes are: road 474 x 626, branches 444 x 594, leaves 634 x 428, valley 634 x 429, tree 438 x 572, sculpture 433 x 576, court 622 x 348, wall 432 x 576, doors 622 x 419, clouds 582 x 435 (for both the print and hero files), og 1200 x 630, portrait 800 x 800.

- [ ] **Step 4: Run the photo check**

Run: `python3 tools/check_site.py photos`

Expected: `OK`

Run: `python3 tools/check_site.py photos --release`

Expected: exit code 1 with eleven `an original is still needed` lines (ten prints and the hero). That is correct for now; Task 9 clears it.

- [ ] **Step 5: Commit**

```bash
git add tools/make_photos.py photos
git commit -m "Redesign: photo resize script and placeholder photographs"
```

---

### Task 4: Shared stylesheet and script

**Files:**
- Rewrite: `style.css` (replace the whole file)
- Create: `site.js`

**Interfaces:**
- Consumes: font paths from Task 2.
- Produces CSS classes used by Tasks 5–7: `.skip`, `.vh`, `.mono`, `.rail` (with `h1` or `.name`, `.role`, `li.gap`, `a.active`), `.hero` (with `.statement`, `.down`, `.label`), `.topbar`, `.wall`, `.room`, `.room.flip`, `.hang`, `.narrow`, `.portrait`, `.print`, `.lead`, `.cat` (rows with `.yr`, `.t`, `.v`, `li.has-more`, `details`, `.who`), `.sublabel`, `.salon` (`.a .b .c .d`), `.more`, `.info`, `.rise`, `.page`, `.page-head`, `.post-list`, `.post-card` (`-date`, `-title`, `-summary`), `.post-body`, `.back-link`, `.project`, `.project-meta`, `.video-embed`, `.notice`, `.muted`. Body classes: `on-wall` (text sits on the wall, not a photograph) and `sub` (a page without the opening photograph).
- Produces from `site.js`: adds class `js` to `<html>` as soon as it runs; fills `#year`; toggles `body.on-wall` from `#top`; sets `.active` on `.rail a[href^="#"]`; adds `.in` to `.rise` elements. It must be loaded in `<head>` with a plain `<script src="site.js"></script>` (no `defer`), so prints are never shown and then hidden.

- [ ] **Step 1: Run the checks that should fail**

Run: `python3 tools/check_site.py css fonts`

Expected: failures for the colour tokens, focus style, reduced motion, `site.js is missing`, and the six `@font-face` lines.

- [ ] **Step 2: Replace `style.css` with this**

```css
/* Anirudh Wodeyar: the index and the wall.
   One stylesheet for index.html, blog.html, post.html and projects.html. */

@font-face { font-family: "Instrument Serif"; font-style: normal; font-weight: 400; font-display: swap; src: url("fonts/instrument-serif-latin-400-normal.woff2") format("woff2"); }
@font-face { font-family: "Instrument Serif"; font-style: italic; font-weight: 400; font-display: swap; src: url("fonts/instrument-serif-latin-400-italic.woff2") format("woff2"); }
@font-face { font-family: "Instrument Sans"; font-style: normal; font-weight: 400; font-display: swap; src: url("fonts/instrument-sans-latin-400-normal.woff2") format("woff2"); }
@font-face { font-family: "Instrument Sans"; font-style: italic; font-weight: 400; font-display: swap; src: url("fonts/instrument-sans-latin-400-italic.woff2") format("woff2"); }
@font-face { font-family: "Instrument Sans"; font-style: normal; font-weight: 600; font-display: swap; src: url("fonts/instrument-sans-latin-600-normal.woff2") format("woff2"); }
@font-face { font-family: "IBM Plex Mono"; font-style: normal; font-weight: 400; font-display: swap; src: url("fonts/ibm-plex-mono-latin-400-normal.woff2") format("woff2"); }

:root {
  --wall: #151513;
  --ink: #ece8df;
  --muted: #9a958a;
  --rule: #34322c;
  --clay: #e08355;
  --mat: #ece8df;
  --on-photo: #f4f0e8;
  --rail: 248px;
  --gutter: clamp(20px, 3.2vw, 40px);
  --mono: "IBM Plex Mono", ui-monospace, Menlo, monospace;
  --display: "Instrument Serif", "Times New Roman", serif;
  --body: "Instrument Sans", "Helvetica Neue", Arial, sans-serif;
  --bsize: 17px;
}

* { box-sizing: border-box; }
html { scroll-behavior: smooth; color-scheme: dark; }
body {
  margin: 0;
  background: var(--wall);
  color: var(--ink);
  font-family: var(--body);
  font-size: var(--bsize);
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
a { color: inherit; text-decoration: none; }
a:focus-visible, summary:focus-visible { outline: 2px solid var(--clay); outline-offset: 3px; }
strong { font-weight: 600; }
code { font-family: var(--mono); font-size: 0.88em; }
.mono { font-family: var(--mono); font-size: 12px; letter-spacing: 0.02em; line-height: 1.6; }
.muted { color: var(--muted); }
.vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.skip {
  position: fixed; z-index: 50; top: 8px; left: 8px;
  padding: 8px 12px; background: var(--ink); color: var(--wall);
  transform: translateY(-200%);
}
.skip:focus { transform: none; }

/* ---------- the index (rail) ---------- */
.rail {
  position: fixed;
  z-index: 20;
  top: var(--gutter);
  left: var(--gutter);
  width: calc(var(--rail) - var(--gutter));
  color: var(--on-photo);
  transition: color 0.35s ease;
}
body.on-wall .rail { color: var(--ink); }
.rail h1, .rail .name {
  margin: 0;
  font-family: var(--display);
  font-weight: 400;
  font-style: italic;
  font-size: 29px;
  line-height: 1.1;
  letter-spacing: -0.01em;
}
.rail .role { margin: 10px 0 30px; opacity: 0.78; }
.rail ol { list-style: none; margin: 0; padding: 0; }
.rail li a {
  display: flex;
  gap: 12px;
  padding: 3px 0;
  opacity: 0.78;
  transition: opacity 0.15s ease, transform 0.15s ease;
}
.rail li a span:first-child { opacity: 0.6; }
.rail li a:hover, .rail li a.active { opacity: 1; transform: translateX(6px); }
body.on-wall .rail li a.active { color: var(--clay); }
.rail .gap { margin-top: 14px; }

/* ---------- the opening photograph ---------- */
.hero {
  position: relative;
  min-height: 100svh;
  color: var(--on-photo);
  overflow: hidden;
  background: #23272f;
}
.hero img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 45%;
  animation: settle 2.4s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
@keyframes settle { from { transform: scale(1.06); } to { transform: scale(1); } }
.hero .statement, .hero .mono { text-shadow: 0 0 28px rgba(10, 12, 16, 0.5); }
.hero::after {
  content: "";
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, rgba(12, 14, 18, 0.56) 0%, rgba(12, 14, 18, 0.2) 30%, rgba(12, 14, 18, 0) 48%),
    linear-gradient(0deg, rgba(12, 14, 18, 0.66) 0%, rgba(12, 14, 18, 0.3) 30%, rgba(12, 14, 18, 0) 54%);
}
.statement {
  position: absolute;
  z-index: 2;
  left: var(--rail);
  right: var(--gutter);
  bottom: clamp(56px, 11vh, 120px);
  max-width: 17em;
  margin: 0;
  font-family: var(--display);
  font-weight: 400;
  font-size: clamp(39px, 5.9vw, 87px);
  line-height: 1.06;
  letter-spacing: -0.012em;
}
.hero .label {
  position: absolute;
  z-index: 2;
  right: var(--gutter);
  bottom: var(--gutter);
  margin: 0;
  text-align: right;
  opacity: 0.8;
}
.hero .down {
  position: absolute;
  z-index: 2;
  left: var(--rail);
  bottom: var(--gutter);
  opacity: 0.8;
}

/* ---------- the wall ---------- */
.wall { padding: 0 var(--gutter) 0 var(--rail); }
.room {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
  column-gap: clamp(28px, 5.5vw, 88px);
  align-items: start;
  max-width: 1180px;
  padding: clamp(80px, 16vh, 170px) 0 0;
}
.room:last-of-type { padding-bottom: clamp(80px, 14vh, 150px); }
.room > header, .page-head {
  grid-column: 1 / -1;
  display: flex;
  align-items: baseline;
  gap: 18px;
  border-top: 1px solid var(--rule);
  padding-top: 14px;
  margin-bottom: clamp(28px, 5vh, 56px);
}
.room > header .mono, .page-head .mono { color: var(--muted); flex: 0 0 auto; }
.room h2, .page h1 {
  margin: 0;
  font-family: var(--display);
  font-weight: 400;
  font-size: clamp(34px, 4vw, 57px);
  line-height: 1.1;
  letter-spacing: -0.012em;
}
.room.flip .hang { order: 2; }

/* a framed print */
.hang { position: sticky; top: 44px; margin: 0; }
.print {
  background: var(--mat);
  padding: clamp(14px, 2.4vw, 34px);
  box-shadow: 0 18px 32px -18px rgba(0, 0, 0, 0.6);
}
.print img { display: block; width: 100%; height: auto; }
figcaption { margin-top: 12px; color: var(--muted); }
.narrow { max-width: 78%; }

.lead { margin: 0 0 1.5em; font-size: calc(var(--bsize) * 1.16); line-height: 1.42; max-width: 30em; }
.lead em { color: var(--clay); font-style: italic; }

/* catalogue rows */
.cat { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--rule); }
.cat li {
  display: grid;
  grid-template-columns: 3.4em minmax(0, 1fr);
  gap: 14px;
  padding: 13px 0 14px;
  border-bottom: 1px solid var(--rule);
}
.cat li > div { position: relative; }
.cat li.has-more > div { padding-right: 36px; }
.cat .yr { font-family: var(--mono); font-size: 12px; color: var(--muted); padding-top: 5px; }
.cat .t { display: block; font-size: calc(var(--bsize) * 0.97); line-height: 1.3; }
.cat a.t { background: linear-gradient(var(--clay), var(--clay)) 0 100% / 0 1px no-repeat; transition: background-size 0.25s ease; }
.cat a.t:hover { background-size: 100% 1px; color: var(--clay); }
.cat .v { display: block; margin-top: 4px; color: var(--muted); font-family: var(--mono); font-size: 11.5px; letter-spacing: 0.02em; }
.cat summary {
  position: absolute;
  top: -2px;
  right: 0;
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  list-style: none;
  cursor: pointer;
  color: var(--muted);
  font-family: var(--mono);
  font-size: 17px;
}
.cat summary::-webkit-details-marker { display: none; }
.cat summary::before { content: "+"; }
.cat details[open] summary::before { content: "\2212"; }
.cat summary:hover { color: var(--clay); }
.cat details p { margin: 10px 0 0; font-size: calc(var(--bsize) * 0.88); line-height: 1.45; max-width: 34em; }
.cat details .who { color: var(--muted); }
.cat details .who strong { color: var(--ink); }
.sublabel { margin: 30px 0 10px; color: var(--muted); font-weight: 400; }

/* photographs room */
.salon {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: clamp(22px, 4vw, 64px);
  align-items: end;
}
.salon figure { margin: 0; }
.salon .a { grid-column: 1 / span 8; }
.salon .b { grid-column: 9 / span 4; }
.salon .c { grid-column: 2 / span 5; }
.salon .d { grid-column: 7 / span 5; align-self: start; }
.more { grid-column: 1 / -1; margin: clamp(28px, 5vh, 56px) 0 0; }
.more a, .info a, .post-body a, .back-link a, .project p a, .notice a { border-bottom: 1px solid var(--clay); }
.more a:hover, .info a:hover, .post-body a:hover, .back-link a:hover, .project a:hover, .notice a:hover { color: var(--clay); }

/* info room */
.info p { margin: 0 0 1em; max-width: 31em; }
.info dl { margin: 1.6em 0 0; border-top: 1px solid var(--rule); }
.info dl div { display: grid; grid-template-columns: 9em minmax(0, 1fr); gap: 14px; padding: 10px 0; border-bottom: 1px solid var(--rule); }
.info dt { font-family: var(--mono); font-size: 12px; color: var(--muted); padding-top: 4px; }
.info dd { margin: 0; font-size: calc(var(--bsize) * 0.95); overflow-wrap: anywhere; }
.hang.portrait { max-width: 62%; }

footer { padding: 28px var(--gutter) 40px var(--rail); color: var(--muted); }

/* prints rise as you reach them; only once site.js has put .js on <html> */
.js .rise { opacity: 0; transform: translateY(18px); transition: opacity 0.9s ease, transform 0.9s cubic-bezier(0.2, 0.7, 0.2, 1); }
.js .rise.in { opacity: 1; transform: none; }

.topbar { display: none; }

/* ---------- blog, post and projects pages ---------- */
.page {
  max-width: calc(var(--rail) + 46em);
  min-height: 80vh;
  padding-top: clamp(64px, 12vh, 120px);
  padding-bottom: clamp(80px, 14vh, 150px);
}
.notice { border: 1px solid var(--rule); padding: 14px 16px; font-size: 15px; }

.post-list { border-top: 1px solid var(--rule); }
.post-card {
  display: grid;
  grid-template-columns: 9.5em minmax(0, 1fr);
  column-gap: 14px;
  padding: 18px 0 20px;
  border-bottom: 1px solid var(--rule);
}
.post-card-date { grid-row: 1 / span 2; font-family: var(--mono); font-size: 12px; color: var(--muted); padding-top: 7px; }
.post-card-title { font-family: var(--display); font-size: 27px; line-height: 1.15; }
.post-card-summary { grid-column: 2; margin-top: 7px; opacity: 0.82; }
.post-card:hover .post-card-title { color: var(--clay); }

.post-body { font-size: 18px; line-height: 1.62; max-width: 34em; }
.post-body p, .post-body ul, .post-body ol { margin: 0 0 1.1em; }
.post-body h2 { font-family: var(--display); font-weight: 400; font-size: 31px; line-height: 1.15; margin: 1.8em 0 0.5em; }
.post-body h3 { font-size: 19px; font-weight: 600; margin: 1.6em 0 0.4em; }
.post-body blockquote { margin: 1.4em 0; padding-left: 18px; border-left: 2px solid var(--clay); opacity: 0.9; }
.post-body img { display: block; max-width: 100%; height: auto; margin: 1.6em 0; padding: 10px; background: var(--mat); }
.post-body table { display: block; overflow-x: auto; border-collapse: collapse; margin: 1.4em 0; font-size: 15px; }
.post-body th, .post-body td { text-align: left; padding: 8px 12px 8px 0; border-bottom: 1px solid var(--rule); }
.post-body th { font-family: var(--mono); font-size: 12px; font-weight: 400; color: var(--muted); }
.post-body pre { overflow-x: auto; padding: 14px 16px; border: 1px solid var(--rule); font-size: 14px; line-height: 1.5; }
.post-body hr { border: 0; border-top: 1px solid var(--rule); margin: 2em 0; }
.back-link { margin: 3em 0 0; }

.project { max-width: 40em; padding: 28px 0 34px; border-top: 1px solid var(--rule); }
.project h2 { margin: 0; font-family: var(--display); font-weight: 400; font-size: 31px; line-height: 1.15; }
.project-meta { margin: 8px 0 14px; font-family: var(--mono); font-size: 12px; color: var(--muted); }
.project p { margin: 0 0 1em; }
.video-embed { position: relative; aspect-ratio: 16 / 9; margin-top: 18px; background: #000; }
.video-embed iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }

@media (max-width: 880px) {
  .rail { position: absolute; width: auto; right: var(--gutter); }
  body.on-wall .rail { color: var(--on-photo); }
  .sub .rail { position: static; padding: var(--gutter) var(--gutter) 28px; }
  body.sub .rail { color: var(--ink); }
  .statement { left: var(--gutter); font-size: clamp(34px, 9.6vw, 59px); bottom: 64px; }
  .hero { min-height: max(100svh, 640px); }
  .hero .down { left: var(--gutter); }
  .hero .label { display: none; }
  .wall { padding-left: var(--gutter); }
  footer { padding-left: var(--gutter); }
  .room { grid-template-columns: minmax(0, 1fr); row-gap: 28px; padding-top: 72px; }
  .room.flip .hang { order: 0; }
  .hang { position: static; }
  .narrow { max-width: 100%; }
  .salon { grid-template-columns: minmax(0, 1fr); }
  .salon .a, .salon .b, .salon .c, .salon .d { grid-column: 1; }
  .info dl div { grid-template-columns: minmax(0, 1fr); gap: 2px; }
  .info dt { padding-top: 0; }
  .page { padding-top: 40px; }
  .post-card { grid-template-columns: minmax(0, 1fr); }
  .post-card-date { grid-row: auto; padding: 0 0 4px; }
  .post-card-summary { grid-column: 1; }
  .topbar {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    position: sticky;
    top: 0;
    z-index: 15;
    padding: 10px var(--gutter);
    background: var(--wall);
    border-bottom: 1px solid var(--rule);
  }
  .topbar b { font-family: var(--display); font-style: italic; font-weight: 400; font-size: 19px; }
}

@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .hero img { animation: none; }
  .js .rise { opacity: 1; transform: none; transition: none; }
  .rail, .rail li a, .cat a.t { transition: none; }
  .rail li a:hover, .rail li a.active { transform: none; }
}
```

- [ ] **Step 3: Write `site.js`**

```js
// Shared by every page: index colour, current room, print reveal, footer year.
// Loaded in <head> without defer, so the .js class is set before anything paints.
(function () {
  document.documentElement.classList.add('js');

  function ready() {
    var year = document.getElementById('year');
    if (year) year.textContent = new Date().getFullYear();

    var rises = document.querySelectorAll('.rise');
    if (!('IntersectionObserver' in window)) {
      rises.forEach(function (el) { el.classList.add('in'); });
      return;
    }

    // The index sits on the photograph first, then on the wall: switch its ink.
    var hero = document.getElementById('top');
    if (hero) {
      new IntersectionObserver(function (e) {
        document.body.classList.toggle('on-wall', e[0].intersectionRatio < 0.5);
      }, { threshold: [0, 0.5, 1] }).observe(hero);
    }

    // Mark the room you are standing in.
    var links = {};
    document.querySelectorAll('.rail a[href^="#"]').forEach(function (a) {
      links[a.getAttribute('href').slice(1)] = a;
    });
    var rooms = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        Object.keys(links).forEach(function (k) { links[k].classList.toggle('active', k === en.target.id); });
      });
    }, { rootMargin: '-35% 0px -60% 0px' });
    document.querySelectorAll('.room').forEach(function (r) { rooms.observe(r); });

    // Prints rise as you reach them.
    var rise = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); rise.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    rises.forEach(function (el) { rise.observe(el); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
```

- [ ] **Step 4: Run the checks**

Run: `python3 tools/check_site.py css fonts`

Expected: `OK`

Run: `node --check site.js` (skip if `node` is not installed)

Expected: no output.

- [ ] **Step 5: Commit**

The old pages now look broken on this branch because their stylesheet is gone. That is expected; Tasks 5–7 replace each page.

```bash
git add style.css site.js
git commit -m "Redesign: shared stylesheet and script"
```

---

### Task 5: Homepage

**Files:**
- Rewrite: `index.html` (start from `mockup/index.html`)
- Temporary, not committed: `tools/_add_details.py`

**Interfaces:**
- Consumes: classes and `site.js` behaviour from Task 4; photo files and sizes from Task 3.
- Produces ids other pages link to: `#rhythms #networks #sleep #stroke #writing #projects #photographs #info`.

- [ ] **Step 1: Run the homepage check to see it fail**

Run: `python3 tools/check_site.py index`

Expected: many failures, including `index.html: site.js is not loaded` and `index.html: 0 <details>, expected 18`.

- [ ] **Step 2: Start from the mock-up**

```bash
cp mockup/index.html index.html
```

- [ ] **Step 3: Replace everything from `<!DOCTYPE html>` through `<body>` with this head**

This removes the Google Fonts links, the `noindex` tag and the whole inline `<style>` block.

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Anirudh Wodeyar</title>
<meta name="description" content="Anirudh Wodeyar — Assistant Professor of Statistical Learning at Maastricht University. Real-time statistical and signal-processing methods to track, model and move brain rhythms, with applications in epilepsy, Parkinson's disease, sleep and stroke." />
<meta name="author" content="Anirudh Wodeyar" />
<meta property="og:title" content="Anirudh Wodeyar" />
<meta property="og:description" content="Statistics, signal processing, and neuroscience: methods to understand brain oscillations." />
<meta property="og:type" content="website" />
<meta property="og:image" content="https://www.anirudhwodeyar.com/photos/og.jpg" />
<meta name="color-scheme" content="dark" />
<meta name="theme-color" content="#151513" />
<link rel="stylesheet" href="style.css" />
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23151513'/><text x='50' y='68' font-size='52' font-family='Georgia,serif' font-style='italic' fill='%23ece8df' text-anchor='middle'>AW</text></svg>" />
<script src="site.js"></script>
</head>
<body>

<a class="skip mono" href="#main">Skip to the work</a>
```

- [ ] **Step 4: Replace the opening screen and give `<main>` its id**

Replace the `<section class="hero" id="top">…</section>` block with:

```html
<section class="hero" id="top">
  <img src="photos/clouds-1400.jpg" srcset="photos/clouds-1400.jpg 1400w, photos/clouds-2400.jpg 2400w" sizes="100vw" width="582" height="435" alt="Dark clouds breaking around a patch of light" fetchpriority="high" />
  <p class="statement">Tracking the brain&rsquo;s rhythms closely enough to <em>move them.</em></p>
  <a class="down mono" href="#rhythms">&darr; the work</a>
  <p class="label mono">Clouds, November 2026<br />photograph by the author</p>
</section>
```

Change `<main class="wall">` to `<main class="wall" id="main">`.

The `<nav class="rail" id="index">` block and the `<div class="topbar">` line stay exactly as they are.

- [ ] **Step 5: Replace the ten print images**

Replace each `<img>` inside a `.print` with the matching line. `sizes` differs for the wide court print.

```html
<img src="photos/road-800.jpg" srcset="photos/road-800.jpg 800w, photos/road-1600.jpg 1600w" sizes="(max-width: 880px) 92vw, 38vw" width="474" height="626" loading="lazy" decoding="async" alt="A road curving out of sight between dark conifers" />
<img src="photos/branches-800.jpg" srcset="photos/branches-800.jpg 800w, photos/branches-1600.jpg 1600w" sizes="(max-width: 880px) 92vw, 38vw" width="444" height="594" loading="lazy" decoding="async" alt="Snow-covered branches against a pale sky" />
<img src="photos/leaves-800.jpg" srcset="photos/leaves-800.jpg 800w, photos/leaves-1600.jpg 1600w" sizes="(max-width: 880px) 92vw, 38vw" width="634" height="428" loading="lazy" decoding="async" alt="Leaves edged with frost in blue light" />
<img src="photos/valley-800.jpg" srcset="photos/valley-800.jpg 800w, photos/valley-1600.jpg 1600w" sizes="(max-width: 880px) 92vw, 38vw" width="634" height="429" loading="lazy" decoding="async" alt="A green valley under a heavy grey sky" />
<img src="photos/tree-800.jpg" srcset="photos/tree-800.jpg 800w, photos/tree-1600.jpg 1600w" sizes="(max-width: 880px) 92vw, 38vw" width="438" height="572" loading="lazy" decoding="async" alt="A bare tree in soft grey light, black and white" />
<img src="photos/sculpture-800.jpg" srcset="photos/sculpture-800.jpg 800w, photos/sculpture-1600.jpg 1600w" sizes="(max-width: 880px) 92vw, 38vw" width="433" height="576" loading="lazy" decoding="async" alt="Two people walking past large steel sculptures on a lawn" />
<img src="photos/court-800.jpg" srcset="photos/court-800.jpg 800w, photos/court-1600.jpg 1600w" sizes="(max-width: 880px) 92vw, 55vw" width="622" height="348" loading="lazy" decoding="async" alt="A clay tennis court glowing orange under a slate storm sky" />
<img src="photos/wall-800.jpg" srcset="photos/wall-800.jpg 800w, photos/wall-1600.jpg 1600w" sizes="(max-width: 880px) 92vw, 38vw" width="432" height="576" loading="lazy" decoding="async" alt="An angular building wall under dark clouds" />
<img src="photos/doors-800.jpg" srcset="photos/doors-800.jpg 800w, photos/doors-1600.jpg 1600w" sizes="(max-width: 880px) 92vw, 38vw" width="622" height="419" loading="lazy" decoding="async" alt="Orange doors on a brick building, crossed by leaf shadow" />
<img src="photos/clouds-800.jpg" srcset="photos/clouds-800.jpg 800w, photos/clouds-1600.jpg 1600w" sizes="(max-width: 880px) 92vw, 38vw" width="582" height="435" loading="lazy" decoding="async" alt="Dark clouds breaking around a patch of light" />
```

Mapping from the mock-up's file names: `p12` → road, `p11` → tree, `architecture` → wall, `p10` → doors; the rest keep their names. `clouds` in room 07 (figure `d`) uses the last line.

- [ ] **Step 6: Add the old anchors**

In room 01, change the heading to:

```html
<header><span class="mono">01</span><h2><span id="research"></span><span id="publications"></span>Tracking rhythms in real time</h2></header>
```

In room 08, change the heading to:

```html
<header><span class="mono">08</span><h2><span id="about"></span><span id="contact"></span>Info</h2></header>
```

- [ ] **Step 7: Replace the Writing room**

Replace the whole `<section class="room" id="writing">…</section>` with:

```html
  <section class="room" id="writing">
    <header><span class="mono">05</span><h2>Writing</h2></header>
    <figure class="hang narrow rise">
      <div class="print"><img src="photos/tree-800.jpg" srcset="photos/tree-800.jpg 800w, photos/tree-1600.jpg 1600w" sizes="(max-width: 880px) 92vw, 38vw" width="438" height="572" loading="lazy" decoding="async" alt="A bare tree in soft grey light, black and white" /></div>
      <figcaption class="mono">Tree, October 2026</figcaption>
    </figure>
    <div class="rise">
      <p class="lead">Notes on my own papers, written for people outside the field, and the occasional piece on technology and society.</p>
      <ol class="cat" id="post-rows">
        <li><span class="yr"></span><div><a class="t" href="blog.html">All posts</a><span class="v">blog</span></div></li>
      </ol>
      <h3 class="sublabel mono">Elsewhere</h3>
      <ol class="cat">
        <li><span class="yr">2023</span><div><a class="t" href="https://www.thehindu.com/sci-tech/science/giant-artificial-intelligence-high-modernism-diversity/article66896382.ece">What we lose when we work with a &lsquo;giant AI&rsquo; like ChatGPT</a><span class="v">The Hindu · opinion</span></div></li>
        <li><span class="yr">2019</span><div><span class="t">Linking structure to function in resting state macroscale neural activity</span><span class="v">PhD thesis · UC Irvine</span></div></li>
      </ol>
      <p class="more mono"><a href="blog.html">All posts, with summaries &rarr;</a></p>
    </div>
  </section>
```

- [ ] **Step 8: Add the link to the projects page**

In room 06, directly after its closing `</ol>`, add:

```html
      <p class="more mono"><a href="projects.html">About these projects &rarr;</a></p>
```

- [ ] **Step 9: Replace the Info room's figure and contact list**

Replace the `<figure …>` in room 08 with:

```html
    <figure class="hang portrait rise">
      <div class="print"><img src="photos/portrait-800.jpg" width="800" height="800" loading="lazy" decoding="async" alt="Anirudh Wodeyar" /></div>
      <figcaption class="mono">The author</figcaption>
    </figure>
```

Replace the `<dl>…</dl>` with:

```html
      <dl>
        <div><dt>email</dt><dd><a href="mailto:ani.wodeyar@maastrichtuniversity.nl">ani.wodeyar@maastrichtuniversity.nl</a></dd></div>
        <div><dt>cv</dt><dd><a href="cv.pdf">Curriculum vitae, PDF</a></dd></div>
        <div><dt>scholar</dt><dd><a href="https://scholar.google.com/citations?user=1SWN6CoAAAAJ">Google Scholar</a></dd></div>
        <div><dt>researchgate</dt><dd><a href="https://www.researchgate.net/profile/Anirudh-Wodeyar">Anirudh-Wodeyar</a></dd></div>
        <div><dt>bluesky</dt><dd><a href="https://bsky.app/profile/aniwodeyar.bsky.social">@aniwodeyar</a></dd></div>
        <div><dt>office</dt><dd>Department of Advanced Computing Sciences, Maastricht University</dd></div>
      </dl>
```

- [ ] **Step 10: Replace the footer and the script block**

Replace everything from `<footer class="mono">` to `</html>` with:

```html
<footer class="mono">&copy; <span id="year"></span> Anirudh Wodeyar · Built with plain HTML &amp; CSS, hosted on GitHub Pages.</footer>

<script>
  // Writing room: list the blog posts from posts/posts.json, as blog.html does.
  // If this fails, the "All posts" row already in the page stays.
  (function () {
    var rows = document.getElementById('post-rows');
    if (!rows || location.protocol === 'file:') return;
    function esc(s) {
      return String(s).replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
      });
    }
    fetch('posts/posts.json')
      .then(function (r) { if (!r.ok) throw new Error('no list'); return r.json(); })
      .then(function (posts) {
        if (!posts || !posts.length) return;
        rows.innerHTML = posts.map(function (p) {
          return '<li><span class="yr">' + esc(String(p.date || '').slice(0, 4)) + '</span><div>' +
            '<a class="t" href="post.html?p=' + encodeURIComponent(p.slug) + '">' + esc(p.title) + '</a>' +
            '<span class="v">blog</span></div></li>';
        }).join('');
      })
      .catch(function () {});
  })();
</script>
</body>
</html>
```

- [ ] **Step 11: Add authors and summaries to the 18 paper rows**

Write this one-off script to `tools/_add_details.py`. It reads authors and summaries from the old homepage and adds a `<details>` to each paper row in rooms 01–04, matching rows by title.

```python
#!/usr/bin/env python3
"""One-off: add authors and summaries from the old homepage to the paper rows of index.html."""
import html
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OLD = subprocess.run(['git', 'show', '18c05a4:index.html'], cwd=ROOT,
                     capture_output=True, text=True, check=True).stdout


def key(s):
    s = html.unescape(re.sub(r'<[^>]+>', '', s))
    return re.sub(r'\s+', ' ', s).strip().rstrip('.').lower()


def squeeze(s):
    return re.sub(r'\s+', ' ', s).strip()


old = {}
for li in re.findall(r'<li>(.*?)</li>', OLD, re.S):
    parts = {c: re.search(r'<span class="pub-%s">(.*?)</span>' % c, li, re.S) for c in ('title', 'authors', 'summary')}
    if all(parts.values()):
        old[key(parts['title'].group(1))] = (squeeze(parts['authors'].group(1)), squeeze(parts['summary'].group(1)))

ROW = re.compile(r'^(\s*<li)(><span class="yr">\d{4}</span><div>(?:<a class="t" href="[^"]*">|<span class="t">)'
                 r'(.*?)(?:</a>|</span>)<span class="v">.*?</span>)(</div></li>)\s*$')
path = os.path.join(ROOT, 'index.html')
out, inside, done, missing = [], False, 0, []
for line in open(path, encoding='utf-8'):
    if 'id="rhythms"' in line:
        inside = True
    if 'id="writing"' in line:
        inside = False
    m = ROW.match(line) if inside else None
    if m:
        k = key(m.group(3))
        if k in old:
            who, what = old[k]
            line = (f'{m.group(1)} class="has-more"{m.group(2)}'
                    f'<details><summary><span class="vh">Authors and summary</span></summary>'
                    f'<p class="who">{who}</p><p>{what}</p></details>{m.group(4)}\n')
            done += 1
        else:
            missing.append(html.unescape(m.group(3)))
    out.append(line)

if missing or done != 18:
    print(f'matched {done} of 18 rows; index.html not changed.')
    for t in missing:
        print('  no match in the old homepage for:', t)
    sys.exit(1)
open(path, 'w', encoding='utf-8').write(''.join(out))
print('added authors and summaries to 18 rows')
```

Run: `python3 tools/_add_details.py`

Expected: `added authors and summaries to 18 rows`

If it prints `no match … for: <title>`, that row's title in `index.html` differs from the old homepage. Find the old wording with `git show 18c05a4:index.html | grep -i '<a few words of the title>'`, change the title in `index.html` to match it (without the trailing full stop), and run the script again. Do not change the old wording.

Then delete the script: `rm tools/_add_details.py`

- [ ] **Step 12: Run the homepage check**

Run: `python3 tools/check_site.py index`

Expected: `OK`. If `index.html: paper title missing or changed` appears, fix that title in `index.html` to the old wording.

Run: `grep -c 'img/c/\|\.\./\|googleapis\|style=' index.html`

Expected: `0`

- [ ] **Step 13: Check behaviour in the browser**

Start the preview (`site` launch config, or `python3 -m http.server 8123`) and open `http://localhost:8123/index.html` at 1440x900. Run in the page console:

```js
[document.documentElement.classList.contains('js'),
 document.body.classList.contains('on-wall'),
 document.querySelectorAll('#post-rows li').length,
 document.fonts.check('17px "Instrument Sans"'),
 performance.getEntriesByType('resource').filter(r => !r.name.startsWith(location.origin)).length]
```

Expected: `[true, false, 5, true, 0]`

Then:

```js
document.documentElement.style.scrollBehavior = 'auto';
window.scrollTo(0, document.getElementById('networks').offsetTop + 200);
await new Promise(r => setTimeout(r, 400));
[document.body.classList.contains('on-wall'), document.querySelector('.rail a.active').getAttribute('href')]
```

Expected: `[true, "#networks"]`

Then open the first paper row and confirm it shows authors:

```js
var d = document.querySelector('#rhythms details'); d.open = true;
[d.querySelector('.who').textContent, getComputedStyle(d.querySelector('summary'), '::before').content]
```

Expected: `["Wodeyar A, Karel J, Peeters R.", "\"−\""]`

Take screenshots at 1440x900 and 375x812 of the opening screen, room 01 with a row open, room 07 and room 08. Compare with `http://localhost:8123/mockup/`: same layout, plus the "+" at the right of each paper row. At 375 wide, `document.documentElement.scrollWidth === window.innerWidth` must be `true`.

- [ ] **Step 14: Commit**

```bash
git add index.html
git commit -m "Redesign: homepage as opening photograph and eight rooms"
```

---

### Task 6: Blog list and post pages

**Files:**
- Rewrite: `blog.html`, `post.html`

**Interfaces:**
- Consumes: Task 4 classes; homepage ids from Task 5.
- Produces: `blog.html` with `#main` and `#post-list`; `post.html` with `#main`, `#post-title`, `#post-date`, `#post`.

- [ ] **Step 1: Run the checks to see them fail**

Run: `python3 tools/check_site.py blog post`

Expected: failures including `blog.html: site.js is not loaded` and `post.html: no element with id="post-title"`.

- [ ] **Step 2: Replace `blog.html` with this**

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Blog · Anirudh Wodeyar</title>
<meta name="description" content="Notes on neuroscience, signal processing, and brain oscillations by Anirudh Wodeyar." />
<meta name="color-scheme" content="dark" />
<meta name="theme-color" content="#151513" />
<link rel="stylesheet" href="style.css" />
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23151513'/><text x='50' y='68' font-size='52' font-family='Georgia,serif' font-style='italic' fill='%23ece8df' text-anchor='middle'>AW</text></svg>" />
<script src="site.js"></script>
</head>
<body class="on-wall sub">

<a class="skip mono" href="#main">Skip to the posts</a>

<nav class="rail" id="index" aria-label="Index">
  <p class="name"><a href="index.html">Anirudh Wodeyar</a></p>
  <p class="role mono">Assistant Professor of<br />Statistical Learning<br />Maastricht University</p>
  <ol class="mono">
    <li><a href="index.html#rhythms"><span>01</span><span>Rhythms in real time</span></a></li>
    <li><a href="index.html#networks"><span>02</span><span>Brain networks</span></a></li>
    <li><a href="index.html#sleep"><span>03</span><span>Sleep and epilepsy</span></a></li>
    <li><a href="index.html#stroke"><span>04</span><span>Stroke</span></a></li>
    <li class="gap"><a class="active" aria-current="true" href="index.html#writing"><span>05</span><span>Writing</span></a></li>
    <li><a href="index.html#projects"><span>06</span><span>Side projects</span></a></li>
    <li><a href="index.html#photographs"><span>07</span><span>Photographs</span></a></li>
    <li class="gap"><a href="index.html#info"><span>08</span><span>Info, contact, CV</span></a></li>
  </ol>
</nav>

<div class="topbar"><b>Anirudh Wodeyar</b><a class="mono" href="#index">index &uarr;</a></div>

<main class="wall page" id="main">
  <header class="page-head"><span class="mono">05</span><h1>Writing</h1></header>
  <p class="lead">Occasional notes on my research — oscillations, real-time methods, and whatever else I am thinking about.</p>
  <div id="post-list" class="post-list">
    <p class="muted">Loading posts…</p>
  </div>
</main>

<footer class="mono">&copy; <span id="year"></span> Anirudh Wodeyar · Built with plain HTML &amp; CSS, hosted on GitHub Pages.</footer>

<script>
  var listEl = document.getElementById('post-list');

  function fmtDate(iso) {
    var d = new Date(iso + 'T00:00:00');
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  // Opening this file directly (file://) blocks loading the post list for
  // security reasons. Show a friendly note instead of a confusing empty page.
  if (location.protocol === 'file:') {
    listEl.innerHTML =
      '<div class="notice"><strong>Local preview note.</strong> You opened this page by double-clicking the file, ' +
      'so the browser will not load the post list (it blocks local file reads). ' +
      'To preview the blog locally, run the site through a small web server, or simply push to GitHub and view it live — ' +
      'it works perfectly there. Your posts themselves are safe in the <code>posts/</code> folder.</div>';
  } else {
    fetch('posts/posts.json')
      .then(function (r) { return r.json(); })
      .then(function (posts) {
        if (!posts || !posts.length) {
          listEl.innerHTML = '<p class="muted">No posts yet.</p>';
          return;
        }
        listEl.innerHTML = posts.map(function (p) {
          return '<a class="post-card" href="post.html?p=' + encodeURIComponent(p.slug) + '">' +
            '<span class="post-card-date">' + fmtDate(p.date) + '</span>' +
            '<span class="post-card-title">' + escapeHtml(p.title) + '</span>' +
            '<span class="post-card-summary">' + escapeHtml(p.summary || '') + '</span>' +
            '</a>';
        }).join('');
      })
      .catch(function () {
        listEl.innerHTML = '<p class="muted">Could not load posts right now.</p>';
      });
  }
</script>
</body>
</html>
```

- [ ] **Step 3: Replace `post.html` with this**

The address checks and Markdown rendering are the old script's. The only change is that the title and date go into the static `#post-title` and `#post-date` elements, so the page always has one `<h1>`.

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Post · Anirudh Wodeyar</title>
<meta name="color-scheme" content="dark" />
<meta name="theme-color" content="#151513" />
<link rel="stylesheet" href="style.css" />
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23151513'/><text x='50' y='68' font-size='52' font-family='Georgia,serif' font-style='italic' fill='%23ece8df' text-anchor='middle'>AW</text></svg>" />
<script src="site.js"></script>
</head>
<body class="on-wall sub">

<a class="skip mono" href="#main">Skip to the post</a>

<nav class="rail" id="index" aria-label="Index">
  <p class="name"><a href="index.html">Anirudh Wodeyar</a></p>
  <p class="role mono">Assistant Professor of<br />Statistical Learning<br />Maastricht University</p>
  <ol class="mono">
    <li><a href="index.html#rhythms"><span>01</span><span>Rhythms in real time</span></a></li>
    <li><a href="index.html#networks"><span>02</span><span>Brain networks</span></a></li>
    <li><a href="index.html#sleep"><span>03</span><span>Sleep and epilepsy</span></a></li>
    <li><a href="index.html#stroke"><span>04</span><span>Stroke</span></a></li>
    <li class="gap"><a class="active" aria-current="true" href="index.html#writing"><span>05</span><span>Writing</span></a></li>
    <li><a href="index.html#projects"><span>06</span><span>Side projects</span></a></li>
    <li><a href="index.html#photographs"><span>07</span><span>Photographs</span></a></li>
    <li class="gap"><a href="index.html#info"><span>08</span><span>Info, contact, CV</span></a></li>
  </ol>
</nav>

<div class="topbar"><b>Anirudh Wodeyar</b><a class="mono" href="#index">index &uarr;</a></div>

<main class="wall page" id="main">
  <header class="page-head"><span class="mono" id="post-date"></span><h1 id="post-title">Loading…</h1></header>
  <article class="post-body" id="post"></article>
  <p class="back-link mono"><a href="blog.html">&larr; All posts</a></p>
</main>

<footer class="mono">&copy; <span id="year"></span> Anirudh Wodeyar · Built with plain HTML &amp; CSS, hosted on GitHub Pages.</footer>

<!-- Local Markdown renderer (vendored — no external dependency). -->
<script src="marked.min.js"></script>
<script>
  var postEl = document.getElementById('post');
  var titleEl = document.getElementById('post-title');
  var dateEl = document.getElementById('post-date');

  function fmtDate(iso) {
    var d = new Date(iso + 'T00:00:00');
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function fail(heading, bodyHtml) {
    titleEl.textContent = heading;
    postEl.innerHTML = bodyHtml;
  }

  var params = new URLSearchParams(location.search);
  var slug = params.get('p');

  if (location.protocol === 'file:') {
    fail('Local preview',
      '<div class="notice"><strong>Local preview note.</strong> You opened this page by double-clicking the file, ' +
      'so the browser will not load the post text (it blocks local file reads). ' +
      'To preview locally, run the site through a small web server, or push to GitHub and view it live. ' +
      'You can always read and edit the post directly: it lives in <code>posts/' + (slug ? escapeHtml(slug) : '…') + '.md</code>.</div>');
  } else if (!slug) {
    fail('No post specified', '<p><a href="blog.html">Back to the blog</a>.</p>');
  } else if (!/^[a-z0-9-]+$/i.test(slug)) {
    // Guard against odd input in the URL.
    fail('Unknown post', '<p><a href="blog.html">Back to the blog</a>.</p>');
  } else {
    Promise.all([
      fetch('posts/posts.json').then(function (r) { return r.json(); }).catch(function () { return []; }),
      fetch('posts/' + slug + '.md').then(function (r) {
        if (!r.ok) throw new Error('not found');
        return r.text();
      })
    ]).then(function (results) {
      var posts = results[0], md = results[1];
      var meta = {};
      for (var i = 0; i < posts.length; i++) {
        if (posts[i].slug === slug) { meta = posts[i]; break; }
      }
      titleEl.textContent = meta.title || 'Post';
      dateEl.textContent = meta.date ? fmtDate(meta.date) : '';
      if (meta.title) document.title = meta.title + ' · Anirudh Wodeyar';
      postEl.innerHTML = marked.parse(md);
    }).catch(function () {
      fail('Post not found', '<p>Sorry, this post could not be found. <a href="blog.html">Back to the blog</a>.</p>');
    });
  }
</script>
</body>
</html>
```

- [ ] **Step 4: Run the checks**

Run: `python3 tools/check_site.py blog post index`

Expected: `OK`

- [ ] **Step 5: Check behaviour in the browser**

Open `http://localhost:8123/blog.html` and run:

```js
[document.querySelectorAll('.post-card').length, document.querySelector('.rail a.active').textContent.trim()]
```

Expected: `[5, "05Writing"]`

For each slug in `posts/posts.json` (`fertility-explorer`, `cascade-pnas`, `thalamic-epileptic-spikes`, `state-space-phase-estimator`, `structure-function-connectivity`) open `http://localhost:8123/post.html?p=<slug>` and run:

```js
[document.getElementById('post-title').textContent !== 'Loading…', document.querySelectorAll('#post p').length > 0, document.getElementById('post-date').textContent.length > 0]
```

Expected: `[true, true, true]`

Open `http://localhost:8123/post.html?p=nope` and `http://localhost:8123/post.html?p=../x`. Expected headings: `Post not found` and `Unknown post`.

Take screenshots of `blog.html` and one post at 1440x900 and 375x812. Confirm: index on the left (above the text on the phone), no opening photograph, body text column no wider than about 34em, no horizontal scroll at 375.

- [ ] **Step 6: Commit**

```bash
git add blog.html post.html
git commit -m "Redesign: blog list and post pages"
```

---

### Task 7: Side projects page

**Files:**
- Rewrite: `projects.html`

**Interfaces:**
- Consumes: Task 4 classes; homepage ids from Task 5.

- [ ] **Step 1: Run the check to see it fail**

Run: `python3 tools/check_site.py projects`

Expected: failures including `projects.html: site.js is not loaded`.

- [ ] **Step 2: Replace `projects.html` with this**

The three descriptions are the existing text, unchanged.

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Side Projects · Anirudh Wodeyar</title>
<meta name="description" content="Side projects by Anirudh Wodeyar — data explorers, visual experiments, and things built out of curiosity rather than for publication." />
<meta name="color-scheme" content="dark" />
<meta name="theme-color" content="#151513" />
<link rel="stylesheet" href="style.css" />
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23151513'/><text x='50' y='68' font-size='52' font-family='Georgia,serif' font-style='italic' fill='%23ece8df' text-anchor='middle'>AW</text></svg>" />
<script src="site.js"></script>
</head>
<body class="on-wall sub">

<a class="skip mono" href="#main">Skip to the projects</a>

<nav class="rail" id="index" aria-label="Index">
  <p class="name"><a href="index.html">Anirudh Wodeyar</a></p>
  <p class="role mono">Assistant Professor of<br />Statistical Learning<br />Maastricht University</p>
  <ol class="mono">
    <li><a href="index.html#rhythms"><span>01</span><span>Rhythms in real time</span></a></li>
    <li><a href="index.html#networks"><span>02</span><span>Brain networks</span></a></li>
    <li><a href="index.html#sleep"><span>03</span><span>Sleep and epilepsy</span></a></li>
    <li><a href="index.html#stroke"><span>04</span><span>Stroke</span></a></li>
    <li class="gap"><a href="index.html#writing"><span>05</span><span>Writing</span></a></li>
    <li><a class="active" aria-current="true" href="index.html#projects"><span>06</span><span>Side projects</span></a></li>
    <li><a href="index.html#photographs"><span>07</span><span>Photographs</span></a></li>
    <li class="gap"><a href="index.html#info"><span>08</span><span>Info, contact, CV</span></a></li>
  </ol>
</nav>

<div class="topbar"><b>Anirudh Wodeyar</b><a class="mono" href="#index">index &uarr;</a></div>

<main class="wall page" id="main">
  <header class="page-head"><span class="mono">06</span><h1>Side projects</h1></header>
  <p class="lead">
    Things I have built out of curiosity rather than for publication — data explorers,
    visual experiments, and the occasional attempt to make an idea something you can
    actually poke at.
  </p>

  <article class="project">
    <h2><a href="https://www.anirudhwodeyar.com/seizure-stimulation/">Phase-locked stimulation of a simulated seizure</a></h2>
    <p class="project-meta">Interactive simulation · 2026</p>
    <p>
      Two published seizure models — the Epileptor (Jirsa et al. 2014) and the Wendling et al.
      (2002) neural mass — run live in the browser. Choose a phase of the seizure wave, an
      amplitude and a pulse shape, deliver one brief pulse, and see whether the seizure stops.
      The same pulse that ends a seizure at one phase does nothing at another, and you can
      time it from the true phase or from a phase tracked out of a noisy EEG.
    </p>
    <p class="muted">A simulation for research, not a clinical tool.</p>
  </article>

  <article class="project">
    <h2><a href="https://www.anirudhwodeyar.com/fertilityAcrossWorld/">Unexplained fertility explorer</a></h2>
    <p class="project-meta">Interactive data explorer · 2026</p>
    <p>
      Pick the factors you think should explain fertility — GDP per capita, female schooling,
      labour-force participation, contraceptive prevalence, child mortality, urbanisation,
      connectivity — and the app fits a simple model of fertility rate on your selection and
      maps what it fails to explain, country by country. It also includes a new, experimental
      predictor I am calling the <strong>Possibility Index</strong>: a rough measure of the
      opportunity a place seems to offer, built from amenity density, connectivity, population
      density, and net migration. There is a US-state view too, fit as its own separate model.
    </p>
    <p class="muted">More on why I built it in the <a href="post.html?p=fertility-explorer">blog post</a>.</p>
  </article>

  <article class="project">
    <h2><a href="https://vimeo.com/559961383">Time Silently/Saliently Decaying</a></h2>
    <p class="project-meta">Video experiment · 2021</p>
    <p>
      A short video about the felt duration of time. Both halves have identical content and
      identical length, but in the first half the most salient parts of each frame have been
      stripped out (using the SaliencyToolbox, then handled with considerable artistic
      licence). As you watch, pay attention to how long each half <em>feels</em>. Not a
      controlled demonstration — an invitation to notice something.
    </p>
    <div class="video-embed">
      <iframe
        src="https://player.vimeo.com/video/559961383"
        title="Time Silently/Saliently Decaying"
        loading="lazy"
        allow="autoplay; fullscreen; picture-in-picture"
        allowfullscreen
        referrerpolicy="strict-origin-when-cross-origin"></iframe>
    </div>
  </article>
</main>

<footer class="mono">&copy; <span id="year"></span> Anirudh Wodeyar · Built with plain HTML &amp; CSS, hosted on GitHub Pages.</footer>
</body>
</html>
```

- [ ] **Step 3: Run the check**

Run: `python3 tools/check_site.py projects`

Expected: `OK`

- [ ] **Step 4: Check in the browser**

Open `http://localhost:8123/projects.html` at 1440x900 and 375x812. Confirm three projects, the video frame at 16:9, "06 Side projects" marked in clay in the index, and no horizontal scroll at 375.

- [ ] **Step 5: Commit**

```bash
git add projects.html
git commit -m "Redesign: side projects page"
```

---

### Task 8: Clean-up and whole-site check

**Files:**
- Delete: `mockup/`

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: Remove the mock-up**

`mockup/` was never committed, so this is a plain delete. The placeholder photographs already live in `photos-src/` and `photos/`.

```bash
rm -r mockup
```

- [ ] **Step 2: Run every check**

Run: `python3 tools/check_site.py`

Expected: `OK`

- [ ] **Step 3: Keyboard and reduced-motion check**

Open `http://localhost:8123/index.html`. Press Tab once: "Skip to the work" appears top left. Keep tabbing through the index and the first room: every stop shows a clay outline, and the "+" controls open with Enter or Space.

In the Browser pane set reduced motion (or run the page with the OS setting on) and reload. Run:

```js
[getComputedStyle(document.querySelector('.hero img')).animationName,
 getComputedStyle(document.querySelector('.rise')).opacity]
```

Expected: `["none", "1"]`

- [ ] **Step 4: Three-width pass over all four pages**

For `index.html`, `blog.html`, `post.html?p=cascade-pnas` and `projects.html`, at 1440x900, 768x1024 and 375x812, run:

```js
document.documentElement.scrollWidth <= window.innerWidth
```

Expected: `true` every time. Take a screenshot of each and look for overlapping or clipped text.

- [ ] **Step 5: Confirm nothing off-limits changed**

Run: `git diff --stat 18c05a4 -- seizure-stimulation cv.pdf posts marked.min.js CNAME profile.jpg README.md`

Expected: no output.

- [ ] **Step 6: Commit and report**

```bash
git add -A
git commit -m "Redesign: remove mock-up, final checks"
```

Report to Ani: the branch `redesign` is complete with placeholder photographs; it is not on `main` and not live. What is needed next is in Task 9.

---

### Task 9: Original photographs and going live

This task waits for Ani. Do not start it without the original files, and do not do Step 6 without Ani saying so in that conversation.

**Files:**
- Replace: `photos/*.jpg`
- Modify: `index.html` (image `width`/`height`, captions), and `HERO` in `tools/make_photos.py` and `tools/check_site.py` if the opening photograph changes

- [ ] **Step 1: Collect the originals**

Ask Ani for the ten originals (at least 1600px on the long edge; the opening photograph at least 2400px wide and landscape), which one opens the site, and the correct caption title and month for each. Save them into `photos-src/` under the slugs `road branches leaves valley tree sculpture court wall doors clouds`, replacing the placeholders. If Ani swaps a photograph for a different one, keep the slug and change the `alt` text and caption in `index.html`.

- [ ] **Step 2: If the opening photograph changes**

Set `HERO = '<slug>'` in both `tools/make_photos.py` and `tools/check_site.py`, and in `index.html` change the two `photos/clouds-…` paths, the `alt` and the `.label` caption inside `<section class="hero">` to the new slug.

- [ ] **Step 3: Regenerate**

Run: `python3 tools/make_photos.py`

Copy the printed width and height of each `-800.jpg` (and the hero's `-1400.jpg`) into the matching `<img>` tag's `width` and `height` in `index.html`.

- [ ] **Step 4: Update captions**

Replace each `<figcaption>` and the hero `.label` text with Ani's titles and dates, in the form `Title, Month Year`.

- [ ] **Step 5: Run the release gate**

Run: `python3 tools/check_site.py --release`

Expected: `OK`. Then repeat Task 8 Step 4 for `index.html`, and commit:

```bash
git add photos index.html tools
git commit -m "Redesign: original photographs"
```

- [ ] **Step 6: Go live (only on Ani's word)**

```bash
git switch main
git merge --no-ff redesign -m "Redesign: the index and the wall"
git push origin main
```

After GitHub Pages finishes building (a minute or two), check:

```bash
for u in "" blog.html "post.html?p=cascade-pnas" projects.html posts/cascade-pnas.md photos/og.jpg seizure-stimulation/; do printf '%s ' "$u"; curl -s -o /dev/null -w '%{http_code}\n' "https://www.anirudhwodeyar.com/$u"; done
curl -s -o /dev/null -w '%{http_code}\n' https://www.anirudhwodeyar.com/docs/superpowers/specs/2026-11-28-gallery-redesign-design.md
```

Expected: `200` for the first seven, `404` for the spec. If `posts/cascade-pnas.md` is not `200`, the blog is broken: delete `_config.yml`, commit, push, and check again.
