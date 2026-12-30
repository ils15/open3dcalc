---
title: Maker Toolbox
order: 44
group: workshop
---

# Maker Toolbox

Three everyday tools: hole and insert clearance, a spool scale and nozzle flow.

![toolbox with hole clearance, scale and flow tools](wiki/en-US/bancada.webp)

Open it in **My Workshop**, on the **Maker Toolbox** tab.

## How to calculate hole clearance

1. Choose the material.
2. Enter the **Nominal diameter (mm)**.
3. Under **Fit type**, choose **Sliding clearance**, **Snug fit** or **Press fit (interference)**.
4. Use the diameter shown under **Model in CAD**.

## How to weigh a spool

1. If you like, choose the spool in **Spool from my stock (optional)**.
2. Enter **Gross weight on scale (g)**.
3. Choose **Brand / empty spool tare** or use **Tara Manual**.
4. Select **Update weight in stock**.

## How to check flow

Enter **Layer (mm)**, **Line (mm)** and **Speed (mm/s)**. Then compare **Required hotend flow** with your nozzle's limit.

## Toolbox measurement examples

| Case | Result |
| --- | --- |
| 4 mm hole in PLA, snug fit | model it at 4.20 mm |
| Scale at 680 g, Bambu tare 210 g | 470 g, about 157.6 m of PLA |
| 0.2 × 0.42 × 180 mm/s | 15.12 mm³/s (all-metal hotend range, 12 to 18) |
| 0.28 × 0.45 × 200 mm/s | 25.2 mm³/s (high-flow range, 18 to 28) |

Reference tares: Bambu 210 g, Prusament 194 g, Polymaker 140 g and Anycubic 127 g.

## Heat-set inserts

| Thread | Hole in CAD |
| --- | --- |
| M2 | 3.2 mm |
| M2.5 | 3.6 mm |
| M3 | 4.0 mm (6.5 deep, 2.0 wall) |
| M4 | 5.6 mm |
| M5 | 6.4 mm |
| M6 | 8.0 mm |

## Common toolbox mistakes

- Using one material's clearance for another.
- Weighing a spool with the wrong brand for the tare.
- Going past the flow your nozzle can handle.

Always print a test, because every printer needs its own adjustment.
