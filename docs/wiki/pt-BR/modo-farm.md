---
title: Modo Farm
order: 45
group: workshop
---

# Modo Farm

Para pedidos grandes, o Modo Farm mostra quantas bandejas, horas e dias o lote vai levar com as suas impressoras.

![modo farm com frota e simulador de lote](wiki/pt-BR/farm.webp)

Troque em **Configurações**, no **Layout da Calculadora**, ou pela busca com Ctrl+K.

## Como simular um lote

1. Informe o tempo de impressão de uma bandeja na calculadora.
2. No Modo Farm, preencha **Unidades no Lote**, **Peças / Bandeja** e **Preparo / Bandeja (min)**.
3. Escolha a **Jornada Diária**: 8h, 16h ou 24h.
4. No **Painel da Frota & Atribuição de Trabalho**, marque as impressoras do trabalho e o estado de cada uma: **Livre**, **Imprimindo** ou **Manutenção**.
5. Leia **Bandejas**, **Demanda / Cap. Dia**, **Tempo em Paralelo** e **Prazo Estimado**.
6. Se quiser, toque em **Aplicar … un. na Calculadora**.

Os estados das impressoras não ficam salvos quando você sai da tela. Use **Gerenciar Frota** para editar a lista.

## Exemplo: 100 peças em duas impressoras

8 peças por bandeja, 5 horas de impressão e 15 minutos de preparo por bandeja, jornada de 16 horas, 2 impressoras livres e 1 em manutenção.

| Resultado | Valor |
| --- | --- |
| Bandejas | 13 |
| Horas de máquina | 68,25 h |
| Tempo em paralelo | 36,75 h |
| Prazo | 3 dias úteis |

Compare as jornadas de 8, 16 e 24 horas antes de combinar o prazo com o cliente. Jornadas longas só valem se alguém puder trocar as bandejas nesse período.

## Erros comuns no Modo Farm

- Marcar como livre uma impressora que está quebrada.
- Informar o tempo de uma peça e não o da bandeja cheia.
- Prometer o prazo sem folga para falhas. Veja [Risco e Falhas](#user-content-risco-e-falhas).
