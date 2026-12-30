---
title: Material
order: 12
group: calculator
---

# Material

The **Material** section calculates how much filament or resin the part uses. On many parts it is the biggest cost.

## How to fill in FDM material

1. Choose the type, such as PLA or PETG.
2. Enter the cost per kilo that you pay.
3. Enter the part weight in grams, as your slicer shows it.
4. At the **Detailed** or **Complete** level, adjust spool usage and purge.
5. At the **Complete** level, check the density.
6. If the spool is in your stock, select it in this same section.

Spool usage covers what is left over and never becomes a part. At 98%, each gram of part costs a little more than the plain price per kilo.

## How to fill in resin material

1. Enter the price per liter and the volume in ml.
2. Enter the waste, which covers what stays in the vat and in the supports.

## Example: PLA parts and a resin miniature

| Item | Math | Value |
| --- | --- | --- |
| 50 g of PLA at R$ 125/kg | 98% usage | R$ 6.38 |
| 180 g of PLA at R$ 110/kg | 98% usage | R$ 20.20 |
| 30 ml at R$ 180/L | 10% waste | R$ 5.94 |

## Weight estimated from the file

You can upload an STL, OBJ, 3MF or G-code instead of typing the weight. See [3D Model and G-code](#user-content-3d-model-and-g-code). For several colors, see [Multicolor Printing](#user-content-multicolor-printing).

## Common material mistakes

- Using the average market price instead of what you paid.
- Forgetting supports and purge in the weight.
- Mixing grams (FDM) with milliliters (resin).
- Entering the gross weight of the spool.
