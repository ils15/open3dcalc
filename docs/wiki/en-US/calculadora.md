---
title: Calculator
order: 10
group: calculator
tourId: calc-basico
---

# Calculator

The calculator adds up the costs of a part and shows the selling price. You choose how much detail to see and which screen layout to work in.

![calculator with its sections and the results panel](wiki/en-US/calculadora.webp)

## How to calculate a part step by step

1. Choose **FDM Printing** or **Resin Printing**.
2. Fill in **Product Name**.
3. Choose the level: **Quick**, **Detailed** or **Complete**.
4. Fill in the sections in the order they appear.
5. Read the **Sell Price**, **Production cost**, **Net profit** and **Real margin**.
6. Save with **Add to history without deducting inventory**.

## The three detail levels

| Level | What you see |
| --- | --- |
| **Quick** | Material, parameters, sales and results |
| **Detailed** | The above plus failures |
| **Complete** | All sections |

Changing level does not erase what you typed. Costs from hidden sections, such as machine and wear, still count. The **Customize fields** button lets you choose what shows up.

## The calculator layouts

Change the layout in **Settings**, under **Calculator Layout**, or through search with Ctrl+K.

| Layout | Use it when |
| --- | --- |
| **Classic** | You want the full form by sections |
| **Bento** | You want a compact grid of cards |
| **Guided** | You want four steps: **Part & material**, **Printer & time**, **Labor & extras** and **Final result** |
| **Farm Mode** | You have batches and several printers. See [Farm Mode](#user-content-farm-mode) |

In **Guided**, use **Next** and **Previous**. The **Use full calculator** button leaves the wizard.

## Quick presets

In **Settings**, **Quick Presets** fill several fields at once: **Standard PLA**, **Functional PETG**, **Fast Prototype** and **Marketplace Premium**. After applying one, check every value and change anything that differs in your workshop.

## Compare two scenarios

1. Set up the current scenario.
2. Select **Pin Baseline (A/B)**.
3. Change the material, the time or the markup.
4. Compare **Cost**, **Sell Price**, **Net Profit** and **Margin** against the baseline.
5. Use **Update Baseline** to keep the new scenario as the baseline, or **Clear Comparison** to stop.

The **Reset** button puts the fields back to default.

On a phone, the comparison is the **Base A/B** button inside the results. To reset, select the circular arrow beside the product name and confirm. The price appears just above the menu; select **View details** to open the results.

## Comparison example: same part with more markup

A 50 g part with a cost of R$ 12.91.

| Scenario | Markup | Price | Profit |
| --- | --- | --- | --- |
| Baseline (A) | 50% | R$ 19.37 | R$ 6.46 |
| New (B) | 100% | R$ 25.82 | R$ 12.91 |

The cost is the same. Only the markup changed, and the profit doubled.

## Calculator shortcuts

Outside text fields: Ctrl+Z undoes, Ctrl+E exports and Ctrl+P prints.

## Calculator sections

[Material](#user-content-material), [Print Parameters](#user-content-print-parameters), [Risk & Failures](#user-content-risk--failures), [Hardware Wear](#user-content-hardware-wear), [Machine Costs](#user-content-machine-costs), [Fixed Costs](#user-content-fixed-costs), [Labor](#user-content-labor), [Operational & Software](#user-content-operational--software), [Additional Costs and Sales](#user-content-additional-costs-and-sales) and [Results](#user-content-results).

## Common calculator mistakes

- Thinking the **Quick** level ignores machine and wear.
- Forgetting to turn on **Add labor to the price**. See [Labor](#user-content-labor).
- Not saving to history before moving to another part.
