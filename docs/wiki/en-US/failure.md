---
title: Risk & Failures
order: 14
group: calculator
---

# Risk & Failures

Not every print works out. This section sets aside part of the cost for lost parts. It appears at the **Detailed** and **Complete** levels.

## How to set the failure cost

1. Turn on **Enable failure cost**.
2. In **Failure mode**, choose **Percentage** or **Fixed**.
3. Enter the **Failure value**.
4. In percentage mode, use the **Risk multiplier** for harder parts.

In percentage mode, failure is calculated on material, energy, machine, wear and labor. Packaging is left out.

## Failure reserve example

| Part | Rate | Amount set aside |
| --- | --- | --- |
| 50 g part | 10% | R$ 0.99 |
| 180 g vase | 10% | R$ 2.50 |
| PETG technical part | 15% | R$ 5.82 |

## How to choose the rate

The reserve is not profit. It pays for the filament, energy and time of the parts you have to redo. Note for a month how many prints failed. If it was 3 out of 30, use 10%. Tall or thin parts, or parts with many supports, call for a higher rate.

## When to review the rate

Review it after changing printer, material or slicer. A new filament usually fails more on the first parts. Once everything is dialed in, you can lower the reserve.

Compare the price with and without the reserve to see how much it weighs.

## Common failure rate mistakes

- Leaving it at zero because the last part came out fine.
- Using the same rate for a keychain and a 20-hour part.
- Turning failure off and then paying for the reprint out of your own pocket.
