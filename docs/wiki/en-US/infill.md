---
title: Infill Calculator
order: 43
group: workshop
---

# Infill Calculator

Infill changes the weight and cost of a part. Here you compare several percentages before slicing.

![infill calculator with dimensions and comparison](wiki/en-US/infill.webp)

## How to compare infill levels

1. Open the **Infill Calculator**.
2. Enter the part's **Width**, **Depth** and **Height**.
3. Enter **Wall Thickness**, **Top/Bottom Layers** and **Layer Height**.
4. Choose the **Material** and the **Infill %**.
5. Check **Estimated Weight**, **Material Cost** and the **Infill Comparison**.
6. Select **Apply …% to Calculator** to carry over the percentage.

## Example: a 50 × 50 × 30 mm block

1.2 mm walls, 4 top and bottom layers, 0.2 mm layer height, PLA at R$ 125 per kg.

| Infill | Weight | Cost |
| --- | --- | --- |
| 10% | 21.8 g | R$ 2.72 |
| 20% | 29.7 g | R$ 3.71 |
| 30% | 37.6 g | R$ 4.70 |
| 50% | 53.4 g | R$ 6.68 |
| 100% | 93.0 g | R$ 11.63 |

At 15%, the weight is 25.8 g.

## How to choose the percentage

Decorative parts are fine with little infill. Parts that take load need more walls and infill. Test one part before producing in quantity.

To check the savings, compare two rows of the table. Going from 20% to 10% on the example block removes 7.9 g and R$ 0.99 from the cost of each part.

After applying the percentage, go back to the calculator and check the weight and price.

## Common infill mistakes

- Using 100% when you do not need to.
- Forgetting that walls and top layers also weigh something.
- Treating the estimate as the exact slicer weight.

See also [3D Model and G-code](#user-content-3d-model-and-g-code).
