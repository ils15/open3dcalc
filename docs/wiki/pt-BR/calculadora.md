---
title: Calculadora
order: 10
group: calculator
tourId: calc-basico
---

# Calculadora

A calculadora soma os custos de uma peça e mostra o preço de venda. Você escolhe quanto detalhe quer ver e em qual formato de tela trabalhar.

![calculadora com as seções e o painel de resultados](wiki/pt-BR/calculadora.webp)

## Passo a passo para calcular uma peça

1. Escolha **Impressão FDM** ou **Impressão em Resina**.
2. Preencha **Nome do Produto**.
3. Escolha o nível: **Rápido**, **Detalhado** ou **Completo**.
4. Preencha as seções na ordem em que aparecem.
5. Leia o **Preço de Venda**, o **Custo de produção**, o **Lucro líquido** e a **Margem real**.
6. Salve em **Adicionar ao histórico sem deduzir estoque**.

## Os três níveis de detalhe

| Nível | O que aparece |
| --- | --- |
| **Rápido** | Material, parâmetros, vendas e resultado |
| **Detalhado** | Os anteriores e falhas |
| **Completo** | Todas as seções |

Trocar de nível não apaga o que você digitou. Custos de seções escondidas, como máquina e desgaste, continuam entrando na conta. O botão **Personalizar campos** permite escolher o que aparece.

## Os formatos da calculadora

Troque em **Configurações**, no item **Layout da Calculadora**, ou pela busca com Ctrl+K.

| Formato | Para quando |
| --- | --- |
| **Clássico** | Formulário completo por seções |
| **Bento** | Grade compacta de cartões |
| **Guiado** | Quatro passos: **Peça e material**, **Impressora e tempo**, **Mão de obra e extras** e **Resultado final** |
| **Modo Farm** | Lotes e várias impressoras. Veja [Modo Farm](#user-content-modo-farm) |

No **Guiado**, use **Próximo** e **Anterior**. O botão **Usar calculadora completa** sai do assistente.

## Perfis rápidos

Em **Configurações**, os **Perfis Rápidos** preenchem vários campos de uma vez: **PLA Padrão**, **PETG Funcional**, **Protótipo Rápido** e **Marketplace Premium**. Depois de aplicar, confira cada valor e troque o que for diferente na sua oficina.

## Comparar dois cenários

1. Monte o cenário atual.
2. Toque em **Fixar Cenário Base (A/B)**.
3. Mude o material, o tempo ou o markup.
4. Compare **Custo**, **Preço de Venda**, **Lucro Líquido** e **Margem** com a base.
5. Use **Atualizar Base** para guardar o cenário novo como base ou **Limpar Comparação** para encerrar.

O botão **Resetar** volta os campos ao padrão.

No celular, a comparação é o botão **Base A/B**, dentro dos resultados. Para resetar, toque na seta circular ao lado do nome do produto e confirme. O preço aparece logo acima do menu; toque em **Ver detalhes** para abrir os resultados.

## Exemplo de comparação: a mesma peça com mais markup

Peça de 50 g, com custo de R$ 12,91.

| Cenário | Markup | Preço | Lucro |
| --- | --- | --- | --- |
| Base (A) | 50% | R$ 19,37 | R$ 6,46 |
| Novo (B) | 100% | R$ 25,82 | R$ 12,91 |

O custo é o mesmo. Só o markup mudou, e o lucro dobrou.

## Atalhos da calculadora

Fora dos campos de texto: Ctrl+Z desfaz, Ctrl+E exporta e Ctrl+P imprime.

## Seções da calculadora

[Material](#user-content-material), [Parâmetros de Impressão](#user-content-parâmetros-de-impressão), [Risco e Falhas](#user-content-risco-e-falhas), [Desgaste de Hardware](#user-content-desgaste-de-hardware), [Custos da Máquina](#user-content-custos-da-máquina), [Custos Fixos](#user-content-custos-fixos), [Mão de Obra](#user-content-mão-de-obra), [Operacional & Software](#user-content-operacional--software), [Custos Adicionais e Vendas](#user-content-custos-adicionais-e-vendas) e [Resultados](#user-content-resultados).

## Erros comuns na calculadora

- Achar que o nível **Rápido** ignora máquina e desgaste.
- Esquecer de ligar **Somar mão de obra no preço**. Veja [Mão de Obra](#user-content-mão-de-obra).
- Não salvar no histórico antes de trocar de peça.
