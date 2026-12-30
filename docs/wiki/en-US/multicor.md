---
title: Multicolor Printing
order: 42
group: workshop
---

# Multicolor Printing

Changing colors wastes filament in the purge and the prime tower. The simulator (AMS, CFS, ACE or MMU) shows what that costs and how much you save by printing several parts together.

![multicolor simulator with colors, changes and waste](wiki/en-US/multicor.webp)

## How to simulate a multicolor print

1. In the FDM calculator, enter the weight and cost per kg under **Material**.
2. Open the **Simulador Multi-Cor (AMS / CFS / ACE / MMU)**.
3. Enter **Colors**, **Swaps**, **Purge/swap (g)**, **Prime tower (g)** and **Parts on plate**.
4. Read **Waste on plate**, **Actual weight per part** and the comparison between one part and a full plate.
5. Select **Apply … g to calculator**.

The button fills in the weight per part and the quantity. Check both fields before settling on the price.

## Example: a 50 g part with 3 colors

40 changes of 1.2 g, a 12 g tower, filament at R$ 125 per kg.

| Parts on the plate | Waste per part | Real weight per part | Filament cost per part |
| --- | --- | --- | --- |
| 1 | 60 g | 110 g | R$ 13.75 |
| 6 | 10 g | 60 g | R$ 7.50 |

With 6 parts, each one saves R$ 6.25, or 45.5%.

## How to reduce the waste

Print several parts on the same plate, order the colors to change less often and tune the purge in your slicer.

## Common multicolor mistakes

- Counting only the part's weight and forgetting the purge.
- Entering the changes for one part as if they were for the whole plate without checking in the slicer.
- Not reviewing the quantity after applying.
