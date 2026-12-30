---
title: Inventário
order: 41
group: workshop
tourId: inventario-bobinas
---

# Inventário

O estoque mostra quanto filamento resta em cada carretel e avisa quando está acabando. Assim você sabe se dá para aceitar um pedido antes de começar a imprimir.

![estante de carretéis com peso restante](wiki/pt-BR/estoque.webp)

## Como cadastrar um carretel

1. Abra **Minha Oficina** e a aba **Estoque**.
2. Toque em **Cadastrar Carretel**. Na visão **Estante**, o botão é **Novo Carretel**.
3. Informe cor, acabamento, material e marca.
4. Em **Quantidade de cores no fio**, escolha **Cor Única**, **Dual Color** ou **Tri Color**.
5. Informe **Peso atual (g)**, **Peso original (g)**, **Custo por kg** e o **Status do item**: **Em Estoque**, **A Caminho** ou **Vazio**.

![carretel de três cores no cadastro](wiki/pt-BR/carretel-tri.webp)

Alterne entre **Gestão**, com filtros e totais, e **Estante**, com cartões.

## Baixa de filamento

Salvar um cálculo não desconta nada. Depois de imprimir, no resultado da calculadora use **Deduzir … g e reduzir o estoque**. Se o carretel pesar diferente do registrado, atualize pela balança na [Bancada Maker](#user-content-bancada-maker).

## Exemplo de controle de um carretel

| Momento | Peso restante |
| --- | --- |
| Carretel novo | 1.000 g |
| Depois de um vaso de 180 g | 820 g |
| Depois de 10 chaveiros de 8 g | 740 g |

O aviso **Estoque Baixo (< 200g)** destaca os carretéis que precisam de reposição.

Revise a lista antes de comprar filamento, para não repetir uma cor que já está guardada.

Ao receber uma compra, troque o status de **A Caminho** para **Em Estoque**.

## Erros comuns no estoque

- Achar que o cálculo salvo já baixou o filamento.
- Informar o peso com o carretel vazio incluído.
- Não marcar como **Vazio** o carretel que acabou.
