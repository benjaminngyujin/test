# Innovation Pulse SPFx

Start with the [developer quick-start guide](DEVELOPER_GUIDE.md).

This web part reads news and optional readership records from real SharePoint
lists. No article fixtures, local reader records, or mock-data provider are
included. Configure list names or GUIDs and site URLs in
`webparts/innovationPulse/internalNetwork/config.ts` before building. Everything
that depends on the internal network is in `webparts/innovationPulse/internalNetwork/`;
see its README. See [list setup and column mapping](docs/live-lists.md).

## Article views and date filters

Category view is the default overview, with existing highlights and four articles
per category. Use **View all** to open a complete category, or **Date view** to
see every matching article once, grouped by upload day. Categories appear in
alphabetical order; articles are ordered newest first in either view.

Open **Date** in the toolbar to choose **From** and **To** dates, or select
**All Dates** to clear them. Open **Categories** to select multiple category pills; selecting
**All categories** clears the category selection. Counts reflect the current
search and date filters. Active filters appear as removable chips, with **Clear all** to reset
category, dates and search together. Category, search and inclusive From/To filters remain selected when switching
views. Date filtering and grouping use `articledate` (upload date), in Singapore
time, rather than `SourcePublishDate`. Applying date/search filters shows all
matches rather than capped category previews. Undated articles appear last and
are excluded when a date boundary is set. **Clear dates** removes both boundaries.

## Build and handoff

Copy `src/` into an empty project directory and run these commands from that
project directory, using Node 22.22.2 and npm 10.9.7:

```sh
node src/tooling/project.cjs restore
npm ci
npm test
npm run lint
npm run build
```

The package is `sharepoint/solution/innovation-pulse-spfx.sppkg`. Deployment and
hosting require SharePoint. See [portability details](docs/portability.md).

## Source layout

Paths below are under `src/webparts/innovationPulse/`:

- `InnovationPulseWebPart.ts` wires the services from `internalNetwork/` into the UI and exposes the tracking setting.
- `internalNetwork/` holds everything that depends on the internal network: list sources, column mapping, the SharePoint REST service and data-source wording. See its README.
- `services/` contains the environment-neutral contracts the UI consumes (`IInnovationPulseService`).
- `models/` contains UI-facing article and interaction types.
- `components/` contains the page, reader, and active SCSS.
- `presentation/categoryBanners.ts` maps category labels to decorative images.
- `assets/` contains all bundled banners and the loading icon.
- `loc/` and the manifest contain SPFx localization and metadata.

The React component depends on the injected service, not on a data directory.
No runtime fallback supplies fake news when configuration or requests fail.
Readership tracking is controlled by the web-part property; new web parts default
to enabled. List access uses the current user's SPFx context; no credentials are
stored in the source.

## Categories and banners

Filters and sections are derived from actual list articles. The nine established
categories have realistic AI-generated banners, also used as card and reader
placeholders when an article image is missing or fails to load. Each category
uses its own artwork; matching ignores case and surrounding whitespace. Unknown
labels use the general landing image. Placeholders crop toward the right-hand
subject and display a compact 10px category badge at the top left. All artwork
is bundled locally for the internal-network handoff; no external image service
is required. See [banner prompts](docs/banner-prompts.md).

## Signals brand mark

The opening screen renders the SIGNALS wordmark and ECG line as inline SVG/CSS rather than
loading the animated recording. A bright green trace travels across the waveform;
the static line remains when reduced motion is enabled.

## Article transition

Clicking a tile opens the portaled `ArticleDialog.tsx` reader. The white panel
expands from the card while a separate decorative copy of its image frame moves
into the reader's image position over 560 ms. The image keeps `object-fit: cover`
as its crop changes; category fallback artwork follows the same path. Reader
text stays at its final width and fades in near the end of the transition.

Closing reverses the panel and image movement over 460 ms. Closing during opening
reuses the moving image at its current position, rather than jumping to the final
reader position. Real reader artwork is hidden only during the transition and
restored when the decorative copy is removed. Source-card opacity and focus are
restored on close or unmount.

