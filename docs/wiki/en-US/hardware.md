---
title: Hardware Wear
order: 15
group: calculator
---

# Hardware Wear

The nozzle, bed, LCD screen and FEP film wear out with use. This section charges each part its share. It appears at the **Complete** level.

## How to fill in FDM wear

1. Turn on **Nozzle**.
2. Enter **Nozzle Cost** and **Service Life** in kilos.
3. Turn on **Bed & Adhesion** and enter **Adhesive Cost/Print**.

## How to fill in resin wear

1. Under **Hardware (Resin)**, enter **LCD Screen Cost** and **LCD Lifespan** in hours.
2. Enter **FEP Film Cost** and **FEP Durability** in prints.
3. Under **Washing & Curing**, choose the washing liquid, the cost of the alcohol and the volume used.
4. Enter the time and power of the UV cure.

## Wear example

| Item | Math | Value |
| --- | --- | --- |
| Nozzle and bed, 50 g part | R$ 25 every 5 kg plus R$ 0.20 | R$ 0.45 |
| Nozzle and bed, 180 g vase | same basis | R$ 1.10 |
| Screen and FEP, 4 h resin print | R$ 400 over 2,000 h and R$ 80 over 50 prints | R$ 2.40 |
| Washing and curing | alcohol and UV light | R$ 2.51 |

## How to add sandpaper, paint and glue

In FDM, turn on **Add finishing supplies to the price** and enter the amount in **Finishing Supplies**. The switch starts off. While it is off, the field is locked and you see the note "Off: this cost is not in the price."

## Common wear mistakes

- Setting wear to zero because the nozzle is still good.
- Using a brass nozzle's service life for fiber-filled filaments, which wear it out much faster.
- Forgetting FEP replacement on resin.
