---
title: Calculadora de infill
order: 43
group: workshop
---

# Calculadora de infill

O preenchimento muda o peso e o custo da peça. Aqui você compara várias porcentagens antes de fatiar.

![calculadora de infill com medidas e comparação](wiki/pt-BR/infill.webp)

## Como comparar preenchimentos

1. Abra **Calculadora de Infill**.
2. Informe **Largura**, **Profundidade** e **Altura** da peça.
3. Informe **Espessura da Parede**, **Camadas Topo/Base** e **Altura da Camada**.
4. Escolha o **Material** e o **Infill %**.
5. Veja **Peso Estimado**, **Custo do Material** e a **Comparação de Infill**.
6. Toque em **Aplicar … na Calculadora** para levar a porcentagem.

## Exemplo: bloco de 50 × 50 × 30 mm

Parede de 1,2 mm, 4 camadas de topo e base, camada de 0,2 mm, PLA a R$ 125 por kg.

| Infill | Peso | Custo |
| --- | --- | --- |
| 10% | 21,8 g | R$ 2,72 |
| 20% | 29,7 g | R$ 3,71 |
| 30% | 37,6 g | R$ 4,70 |
| 50% | 53,4 g | R$ 6,68 |
| 100% | 93,0 g | R$ 11,63 |

Com 15%, o peso é 25,8 g.

## Como escolher a porcentagem

Peças de enfeite aceitam pouco preenchimento. Peças que levam força pedem mais paredes e preenchimento. Teste uma peça antes de produzir em quantidade.

Para conferir a economia, compare duas linhas da tabela. Passar de 20% para 10% no bloco do exemplo tira 7,9 g e R$ 0,99 do custo de cada peça.

Depois de aplicar a porcentagem, volte à calculadora e confira o peso e o preço.

## Erros comuns no infill

- Usar 100% sem necessidade.
- Esquecer que paredes e topo também pesam.
- Tratar a estimativa como o peso exato do fatiador.

Veja também [Modelo 3D e G-code](#user-content-modelo-3d-e-g-code).
