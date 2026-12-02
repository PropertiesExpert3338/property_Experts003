# Third-Party Notices

PropertyBricks does not claim ownership of any component listed here. Each remains the property of its authors and is licensed under its own terms. This file is generated from `frontend/package-lock.json` and `backend/package-lock.json` (licence fields as declared by each package); it is an inventory, not a replacement for the licence files shipped inside each package in `node_modules/`.

Copyright © 2026 PropertyBricks applies only to original PropertyBricks work. See [`LICENSE`](LICENSE).

## Items needing attention

| Package | Where | Declared licence | Note |
|---|---|---|---|
| `caniuse-lite` 1.0.30001826 | Frontend (build-time data) | CC-BY-4.0 | Attribution licence: credit "Can I use" / caniuse-lite authors. |
| `png-js` 1.1.0 | Backend | not declared in lockfile | Confirm the licence upstream before redistribution. |

## Non-bundled external resources

| Resource | How it is used | Licence / terms |
|---|---|---|
| Instrument Sans, Newsreader (fonts) | Loaded from Google Fonts at runtime (not bundled) | SIL Open Font License 1.1 as published by Google Fonts; confirm on fonts.google.com |
| Unsplash photographs | Hotlinked: hero image (`frontend/src/styles.css`, `frontend/index.html`) and demo listings (`backend/scripts/seed.js`) | Unsplash License; confirm per photo |
| Pexels photographs | Hotlinked in demo listings (`backend/scripts/seed.js`) | Pexels License; confirm per photo |
| Google Identity Services script | Optional Google sign-in (`accounts.google.com/gsi/client`) | Google terms of service |

## Frontend packages (including transitive)

