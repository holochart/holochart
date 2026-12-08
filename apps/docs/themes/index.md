---
title: Theme gallery
description: Compare every Holochart chart theme on the same six charts.
status: complete
---

<script setup>
import ThemeGallery from '../.vitepress/theme/components/ThemeGallery.vue';
</script>

# Theme gallery

Compare any two built-in templates on the same six charts. The ratios report the weakest
declared text contrast against paper or plot and the weakest categorical color against the plot
background. Templates that only override a few settings may not specify enough colors to score.

<ThemeGallery />

[Build a theme from your brand](/themes/builder/)

## Choose a familiar look

| plotly.py template                       | Matplotlib style with a similar look       | Holochart template                    |
| ---------------------------------------- | ------------------------------------------ | ------------------------------------- |
| `plotly`, `plotly_white`, `plotly_dark`  | `default`, `classic`, `dark_background`    | Same as plotly.py                     |
| `simple_white`                           | `seaborn-v0_8-white`                       | `simple_white`                        |
| `ggplot2`                                | `ggplot`                                   | `ggplot2`                             |
| `seaborn`                                | `seaborn-v0_8`                             | `seaborn`                             |
| `presentation`                           | `seaborn-v0_8-talk`, `seaborn-v0_8-poster` | `presentation` or `slide`             |
| `xgridoff`, `ygridoff`, `gridon`, `none` | No direct equivalent                       | Same as plotly.py                     |
| No direct equivalent                     | `grayscale`                                | `print` or `print-dark`               |
| No direct equivalent                     | `tableau-colorblind10`                     | `color-vision` or `color-vision-dark` |

New presets use the [Okabe–Ito palette](https://jfly.uni-koeln.de/color/) with contrast
adjustments and the [Cividis sequential scale](https://bids.github.io/colormap/).
The print pair uses neutral shades, different line dashes and marker symbols, and bar patterns.
Palette contrast is not a measure of how easily two series can be told apart. For important
distinctions, use direct labels or patterns in addition to color.
