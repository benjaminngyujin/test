# Innovation Pulse SPFx

Start with the [developer quick-start guide](DEVELOPER_GUIDE.md).

This web part reads news and optional readership records from real SharePoint
lists. No article fixtures, local reader records, or mock-data provider are
included. List names are intentionally blank; configure them in the web part's
properties after porting. See [list setup and column mapping](docs/live-lists.md).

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

- `InnovationPulseWebPart.ts` creates the SharePoint service and exposes list settings.
- `services/` contains the service contract, REST implementation, and column mapping.
- `models/` contains UI-facing article and interaction types.
- `components/` contains the page, reader, and active SCSS.
- `presentation/categoryBanners.ts` maps category labels to decorative images.
- `assets/` contains all bundled banners and the loading icon.
- `loc/` and the manifest contain SPFx localization and metadata.

The React component depends on the injected service, not on a data directory.
No runtime fallback supplies fake news when configuration or requests fail.
Optional tracking is off by default. List access uses the current user's SPFx
context; no credentials are stored in the source.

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

The hero renders the SIGNALS wordmark and ECG line as inline SVG/CSS rather than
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

The production entry point always uses SharePointListsService. Mock previewing
never changes list settings or column mappings. Continue copying **src/** alone
for production handoff; no mock files need to be replaced or removed. Copy the
sibling mocked-src folder only when local UI preview is also wanted. The optional
mock commands require that folder, while normal build/test/lint commands do not.

The default Articles view starts with up to six Asia-Pacific stories uploaded today (Singapore time), followed by up to six latest stories with a nonempty region other than Asia-Pacific, including Global / Multi-region. Both use the existing article-date ordering, then Order and ID for ties. Empty groups show an availability message; category and search filters show the category results instead. Signals is a separate public tab with the page 61 lightbulb layout and a static red-thread design; Insights retains its list-permission checks.

Signals artwork and animation are in `webparts/innovationPulse/components/SignalsSection.tsx`, `SignalsSection.module.scss`, and `webparts/innovationPulse/assets/signals/`. Copy these with the source handoff. The opening screen appears once per app mount (including a full browser reload), not on tab switches, category changes, or in-app refreshes. The red thread draws around the bulb and exits continuously over 5.2 seconds, without a hold. The screen closes when both its animation and initial news request finish; reduced-motion users skip the animation delay. Later data requests use the normal inline loading indicators. The previous animated Signals icon is archived in `components/archive/`.

The opening screen has no animated rays, glow, or red badge. It displays “Innovation Pulse Daily” and retains the subtle moving base. The Signals tab retains the same artwork without replaying the red thread; its Pause bulb animation control stops the base motion. Reduced-motion settings disable base motion too.
