---
title: Print Parameters
order: 13
group: calculator
---

# Print Parameters

Here you enter the print time and the energy used. The time also sets how much of the machine goes into the cost.

## How to fill in the parameters

1. In **Print Time**, enter hours and minutes as your slicer shows them.
2. In **Printer Power**, enter the average consumption in watts.
3. In **Energy Cost**, enter the price per kWh from your electricity bill.
4. At the **Detailed** or **Complete** level, in FDM, choose the **Printer**. The power is filled in from its data.

The energy values include a small extra amount for heating.

## Energy example: three prints

| Print | Power | Price per kWh | Energy |
| --- | --- | --- | --- |
| 5 hours | 250 W | R$ 0.80 | R$ 1.01 |
| 7 hours | 120 W | R$ 0.95 | R$ 0.80 |
| 6 hours | 150 W | R$ 0.95 | R$ 0.86 |

Energy is usually small per part, but it adds up on large batches.

## Energy is not the machine

Energy is the electricity bill. Equipment wear is in [Machine Costs](#user-content-machine-costs), and your own working time is in [Labor](#user-content-labor).

If you do not know your printer's consumption, a plug-in power meter shows the average power during a print.

When you change printers, check the power again before reusing an old price.

## Common time and energy mistakes

- Using the maximum power on the label instead of average consumption.
- Not reviewing the slicer time after changing the infill.
- Using a kWh price without the taxes on your bill.