| Package | Version | Licence | Direct |
|---|---|---|---|
| @babel/code-frame | 7.29.7 | MIT |  |
| @babel/compat-data | 7.29.7 | MIT |  |
| @babel/core | 7.29.13 | MIT |  |
| convert-source-map | 2.0.0 | MIT |  |
| @babel/generator | 7.29.14 | MIT |  |
| @babel/helper-compilation-targets | 7.29.13 | MIT |  |
| @babel/helper-globals | 7.29.7 | MIT |  |
| @babel/helper-module-imports | 7.29.7 | MIT |  |
| @babel/helper-module-transforms | 7.29.14 | MIT |  |
| @babel/helper-plugin-utils | 7.29.7 | MIT |  |
| @babel/helper-string-parser | 7.29.14 | MIT |  |
| @babel/helper-validator-identifier | 7.29.7 | MIT |  |
| @babel/helper-validator-option | 7.29.7 | MIT |  |
| @babel/helpers | 7.29.14 | MIT |  |
| @babel/parser | 7.29.14 | MIT |  |
| @babel/plugin-transform-react-jsx-self | 7.29.7 | MIT |  |
| @babel/plugin-transform-react-jsx-source | 7.29.7 | MIT |  |
| @babel/runtime | 7.29.14 | MIT |  |
| @babel/template | 7.29.7 | MIT |  |
| @babel/traverse | 7.29.14 | MIT |  |
| @babel/types | 7.29.14 | MIT |  |
| @emotion/babel-plugin | 11.13.5 | MIT |  |
| @emotion/cache | 11.14.0 | MIT |  |
| @emotion/hash | 0.9.2 | MIT |  |
| @emotion/is-prop-valid | 1.4.0 | MIT |  |
| @emotion/memoize | 0.9.0 | MIT |  |
| @emotion/react | 11.14.0 | MIT | yes |
| @emotion/serialize | 1.3.3 | MIT |  |
| @emotion/sheet | 1.4.0 | MIT |  |
| @emotion/styled | 11.14.1 | MIT | yes |
| @emotion/unitless | 0.10.0 | MIT |  |
| @emotion/use-insertion-effect-with-fallbacks | 1.2.0 | MIT |  |
| @emotion/utils | 1.4.2 | MIT |  |
| @emotion/weak-memoize | 0.4.0 | MIT |  |
| @esbuild/aix-ppc64 | 0.25.12 | MIT |  |
| @esbuild/android-arm | 0.25.12 | MIT |  |
| @esbuild/android-arm64 | 0.25.12 | MIT |  |
| @esbuild/android-x64 | 0.25.12 | MIT |  |
| @esbuild/darwin-arm64 | 0.25.12 | MIT |  |
| @esbuild/darwin-x64 | 0.25.12 | MIT |  |
| @esbuild/freebsd-arm64 | 0.25.12 | MIT |  |
| @esbuild/freebsd-x64 | 0.25.12 | MIT |  |
| @esbuild/linux-arm | 0.25.12 | MIT |  |
| @esbuild/linux-arm64 | 0.25.12 | MIT |  |
| @esbuild/linux-ia32 | 0.25.12 | MIT |  |
| @esbuild/linux-loong64 | 0.25.12 | MIT |  |
| @esbuild/linux-mips64el | 0.25.12 | MIT |  |
| @esbuild/linux-ppc64 | 0.25.12 | MIT |  |
| @esbuild/linux-riscv64 | 0.25.12 | MIT |  |
| @esbuild/linux-s390x | 0.25.12 | MIT |  |
| @esbuild/linux-x64 | 0.25.12 | MIT |  |
| @esbuild/netbsd-arm64 | 0.25.12 | MIT |  |
| @esbuild/netbsd-x64 | 0.25.12 | MIT |  |
| @esbuild/openbsd-arm64 | 0.25.12 | MIT |  |
| @esbuild/openbsd-x64 | 0.25.12 | MIT |  |
| @esbuild/openharmony-arm64 | 0.25.12 | MIT |  |
| @esbuild/sunos-x64 | 0.25.12 | MIT |  |
| @esbuild/win32-arm64 | 0.25.12 | MIT |  |
| @esbuild/win32-ia32 | 0.25.12 | MIT |  |
| @esbuild/win32-x64 | 0.25.12 | MIT |  |
| @jridgewell/gen-mapping | 0.3.13 | MIT |  |
| @jridgewell/remapping | 2.3.5 | MIT |  |
| @jridgewell/resolve-uri | 3.1.3 | MIT |  |
| @jridgewell/sourcemap-codec | 1.6.0 | MIT |  |
| @jridgewell/trace-mapping | 0.3.31 | MIT |  |
| @mui/core-downloads-tracker | 6.5.0 | MIT |  |
| @mui/icons-material | 6.5.0 | MIT | yes |
| @mui/material | 6.5.0 | MIT | yes |
| @mui/private-theming | 6.4.9 | MIT |  |
| @mui/styled-engine | 6.5.0 | MIT |  |
| @mui/system | 6.5.0 | MIT |  |
| @mui/types | 7.2.24 | MIT |  |
| @mui/utils | 6.4.9 | MIT |  |
| @popperjs/core | 2.11.8 | MIT |  |
| @remix-run/router | 1.23.4 | MIT |  |
| @rolldown/pluginutils | 1.0.0-beta.27 | MIT |  |
| @rollup/rollup-android-arm-eabi | 4.68.7 | MIT |  |
| @rollup/rollup-android-arm64 | 4.68.7 | MIT |  |
| @rollup/rollup-android-x64 | 4.68.7 | MIT |  |
| @rollup/rollup-darwin-arm64 | 4.68.7 | MIT |  |
| @rollup/rollup-darwin-x64 | 4.68.7 | MIT |  |
| @rollup/rollup-freebsd-arm64 | 4.68.7 | MIT |  |
| @rollup/rollup-freebsd-x64 | 4.68.7 | MIT |  |
| @rollup/rollup-linux-arm-gnueabihf | 4.68.7 | MIT |  |
| @rollup/rollup-linux-arm-musleabihf | 4.68.7 | MIT |  |
| @rollup/rollup-linux-arm64-gnu | 4.68.7 | MIT |  |
| @rollup/rollup-linux-arm64-musl | 4.68.7 | MIT |  |
| @rollup/rollup-linux-loong64-gnu | 4.68.7 | MIT |  |
| @rollup/rollup-linux-loong64-musl | 4.68.7 | MIT |  |
| @rollup/rollup-linux-ppc64-gnu | 4.68.7 | MIT |  |
| @rollup/rollup-linux-ppc64-musl | 4.68.7 | MIT |  |
| @rollup/rollup-linux-riscv64-gnu | 4.68.7 | MIT |  |
| @rollup/rollup-linux-riscv64-musl | 4.68.7 | MIT |  |
| @rollup/rollup-linux-s390x-gnu | 4.68.7 | MIT |  |
| @rollup/rollup-linux-x64-gnu | 4.68.7 | MIT |  |
| @rollup/rollup-linux-x64-musl | 4.68.7 | MIT |  |
| @rollup/rollup-openbsd-x64 | 4.68.7 | MIT |  |
| @rollup/rollup-openharmony-arm64 | 4.68.7 | MIT |  |
| @rollup/rollup-win32-arm64-msvc | 4.68.7 | MIT |  |
| @rollup/rollup-win32-ia32-msvc | 4.68.7 | MIT |  |
| @rollup/rollup-win32-x64-gnu | 4.68.7 | MIT |  |
| @rollup/rollup-win32-x64-msvc | 4.68.7 | MIT |  |
| @types/babel__core | 7.20.5 | MIT |  |
| @types/babel__generator | 7.27.0 | MIT |  |
| @types/babel__template | 7.4.4 | MIT |  |
| @types/babel__traverse | 7.28.0 | MIT |  |
| @types/d3-array | 3.2.2 | MIT |  |
| @types/d3-color | 3.1.3 | MIT |  |
| @types/d3-ease | 3.0.2 | MIT |  |
| @types/d3-interpolate | 3.0.4 | MIT |  |
| @types/d3-path | 3.1.1 | MIT |  |
| @types/d3-scale | 4.0.9 | MIT |  |
| @types/d3-shape | 3.2.0 | MIT |  |
| @types/d3-time | 3.0.4 | MIT |  |
| @types/d3-timer | 3.0.2 | MIT |  |
| @types/estree | 1.0.10 | MIT |  |
| @types/parse-json | 4.0.2 | MIT |  |
| @types/prop-types | 15.7.15 | MIT |  |
| @types/react | 19.3.0 | MIT |  |
| @types/react-transition-group | 4.4.12 | MIT |  |
| @vitejs/plugin-react | 4.7.0 | MIT | yes |
| agent-base | 6.0.2 | MIT |  |
| asynckit | 0.4.0 | MIT |  |
| axios | 1.21.1 | MIT | yes |
| babel-plugin-macros | 3.1.0 | MIT |  |
| baseline-browser-mapping | 2.11.39 | Apache-2.0 |  |
| browserslist | 4.29.6 | MIT |  |
| call-bind-apply-helpers | 1.0.2 | MIT |  |
| callsites | 3.1.0 | MIT |  |
| caniuse-lite | 1.0.30001826 | CC-BY-4.0 |  |
| clsx | 2.1.1 | MIT |  |
| combined-stream | 1.0.8 | MIT |  |
| convert-source-map | 1.9.0 | MIT |  |
| cosmiconfig | 7.1.0 | MIT |  |
| yaml | 1.10.3 | ISC |  |
| csstype | 3.2.4 | MIT |  |
| d3-array | 3.2.5 | ISC |  |
| d3-color | 3.1.1 | ISC |  |
| d3-ease | 3.0.2 | BSD-3-Clause |  |
| d3-format | 3.1.3 | ISC |  |
| d3-interpolate | 3.0.2 | ISC |  |
| d3-path | 3.1.1 | ISC |  |
| d3-scale | 4.0.3 | ISC |  |
| d3-shape | 3.2.1 | ISC |  |
| d3-time | 3.1.1 | ISC |  |
| d3-time-format | 4.1.1 | ISC |  |
| d3-timer | 3.0.2 | ISC |  |
| debug | 4.4.3 | MIT |  |
| decimal.js-light | 2.5.1 | MIT |  |
| delayed-stream | 1.0.0 | MIT |  |
| dom-helpers | 5.2.1 | MIT |  |
| dunder-proto | 1.0.1 | MIT |  |
| electron-to-chromium | 1.5.492 | ISC |  |
| error-ex | 1.3.4 | MIT |  |
| es-define-property | 1.0.1 | MIT |  |
| es-errors | 1.3.0 | MIT |  |
| es-object-atoms | 1.1.2 | MIT |  |
| es-set-tostringtag | 2.1.0 | MIT |  |
| esbuild | 0.25.12 | MIT |  |
| escalade | 3.2.0 | MIT |  |
| escape-string-regexp | 4.0.0 | MIT |  |
| eventemitter3 | 4.0.7 | MIT |  |
| fast-equals | 5.4.5 | MIT |  |
| fdir | 6.5.0 | MIT |  |
| find-root | 1.1.0 | MIT |  |
| follow-redirects | 1.16.3 | MIT |  |
| form-data | 4.0.6 | MIT |  |
| fsevents | 2.3.3 | MIT |  |
| function-bind | 1.1.2 | MIT |  |
| gensync | 1.0.0-beta.2 | MIT |  |
| get-intrinsic | 1.3.0 | MIT |  |
| get-proto | 1.0.1 | MIT |  |
| gopd | 1.2.0 | MIT |  |
| has-symbols | 1.1.0 | MIT |  |
| has-tostringtag | 1.0.2 | MIT |  |
| hasown | 2.0.4 | MIT |  |
| hoist-non-react-statics | 3.3.2 | BSD-3-Clause |  |
| react-is | 16.13.1 | MIT |  |
| https-proxy-agent | 5.0.1 | MIT |  |
| import-fresh | 3.3.1 | MIT |  |
| internmap | 2.0.3 | ISC |  |
| is-arrayish | 0.2.1 | MIT |  |
| is-core-module | 2.18.0 | MIT |  |
| js-tokens | 4.0.0 | MIT |  |
| jsesc | 3.1.0 | MIT |  |
| json-parse-even-better-errors | 2.3.1 | MIT |  |
| json5 | 2.2.3 | MIT |  |
| lines-and-columns | 1.2.4 | MIT |  |
| lodash | 4.18.1 | MIT |  |
| loose-envify | 1.4.0 | MIT |  |
| lru-cache | 5.1.1 | ISC |  |
| math-intrinsics | 1.1.0 | MIT |  |
| mime-db | 1.52.0 | MIT |  |
| mime-types | 2.1.35 | MIT |  |
| ms | 2.1.3 | MIT |  |
| nanoid | 3.3.20 | MIT |  |
| node-releases | 2.0.65 | MIT |  |
| object-assign | 4.1.1 | MIT |  |
| parent-module | 1.0.1 | MIT |  |
| parse-json | 5.2.0 | MIT |  |
| path-parse | 1.0.7 | MIT |  |
| path-type | 4.0.0 | MIT |  |
| picocolors | 1.1.1 | ISC |  |
| picomatch | 4.0.7 | MIT |  |
| postcss | 8.5.33 | MIT |  |
| prop-types | 15.8.1 | MIT |  |
| react-is | 16.13.1 | MIT |  |
| proxy-from-env | 2.1.0 | MIT |  |
| react | 18.3.1 | MIT | yes |
| react-dom | 18.3.1 | MIT | yes |
| react-is | 19.3.1 | MIT |  |
| react-refresh | 0.17.0 | MIT |  |
| react-router | 6.30.6 | MIT |  |
| react-router-dom | 6.30.6 | MIT | yes |
| react-smooth | 4.0.4 | MIT |  |
| react-transition-group | 4.4.5 | BSD-3-Clause |  |
| recharts | 2.15.4 | MIT | yes |
| recharts-scale | 0.4.5 | MIT |  |
| react-is | 18.3.1 | MIT |  |
| resolve | 1.22.14 | MIT |  |
| resolve-from | 4.0.0 | MIT |  |
| rollup | 4.68.7 | MIT |  |
| scheduler | 0.23.2 | MIT |  |
| semver | 6.3.2 | ISC |  |
| source-map | 0.5.7 | BSD-3-Clause |  |
| source-map-js | 1.2.4 | BSD-3-Clause |  |
| stylis | 4.2.0 | MIT |  |
| supports-preserve-symlinks-flag | 1.0.0 | MIT |  |
| tiny-invariant | 1.3.3 | MIT |  |
| tinyglobby | 0.2.17 | MIT |  |
| update-browserslist-db | 1.4.0 | MIT |  |
| victory-vendor | 36.9.2 | MIT AND ISC |  |
| vite | 6.4.6 | MIT | yes |
| yallist | 3.1.1 | ISC |  |
| yaml | 2.9.1 | ISC |  |

