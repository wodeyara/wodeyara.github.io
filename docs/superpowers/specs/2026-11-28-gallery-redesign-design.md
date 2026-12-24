# Website redesign: the index and the wall

Date: 2026-11-28
Status: draft for review
Reference mock-up: `mockup/index.html` (display type, charcoal wall)

## Goal

Replace the current template look (system sans, blue accent, grey cards) with a
site that reads as a gallery of the work: a full-screen photograph to open, a
plain monospace index, and each research theme hung as a "room" with one of
Ani's own photographs beside it.

The content stays the same. What changes is how it is arranged and styled.

## Decisions made here

These are the calls the mock-up left open. Each is my recommendation; change any
of them in review.

1. **Paper details come back as expandable rows.** The mock-up dropped authors
   and one-line summaries. Each paper row gets a small "+" that opens the
   authors and the summary underneath.
2. **Blog and Side Projects keep their own pages**, restyled. Existing URLs keep
   working, and the projects page keeps its longer descriptions and the video.
3. **Fonts are hosted on the site**, not loaded from Google. The site currently
   makes no third-party requests, and this keeps it that way.
4. **Dark only.** The charcoal wall is the design. There is no light version.
5. **Photo pairings and captions are the mock-up's** until Ani replaces them.
6. **Work happens on a branch.** Pushing `main` publishes the site, so nothing
   reaches `main` until Ani says so.

## Pages

| Page | What it becomes |
|---|---|
| `index.html` | The opening photograph, then eight rooms |
| `blog.html` | Post list in the new look |
| `post.html` | Single post, reading layout |
| `projects.html` | Three projects with descriptions and the video |

Not touched: `seizure-stimulation/`, `cv.pdf`, `posts/*.md`, `posts/posts.json`,
`marked.min.js`, `CNAME`.

## Look

### Colour

| Role | Value | Contrast on wall |
|---|---|---|
| Wall (background) | `#151513` | |
| Ink (text) | `#ece8df` | 15.0 : 1 |
| Muted (years, venues, captions) | `#9a958a` | 6.1 : 1 |
| Clay (accent, links on hover, active index item) | `#e08355` | 6.6 : 1 |
| Rule (hairlines) | `#34322c` | decorative |
| Mat (print border) | `#ece8df` | |
| Text on the opening photograph | `#f4f0e8` | over a dark gradient |

### Type

| Use | Face | Size |
|---|---|---|
| Name, opening line, room headings, post titles | Instrument Serif 400 | 39–87px opening line, 34–57px headings |
| Body text, paper titles | Instrument Sans 400 | 17px; room leads 20px |
| Index, years, venues, captions, labels | IBM Plex Mono 400 | 12px |

The name and the last words of the opening line are italic.

Fonts are woff2 files in `fonts/`, declared with `@font-face` and
`font-display: swap`. All three faces are under the SIL Open Font License.
Downloading them needs Ani's go-ahead at build time.

## Homepage

### Opening screen

A full-viewport photograph with a dark gradient at the left and bottom so text
stays legible. On it:

- top left, the index (see below);
- bottom left, one line: "Watching and understanding brain dynamics to
  *heal oscillopathies.*";
- below that, "↓ the work", which scrolls to the first room;
- bottom right, the photograph's caption.

The photograph settles from 106% to 100% scale over a few seconds on load. It is
never hidden while loading.

### The index

A fixed column on the left, 248px wide: name, three lines of role, then the
numbered list.

```
01 Rhythms in real time      05 Writing
02 Brain networks            06 Side projects
03 Sleep and epilepsy        07 Photographs
04 Stroke                    08 Info, contact, CV
```

It sits over the photograph first and over the wall after. The room in view is
marked in clay and nudged right.

### Rooms 01–04: research themes

Each room has a number and heading, one framed photograph, a lead sentence or
two, and the papers as a plain list. The photograph alternates sides from room
to room and stays in view while its list scrolls past.

| Room | Papers | Photograph |
|---|---|---|
| 01 Tracking rhythms in real time | 4 | Road |
| 02 Inferring brain networks | 5 | Branches under snow |
| 03 Sleep rhythms and epilepsy | 4 | Frosted leaves |
| 04 Stroke injury and recovery | 5 | Valley |

A paper row shows the year, the title (a link to the paper), and the venue with
its tag (conference, oral, student-led). A "+" at the end of the row opens the
authors, with Ani's name emphasised, and the one-sentence summary. Rows are
closed by default. This uses the browser's own `<details>` element, so it works
without scripts and with a keyboard.

The lead text for each room is the mock-up's, condensed from the current About
and Research sections. Papers, links, authors and summaries are copied from the
current `index.html` unchanged.

### Room 05: Writing

Photograph: Tree. The list has two parts:

- **Blog posts**, read from `posts/posts.json`, so adding a post still means
  editing only that file. If the file cannot be loaded, the room shows a link to
  `blog.html` instead.
- **Elsewhere**, fixed in the page: the 2023 piece in The Hindu and the 2019 PhD
  thesis.

A link at the end goes to `blog.html`.

