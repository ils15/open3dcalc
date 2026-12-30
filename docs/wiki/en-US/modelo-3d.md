---
title: 3D Model and G-code
order: 11
group: calculator
---

# 3D Model and G-code

Upload the part file and the app estimates weight and time. It is useful for quoting before you slice. If you already have the G-code from your slicer, use it: it is more accurate.

## How to estimate from a file

1. In the **Material** section, drag the file onto **Drag your 3D file here**. On a phone, select **Tap to select a file**.
2. Upload STL, OBJ, 3MF or G-code (.g or .gcode). The limit is 50 MB.
3. Check the weight, print time and dimensions.
4. If you like, turn on **Estimate support**.
5. If you have the part's G-code, load it under **Use G-code as reference**.
6. Review the values that went into the calculator before settling on the price.

The **Estimated** badge means an approximate calculation. The **Accurate (G-code)** badge means the values came from the slicer. The estimate before slicing can be off by about 30%.

To try it without a file, use **Benchy (STL)** or **Benchy (G-code)**.

## How to tune the estimate

1. In **Estimation mode**, choose **Custom**.
2. Enter the **Calibration (k)**. It multiplies the estimated weight.
3. Compare with the weight of a part you already printed and adjust the value.

## Calibration example

| Item | Value |
| --- | --- |
| Estimated weight | 10 g |
| Calibration (k) | 1.2 |
| Adjusted weight | 12 g |

If your parts always weigh 20% more than the app estimates, use k equal to 1.2.

## See the nozzle path

With a G-code loaded, select **Preview toolpath**. Use the layer control to move up and down the part.

## Compare models

Select **Add to comparison** on each file and then **Compare models**.

## Common 3D file mistakes

- Settling the price on an STL estimate alone.
- Uploading a file over 50 MB or with a very heavy mesh.
- Forgetting support on parts with overhangs.
- Leaving the wrong material density, which distorts the weight.

The weight fields are under [Material](#user-content-material).
