## 1. Service

- [x] 1.1 `STRENGTH_LEVELS`, `presetFor`, `levelFor` in `ordering.ts`
- [x] 1.2 `applyPreset(ctx, id)` and use it from the Path page action
- [x] 1.3 `setStrengths(ctx, { risk, attention })`: permission, invalid level, custom keeps, no-op writes nothing
- [x] 1.4 `orderingSettings(ctx)`: weights, preset, levels, structure check, influence (moved from the route)

## 2. Screen

- [x] 2.1 Starting points section with the one in use marked
- [x] 2.2 Fine-tune levels for risk and attention, custom preserved
- [x] 2.3 Advanced disclosure with the four numbers, `?` and structure warning
- [x] 2.4 Copy in `messages/{en,de,es}.json`; help entry for a weight

## 3. Tests and release

- [x] 3.1 Integration: setStrengths happy path, member refused, invalid level, custom kept, no-op; applyPreset; structure flag
- [x] 3.2 e2e: path-order settings tests updated to the new screen
- [x] 3.3 `pnpm check`, `pnpm test`, minor version bump
