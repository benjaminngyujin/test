# Innovation Pulse SPFx

The portable handoff is **`src/`**: web-part code, images, styles, SharePoint services,
tests, documentation, build logic, and templates for the SPFx project files.

See [source documentation](src/README.md), [porting instructions](src/docs/portability.md),
and the [internal LLM edit map](src/docs/live-lists.md).

In a new directory containing the copied `src/` folder:

```sh
node src/tooling/project.cjs restore
nvm use
npm ci
npm test
npm run lint
npm run build
```

Node 22.22.2 is required for installation and builds. Dependencies are installed
from the lockfile; they are not vendored inside `src`. SPFx still needs a
SharePoint host. Build output is `sharepoint/solution/innovation-pulse-spfx.sppkg`.

## Local UI preview

When the optional sibling `mocked-src/` folder is present, run `npm run mock` and
open http://localhost:4322. The preview uses the actual UI in `src` with fictional
in-memory data, without a SharePoint connection or changes to real list settings.
Edits rebuild automatically; refresh the browser after compilation.

See [mock development instructions](mocked-src/README.md) for scenarios, checks,
and the two entry points. Continue copying **src only** for production handoff;
there are no mock files to override or delete from the production source.
