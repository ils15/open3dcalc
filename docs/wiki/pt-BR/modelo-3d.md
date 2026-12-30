---
title: Modelo 3D e G-code
order: 11
group: calculator
---

# Modelo 3D e G-code

Envie o arquivo da peça e o app estima peso e tempo. Serve para orçar antes de fatiar. Se você já tem o G-code do fatiador, use-o: ele é mais preciso.

## Como estimar a partir de um arquivo

1. Na seção **Material**, arraste o arquivo para **Arraste seu arquivo 3D aqui**. No celular, toque em **Toque para selecionar arquivo**.
2. Envie STL, OBJ, 3MF ou G-code (.g ou .gcode). O limite é de 50 MB.
3. Confira peso, tempo de impressão e dimensões.
4. Se quiser, ligue **Estimar suporte**.
5. Se houver o G-code da peça, carregue-o em **Usar G-code como referência**.
6. Revise os valores que entraram na calculadora antes de fechar o preço.

O selo **Estimado** indica cálculo aproximado. O selo **Preciso (G-code)** indica valores vindos do fatiador. A estimativa antes do fatiamento pode errar em cerca de 30%.

Para testar sem arquivo, use **Benchy (STL)** ou **Benchy (G-code)**.

## Como ajustar a estimativa

1. Em **Modo de estimativa**, escolha **Personalizada**.
2. Informe a **Calibração (k)**. Ela multiplica o peso estimado.
3. Compare com o peso de uma peça já impressa e ajuste o valor.

## Exemplo de calibração

| Item | Valor |
| --- | --- |
| Peso estimado | 10 g |
| Calibração (k) | 1,2 |
| Peso ajustado | 12 g |

Se a sua peça pesa sempre 20% mais do que o app estima, use k igual a 1,2.

## Ver o caminho do bico

Com um G-code carregado, toque em **Pré-visualizar caminho de ferramenta**. Use o controle de camadas para subir e descer pela peça.

## Comparar modelos

Toque em **Adicionar à comparação** em cada arquivo e depois em **Comparar modelos**.

## Erros comuns com arquivos 3D

- Fechar o preço só com a estimativa de um STL.
- Enviar arquivo maior que 50 MB ou com malha muito pesada.
- Esquecer o suporte em peças com balanços.
- Deixar a densidade do material errada, o que distorce o peso.

Os campos de peso ficam em [Material](#user-content-material).