### Room 06: Side projects

Photograph: Sculpture park. Three rows linking out to the seizure stimulation
page, the fertility explorer and the Vimeo video, and a link to `projects.html`
for the descriptions.

### Room 07: Photographs

Four prints hung at different sizes: Clay court (wide), Wall, Orange doors,
Clouds. A link to Instagram.

### Room 08: Info

Portrait (`profile.jpg`), a short biography, and a contact list: email, CV,
Google Scholar, ResearchGate, BlueSky, office. The biography is the mock-up's
condensed version of the current five About paragraphs.

### Old links

The current page has `#about`, `#research`, `#publications` and `#contact`.
These keep working: `#about` and `#contact` land on Info, `#research` and
`#publications` on room 01.

## Other pages

All three use the same wall, type and index. The index links point back to the
homepage rooms, with Writing or Side projects marked as the current place. There
is no opening photograph.

- **`blog.html`**: heading "Writing", then each post as a row: date, title,
  summary. The loading, empty and failed-to-load messages stay, restyled.
- **`post.html`**: title in the display serif, date in mono, body in Instrument
  Sans at 18px in a column about 34em wide. Styles cover what the posts use:
  headings, links, lists, block quotes, images, tables and code. "← All posts"
  at the end. The existing checks on the post address stay as they are.
- **`projects.html`**: each project as a heading, a mono line for type and year,
  the existing description, and the Vimeo video for the third.

## Photographs

| Use | File needed | Served as |
|---|---|---|
| Opening photograph | original, landscape, at least 2000px wide once its border is trimmed | 2000px and 1400px JPEG, under 500 KB |
| Room prints | original, at least 1600px on the long edge | 1600px and 800px JPEG, under 400 KB each |
| Portrait | existing `profile.jpg` (2048px) | 800px JPEG |

Files live in `photos/`. Each image has a written description for screen
readers, a stated width and height so the page does not jump while loading, and
loads only as it comes near the screen, except the opening photograph.

The mock-up uses 640px copies from Instagram, some with the mat cropped off by
script. They are placeholders. The build can proceed with them, but the site
does not go live until originals replace them. Ani picks the opening photograph
then; the clay court is a strong alternative to the clouds once a large file
exists.

Captions are one evocative word in mono, with no date (changed 2026-12-24, when
Ani sent the originals). The clouds open the site. Borders baked into the files
are trimmed by `tools/make_photos.py`.

## Small screens

Below 880px wide:

- the index sits on the opening photograph and scrolls away with it;
- a slim bar stays at the top with the name and "index ↑";
- rooms become one column, photograph first, and photographs no longer stay in
  view while scrolling;
- contact rows stack the label above the value.

No horizontal scrolling at 375px.

## Motion

Three movements: the opening photograph settling, prints fading up 18px as they
arrive, and index items sliding 6px on hover. With "reduce motion" set, all
three are off and everything is visible at once. The same holds if scripts do
not run: prints are only hidden for the fade once `site.js` has loaded.

## Accessibility

- Text contrast as in the colour table, all above 4.5 : 1.
- One `h1` per page; rooms are `h2`.
- A "skip to the work" link as the first focusable element.
- A visible clay focus outline on every link and control.
- Every photograph has alt text; decorative gradients have none.
- The page works with scripts off, except the blog list and posts, which already
  need them.

## Files

| File | Change |
|---|---|
| `style.css` | Rewritten; shared by all four pages |
| `site.js` | New; index colour switch, current-room marking, print reveal |
| `index.html` | Rewritten from the mock-up |
| `blog.html`, `post.html`, `projects.html` | New markup; their existing page scripts kept |
| `fonts/` | New; woff2 files |
| `photos/` | New; resized photographs |
| `.gitignore` | New; `.DS_Store`, `.claude/` |
| `_config.yml` | New; one line that keeps `docs/` out of the published site |
| `mockup/` | Deleted when the build is done |

The tab icon changes from the blue square to charcoal with "AW" in the display
serif. Page titles, descriptions and the social-preview tags stay, and the
homepage gains a preview image cut from the opening photograph.

The footer line stays: "© year Anirudh Wodeyar · Built with plain HTML & CSS,
hosted on GitHub Pages."

## Checks before it goes live

1. Each page at 1440px, 768px and 375px wide: no overlap, no clipped text, no
   horizontal scroll.
2. Every link on every page resolves, including the four old anchors.
3. The blog list shows all five posts and each one opens and renders.
4. All 18 paper rows open and close with mouse and keyboard, and their content
   matches the current site.
5. Tab through the homepage: focus is always visible and in reading order.
6. With "reduce motion" set, nothing animates and nothing is hidden.
7. No request leaves the site's own domain except the Vimeo embed on
   `projects.html`.
8. No Instagram-sized placeholder remains in `photos/`.

## Out of scope

- Restyling `seizure-stimulation/` or the fertility explorer.
- A light theme or a theme switch.
- A photo gallery beyond the four prints in room 07.
- Per-post photographs, tags, search or an RSS feed.
- Any build step or framework.
