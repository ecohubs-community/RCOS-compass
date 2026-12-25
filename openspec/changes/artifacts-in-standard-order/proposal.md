## Why

RCOS publishes an `order` for the artifacts of each layer: the order a community
uses them in. Layer 1 starts with the Membership State Registry, because the
Membership Agreement refers to its states. Compass has never read the field. The
Artifacts list sorts by title within a layer, so its order even changes with the
community's language, and every other list follows the vendored file, which is
alphabetical by key. A new community therefore meets the Exit Protocol before
anything about joining. The comment on `listArtifacts` already promises "the
standard's own [order], by layer then position"; the code never did that.

Builds on `revendor-layer-audit`, which brings the reviewed order.

## What Changes

- **`StandardView.artifacts`** is sorted by layer, then by the published
  `order`. Everything that lists artifacts reads it: the Artifacts list, the
  Standard page, the public index and sitemap, the publishing settings, the
  export and its printable copy, the choices for a local definition, layer
  checks, and what the outward claim and the self-audit say is missing.
- **`listArtifacts`** no longer sorts by title.

Version: `0.23.7 → 0.23.8` — a fix to the order things are listed in.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `standard-content`: the loader serves artifacts in the published order.

## Impact

- `src/lib/server/standard/index.ts`, `src/lib/server/services/artifacts.ts`.
- No count, status, link or file name changes. No schema change.
- **Not here: the Path.** It breaks ties by section key. Following the published
  order there would move 56 of the 93 items of a new community, none by more than
  five places, on every existing community's Path as well. `path-ordering` holds
  that a community changing nothing keeps its order, so that needs a decision
  first.
