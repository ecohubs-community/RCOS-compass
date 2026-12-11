## Why

The steward who built the pilot could not read the Path ordering settings
screen (2026-12-03). It shows four numbers — `250`, `10`, `10`, `8` — each next
to "ships 250". Nothing on the screen says what a number *is*, so "250 / 250"
reads as a score out of 250, and nothing says that two of the four
(dependency and severity) should almost never be changed: moving them below
`dependency > positions × severity` (`defaultsPreserveStructure`) lets a
question arrive before the ones it depends on, and the screen does not warn.

The Path page already answers the real question a community has — "What should
we tackle first?" — with three named starting points (`DEFAULT_WEIGHTS_PRESETS`).
The settings screen ignores them and leads with the raw numbers.

## What Changes

- The settings screen leads with **"What should we tackle first?"**: the same
  three starting points as the Path page, each with one sentence on what it
  does, and the one in use marked. When the weights match none of them it says
  the community uses its own mix.
- **Fine-tune** offers the two inputs a community can safely change — risk
  profile and what is already going on — as named levels: Off, Low, Normal,
  High. Weights that match no level show as "Custom (n)" and are kept on save.
- The four raw numbers move into a closed **Advanced** disclosure, with a `?`
  explaining that a number is the most points that reason can add, and a
  warning whenever the active weights break `defaultsPreserveStructure`,
  computed from the loaded standard.
- Choosing a starting point and setting levels are service functions
  (`applyPreset`, `setStrengths`), so the Path page's preset action stops
  holding the lookup itself.
- The screen's copy moves into the message registry (en, de, es).

No change to how the order is computed, to the stored shape of the weights,
or to who may change them.

## Capabilities

### Modified Capabilities
- `path-ordering`: the settings screen offers starting points and named levels
  before raw numbers, and warns when numbers break the structural order.

## Impact

- `src/lib/server/services/ordering.ts` — `STRENGTH_LEVELS`, `presetFor`,
  `levelFor`, `applyPreset`, `setStrengths`, `orderingSettings`.
- `src/routes/(app)/c/[slug]/settings/path/*`, `src/routes/(app)/c/[slug]/path/+page.server.ts`.
- `messages/{en,de,es}.json`, `src/lib/help/registry.ts`.
- Tests: `tests/integration/weights-overrides.test.ts`, `tests/e2e/path-order.spec.ts`.
- Version: minor (a steward can now tune the order by named level).
