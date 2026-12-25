## 1. Order

- [x] 1.1 `StandardView` sorts artifacts once, by layer then `order`, without changing the loaded data
- [x] 1.2 `listArtifacts` keeps that order

## 2. Tests

- [x] 2.1 Unit: the vendored order per layer; a file out of order is sorted; an artifact without a layer comes last
- [x] 2.2 Integration: the Artifacts list in English and German, the choices for a local definition, the outward claim's missing list
- [x] 2.3 e2e: the Artifacts list and the Standard page show Layer 1 in order

## 3. Shipping

- [x] 3.1 `0.23.7 → 0.23.8`
- [x] 3.2 Standard check, type check, lint, tests, build and e2e pass
