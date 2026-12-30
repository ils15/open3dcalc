# Design System — Open3DCalc (Índigo Técnico)

Este arquivo resume o que vale no código. Se houver diferença, vale o código:

- `src/styles/tokens.css`: cores, sombras e raios.
- `src/styles/components.css`: classes compartilhadas (web e desktop).
- `src/styles/fonts.css`: fontes e escala de texto.
- `src/shared/components/ui`: componentes.

## 1. Regras da identidade

- A ação principal é índigo.
- Verde só para lucro e sucesso.
- Sem gradiente. A exceção é o brilho de carregamento (`.animate-shimmer`).
- Nenhuma cor fixa em componente (`#hex`, `bg-slate-*`, `text-white`). Use os tokens.

## 2. Cores

Claro é o padrão (`:root`). O tema escuro liga com a classe `.dark` no `<html>`. A variante `dark:` do Tailwind segue essa classe, não o sistema.

| Token | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| `--surface-canvas` | `#f2f5fa` | `#101724` | Fundo do app |
| `--surface-raised` | `#ffffff` | `#1b2637` | Cartões e painéis |
| `--surface-chrome` | `#ffffff` | `#172230` | Cabeçalho e barra lateral |
| `--surface-sunken` / `--surface-input` | `#f1f4f9` | `#141e2d` | Áreas rebaixadas e campos |
| `--border-subtle` | `#dce4ef` | `#324158` | Borda de cartão |
| `--border-default` | `#c3cfdf` | `#455672` | Borda de controle |
| `--text-primary` | `#182740` | `#f2f6ff` | Texto principal |
| `--text-secondary` | `#394962` | `#ccd8ed` | Rótulos |
| `--text-muted` | `#506079` | `#b0bfd3` | Apoio |
| `--accent` | `#3730a3` | `#818cf8` | Texto, link, ícone e foco |
| `--accent-fill` | `#3730a3` | `#4f46e5` | Fundo de botão principal |
| `--accent-fill-fg` | `#ffffff` | `#ffffff` | Texto sobre o preenchimento |
| `--accent-fill-border` | `#312e81` | `#6d66f1` | Borda do preenchimento |
| `--accent-subtle` | `#eef2ff` | `#1e1b4b` | Item selecionado |
| `--positive` | `#087846` | `#64e3a7` | Lucro e sucesso |
| `--warning` | `#92400e` | `#fbbf24` | Atenção |
| `--critical` | `#b91c1c` | `#fda4af` | Erro |
| `--info` | `#086d9a` | `#75ceff` | Informação |

- `--accent` é cor de texto. `--accent-fill` é cor de fundo. Não troque um pelo outro.
- Fundos sólidos de perigo, aviso e sucesso usam `--danger-fill`, `--warning-fill` e `--positive-fill`, cada um com seu `-fg`.
- Custos em gráficos usam `--cost-filament`, `--cost-energy`, `--cost-machine`, `--cost-labor`, `--cost-failure` e `--cost-other`.
- Os nomes `--color-*` são apelidos dos tokens acima. Num mesmo componente, não misture os dois estilos.

## 3. Texto

| Fonte | Classe | Uso |
| --- | --- | --- |
| Plus Jakarta Sans | `font-display` | Títulos (`h1` a `h4`), botões, marca e preços |
| Inter | `font-sans` | Interface, campos e texto corrido |
| JetBrains Mono | `font-mono` | Atalhos, versão e código |

As fontes são locais (funcionam sem rede e respeitam a CSP). Números em colunas usam `tabular-nums`.

## 4. Forma

| Raio | Valor | Uso |
| --- | --- | --- |
| `rounded-lg` | 8px | Botões, campos |
| `rounded-xl` | 12px | Blocos internos, abas |
| `rounded-2xl` | 14px | Cartões |

Sombras: `--shadow-xs` a `--shadow-lg`. Use pouco. A borda já separa as superfícies.

## 5. Componentes

Importe de `@/shared/components/ui`. Junte classes com `cn()` (`src/shared/lib/cn.ts`).

- `Button`: `primary`, `secondary`, `outline`, `ghost`, `danger`. Altura mínima: `sm` 36px, `md` 44px, `lg` 48px. Ao clicar, desce 1px.
- `IconButton`: `sm` 36px, `md` 44px, `lg` 48px.
- `Card`: `default`, `muted`, `elevated`, `interactive`.
- `Tabs`, `Switch`, `Badge`, `InputGroup`, `SelectGroup`, `Select`.
- `Icon`: ícones Phosphor. Peso `regular` no uso comum, `duotone` em destaques, `bold` no item ativo. Algumas telas ainda usam Lucide.
- Marca: sempre `LogoMark` e `Wordmark`. Não redesenhe o logo nem escreva o nome à mão.

## 6. Celular

Telefone é largura menor que 768px. Estas regras são o padrão para telas novas. Parte delas ainda está sendo aplicada (ver `ROADMAP.md`, "Próximas entregas").

- Cabeçalho com 48px.
- Menu em pílula flutuante, raio de 28px, com 5 destinos: Calculadora, Histórico, Orçamentos, Oficina e Mais.
- Alvo de toque com 44px ou mais. Não use os tamanhos `sm` em telas de toque.
- Campo com fonte de 16px ou mais no toque (menos que isso faz o iPhone dar zoom).
- Campos curtos em duas colunas a partir de 320px de largura do contêiner (`@pair`).
- Margem lateral da página: 12px.

## 7. Acessibilidade

- Contraste WCAG AA nos dois temas.
- Foco sempre visível.
- Respeite `prefers-reduced-motion` (já tratado em `components.css`).

## 8. Antes de abrir PR

- `npm run typecheck && npm run typecheck:electron`
- `npm run lint`
- `npm run test:run` (inclui os testes de tokens, contraste e layout em `src/shared/__tests__`)
- `npm run build:web && npm run build:desktop`