The source and reader frames are identified by `data-article-image` in
`InnovationPulse.tsx`. The temporary copy uses `data-article-transition-image`,
is inert and hidden from assistive technology, and contains no card text. Keep
these hooks together when changing markup. Partially clipped/offscreen artwork
uses the normal fade instead of flying from a hidden position. Reduced-motion
preferences skip animation; viewport/preference changes settle active timelines.

Radix Dialog continues to handle modal focus, background scroll locking, Escape
and outside clicks. The reader remains independently scrollable after the
transition. No animation-specific styles or mock data are required in production.

## Validation

Live-list service tests, portability tests, lint, TypeScript compilation,
production bundling, and packaging pass locally. Service tests use isolated HTTP
stubs and do not contact a tenant. The prior card-transition browser checks
covered keyboard focus, mobile layout, interruption, and reduced motion.
Live SharePoint connectivity, column types, and permissions must be verified
in the destination environment. No deployment or live-list writes were performed.

## Local UI testing without SharePoint

The optional sibling **mocked-src/** folder provides a standalone browser host
using the same components, styles and images from src, with a separate fictional
data service. From the repository root run `npm run mock`, then open
http://localhost:4322. Source edits rebuild automatically; refresh to see them.
Use the development toolbar to simulate empty data, failures and Insights access.
See `mocked-src/README.md` for the scenarios and checks.

The production entry point always uses the services from `internalNetwork/`. Mock previewing
never changes list settings or column mappings. Continue copying **src/** alone
for production handoff; no mock files need to be replaced or removed. Copy the
sibling mocked-src folder only when local UI preview is also wanted. The optional
mock commands require that folder, while normal build/test/lint commands do not.

The default Articles view shows the latest five unique Global (outside APAC) and five unique Regional (APAC) stories as unnumbered headline links, across all upload dates. The archive cards and filters are separate. The floating FAST launcher opens a compact one-at-a-time news deck, not a chatbot. Insights retains its list-permission checks. The former Pyramid tab is archived (see Archive below).

Signals artwork and animation are in `webparts/innovationPulse/components/SignalsSection.tsx`, `SignalsSection.module.scss`, and `webparts/innovationPulse/assets/signals/`. Copy these with the source handoff. The opening screen appears once per app mount (including a full browser reload), not on tab switches, category changes, or in-app refreshes. The page starts at the top on app mount; the host's scroll-restoration setting is restored after startup. The red thread draws around the bulb and exits continuously over 5.2 seconds, without a hold. The screen closes when both its animation and initial news request finish; reduced-motion users skip the animation delay. Later data requests use the normal inline loading indicators. The previous animated Signals icon is archived in `components/archive/`.

The opening screen has no animated rays, glow, or red badge. It displays “Innovation Pulse Daily” and retains the subtle moving base. There is no Signals navigation page. Reduced-motion settings disable base motion too.

## FAST and visual direction

FAST shows one headline and a short excerpt at a time, from the same loaded records and current Articles filters. Swipe up/down, use the arrow keys, or choose Previous/Next. “Read full story” opens the native article reader and existing deep link. FAST does not generate or fetch summaries, and does not connect to an assistant.

The visual treatment was researched on 26 November 2026 using the public
[DBS Personal Banking](https://www.dbs.com.sg/personal/default.page) and
[DBS BusinessClass Innovation & Technology](https://www.dbs.com.sg/sme/businessclass/articles/innovation-and-technology.page)
pages. Observed patterns: red calls to action and active navigation, charcoal
headings, white backgrounds, fine grey borders, small corner radii and editorial
image-led content. The implementation adapts these patterns to the existing
SharePoint layout with local assets and system fonts, not remote DBS assets or
an asserted official design-system implementation. Signals remains only as the
existing shared opening-animation component; its separate page was removed.


The compact launcher and full-height sidebar follow the user-supplied Copilot
references, using the DBS mark from the locally bundled logo. The sidebar has
three starter prompts, a bottom composer, and a Chat options menu for resetting
the conversation. Attachment and voice controls are visibly disabled in this
UI-only preview. Quick prompts and the hover question field populate the draft;
they do not trigger backend actions or produce generated answers.

## Archive

This release contains the running application and its local preview. Historical experiments and retired assets are maintained outside this release scope.
