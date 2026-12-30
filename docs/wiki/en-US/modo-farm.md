---
title: Farm Mode
order: 45
group: workshop
---

# Farm Mode

For large orders, Farm Mode shows how many plates, hours and days the batch will take on your printers.

![farm mode with printer fleet and batch simulator](wiki/en-US/farm.webp)

Switch to it in **Settings**, under **Calculator Layout**, or through search with Ctrl+K.

## How to simulate a batch

1. Enter the print time for one full plate in the calculator.
2. In Farm Mode, fill in **Batch Units**, **Parts / Plate** and **Prep / Plate (min)**.
3. Choose the **Daily Shift**: 8h, 16h or 24h.
4. In the **Fleet Panel & Job Assignment**, mark the printers for the job and the status of each one: **Idle**, **Printing** or **Maintenance**.
5. Read **Plates**, **Demand / Day Cap.**, **Parallel Wall Time** and **Est. Lead Time**.
6. If you like, select **Apply … units to Calculator**.

Printer statuses are not saved when you leave the screen. Use **Manage Fleet** to edit the list.

## Example: 100 parts on two printers

8 parts per plate, 5 hours of printing and 15 minutes of prep per plate, 16-hour shift, 2 idle printers and 1 in maintenance.

| Result | Value |
| --- | --- |
| Plates | 13 |
| Machine hours | 68.25 h |
| Parallel time | 36.75 h |
| Lead time | 3 business days |

Compare the 8, 16 and 24 hour shifts before agreeing on a deadline with the customer. Long shifts only count if someone can swap the plates during that time.

## Common Farm Mode mistakes

- Marking a broken printer as idle.
- Entering the time for one part instead of the full plate.
- Promising a deadline with no slack for failures. See [Risk & Failures](#user-content-risk--failures).
