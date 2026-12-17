# Local UI development with fictional data

Run from the project root, using the same Node 22 environment and `npm ci` as the
production build:

```sh
npm run mock
```

Open **http://localhost:4322** after the ready message. No SharePoint workbench,
tenant, certificate or list settings are needed. The server listens on loopback
only. Use `MOCK_PORT=4999 npm run mock` if the default port is occupied.
Source changes rebuild automatically; refresh the browser after the ready message.
Stop with Ctrl+C.

### If port 4322 is already in use

`listen EADDRINUSE: address already in use 127.0.0.1:4322` means another process
is already listening. It may be a preview started earlier by you or an agent.
Inspect it on macOS with `lsof -nP -iTCP:4322 -sTCP:LISTEN`. Reuse the existing
preview if it is yours, or stop it in its original terminal with Ctrl+C before
restarting. Alternatively, run `MOCK_PORT=4999 npm run mock` and open that port.
Do not stop an unidentified process or kill all Node processes.

Agents must stop their own verification server when finished unless deliberately
leaving it running for the user, in which case they must say so and give the URL.
See the root `AGENTS.md` and portable `src/AGENTS.md` for agent instructions.

## One UI, two entry points

```text
mocked-src/index.tsx → MockInnovationPulseService → fictional, in-memory records
                   ↘ shared src/.../components/InnovationPulse.tsx
src/.../InnovationPulseWebPart.ts → internalNetwork/ services → configured real lists
```

Edit layout, styles, transitions and category banners in **src**. Both flows use
those same files. Never copy UI components into mocked-src. Mock startup does not
modify the live web part, list mappings, property-pane settings or configuration.
There is no production mock switch and no automatic mock fallback on live errors.

Editing a shared component, style or imported image in src rebuilds the preview;
wait for the ready message, then refresh the browser. This does not automatically
reload the browser. Editing `internalNetwork/` or the live
web-part entry point affects the real integration only; the mock host does not
import them, and `mock:build` fails if its bundle does.

`fixtures.ts` supplies 54 fictional articles across nine categories and 72
readership events across three months. Source article links open a local sample
page, so the complete click and tracking flow is testable without external news
sites. All demo identities use example.invalid. New clicks live only in memory;
refreshing, changing scenario/delay or Reset demo recreates the data. Switching
tabs and using the product Refresh button keep the same mock service instance.

## Scenarios

The development toolbar supports populated data, empty articles, news errors,
hidden Insights, empty Insights, Insights errors, tracking errors and sparse
metadata/long titles. The delay selector exposes loading states. Empty Insights
deliberately suppresses tracking to keep that empty state reproducible. FAST uses those same fixture articles; no separate assistant simulator is loaded.

Exercise search, category filtering, reader opening/closing, source links,
Insights month selection and CSV export in the shared UI. These are actual UI
behaviours with a substituted data service, not screenshots or a second UI.

## Checks

```sh
npm run test:mock
npm run mock:check
npm run mock:build
```

`mock:check` generates the existing Sass typings then checks the mock and shared
TypeScript. `mock:build` writes a development bundle under `temp/mock-preview`.
`mock` watches the imported source using webpack. The small loaders reuse the
TypeScript, Sass, webpack and CSS tooling already installed by the locked SPFx
toolchain; no new dependency installation is required beyond `npm ci`.

The mock bundler transpiles for speed; use `mock:check` for type checking. Its CSS
module names differ from SPFx output, but it reads the same SCSS and assets.
SharePoint host chrome, permissions, list schemas, tenant themes and live writes
still need verification in the destination SharePoint environment.

## Internal-network handoff

Copy **src/** only, as before, and follow `src/DEVELOPER_GUIDE.md`. Normal
`npm test`, `npm run lint` and `npm run build` do not require mocked-src or include
it in the production bundle. Keep real list names/GUIDs in
`src/webparts/innovationPulse/internalNetwork/config.ts`; no mock action changes them. Copy mocked-src as well only if you want
the optional offline UI harness in the destination environment. Installation still
requires registry access or a populated package cache.
