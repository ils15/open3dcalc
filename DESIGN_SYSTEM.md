# Design System — Open3DCalc (`Clean Technical`)

Especificação oficial da identidade visual **Clean Technical (Tactile Keycap + Tokens Claro/Escuro)** aplicada ao **open3dcalc**, alinhada com o ecossistema **Impressão 3D BR** (`impressao3dbr.com.br` / Impressao3DAgent) e consolidada a partir da issue [#371](https://github.com/ils15/open3dcalc/issues/371).

---

## 1. Tokens Semânticos & Temas (Claro e Escuro)

Definidos em `src/styles/tokens.css` com mapeamento `@theme inline` para Tailwind CSS v4.
O modo claro é o padrão (`:root`); a classe `.dark` em `<html>` alterna os valores semânticos sem depender apenas de `prefers-color-scheme`.

| Token | Light (`:root`) | Dark (`.dark`) | Uso principal |
| --- | --- | --- | --- |
| `--bg` / `--surface-canvas` | `#f8fafc` | `#0b0f14` | Fundo principal da aplicação |
| `--surface` / `--surface-raised` | `#ffffff` | `#12171f` | Cards, painéis, barra lateral e cabeçalho |
| `--surface-muted` / `--surface-sunken` | `#f1f5f9` | `#18202c` | Campos, trilhos de tabs, áreas secundárias |
| `--border` / `--border-subtle` | `#e2e8f0` | `#1f2937` | Bordas sutis de cards, inputs e divisores |
| `--border-default` | `#cbd5e1` | `#334155` | Bordas padrão de controles |
| `--text` / `--text-primary` | `#0f172a` | `#f8fafc` | Texto principal |
| `--text-muted` / `--text-secondary` | `#475569` | `#94a3b8` | Rótulos secundários e metadados |
| `--accent` / `--focus-ring` | `#0d9488` | `#14b8a6` | Acento Teal (links, ícones ativos, anel de foco) |
| `--accent-fg` | `#ffffff` | `#042f2e` | Texto sobre `--accent` |
| `--accent-fill` | `#0f766e` | `#0f766e` | Preenchimento sólido WCAG AA para botões primários |
| `--accent-fill-fg` | `#ffffff` | `#ffffff` | Texto sobre `--accent-fill` (contraste ≥ 4.5:1) |
| `--accent-hover` | `#0f766e` | `#2dd4bf` | Estado hover de acento |
| `--accent-subtle` | `#f0fdfa` | `#042f2e` | Fundo suave para badges/seleções ativas |

> **Regra de ouro**: nenhum componente de UI deve usar cores hardcoded (`#hex`, `bg-slate-*`, `text-white`, etc.). A suíte `src/shared/__tests__/tokenOnlyColors.test.ts` mantém `FLOOR = 0`, e `src/shared/__tests__/accentBackgroundContrast.test.ts` garante conformidade WCAG AA em ambos os temas.

---

## 2. Tipografia & Utilitários

Fontes auto-hospedadas via `@fontsource` em `src/styles/fonts.css` (compatível com *static hosting* e Electron offline):

| Classe / Token | Família | Uso |
| --- | --- | --- |
| `font-display` (`--font-display`) | **Bricolage Grotesque** | Títulos (`h1`–`h2`), marca e cabeçalhos de seção |
| `font-sans` (`--font-sans`) | **Plus Jakarta Sans** | Interface geral, botões, rótulos e formulários |
| `font-mono` (`--font-mono`) | **JetBrains Mono** | Valores numéricos, preços, pesos, tempos, atalhos (`⌘K`) e badges numéricos (`tabular-nums`) |

Utilitário de composição de classes: `cn(...inputs)` em `src/shared/lib/cn.ts` (`clsx` + `tailwind-merge`).

---

## 3. Primitivos *Tactile Keycap*

Centralizados em `src/shared/components/ui/index.ts`:

- **`Button` & `IconButton`**:
  - Cantos `rounded-lg` (`8px`), borda nítida e **lábio inferior tátil de 1px** (`shadow-[0_1px_0_0_var(--accent-lip)]` no primário; `shadow-[0_1px_0_0_var(--border)]` no secundário/outline).
  - Feedback físico ao pressionar: `active:translate-y-[1px]` removendo a sombra inferior.
  - Variantes: `primary`, `secondary`, `outline`, `ghost`, `danger` (`sm`, `md`, `lg`).
- **`Card`**: superfície plana com `rounded-xl` (`12px`), `border border-[var(--border)]`, `bg-[var(--surface)]` (`default`, `muted`, `elevated`, `interactive`).
- **`Tabs`**: trilho em `--surface-muted` (`rounded-lg`), aba ativa elevada em `--surface` com `shadow-sm` e anel `--border` (`keycap`, `underline`, `pills`).
- **`InputGroup` & `SelectGroup`**: rótulos com mínimo `12px` em `text-[var(--text-secondary)]`, campos em `--surface-input`, prefixos/unidades em `font-mono`, anel `--focus-ring`.
- **`Switch` & `Badge`**: indicadores de estado e contadores em `font-mono tabular-nums`.
- **`LogoMark`**: marca tátil exportada em `src/shared/components/ui/LogoMark.tsx` e re-exportada por `src/shared/components/BrandIcon.tsx`.

---

## 4. Iconografia

Gerenciada via `src/shared/components/ui/Icon.tsx` e `src/shared/components/ui/iconTokens.ts` usando `@phosphor-icons/react`:

- `ICON_WEIGHT.ui` (`regular`): ações padrão de interface, menus e formulários.
- `ICON_WEIGHT.feature` (`duotone`): cabeçalhos de seção, cards de destaque e estados vazios.
- `ICON_WEIGHT.active` (`bold`): itens de navegação selecionados e indicadores de status ativo.

---

## 5. Navegação & Divulgação Progressiva

- **Menu em 2 níveis**: barra lateral/cabeçalho principal para áreas globais (Calculadora, Catálogo/Oficina, Histórico, Dashboard) + subnavegação contextual por fluxo (`StudioSubHeader`, `SectionNav`, `WorkshopHub`).
- **Divulgação progressiva**: controles essenciais sempre visíveis; parâmetros avançados, comparador A/B, tolerância de furos (Phase 6 P2), purga multi-material (Phase 7m) e Modo Farm (Phase 7e) organizados em painéis expansíveis e superfícies dedicadas.
- **Responsividade**: layout validado de `390px` (mobile) a `2000px` (desktop) sem overflow horizontal (`src/shared/__tests__/layoutShell.test.ts`).

---

## 6. Arquitetura & Validação

- **Static hosting Web**: `base: "./"` em `vite.base.config.ts`, sem dependências server-side (`dist-web/`).
- **Separação de plataformas**: `src/platform/web/`, `src/platform/desktop/` e `electron/` isolados.
- **Checklist de validação**:
  - `npm run typecheck && npm run typecheck:electron`
  - `npm run lint`
  - `npm run test:run`
  - `npm run build:web && npm run build:desktop`
