# Changelog

## v2.4.0

[compare changes](https://github.com/ils15/open3dcalc/compare/v2.3.1...v2.4.0)

### 🚀 Enhancements

- **toolbox:** Novas bibliotecas puras da `Phase 6b` (benchmark filamentcalcs.com):
  - `volumetricFlow.ts`: fluxo volumétrico vs. velocidade (modelo Slic3r/PrusaSlicer para `w ≥ h`) e comparador A/B
  - `failureRate.ts`: rastreador de taxa de falha observada e comparação entre modelo linear (`1 + p`) e geométrico (`1 / (1 - p)`)
  - `brandTare.ts`: tipo de carretel, faixa `min/max`, origem/data, Bambu reutilizável + core (`253 g`) e eSun (`225 g`)
  - `filamentRemaining.ts`: `coversPrintWithMargin()` (margem `max(10 g, 8%)` + reserva + pior caso da tara), `checkMulticolorSpools()` (agrupado por rolo físico) e `calculateSpoolsForBatch()`
  - `amsPurge.ts`: conversão `mm³ → g` (`purgeGramsFromVolumeMm3`) e totais diretos do slicer (`computeAmsPurgeFromSlicerTotals`)
- **marketplace:** Adicionada data de conferência das taxas (`MARKETPLACE_FEES_LAST_VERIFIED` e campo opcional `verifiedAt`) em `marketplace.ts` e `types/index.ts`
- **docs:** `docs/funcionalidades.md` e `ROADMAP.md` atualizados com o benchmark `Phase 6b` e status da `v2.4.0`

## v2.3.1

[compare changes](https://github.com/ils15/open3dcalc/compare/v2.3.0...v2.3.1)

### 🚀 Enhancements

- **ui:** Identidade Índigo Técnico e correções do Novo Carretel ([#406](https://github.com/ils15/open3dcalc/pull/406))
- **mobile:** Redesenha o app no celular e no tablet ([#407](https://github.com/ils15/open3dcalc/pull/407))
- **wiki:** Wiki com exemplos, busca e imagens, menus em inglês e roadmap com prazos ([#410](https://github.com/ils15/open3dcalc/pull/410))

### 🩹 Fixes

- **calculator:** Mão de obra e acabamento entram no preço ([#408](https://github.com/ils15/open3dcalc/pull/408))
- **i18n:** Inglês completo, marca oficial no desktop e formulários sem valores inventados ([#409](https://github.com/ils15/open3dcalc/pull/409))
- **pricing:** Desconto por quantidade ajustável, taxa fixa no comparador e proposta salva na lista ([#411](https://github.com/ils15/open3dcalc/pull/411))

### ❤️ Contributors

- Igor Leite Da Silva <igorleite-ils@hotmail.com>

## v2.3.0

[compare changes](https://github.com/ils15/open3dcalc/compare/v2.2.0...v2.3.0)

### 🚀 Enhancements

- **android:** Add Capacitor 8.7.2 app and apply Índigo Técnico identity ([#400](https://github.com/ils15/open3dcalc/pull/400))
- **spools:** Support Dual/Tri Color spools, finishes, and expanded catalog ([#402](https://github.com/ils15/open3dcalc/pull/402))

### 🩹 Fixes

- **ci:** Atualiza o vite e acelera o teste do changelog ([#397](https://github.com/ils15/open3dcalc/pull/397))
- Durações sem "60m" e validação do link compartilhado ([#395](https://github.com/ils15/open3dcalc/pull/395))
- **calculator:** Warn when tax and marketplace fees reach 100% ([#401](https://github.com/ils15/open3dcalc/pull/401))

### ❤️ Contributors

- Igor Leite Da Silva <igorleite-ils@hotmail.com>

## v2.2.0

[compare changes](https://github.com/ils15/open3dcalc/compare/v2.1.5...v2.2.0)

### 🚀 Enhancements

- **desktop:** Align Desktop app with Studio Layout for full parity with Web/Pages ([01599c0](https://github.com/ils15/open3dcalc/commit/01599c0))
- **installer:** Update Windows NSIS & Linux AppImage installers with official Open3DCalc logos, `.stl`/`.gcode`/`.3mf` file associations, and separate `x64`/`arm64` Linux builds ([ee96d10](https://github.com/ils15/open3dcalc/commit/ee96d10))
- **updater:** Add on-the-fly background differential updates, Settings update controls, formatted release notes, and post-update What's New banner ([ee96d10](https://github.com/ils15/open3dcalc/commit/ee96d10))

### ❤️ Contributors

- Ils15 ([@ils15](https://github.com/ils15))

## v2.1.4

[compare changes](https://github.com/ils15/open3dcalc/compare/v2.1.3...v2.1.4)

### 🩹 Fixes

- **layout:** Remove sidebar scrollbar, use full-width workspace, and fix mvsPlaceholder i18n ([#390](https://github.com/ils15/open3dcalc/pull/390))

### ❤️ Contributors

- Igor Leite Da Silva <igorleite-ils@hotmail.com>

## v2.1.3

[compare changes](https://github.com/ils15/open3dcalc/compare/v2.1.2...v2.1.3)

### 🩹 Fixes

- **layout:** Fix full-width occupancy, scroll container, and sticky drift ([#381](https://github.com/ils15/open3dcalc/pull/381))

### 📖 Documentation

- Add DESIGN_SYSTEM.md for Clean Technical design system ([#371](https://github.com/ils15/open3dcalc/pull/371), [#380](https://github.com/ils15/open3dcalc/pull/380))

### ❤️ Contributors

- Igor Leite Da Silva <igorleite-ils@hotmail.com>

## v2.1.2

[compare changes](https://github.com/ils15/open3dcalc/compare/v2.1.1...v2.1.2)

### 🚀 Enhancements

- **ui:** Apply impressao3dbr.com.br Teal/Slate palette and tactile button styles ([#378](https://github.com/ils15/open3dcalc/pull/378))

### ❤️ Contributors

- Igor Leite Da Silva <igorleite-ils@hotmail.com>

## v2.1.1

[compare changes](https://github.com/ils15/open3dcalc/compare/v2.1.0...v2.1.1)

### 🩹 Fixes

- **build:** Pin electron to 43.4.1 for node-abi compatibility ([#376](https://github.com/ils15/open3dcalc/pull/376))

### ❤️ Contributors

- Igor Leite Da Silva <igorleite-ils@hotmail.com>

## v2.1.0

[compare changes](https://github.com/ils15/open3dcalc/compare/v2.0.2...v2.1.0)

### 🚀 Enhancements

- **v2.1.0:** Multi-color AMS/CFS purge dilution simulator & maker toolbox ([#365](https://github.com/ils15/open3dcalc/pull/365))
- **privacy:** Integrate privacy 2.0 and prepare v2.1.0-beta.2 ([#369](https://github.com/ils15/open3dcalc/pull/369))
- **ui:** Declutter studio shell, add settings view, and prepare v2.1.0-beta.3 ([#370](https://github.com/ils15/open3dcalc/pull/370))
- **ui:** Apply Clean Technical design system ([#371](https://github.com/ils15/open3dcalc/pull/371), [#372](https://github.com/ils15/open3dcalc/pull/372))
- Resolve VIS-005 token debt, post-v2.0.1 UX & Farm mode, and coverage/ROADMAP (#357, #358, #359) ([#373](https://github.com/ils15/open3dcalc/pull/373), [#357](https://github.com/ils15/open3dcalc/issues/357), [#358](https://github.com/ils15/open3dcalc/issues/358), [#359](https://github.com/ils15/open3dcalc/issues/359))

### 🏡 Chore

- **release:** Prepare v2.1.0-beta.1 ([#366](https://github.com/ils15/open3dcalc/pull/366))
- **ci:** Bump anomalyco/opencode/github in /.github/workflows ([#368](https://github.com/ils15/open3dcalc/pull/368))
- **deps-dev:** Bump electron from 43.4.1 to 45.3.2 ([#312](https://github.com/ils15/open3dcalc/pull/312))
- **deps-dev:** Bump vitest from 5.0.0 to 5.1.0 ([#311](https://github.com/ils15/open3dcalc/pull/311))
- **deps-dev:** Bump @electron/rebuild from 4.2.0 to 4.2.1 ([#308](https://github.com/ils15/open3dcalc/pull/308))
- **deps-dev:** Bump prettier from 3.9.6 to 3.10.1 ([#307](https://github.com/ils15/open3dcalc/pull/307))
- **ci:** Install pinned gitleaks in release preparation workflow ([#374](https://github.com/ils15/open3dcalc/pull/374))

### ❤️ Contributors

- Igor Leite Da Silva <igorleite-ils@hotmail.com>

## v1.14.0

[compare changes](https://github.com/ils15/open3dcalc/compare/v1.13.0...v1.14.0)

### 🚀 Enhancements

- **dashboard:** Phase 3 — history-based KPIs and monthly projection ([#147](https://github.com/ils15/open3dcalc/pull/147))
- Phase 6 P1 — maker toolbox core (filament remaining, material comparison, water-washable resin, machine cost auto-fill) ([#149](https://github.com/ils15/open3dcalc/pull/149))
- Phase 4A — printer organization with free-form tags ([#150](https://github.com/ils15/open3dcalc/pull/150))
- Demo-data foundation — ephemeral dataset + demo mode store ([#153](https://github.com/ils15/open3dcalc/pull/153))
- Demo MVP — entry point, indicator, export guards (Fase 1) ([#154](https://github.com/ils15/open3dcalc/pull/154))
- Modern tutorial — tours registry, cross-tab navigation, launcher (Fase 2) ([#155](https://github.com/ils15/open3dcalc/pull/155))
- Onboarding Fase 3 — wiki tab, guide drawer, tours avançados ([#156](https://github.com/ils15/open3dcalc/pull/156))
- Paleta de cores expandida + paleta custom persistida no inventário ([#164](https://github.com/ils15/open3dcalc/pull/164))
- **nav:** Rodapé-hub com versão dinâmica, Wiki, Novidades e links externos ([#170](https://github.com/ils15/open3dcalc/pull/170))

### 🩹 Fixes

- Beta badge mobile visibility + hardcoded PT strings (D1, D2) ([#151](https://github.com/ils15/open3dcalc/pull/151))
- **beta:** React #185 infinite render loop at boot (black screen) ([#157](https://github.com/ils15/open3dcalc/pull/157), [#185](https://github.com/ils15/open3dcalc/issues/185))
- **wiki:** Correções P0/P1 que não chegaram no #158 ([#159](https://github.com/ils15/open3dcalc/pull/159), [#158](https://github.com/ils15/open3dcalc/issues/158))
- **web:** Bottom nav scrollável com todas as abas + settings separado ([#160](https://github.com/ils15/open3dcalc/pull/160))
- **ui:** Select primitivo com floating-ui — colisão, clipping, z-index e mobile ([#161](https://github.com/ils15/open3dcalc/pull/161))
- **web:** Alinhamento de seletores, inputs e botões na aba Orçamentos ([#163](https://github.com/ils15/open3dcalc/pull/163))
- **ui:** Select — highlight de teclado global no modo groups ([#166](https://github.com/ils15/open3dcalc/pull/166))
- **ui:** Drift remanescente de altura de inputs e botoes do HistoryTab ([#167](https://github.com/ils15/open3dcalc/pull/167))
- **nav:** Group Wiki and external links at sidebar bottom ([#172](https://github.com/ils15/open3dcalc/pull/172))
- **nav:** Restaurar ícones oficiais do GitHub e Telegram ([#173](https://github.com/ils15/open3dcalc/pull/173))
- **tutorial:** Ancorar spotlight após scroll e resolver alvo visível ([#175](https://github.com/ils15/open3dcalc/pull/175))
- **stl:** Pass dim param for fdmTooLargeForResin reason ([#174](https://github.com/ils15/open3dcalc/pull/174))
- **i18n:** En-US usa a moeda selecionada; PDF exporta no locale/moeda do usuário ([#176](https://github.com/ils15/open3dcalc/pull/176))

### 📖 Documentation

- Evolve roadmap (product principles, LGPD checklist, Phases 4–6) + ignore editor/test dirs ([#148](https://github.com/ils15/open3dcalc/pull/148))
- **wiki:** Catálogo completo — 15 artigos × 2 locales ([#158](https://github.com/ils15/open3dcalc/pull/158))
- **wiki:** Frase-guia, armadilhas comuns e correcoes de tom ([#168](https://github.com/ils15/open3dcalc/pull/168))
- **changelog:** Document merged beta changes 166-170 ([#171](https://github.com/ils15/open3dcalc/pull/171))

### 🏡 Chore

- **beta:** V1.14.0-beta.1 ([fce3247](https://github.com/ils15/open3dcalc/commit/fce3247))
- Remove dead code — 11 símbolos sem callers (203 deleções) ([#162](https://github.com/ils15/open3dcalc/pull/162))
- **beta:** V1.14.0-beta.7 ([4992ab0](https://github.com/ils15/open3dcalc/commit/4992ab0))
- **beta:** V1.14.0-beta.8 ([53e8b0d](https://github.com/ils15/open3dcalc/commit/53e8b0d))
- **beta:** V1.14.0-beta.9 ([5d16fa8](https://github.com/ils15/open3dcalc/commit/5d16fa8))
- Gitignore da pasta Example/ (protótipo v2.0) ([#177](https://github.com/ils15/open3dcalc/pull/177))
- **beta:** V1.14.0-beta.10 ([37f00e8](https://github.com/ils15/open3dcalc/commit/37f00e8))
- **release:** Remove premature v1.14.0 changelog section (collides with stable cut) ([#178](https://github.com/ils15/open3dcalc/pull/178))

### ✅ Tests

- Freeze erasure saga harness clock to kill TTL time bomb ([#152](https://github.com/ils15/open3dcalc/pull/152))
- **wiki:** Cobre caminho decode acentuado do resolveCrossArticle ([#169](https://github.com/ils15/open3dcalc/pull/169))

### ❤️ Contributors

- Ils15 ([@ils15](https://github.com/ils15))

## v1.13.0

[compare changes](https://github.com/ils15/open3dcalc/compare/v1.12.0...v1.13.0)

### 🚀 Enhancements

- **fase2:** Model analysis — tech suggestion, comparison and layer preview ([#120](https://github.com/ils15/open3dcalc/pull/120))
- **estimation:** Estimation accuracy deepwork — D-EA1..D-EA7 ([#133](https://github.com/ils15/open3dcalc/pull/133))
- **deps:** Pin @chestnutlabs stack + three override (D-CL1) ([e916e39](https://github.com/ils15/open3dcalc/commit/e916e39))
- **gcode:** Chestnutlabs adapter, pure and zero-React (D-CL2) ([d19edd7](https://github.com/ils15/open3dcalc/commit/d19edd7))
- **beta:** Allow manual re-deploy of an existing beta tag ([#141](https://github.com/ils15/open3dcalc/pull/141))
- **beta:** Enable toolpath preview in the beta channel ([#143](https://github.com/ils15/open3dcalc/pull/143))
- **samples:** Embedded 3DBenchy sample loader for STL and G-code ([#144](https://github.com/ils15/open3dcalc/pull/144))
- **release:** Enable toolpath preview in stable + remove seed-gh-pages one-off ([#145](https://github.com/ils15/open3dcalc/pull/145))

### 🔥 Performance

- **stl:** Reject over-complex meshes before full parse ([ae1364b](https://github.com/ils15/open3dcalc/commit/ae1364b))
- **preview:** Demand frameloop and capped dpr on static model ([e5d1936](https://github.com/ils15/open3dcalc/commit/e5d1936))
- **gcode:** Pre-map header comments instead of O(n²) find ([97b16ee](https://github.com/ils15/open3dcalc/commit/97b16ee))
- **3mf:** Preallocate Float32Array for mesh positions ([97a1633](https://github.com/ils15/open3dcalc/commit/97a1633))

### 🩹 Fixes

- **3mf:** Prevent unhandled rejections in zip decompression error paths ([#132](https://github.com/ils15/open3dcalc/pull/132))
- **calculator:** Display piece weight with one decimal (formatWeight) ([75c2c31](https://github.com/ils15/open3dcalc/commit/75c2c31))
- **beta:** Release target must be commitish not tag name ([#140](https://github.com/ils15/open3dcalc/pull/140))
- **release:** Consistent Open3DCalc release titles ([#142](https://github.com/ils15/open3dcalc/pull/142))

### 🏡 Chore

- **beta:** V1.13.0-beta.1 ([bb3bfc5](https://github.com/ils15/open3dcalc/commit/bb3bfc5))
- **beta:** V1.13.0-beta.2 ([a0fb9db](https://github.com/ils15/open3dcalc/commit/a0fb9db))
- **beta:** V1.13.0-beta.3 ([256e1a0](https://github.com/ils15/open3dcalc/commit/256e1a0))

### ✅ Tests

- **gcode:** Golden parity suite legacy vs chestnutlabs (D-CL3) ([c09f5f7](https://github.com/ils15/open3dcalc/commit/c09f5f7))

### ❤️ Contributors

- Ils15 ([@ils15](https://github.com/ils15))

## v1.12.0

[compare changes](https://github.com/ils15/open3dcalc/compare/v1.11.0...v1.12.0)

### 🚀 Enhancements

- **release:** Automated canonical release notes ([#104](https://github.com/ils15/open3dcalc/pull/104))
- **privacy:** D1.1 S1 — SPEC-01 manifest loader, gate and gated storage ([#107](https://github.com/ils15/open3dcalc/pull/107))
- **privacy:** D1.1 S2 — crypto capability layer (ADR-001) ([#109](https://github.com/ils15/open3dcalc/pull/109))
- **privacy:** D1.1 S3 — PII encryption on write paths + legacy plaintext scanner (ADR-002) ([#110](https://github.com/ils15/open3dcalc/pull/110))
- **privacy:** D1.1 S4 — legacy plaintext quarantine + privacy screen (ADR-002) ([#111](https://github.com/ils15/open3dcalc/pull/111))
- **privacy:** D1.1 S5 — SPEC-03 export envelope v1.1 (producer + consumer) ([#112](https://github.com/ils15/open3dcalc/pull/112))
- **privacy:** D1.1 S6 — db:export reclassified as gated diagnostic backup (ADR-003) ([#113](https://github.com/ils15/open3dcalc/pull/113))
- **privacy:** D1.1 S7 — resumable delete-all erasure saga (SPEC-02) ([#114](https://github.com/ils15/open3dcalc/pull/114))
- **privacy:** D1.1 S8 — policy-bound consent receipt (SPEC-04) ([#115](https://github.com/ils15/open3dcalc/pull/115))

### 🩹 Fixes

- **changelog:** Canonical dates, i18n locale, and release backfill ([#103](https://github.com/ils15/open3dcalc/pull/103))
- **gcode:** Preserve filament totals across extruder resets ([#105](https://github.com/ils15/open3dcalc/pull/105))
- **build:** Remove accidentally tracked node_modules symlink ([4929271](https://github.com/ils15/open3dcalc/commit/4929271))

### 📖 Documentation

- **privacy:** D1.0 data contracts — manifest, erasure, export envelope, consent receipt (Themis approved) ([#106](https://github.com/ils15/open3dcalc/pull/106))
- User guide for the privacy tab, encrypted export and diagnostic backups ([#116](https://github.com/ils15/open3dcalc/pull/116))

### 🏡 Chore

- Remove dead code and document branch sweep ([#108](https://github.com/ils15/open3dcalc/pull/108))
- **ci:** Bump actions/deploy-pages in /.github/workflows ([#90](https://github.com/ils15/open3dcalc/pull/90))
- **ci:** Bump actions/download-artifact in /.github/workflows ([#92](https://github.com/ils15/open3dcalc/pull/92))
- **ci:** Bump anomalyco/opencode/github in /.github/workflows ([#97](https://github.com/ils15/open3dcalc/pull/97))
- **deps-dev:** Bump tsx from 4.23.12 to 4.23.13 ([#98](https://github.com/ils15/open3dcalc/pull/98))
- **deps-dev:** Bump @testing-library/user-event from 14.6.6 to 14.6.7 ([#101](https://github.com/ils15/open3dcalc/pull/101))
- **deps-dev:** Bump globals from 17.11.0 to 17.12.0 ([#94](https://github.com/ils15/open3dcalc/pull/94))
- **deps-dev:** Bump typescript-eslint from 8.67.0 to 8.69.0 ([#95](https://github.com/ils15/open3dcalc/pull/95))
- **deps-dev:** Bump @types/react-dom from 19.2.5 to 19.2.7 ([#96](https://github.com/ils15/open3dcalc/pull/96))

> **Nota (LGPD/privacidade):** o `db:export` (cópia bruta do banco SQLite) não é mais um recurso de usuário — foi reclassificado como backup diagnóstico interno com gate de desenvolvimento, redação e retenção de 14 dias. A exportação do usuário passa a ser exclusivamente o pacote criptografado (SPEC-03 v1.1) da aba 🔒 Privacidade.

### ❤️ Contributors

- Ils15 ([@ils15](https://github.com/ils15))

## v1.11.0

[compare changes](https://github.com/ils15/open3dcalc/compare/v1.10.0...v1.11.0)

### 🚀 Enhancements

- **sync:** Add text label to DataSyncButton for better visibility ([a6da01d](https://github.com/ils15/open3dcalc/commit/a6da01d))
- UI/UX improvements — STL support estimation, Resin preview, safety fixes ([#57](https://github.com/ils15/open3dcalc/pull/57))
- **calc:** Show profit/hr for FDM + Resin ([#77](https://github.com/ils15/open3dcalc/pull/77))
- **products:** Product registration + sold + CSV + sync ([#78](https://github.com/ils15/open3dcalc/pull/78))
- **estimators:** Simple/advanced modes + optional G-code ([#83](https://github.com/ils15/open3dcalc/pull/83))
- **gcode:** Bambu/Klipper time headers + fallback by moves via `timeSource` HEADER/APPROXIMATE, first-wins cascade Cura > Prusa/Orca > Bambu > Klipper ([#86](https://github.com/ils15/open3dcalc/pull/86), closes [#84](https://github.com/ils15/open3dcalc/issues/84))
- **calc:** Editable sale price (display-local BRL override) + calculator→product bridge with toast/event and pt-BR/en-US i18n ([#87](https://github.com/ils15/open3dcalc/pull/87), closes [#85](https://github.com/ils15/open3dcalc/issues/85))

### 🩹 Fixes

- **ci:** Remove v1.10.0 exclusion and sync changelog ([7794266](https://github.com/ils15/open3dcalc/commit/7794266))
- **dashboard:** Replace React.lazy with static recharts imports to fix #7463 crash ([#7463](https://github.com/ils15/open3dcalc/issues/7463))
- **3mf:** Follow p:path from the production extension and fix 3x larger volume ([#72](https://github.com/ils15/open3dcalc/pull/72))
- **estimators:** Surface-area shell and extrusion physics in… ([#73](https://github.com/ils15/open3dcalc/pull/73))
- **release:** Windows exe + resilient auto-update ([#76](https://github.com/ils15/open3dcalc/pull/76))
- **release:** Join --body into single quoted string in release PR step ([#79](https://github.com/ils15/open3dcalc/pull/79))
- **estimators:** Shell thickness and weighted average, not the sum ([#82](https://github.com/ils15/open3dcalc/pull/82))
- **gcode:** Dedup parsers, single-source 50MB cap, unified time/temperature helpers, centralized validation, 1-decimal rounding, i18n doc+tooltip (`gcodeEPathsNote` pt-BR) ([#88](https://github.com/ils15/open3dcalc/pull/88))

### 📦 Dependencies

- Bump electron 43.4.1 → 44.1.1 ([#62](https://github.com/ils15/open3dcalc/pull/62))
- Bump @react-pdf/renderer 4.6.1 → 4.9.0 ([#64](https://github.com/ils15/open3dcalc/pull/64))
- Bump lucide-react 1.33.0 → 1.39.0 ([#66](https://github.com/ils15/open3dcalc/pull/66))
- Bump lint-staged 17.3.0 → 17.4.1 ([#65](https://github.com/ils15/open3dcalc/pull/65))
- Bump @vitejs/plugin-react 6.1.0 → 6.1.1 ([#67](https://github.com/ils15/open3dcalc/pull/67))
- Bump @testing-library/react 16.3.2 → 16.3.3 ([#58](https://github.com/ils15/open3dcalc/pull/58))
- Bump @types/node 26.2.0 → 26.4.1 ([#59](https://github.com/ils15/open3dcalc/pull/59))
- Bump @types/react-dom 19.2.4 → 19.2.5 ([#60](https://github.com/ils15/open3dcalc/pull/60))
- Bump pantheon-opencode 1.3.6 → 1.4.3 ([#61](https://github.com/ils15/open3dcalc/pull/61))
- Bump anomalyco/opencode/github action ([#63](https://github.com/ils15/open3dcalc/pull/63))

### ✅ Tests

- Increase ChangelogPage test timeout to 15s for CI stability ([1bee06d](https://github.com/ils15/open3dcalc/commit/1bee06d))

### 🤖 CI

- Split quality into checks+test and run on fork PRs ([#74](https://github.com/ils15/open3dcalc/pull/74))

### ❤️ Contributors

- Ils15 ([@ils15](https://github.com/ils15))
- Lupolima <lucasguilherme_@hotmail.com>

## v1.10.0

[compare changes](https://github.com/ils15/open3dcalc/compare/v1.9.3...v1.10.0)

### 🚀 Enhancements

- **sync:** Cross-device data sync via encrypted export/import ([#56](https://github.com/ils15/open3dcalc/pull/56), closes [#55](https://github.com/ils15/open3dcalc/issues/55))
  - AES-256-GCM encryption with PBKDF2 key derivation (browser-native Web Crypto API)
  - Export/import modal with merge/replace modes
  - Header bar button for easy access
  - Full i18n support (PT-BR + EN-US)
  - LGPD-compliant: 100% client-side, zero server transmission

### 🩹 Fixes

- **ci:** Fix npm ci failure — regenerate lock file with missing Windows-only optional deps
- **ci:** Make postinstall (`electron-rebuild`) conditional — skips in CI environments
- **vite:** Resolve CJS interop issues with `use-sync-external-store` and `scheduler`
- **ui:** Resolve recharts infinite loop via i18n `useSuspense: false` workaround ([recharts#7463](https://github.com/recharts/recharts/issues/7463))

### ❤️ Contributors

- Ils15 ([@ils15](https://github.com/ils15))

## v1.9.3

[compare changes](https://github.com/ils15/open3dcalc/compare/v1.9.2...v1.9.3)

### 🚀 Enhancements

- **release:** Deterministic audited English release notes generator (dry-run) ([#26](https://github.com/ils15/open3dcalc/pull/26))
- **stlpreview:** Auto-fit camera, fullscreen overlay and clear model ([#29](https://github.com/ils15/open3dcalc/pull/29))
- **changelog:** Sync in-app changelog automatically on release ([#31](https://github.com/ils15/open3dcalc/pull/31))

### 🩹 Fixes

- **release:** Correct notes generator normalization and nested commit titles ([#27](https://github.com/ils15/open3dcalc/pull/27))
- **release:** Scope notes per tag range with root commit and hardened URLs ([#28](https://github.com/ils15/open3dcalc/pull/28))
- **layout:** Responsive calculator columns for complete mode ([#30](https://github.com/ils15/open3dcalc/pull/30))
- **changelog:** Localize version cards and polish header controls ([#33](https://github.com/ils15/open3dcalc/pull/33))
- **layout:** Results sidebar only with space, portal dropdowns, ultrawide shell ([#34](https://github.com/ils15/open3dcalc/pull/34))
- **gcode:** Do not ignore gcode without a TIME header and support Prusa/Orca ([#32](https://github.com/ils15/open3dcalc/pull/32), [#51](https://github.com/ils15/open3dcalc/pull/51))

### 🏡 Chore

- **ci:** Pre-commit — gitleaks + .env guardian + AI Bifrost ([9afa29b](https://github.com/ils15/open3dcalc/commit/9afa29b))
- **ci:** Security phase 2 — deepwork CI/CD, pre-commit and scan ([fe56338](https://github.com/ils15/open3dcalc/commit/fe56338))

### ❤️ Contributors

- Ils15 ([@ils15](https://github.com/ils15))

## v1.9.2

[compare changes](https://github.com/ils15/open3dcalc/compare/v1.9.1...v1.9.2)

### 🚀 Enhancements

- **ci:** Add AI code review workflow via Bifrost LLM Gateway ([8287e51](https://github.com/ils15/open3dcalc/commit/8287e51))
- **ci:** Switch AI review to alibaba/open-code-review, fix release artifacts ([#11](https://github.com/ils15/open3dcalc/pull/11))
- Optimized CI/CD — self-hosted runner, husky-only, AI commit review, i18n ([#12](https://github.com/ils15/open3dcalc/pull/12))
- Auto-deduct filament + date filters (Issue #16) ([#17](https://github.com/ils15/open3dcalc/pull/17), [#16](https://github.com/ils15/open3dcalc/issues/16))
- Phase 2+3 — STL & Dashboard optimization (dead code removal, calc integration) ([#20](https://github.com/ils15/open3dcalc/pull/20))

### 🩹 Fixes

- **changelog:** Sort versions by semver + add v1.9.1 entry ([ffc68bb](https://github.com/ils15/open3dcalc/commit/ffc68bb))
- Safety Sprint — security & quality hardening ([#19](https://github.com/ils15/open3dcalc/pull/19))
- **release:** Remove [skip ci] from release commit ([#21](https://github.com/ils15/open3dcalc/pull/21))
- **release:** Push tag only, use release branch + PR for version bump ([#22](https://github.com/ils15/open3dcalc/pull/22))
- **release:** Standardize protected and idempotent pipeline ([#23](https://github.com/ils15/open3dcalc/pull/23))

### 🏡 Chore

- Translate missing pt-BR keys, remove stale web/ and desktop/ copies ([cc5b0e9](https://github.com/ils15/open3dcalc/commit/cc5b0e9))

### 🤖 CI

- Remove themis review, add opencode github integration ([#13](https://github.com/ils15/open3dcalc/pull/13))

### ❤️ Contributors

- Ils15 ([@ils15](https://github.com/ils15))

## v1.9.0

[compare changes](https://github.com/ils15/open3dcalc/compare/v1.8.0...v1.9.0)

### 🚀 Enhancements

- **ui:** Usability improvements — tooltips, quick mode labels, tutorial overhaul ([72720a4](https://github.com/ils15/open3dcalc/commit/72720a4))
- **ui:** Accessibility and i18n fixes ([1e30bc0](https://github.com/ils15/open3dcalc/commit/1e30bc0))
- **ui:** Quick Start, Empty States, Scroll, Keyboard Shortcuts ([80c2f29](https://github.com/ils15/open3dcalc/commit/80c2f29))

### 🩹 Fixes

- **release:** Use bash array for artifact upload ([a719447](https://github.com/ils15/open3dcalc/commit/a719447))
- **ui:** Resolve 5 audit bugs — tutorial navigation, H1, touch targets, export ([5b032ca](https://github.com/ils15/open3dcalc/commit/5b032ca))
- **ui:** Tutorial spotlight positioning + remaining touch targets ([5d6b8ae](https://github.com/ils15/open3dcalc/commit/5d6b8ae))
- **ui:** Remaining touch targets in SectionNav + MobileBottomBar ([87e1cd9](https://github.com/ils15/open3dcalc/commit/87e1cd9))
- **ui:** Min-h-[44px] in SectionNav buttons ([d875147](https://github.com/ils15/open3dcalc/commit/d875147))
- Lint error in useKeyboardShortcuts + enforce CI/CD gate in AGENTS.md ([60a72b1](https://github.com/ils15/open3dcalc/commit/60a72b1))
- Type error document.querySelector().click() → cast to HTMLElement ([61ebfab](https://github.com/ils15/open3dcalc/commit/61ebfab))

### 📖 Documentation

- Add RELEASE.md with step-by-step release process ([01d42fb](https://github.com/ils15/open3dcalc/commit/01d42fb))

### 🏡 Chore

- **release:** V1.8.1 [skip ci] ([079945e](https://github.com/ils15/open3dcalc/commit/079945e))
- **release:** V1.8.2 [skip ci] ([7e1508d](https://github.com/ils15/open3dcalc/commit/7e1508d))

### ❤️ Contributors

- Ils15 ([@ils15](https://github.com/ils15))

## v1.8.2

[compare changes](https://github.com/ils15/open3dcalc/compare/v1.8.0...v1.8.2)

### 🩹 Fixes

- **release:** Use bash array for artifact upload ([a719447](https://github.com/ils15/open3dcalc/commit/a719447))

### 🏡 Chore

- **release:** V1.8.1 [skip ci] ([079945e](https://github.com/ils15/open3dcalc/commit/079945e))

### ❤️ Contributors

- Ils15 ([@ils15](https://github.com/ils15))

## v1.8.1

[compare changes](https://github.com/ils15/open3dcalc/compare/v1.8.0...v1.8.1)

_Hotfix release; no user-facing changes._

## v1.8.0 — Bifrost UI Redesign (2026-06-29)

### 🎨 UI/UX

- Bifrost redesign: flat surfaces, no glassmorphism
- Light/dark theme on web
- Rectangular badges (6px), reduced border-radius (14px)
- Unified CSS variables system

### 🔧 Technical

- Unified codebase in a monorepo (`src/shared/` + `src/platform/`)
- Git migrated to root (history preserved)
- `web/` and `desktop/` kept for historical reference

### ✅ Tests

- 417 tests, 36/36 files passing
- Coverage >80%

---

For the complete history before v1.8.0, see the [GitHub releases](https://github.com/ils15/open3dcalc/releases).
