# Mobile regression checks

Use Node and Playwright with a local Chrome installation, plus Playwright WebKit for the iPhone engine check. Run from the source root. All sessions use fresh isolated profiles, local files or an HTTP server bound to loopback, and muted output. The iframe suite uses fake host storage initialized only by the test. Results go into `mobile-results` or `$MOBILE_RESULTS`.

```sh
node build.cjs --web dist
node tests/browser/mobile/driver.cjs dist phone hands "iPhone SE" gl
node tests/browser/mobile/driver.cjs dist tablet hands "iPad (gen 7)" gl
node tests/browser/mobile/driver.cjs dist pixel hands "Pixel 7" ""
node tests/browser/mobile/driver.cjs dist visible world "Pixel 7"
node tests/browser/mobile/driver.cjs dist shaft excavation "Pixel 7"
GPU_FAULT=draw node tests/browser/mobile/driver.cjs dist draw excavation "Pixel 7"
GPU_FAULT=opening node tests/browser/mobile/driver.cjs dist opening webgpu "Pixel 7"
GPU_FAULT=silent node tests/browser/mobile/driver.cjs dist blank world "Pixel 7"
GPU_FAULT=reject node tests/browser/mobile/driver.cjs dist rejected world "Pixel 7"
node tests/browser/mobile/driver.cjs dist slow first "Pixel 7" gl 3 12
WEBKIT=1 node tests/browser/mobile/driver.cjs dist safari first "iPhone 13"
WEBKIT=1 COLD_SHADER=5011 node tests/browser/mobile/driver.cjs dist cold webgpu "iPhone 13"
WEBKIT=1 GPU_FAULT=pipeline node tests/browser/mobile/driver.cjs dist blocked webgpu "iPhone 13"
WEBKIT=1 GPU_FAULT=fence node tests/browser/mobile/driver.cjs dist delayed webgpu "iPhone 13"
WEBKIT=1 GPU_FAULT=worker node tests/browser/mobile/driver.cjs dist workerfail webgpu "iPhone 13"
node tests/browser/mobile/driver.cjs dist handoff handoff "Pixel 7"
WEBKIT=1 node tests/browser/mobile/driver.cjs dist frame frame "iPhone 13" gl
DELAYED=1 node tests/browser/mobile/driver.cjs dist expired frame "iPhone 13" gl
node tests/browser/mobile/driver.cjs dist retry link "iPhone 13" gl
node tests/browser/mobile/driver.cjs dist grove worker "iPhone 13" "gl&skipmenu&preview&size=28.72&threaded"
node tests/browser/mobile/driver.cjs dist memory memory "iPhone 13" gl
node tests/browser/mobile/driver.cjs dist phone3000 late "iPhone 13" gl
WEBKIT=1 node tests/browser/mobile/driver.cjs dist webkit3000 late "iPhone 13" gl
node tests/browser/mobile/driver.cjs dist finale ending "iPhone 13" gl
node tests/browser/mobile/driver.cjs dist finalePixel ending "Pixel 7" ""
```

The default runs use the real renderer selection. The webgpu check requires WebGPU. A fresh COLD_SHADER number each run introduces the same tiny change to output colors on the main GPU and all shader workers, forcing a new compile for the affected shaders. GPU_FAULT can simulate an unresponsive adapter (init), blocked pipeline (pipeline), missing completion notification (fence), or blocked worker (worker). The first two cases verify a manual lighter-graphics retry. Only the browser test modifies GPU calls. Explicit gl cases cover compatibility with older browsers.

Arguments are the directory or standalone file, output prefix, case, Playwright device, query flags, CPU slowdown factor and download limit in megabits per second. Set `CORES=2` to override reported core count. CPU, bandwidth, multi-touch and heap checks rely on Chromium's debugging protocol. WebKit runs single-touch and saved-game cases. Browser emulation does not measure physical-device thermals or OS memory limits.

The late-game check uses a version 4 checkpoint from the automated marathon run `lensWhole`. Only the simulated world's version and game state were retained. The test packs it through the production save writer, taps Continue, aims the tool at fresh cake, takes one scoop, reloads, verifies the restored score and size, and takes a second scoop. It also counts page navigations and checks that supported mobile browsers released old mesh buffers at the deliberate reload.

The ending check uses the same simulated run at 4,052 scoops. Chrome holds a touch on the game canvas until the movie appears. Releasing that finger must leave the movie playing. A new tap should skip it immediately. Replay, Escape and activations without a pointer are tested separately.
