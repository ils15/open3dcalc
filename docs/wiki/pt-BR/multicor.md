---
title: Impressão multicor
order: 42
group: workshop
---

# Impressão multicor

Trocar de cor gasta filamento na purga e na torre de prime. O simulador (AMS, CFS, ACE ou MMU) mostra quanto isso custa e quanto você economiza imprimindo várias peças juntas.

![simulador multicor com cores, trocas e desperdício](wiki/pt-BR/multicor.webp)

## Como simular uma impressão multicor

1. Na calculadora FDM, informe o peso e o custo por kg em **Material**.
2. Abra o **Simulador Multi-Cor (AMS / CFS / ACE / MMU)**.
3. Informe **Cores**, **Trocas**, **Purga/Troca (g)**, **Torre Prime (g)** e **Peças na Mesa**.
4. Leia **Desperdício na Mesa**, **Peso Real por Peça** e a comparação entre uma peça e a mesa cheia.
5. Toque em **Aplicar … g na Calculadora**.

O botão preenche o peso por peça e a quantidade. Confira os dois campos antes de fechar o preço.

## Exemplo: peça de 50 g com 3 cores

40 trocas de 1,2 g, torre de 12 g, filamento a R$ 125 por kg.

| Peças na mesa | Desperdício por peça | Peso real por peça | Custo do filamento por peça |
| --- | --- | --- | --- |
| 1 | 60 g | 110 g | R$ 13,75 |
| 6 | 10 g | 60 g | R$ 7,50 |

Com 6 peças, cada uma economiza R$ 6,25, ou 45,5%.

## Como reduzir a perda

Imprima várias peças na mesma mesa, ordene as cores para trocar menos e ajuste a purga no fatiador.

## Erros comuns no multicor

- Contar só o peso da peça e esquecer a purga.
- Informar as trocas de uma peça para a mesa inteira sem conferir no fatiador.
- Não revisar a quantidade depois de aplicar.