## Backend packages (including transitive)

| Package | Version | Licence | Direct |
|---|---|---|---|
| @aws-sdk/checksums | 3.1002.7 | Apache-2.0 |  |
| @aws-sdk/client-s3 | 3.1179.0 | Apache-2.0 | yes |
| @aws-sdk/core | 3.981.2 | Apache-2.0 |  |
| @aws-sdk/credential-provider-env | 3.972.86 | Apache-2.0 |  |
| @aws-sdk/credential-provider-http | 3.972.88 | Apache-2.0 |  |
| @aws-sdk/credential-provider-ini | 3.973.32 | Apache-2.0 |  |
| @aws-sdk/credential-provider-login | 3.972.94 | Apache-2.0 |  |
| @aws-sdk/credential-provider-node | 3.972.99 | Apache-2.0 |  |
| @aws-sdk/credential-provider-process | 3.972.86 | Apache-2.0 |  |
| @aws-sdk/credential-provider-sso | 3.973.30 | Apache-2.0 |  |
| @aws-sdk/credential-provider-web-identity | 3.972.92 | Apache-2.0 |  |
| @aws-sdk/lib-storage | 3.1179.0 | Apache-2.0 | yes |
| @aws-sdk/middleware-sdk-s3 | 3.972.92 | Apache-2.0 |  |
| @aws-sdk/nested-clients | 3.998.5 | Apache-2.0 |  |
| @aws-sdk/signature-v4-multi-region | 3.996.52 | Apache-2.0 |  |
| @aws-sdk/token-providers | 3.1177.0 | Apache-2.0 |  |
| @aws-sdk/types | 3.975.1 | Apache-2.0 |  |
| @aws-sdk/xml-builder | 3.972.43 | Apache-2.0 |  |
| @aws/lambda-invoke-store | 0.3.0 | Apache-2.0 |  |
| @smithy/core | 3.41.1 | Apache-2.0 |  |
| @smithy/credential-provider-imds | 4.5.2 | Apache-2.0 |  |
| @smithy/fetch-http-handler | 5.8.1 | Apache-2.0 |  |
| @smithy/node-http-handler | 4.14.2 | Apache-2.0 |  |
| @smithy/signature-v4 | 5.7.5 | Apache-2.0 |  |
| @smithy/types | 4.20.0 | Apache-2.0 |  |
| @swc/helpers | 0.3.17 | MIT |  |
| accepts | 1.3.8 | MIT |  |
| agent-base | 7.1.4 | MIT |  |
| anymatch | 3.1.3 | ISC |  |
| array-buffer-byte-length | 1.0.2 | MIT |  |
| array-flatten | 1.1.1 | MIT |  |
| available-typed-arrays | 1.0.7 | MIT |  |
| balanced-match | 4.0.4 | MIT |  |
| base64-js | 1.5.1 | MIT |  |
| bcryptjs | 2.4.3 | MIT | yes |
| bignumber.js | 9.3.1 | MIT |  |
| binary-extensions | 2.3.0 | MIT |  |
| body-parser | 1.20.9 | MIT |  |
| bowser | 2.15.1 | MIT |  |
| brace-expansion | 5.1.0 | MIT |  |
| braces | 3.0.3 | MIT |  |
| brotli | 1.3.3 | MIT |  |
| browserify-zlib | 0.2.0 | MIT |  |
| buffer | 5.6.0 | MIT |  |
| buffer-equal-constant-time | 1.0.1 | BSD-3-Clause |  |
| bytes | 3.1.2 | MIT |  |
| call-bind | 1.0.9 | MIT |  |
| call-bind-apply-helpers | 1.0.2 | MIT |  |
| call-bound | 1.0.4 | MIT |  |
| chokidar | 3.6.0 | MIT |  |
| clone | 2.1.2 | MIT |  |
| compressible | 2.0.18 | MIT |  |
| compression | 1.8.2 | MIT | yes |
| negotiator | 0.6.4 | MIT |  |
| content-disposition | 0.5.4 | MIT |  |
| content-type | 1.0.5 | MIT |  |
| cookie | 0.7.2 | MIT |  |
| cookie-signature | 1.0.7 | MIT |  |
| cors | 2.8.6 | MIT | yes |
| crypto-js | 4.2.0 | MIT |  |
| debug | 2.6.9 | MIT |  |
| deep-equal | 2.2.3 | MIT |  |
| define-data-property | 1.1.4 | MIT |  |
| define-properties | 1.2.1 | MIT |  |
| depd | 2.0.0 | MIT |  |
| destroy | 1.2.0 | MIT |  |
| dfa | 1.2.0 | MIT |  |
| dotenv | 16.6.1 | BSD-2-Clause | yes |
| dunder-proto | 1.0.1 | MIT |  |
| ecdsa-sig-formatter | 1.0.11 | Apache-2.0 |  |
| ee-first | 1.1.1 | MIT |  |
| encodeurl | 2.0.3 | MIT |  |
| es-define-property | 1.0.1 | MIT |  |
| es-errors | 1.3.0 | MIT |  |
| es-get-iterator | 1.1.3 | MIT |  |
| es-object-atoms | 1.1.2 | MIT |  |
| escape-html | 1.0.3 | MIT |  |
| etag | 1.8.1 | MIT |  |
| events | 3.3.0 | MIT |  |
| express | 4.22.3 | MIT | yes |
| express-rate-limit | 7.5.1 | MIT | yes |
| extend | 3.0.2 | MIT |  |
| fill-range | 7.1.1 | MIT |  |
| finalhandler | 1.3.2 | MIT |  |
| fontkit | 1.9.0 | MIT |  |
| for-each | 0.3.5 | MIT |  |
| forwarded | 0.2.0 | MIT |  |
| fresh | 0.5.2 | MIT |  |
| fsevents | 2.3.3 | MIT |  |
| function-bind | 1.1.2 | MIT |  |
| functions-have-names | 1.2.3 | MIT |  |
| gaxios | 6.7.1 | Apache-2.0 |  |
| gcp-metadata | 6.1.1 | Apache-2.0 |  |
| get-intrinsic | 1.3.0 | MIT |  |
| get-proto | 1.0.1 | MIT |  |
| glob-parent | 5.1.2 | ISC |  |
| google-auth-library | 9.15.1 | Apache-2.0 | yes |
| google-logging-utils | 0.0.2 | Apache-2.0 |  |
| gopd | 1.2.0 | MIT |  |
| gtoken | 7.1.0 | MIT |  |
| has-bigints | 1.1.0 | MIT |  |
| has-flag | 3.0.0 | MIT |  |
| has-property-descriptors | 1.0.2 | MIT |  |
| has-symbols | 1.1.0 | MIT |  |
| has-tostringtag | 1.0.2 | MIT |  |
| hasown | 2.0.4 | MIT |  |
| helmet | 8.3.0 | MIT | yes |
| http-errors | 2.0.1 | MIT |  |
| https-proxy-agent | 7.0.6 | MIT |  |
| debug | 4.4.3 | MIT |  |
| ms | 2.1.3 | MIT |  |
| iconv-lite | 0.4.24 | MIT |  |
| ieee754 | 1.2.1 | BSD-3-Clause |  |
| ignore-by-default | 1.0.1 | ISC |  |
| inherits | 2.0.4 | ISC |  |
| internal-slot | 1.1.0 | MIT |  |
| ipaddr.js | 1.9.1 | MIT |  |
| is-arguments | 1.2.0 | MIT |  |
| is-array-buffer | 3.0.5 | MIT |  |
| is-bigint | 1.1.0 | MIT |  |
| is-binary-path | 2.1.0 | MIT |  |
| is-boolean-object | 1.2.2 | MIT |  |
| is-callable | 1.2.7 | MIT |  |
| is-date-object | 1.1.0 | MIT |  |
| is-extglob | 2.1.1 | MIT |  |
| is-glob | 4.0.3 | MIT |  |
| is-map | 2.0.3 | MIT |  |
| is-number | 7.0.0 | MIT |  |
| is-number-object | 1.1.1 | MIT |  |
| is-regex | 1.2.1 | MIT |  |
| is-set | 2.0.3 | MIT |  |
| is-shared-array-buffer | 1.0.4 | MIT |  |
| is-stream | 2.0.1 | MIT |  |
| is-string | 1.1.1 | MIT |  |
| is-symbol | 1.1.1 | MIT |  |
| is-weakmap | 2.0.2 | MIT |  |
| is-weakset | 2.0.4 | MIT |  |
| isarray | 2.0.5 | MIT |  |
| jpeg-exif | 1.1.4 | MIT |  |
| json-bigint | 1.0.0 | MIT |  |
| jsonwebtoken | 9.0.3 | MIT | yes |
| ms | 2.1.3 | MIT |  |
| jwa | 2.0.1 | MIT |  |
| jws | 4.0.1 | MIT |  |
| linebreak | 1.1.0 | MIT |  |
| base64-js | 0.0.8 | MIT |  |
| lodash.includes | 4.3.0 | MIT |  |
| lodash.isboolean | 3.0.3 | MIT |  |
| lodash.isinteger | 4.0.4 | MIT |  |
| lodash.isnumber | 3.0.3 | MIT |  |
| lodash.isplainobject | 4.0.6 | MIT |  |
| lodash.isstring | 4.0.1 | MIT |  |
| lodash.once | 4.1.1 | MIT |  |
| math-intrinsics | 1.1.0 | MIT |  |
| media-typer | 0.3.0 | MIT |  |
| merge-descriptors | 1.0.3 | MIT |  |
| methods | 1.1.2 | MIT |  |
| mime | 1.6.0 | MIT |  |
| mime-db | 1.52.0 | MIT |  |
| mime-types | 2.1.35 | MIT | yes |
| minimatch | 10.2.6 | BlueOak-1.0.0 |  |
| ms | 2.0.0 | MIT |  |
| negotiator | 0.6.3 | MIT |  |
| node-fetch | 2.7.0 | MIT |  |
| nodemailer | 6.10.1 | MIT-0 | yes |
| nodemon | 3.1.14 | MIT | yes |
| debug | 4.4.3 | MIT |  |
| ms | 2.1.3 | MIT |  |
| normalize-path | 3.0.0 | MIT |  |
| object-assign | 4.1.1 | MIT |  |
| object-inspect | 1.14.0 | MIT |  |
| object-is | 1.1.6 | MIT |  |
| object-keys | 1.1.1 | MIT |  |
| object.assign | 4.1.7 | MIT |  |
| on-finished | 2.4.2 | MIT |  |
| on-headers | 1.1.0 | MIT |  |
| pako | 1.0.11 | (MIT AND Zlib) |  |
| parseurl | 1.3.3 | MIT |  |
| path-to-regexp | 0.1.13 | MIT |  |
| pdfkit | 0.15.2 | MIT | yes |
| pg | 8.23.1 | MIT | yes |
| pg-cloudflare | 1.4.1 | MIT |  |
| pg-connection-string | 2.14.1 | MIT |  |
| pg-int8 | 1.0.1 | ISC |  |
| pg-pool | 3.14.0 | MIT |  |
| pg-protocol | 1.16.1 | MIT |  |
| pg-types | 2.2.0 | MIT |  |
| pgpass | 1.0.5 | MIT |  |
| picomatch | 2.3.2 | MIT |  |
| png-js | 1.1.0 | NOT DECLARED |  |
| possible-typed-array-names | 1.1.0 | MIT |  |
| postgres-array | 2.0.0 | MIT |  |
| postgres-bytea | 1.0.1 | MIT |  |
| postgres-date | 1.0.7 | MIT |  |
| postgres-interval | 1.2.0 | MIT |  |
| proxy-addr | 2.0.8 | MIT |  |
| pstree.remy | 1.1.8 | MIT |  |
| qs | 6.16.2 | BSD-3-Clause |  |
| range-parser | 1.2.1 | MIT |  |
| raw-body | 2.5.3 | MIT |  |
| readable-stream | 3.6.2 | MIT |  |
| readdirp | 3.6.0 | MIT |  |
| regexp.prototype.flags | 1.5.4 | MIT |  |
| restructure | 2.0.1 | MIT |  |
| safe-buffer | 5.2.1 | MIT |  |
| safe-regex-test | 1.1.0 | MIT |  |
| safer-buffer | 2.1.2 | MIT |  |
| semver | 7.8.6 | ISC |  |
| send | 0.19.2 | MIT |  |
| ms | 2.1.3 | MIT |  |
| serve-static | 1.16.3 | MIT |  |
| set-function-length | 1.2.2 | MIT |  |
| set-function-name | 2.0.2 | MIT |  |
| setprototypeof | 1.2.0 | ISC |  |
| side-channel | 1.1.1 | MIT |  |
| side-channel-list | 1.0.1 | MIT |  |
| side-channel-map | 1.0.1 | MIT |  |
| side-channel-weakmap | 1.0.2 | MIT |  |
| simple-update-notifier | 2.0.0 | MIT |  |
| split2 | 4.2.0 | ISC |  |
| statuses | 2.0.2 | MIT |  |
| stop-iteration-iterator | 1.1.0 | MIT |  |
| stream-browserify | 3.0.0 | MIT |  |
| string_decoder | 1.4.0 | MIT |  |
| supports-color | 5.5.0 | MIT |  |
| tiny-inflate | 1.0.3 | MIT |  |
| to-regex-range | 5.0.1 | MIT |  |
| toidentifier | 1.0.1 | MIT |  |
| touch | 3.1.1 | ISC |  |
| tr46 | 0.0.3 | MIT |  |
| tslib | 2.9.1 | 0BSD |  |
| type-is | 1.6.18 | MIT |  |
| undefsafe | 2.0.5 | MIT |  |
| unicode-properties | 1.4.1 | MIT |  |
| unicode-trie | 2.0.0 | MIT |  |
| pako | 0.2.9 | MIT |  |
| unpipe | 1.0.0 | MIT |  |
| util-deprecate | 1.0.2 | MIT |  |
| utils-merge | 1.0.1 | MIT |  |
| uuid | 9.0.1 | MIT |  |
| vary | 1.1.2 | MIT |  |
| webidl-conversions | 3.0.1 | BSD-2-Clause |  |
| whatwg-url | 5.0.0 | MIT |  |
| which-boxed-primitive | 1.1.1 | MIT |  |
| which-collection | 1.0.2 | MIT |  |
| which-typed-array | 1.1.24 | MIT |  |
| xtend | 4.0.2 | MIT |  |
