# Vendor barrels

Entry points for the shared-runtime build (`vite.vendor.config.js`). Each re-exports a dependency
so the host and prebuilt plugin bundles resolve the _same_ module instance through the page's
import map.

They are `.js`, not `.ts`, on purpose: `@types/react` uses `export =`, which TypeScript refuses to
combine with `export *`. These files carry no types worth checking.

Built together so Rollup hoists React into one shared chunk — two React instances break hooks.
