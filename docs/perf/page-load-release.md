# Release page-load measurements (PL-M2)

Use the same five figures and two delivery paths as the Chromium benchmark, but use physical
hardware and the real network. Record the headless benchmark separately as a regression check.
Do not use a browser's Fast 4G preset or an ADB tunnel as evidence for a physical phone on 4G.

## Prepare the exact release bundle

```sh
pnpm build:packages
pnpm bench:load:devices --out page-load-release
```

Serve the generated directory at the root of a versioned HTTPS origin that the test phone can
reach with Wi-Fi off. Apply Brotli to JS and fonts as in production, cache static assets as
immutable, and keep HTML out of the cache. Use a fresh hostname or versioned origin when
changing the tested artifact so old immutable responses cannot be mistaken for new files.
The pages use only synthetic data and do not send measurements anywhere.

A local static server is sufficient to check the fixtures, but it cannot verify real 4G or
production compression. Open the index, choose a figure and delivery, wait for **Show
measurement**, and copy its JSON. The UI appears after the measured frame.

## Run on each device

- **Phone.** Use a mid-range Android phone with current Chrome. Disable Wi-Fi and tethering and
  confirm it is using 4G/LTE. Record model, Android version, exact Chrome version, carrier,
  network type and local conditions. Keep Chrome in the foreground and note thermal or battery
  throttling.
- **Laptop.** Use a laptop running on its integrated GPU. Record model, OS, browser version, GPU
  from `chrome://gpu`, and whether it uses wired or wireless networking. Check that the browser
  has not fallen back to software WebGL.

For each figure and delivery, run five first visits and five repeat visits. Clear the test
origin's HTTP and code cache or use a fresh Chrome profile before each first visit. For a repeat
sample, navigate twice in the same profile, then record the third visit with **Disable cache**
turned off in DevTools. Use separate tabs or fresh navigations. Save each JSON capture, the
artifact version and commit, and the network and device metadata with the release notes.

Report medians for total time, the phases in the JSON, and encoded bytes. Keep the raw samples so
a later release can reproduce comparisons. Report the largest CLS and record any long tasks.
If a device is unavailable, leave its row blank. A desktop with integrated graphics is useful for
diagnosis, but does not stand in for the laptop.

| Release / commit | Device and GPU | OS / browser | Network | Figure / delivery | Visit | Median total | Median encoded bytes | Max CLS |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| Not measured yet | Android, mid-range | | 4G/LTE | | | | | |
| Not measured yet | Laptop, integrated GPU | | | | | | | |
