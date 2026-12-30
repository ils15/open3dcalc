---
title: Bancada Maker
order: 44
group: workshop
---

# Bancada Maker

Três ferramentas para o dia a dia: folga de furos e insertos, balança de carretel e vazão do bico.

![bancada com folga de furos, balança e vazão](wiki/pt-BR/bancada.webp)

Abra em **Minha Oficina**, na aba **Bancada Maker**.

## Como calcular folga de furo

1. Escolha o material.
2. Informe o **Diâmetro Nominal (mm)**.
3. Em **Tipo de Encaixe**, escolha **Folga Deslizante**, **Encaixe Firme** ou **Press-Fit (Interferência)**.
4. Use o diâmetro mostrado em **Modelar no CAD**.

## Como pesar um carretel

1. Se quiser, escolha o carretel em **Carretel do Meu Estoque (Opcional)**.
2. Informe **Peso Bruto na Balança (g)**.
3. Escolha **Marca / Tara do Carretel Vazio** ou use **Tara Manual**.
4. Toque em **Atualizar Peso no Estoque**.

## Como conferir a vazão

Informe **Camada (mm)**, **Linha (mm)** e **Veloc. (mm/s)** e compare a **Vazão Exigida do Hotend** com o limite do seu bico.

## Exemplo de medidas na bancada

| Caso | Resultado |
| --- | --- |
| Furo de 4 mm em PLA, encaixe firme | modelar com 4,20 mm |
| Balança 680 g, tara Bambu 210 g | 470 g, cerca de 157,6 m de PLA |
| 0,2 × 0,42 × 180 mm/s | 15,12 mm³/s (faixa de hotend todo metal, 12 a 18) |
| 0,28 × 0,45 × 200 mm/s | 25,2 mm³/s (faixa de alta vazão, 18 a 28) |

Taras de referência: Bambu 210 g, Prusament 194 g, Polymaker 140 g e Anycubic 127 g.

## Insertos térmicos

| Rosca | Furo no CAD |
| --- | --- |
| M2 | 3,2 mm |
| M2.5 | 3,6 mm |
| M3 | 4,0 mm (6,5 de profundidade e parede de 2,0) |
| M4 | 5,6 mm |
| M5 | 6,4 mm |
| M6 | 8,0 mm |

## Erros comuns na bancada

- Usar a folga de um material em outro.
- Pesar o carretel com a marca errada na tara.
- Passar da vazão que o bico aguenta.

Faça sempre um teste, porque cada impressora tem seu ajuste.
