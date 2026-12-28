# First-person browser checks

Run these optional checks in the extracted project folder. They open the standalone files in an isolated instance of Google Chrome through Playwright. This requires a local Chrome installation. Screenshots, checkpoints and logs go in `tests/browser/` or to the terminal. No server or player save is needed.

```sh
npm ci
npm run build
npm run build:playtest
npm run build:neighbors
npm install --no-save --package-lock=false playwright
```

The default `npm test` runs in Node without a browser. It includes the opening clock, alien lip sync, guest gestures, globe seams and pointer capture guards. For the separate browser checks below, the game uses relative movement in frame mode and WebDriver sessions. The game ignores requests for mouse capture while the page is hidden, lacks focus or is leaving the film.

## Time to play

Run `node tests/browser/time-to-play.cjs` to open the standalone game in a temporary Chrome profile. The test clicks Play or Continue immediately and skips the optional birthday story. It reports milliseconds from file navigation to the menu and to an enabled camera after the GPU queue finishes, then measures 131 browser frame intervals through a turn.

To supply a town checkpoint, pass a JSON path containing `version` and `here` from the journey tests. For example, `node tests/browser/time-to-play.cjs tests/browser/tour_save25.json instant` tests an abrupt first turn. Omit `instant` for a gradual one. Set `BUILD` to compare a different standalone file. Keep the saved position, graphics backend, resolution and turn speed the same for both builds.

Pass `early` after a saved game's JSON path to press Continue as soon as the title appears. This checks the normal pointer, the menu lock, and whether the in-game timer includes the wait for the saved world.

## Large cuts on the starter car

```sh
node tests/browser/runner.cjs recut-car hood_ 1224 "skipmenu&threaded&quality=Quality" 30,wide,2 700
node tests/browser/runner.cjs recut-car first_ 1224 "skipmenu&threaded&quality=Quality" 30,wide,2,first 700
node tests/browser/runner.cjs recut-car roof_ 1224 "skipmenu&threaded&quality=Quality" 24,roof,2 700
```

The preview uses the red hatchback. It measures the pizza cutter at 14× on an untouched car, then repeats after the dessert fork has cut the same area. Each attempt must score and Undo must restore the previous count. The three comma-separated values set the number of small cuts, the target and the number of attempts. Choose `wide` to cut the car and ground together, `hood` to cut just the painted hood or `roof` to lift the carved roof.

The JSON report keeps every frame. Compare `maxGap` for the longest interval between frames, `maxStep` for the busiest simulation update and `take` for the initial press. All three measurements use milliseconds. Keep the first attempt separate to spot first-use shader costs.

## Birthday, title and co-op

```sh
node tests/browser/runner.cjs menu first_ 1280 "lite&threaded&shadow=2048" save 800
node tests/browser/runner.cjs prologue shots_ 390 "lite&shadow=1408" "" 844
node tests/browser/runner.cjs intro party_ 1088 "lite&threaded&shadow=2048" "" 680
node tests/browser/runner.cjs intro skip_ 1096 "lite&threaded&shadow=2048" skip 685
node tests/browser/runner.cjs intro still_ 1024 "lite&threaded&shadow=1728" reduced 640
node tests/browser/coop-transport.cjs
node tests/browser/coop-world.cjs
node tests/browser/coop-world.cjs --file
node tests/browser/coop-world.cjs --drop
node tests/browser/coop-world.cjs --patch=http://localhost:5173/
node tests/browser/coop-planet.cjs
node tests/browser/coop-lift.cjs
```

**menu** opens the title, takes a bite and reloads into Continue. **intro** checks the 42.8-second opening, all 13 captions, the pauses around the ultimatum, the return to the table and the timing of the neighbor’s line after the first live scoop. Press E during the opening to skip directly to the first scoop. **prologue** renders the party, abduction, briefing and return to the street at reproducible times. Pass a comma-separated list of seconds as the field after the flags to inspect specific frames.

**coop-transport** compares same-profile browser tabs and separate HTTP clients. **coop-world** checks ordered strokes, a disputed patch, leaving and rejoining, and the two personal saves. With **--drop**, the server closes both local connections during a third scoop. The host must reload with exactly two bites, the guest must have their original save and the host must be able to carry on alone. With **--patch**, the same steps run through Patch’s rooms: first serve the built game as `index.html` with `pch dev <owner/slug> <folder>`, and pass the address it prints. **coop-planet** moves four seats from the street to opposite sides of the globe. **coop-lift** looks at the host from the guest’s camera for two consecutive bites. Both cuts should be visible at release, the tally should change only at the swallow, and the spoken aside should play once. Add `--record` on macOS for a 60 fps movie. Run `node tests/browser/verify-clip.cjs tests/browser/two_room.mp4 room --audio` to inspect the encoded stream.

For **coop-ending**, use the two JSON files written by a full journey below. Set `CHECKPOINT` to a saved game between 88% and 100% eaten and `GUEST_SAVE` to an earlier checkpoint from a separate player. For example, replace the bite counts with those from your run.

```sh
CHECKPOINT=tests/browser/tour_save4003.json GUEST_SAVE=tests/browser/tour_save25.json node tests/browser/coop-ending.cjs
```

The host skips the championship while the guest watches through “Room for dessert?” Both players must get the same result. The host must be able to reopen the saved score and the guest must keep their own world. The co-op checks use disposable profiles and loopback addresses. No LAN exposure or persistent game server is needed.

## Championship ending

Run **ending** with an empty checkpoint field for a one-bite fixture. To inspect an actual completed score, replace `""` with the checkpoint prefix, such as `tour_save4009`, or a JSON path relative to `tests/browser/`. Frame mode leaves browser saves alone.

```sh
node tests/browser/runner.cjs ending champ_ 1152 "lite&threaded&shadow=2048" "" 720
node tests/browser/runner.cjs ending proof_ 1152 "lite&threaded&shadow=2048&proof" "" 720
node tests/browser/runner.cjs ending pick_ 390 "lite&threaded&shadow=1408&proof&times=stadium,12.33,flag,host,trophy,38.55,sun,logo,results" "" 844
```

The first command checks the announcement, waiter’s line, results, world summary, flavor book, Space to skip and reduced motion. It also checks that the score and active time stay fixed and that the results buttons fit in portrait and landscape. The `proof` flag saves stills only. Use `times` to select named stages or exact seconds from 0 through 50. The player visits them in time order.

For a movie on macOS, run both commands. Chrome encodes the game frames and `afconvert` encodes the game’s Web Audio mix. The capture hides the corner controls.

```sh
node tests/browser/runner.cjs ending movie_ 1440 "threaded&full&shadow=3072&record" "" 900
node tests/browser/verify-champ.cjs tests/browser/movie_ending.mp4
```

The 53-second movie contains 1,590 frames at 30 fps. The last 90 frames hold the completed score. The verifier checks frame count and rate, seeks through the scenes, compares the held frames and checks AAC decoding. Set `FRAME_DIR` to save decoded stills. To record at 60 fps, append `&fps=60` to the capture flags and pass `60` after the MP4 path when verifying.

## Characters and physical contact

```sh
node tests/browser/runner.cjs neighbors cut_ 938 "lite&threaded&shadow=1624" contact 586
node tests/browser/runner.cjs neighbors cast_ 1440 "threaded&full&shadow=3240" controls 900
node tests/browser/runner.cjs neighbors time_ 992 "lite&threaded&shadow=1664" live 620
node tests/browser/runner.cjs neighbors pose_ 380 "lite&threaded&clean&shadow=2056" "study:detail:0123:0.84:0:0.41" 300
node tests/browser/runner.cjs wardrobe picker_ 1480 "threaded&shadow=3088&full" "" 930
node tests/browser/runner.cjs wardrobe labpick_ 844 "lite&threaded&shadow=1728" preview 390
node tests/browser/runner.cjs wardrobe-live portraits_ 1460 "threaded&shadow=3184&full" live 912
node tests/browser/runner.cjs wardrobe-live fallback_ 1032 "lite&gl&threaded&shadow=1728" "" 646
node tests/browser/runner.cjs regional goals_ 1440 "threaded&shadow=3072" "" 900
```

**contact** checks all 56 character and tool combinations on a real street prop. The working edge must stay ahead of the grip and the grip ahead of the wrist through the cut. The piece on the utensil must match the removed geometry at separation, rise clear of the opening, then disappear at the mouth. **controls** tests camera movement, a half-speed replay at the same angle, a utensil swap queued during the bite, combined walking and eating, audio and screen sizes. **live** repeats interactions in real time. **study** makes frame sheets for any subset of the four rigs. The last three fields specify camera yaw in radians, tool index starting at zero and crop height in metres for the hand close-up.

**wardrobe** checks that first-person hands, cuffs, nails and footwear change with the selection. **wardrobe-live** checks composited character pixels, replay, responsive layouts, touch targets, reduced motion and the return to play. **regional** inspects the two ways to earn the tongs, spatula and melon baller. Supply `set_save1000` as the data argument to load the 20 Hz run described below after the carving fork unlocks.

To record a 25.5-second clip at 60 fps with the in-game foley, run both commands.

```sh
node tests/browser/runner.cjs neighbors take_ 1440 "threaded&shadow=3744&full&clean&record" movie 900
node tests/browser/verify-clip.cjs tests/browser/take_neighbors.mp4 neighbors --audio
```

For an uninterrupted look at the elbows, wrist and jaw, capture all four silhouettes from the side.

```sh
node tests/browser/runner.cjs neighbors side_ 1440 "threaded&shadow=3200&full&clean&record" profile 900
node tests/browser/verify-clip.cjs tests/browser/side_profile.mp4 profile --audio
```

To inspect the fingertips and leading edge from both sides, record the fork and spoon at half speed. Each camera move follows one continuous bite.

```sh
node tests/browser/runner.cjs neighbors grip_ 1280 "threaded&shadow=3200&full&clean&record" hands 800
node tests/browser/verify-clip.cjs tests/browser/grip_hands.mp4 hands --audio
```

## HUD and menus

```sh
node tests/browser/runner.cjs interface menus_ 1440 "threaded&shadow=3584" "" 900
node tests/browser/runner.cjs cake-counter slice_ 1216 "lite&threaded&shadow=1920" "" 760
node tests/browser/runner.cjs hud-bounds edge_ 1440 "lite&threaded&shadow=1760" "" 900
node tests/browser/runner.cjs hud-bounds phone_ 390 "lite&threaded&shadow=1760&touch" "" 844
node tests/browser/runner.cjs wheel wheel_ 1280 "lite&threaded&shadow=1920" "" 800
node tests/browser/runner.cjs touch-menu swipe_ 390 "lite&threaded&shadow=1760" "" 844
```

**interface** takes a bite, turns during the lift, spends and refunds a point, switches tools, opens all five tabs, checks sound and restart cancellation, then undoes the bite. **cake-counter** checks the discovery timing, artwork and cleanup on Undo. It checks the plated slice before and after eating red velvet and chocolate fudge, while the second bite is on the fork, and after two undos. **hud-bounds** checks wide counters, unlocks, crouch and long flavor names together across 28 viewport sizes. **touch-menu** taps each wedge on a simulated touchscreen, drags to the steel shovel, scrolls through the flavor book, spends and refunds a point at each of the six pins and rotates into landscape. **wheel** checks all five menus at 29 viewport sizes, including the hit areas of all fifteen wedges. It also checks keyboard selection, cancelled drags and locked tools.

The game already includes every menu image. To regenerate the cake slices after editing the recipes, or the clues after moving the street objects, run the relevant commands below and rebuild both HTML files. The clue camera uses the built game, so rebuild it before taking photos. The bake checks each center ray against the recipe and only saves the module when every photo matches. It uses 1× for the first twelve clues, then the size listed in `src/portions.js` for each further discovery. The camera can see distant targets for the book. Actual eating still requires walking up to the cake.

```sh
node tools/samples.cjs
npm run build
node tests/browser/runner.cjs flavor-photos photo_ 320 "quiet&threaded&shadow=2848" bake 256
npm run build
npm run build:playtest
```

## Atmosphere and the horizon

```sh
node tests/browser/runner.cjs altitude climb_ 1120 "threaded&shadow=3008&quiet" "" 700
node tests/browser/runner.cjs altitude fallback_ 944 "lite&gl&threaded&shadow=1800&quiet" "Street,Falls,High,Thin,Pacific,Horizon,Peak,Return" 590
node tests/browser/runner.cjs limb edge_ 1088 "threaded&shadow=2528&quiet" "" 680
node tests/browser/runner.cjs sky-film rise_ 1440 "threaded&shadow=3488&quiet&record" "" 900
node tests/browser/verify-clip.cjs tests/browser/rise_air.mp4 air
```

**altitude** checks that rendering preserves the player’s position, orientation and aim at every sampled height. **limb** takes a real ocean bite, looks across the cut from the other side and undoes it. Compare the Whole, Cut, Near and Restored frames. The blue glow should stay visible wherever intact ocean still forms the skyline.

**sky-film** records 16 seconds from the game camera. It uses the unsaved scale slider for the first 11 seconds, then walks and takes one bite at normal speed. Omit `&record` for a quick set of stills.

## Contact, carrying and eating

```sh
node tests/browser/runner.cjs cadence time_ 1280 "threaded&shadow=3072" "" 800
node tests/browser/runner.cjs pressure-guide guide_ 1280 "lite&threaded&shadow=1520"
node tests/browser/runner.cjs pressure-guide taps_ 928 "lite&threaded&shadow=1520&touch" "" 418
node tests/browser/runner.cjs pickup held_ 1024 "lite&threaded&shadow=1920&validated&hold&boost&turn" "1,0,61,1300,1020000,3370000"
node tests/browser/runner.cjs pickup press_ 1024 "lite&threaded&shadow=1888&validated&hold&boost&turn&render" "1,0,61,1300,1020000,1"
node tests/browser/runner.cjs swallow feed_ 1104 "lite&threaded&shadow=1920&validated&hold&boost&slowFrames" "1,61,1300,1020000,3370000"
node tests/browser/runner.cjs swallow phone_ 414 "lite&threaded&shadow=1664&validated" "1,61,1300,1020000,3370000" 828
node tests/browser/runner.cjs leverage wrist_ 892 "lite&threaded&shadow=1584"
node tests/browser/runner.cjs leverage touch_ 414 "lite&gl&threaded&shadow=1536&slowFrames&touch" "" 820
node tests/browser/runner.cjs interrupt cancel_ 1152 "lite&threaded&shadow=1832"
node tests/browser/runner.cjs street-sound walking_ 850 "lite&threaded&shadow=1840" "" 532
node tests/browser/runner.cjs menu-sound home_ 1180 "menu&threaded" "" 720
node tests/browser/runner.cjs foley studio_ 850 "lite&threaded&shadow=1840" "" 532
node tests/browser/runner.cjs hear listen_ 1152 "lite&threaded&shadow=1832"
node tests/browser/runner.cjs contact-strip press_ 1104 "threaded&shadow=2560" "dessert,plum"
```

- **cadence** uses the live browser clock, Web Audio and mouse events. It clicks, undoes, holds, undoes, then clicks the same headlight again. The JSON records frame intervals, tip deflection, indentation, how much of the rim was prepared in advance, release, contact with the mouth and the first score. Actual frame times depend on the machine.
- **pressure-guide** opens the first bite hints and help menu at different window sizes. The touch case also checks that the hints leave room for the crouch button.
- **pickup** measures contact on all fifteen tools during a turn. In the list of sizes, 1 starts at the car and 0 selects the cedar fence. It checks both arm lengths, wrist reach, at least one engaged path on the steel, and support by the actual blade or bowl. Add `&render` to check that the surface deforms and drawing leaves camera coordinates unchanged. The final 1 in the second run tests the first bite immediately after shrinking from continental scale.
- **swallow** follows the vertices of the cut from the original surface to the mouth. With `validated` it checks progressive separation, visibility near the camera, complete transfer, withdrawal and a single award. The first run holds at maximum upgrades and advances at 20 Hz. The second taps at starting ranks in portrait layout.
- **leverage** uses the same target four times per tool. Opposite drags before contact must give different volumes and wrist angles. Opposite drags with the steel already in the cake must change the lift without altering the cut. Every trial checks for a steady sight at contact, free movement after the lift and a single calorie award. The second command uses touch input and WebGL2 with 50 ms simulation steps.
- **interrupt** presses Z while reaching, pressing, separating, peeling, carrying, eating, withdrawing and after scoring. It verifies the original hit, material indices, camera and progression after each undo. A final fault test removes the food during delivery and checks that an empty fork can neither score nor trap the controls.
- **street-sound** isolates effects and checks grounded footsteps, stillness, turning, mute, resume and the street falling silent when you return home.
- **menu-sound** follows the real Web Audio sources through menu and gameplay clicks, right-drag, keyboard activation, touch, mute, hiding the tab and returning home.
- **foley** checks all fifteen tools against the real sequence of contact, puncture, cut, tear, mouth contact, withdrawal and swallow. It repeats the same bite to check variation, cancels a bite at lip contact, checks that muting kills the mix and records the next audible bite. The WAV and JSON use the same clock.
- **hear** renders three bites through Web Audio and compares sound levels with the timestamps of actual contact. **contact-strip** makes a sequence of stills and a JSON trace from the live meshes.

## Inspect the second forkful in slow motion

```sh
node tests/browser/runner.cjs close-up close_ 1440 "threaded&shadow=4096&record" "" 900
node tests/browser/verify-clip.cjs tests/browser/close_slow.mp4 close
```

The first click exposes the red velvet under the headlight. The second click is shown in one continuous take. Both cameras use the same optical zoom during drawing, then return to the original field of view. The recording plays all 240 simulation steps at 30 frames per second for a silent, quarter-speed view.

## Record the physical bite

```sh
node tests/browser/runner.cjs bite-film cut_ 1440 "threaded&shadow=3584&record" "" 900
node tests/browser/verify-clip.cjs tests/browser/cut_physical.mp4 bite
```

Six takes in Scale Test follow seven bites from the headlight to Earth. Every one of the 1,260 steps is captured at 60 frames per second. The recorder renders sound events against the simulation clock and checks their order and levels in `cut_sync.json`. It hides the HUD and changes the starting position and tool between takes. MP4 files with sound use macOS `afconvert` for AAC encoding. Drop `record` for still frames and a WAV file on other systems.

## Travel and bites

```sh
node tests/browser/runner.cjs scale measure_ 1232 "lite&threaded&shadow=2016"
node tests/browser/runner.cjs scale overhead_ 1232 "threaded&shadow=4096&clearAim" 1250,2600,25000,220000,3374990
node tests/browser/runner.cjs scale-ui controls_ 1224 "lite&threaded&shadow=2048"
node tests/browser/runner.cjs gpu limits_ 1136 "threaded&shadow=2340"
node tests/browser/runner.cjs crossing cross_ 1232 "lite&threaded&shadow=1904"
node tests/browser/runner.cjs lap lap_ 1192 "threaded&shadow=3584"
node tests/browser/runner.cjs earth drop_ 1040 "threaded&shadow=3328"
node tests/browser/runner.cjs live walk_ 1392 ""
node tests/browser/runner.cjs stance stance_ 1100 "lite&shadow=1700&threaded"
node tests/browser/runner.cjs grip fork_ 1100 "lite&shadow=1700&threaded"
node tests/browser/runner.cjs grip upgraded_ 1100 "lite&shadow=1700&threaded" cycle
node tests/browser/runner.cjs free-look turn_ 1152 "lite&threaded&shadow=1800"
node tests/browser/runner.cjs carry angles_ 1216 "lite&threaded&shadow=1840"
node tests/browser/runner.cjs turn-live captured_ 1440 "" hold 900
node tests/browser/runner.cjs turn-live preview_ 1232 "lite&threaded&shadow=2048" preview
node tests/browser/runner.cjs diagram panels_ 1216 "lite&threaded&shadow=1840"
node tests/browser/runner.cjs drawer drawer_ 1216 "lite&threaded&shadow=1840"
node tests/browser/runner.cjs play-card keys_ 1440 "" "" 900
node tests/browser/runner.cjs tools tools_ 1440 "threaded&shadow=3584&detail" "" 900
node tests/browser/runner.cjs sight lens_ 1440 "threaded&shadow=2048" "" 900
node tests/browser/runner.cjs support contact_ 1104 "lite&threaded&shadow=1880"
node tests/browser/runner.cjs support taps_ 1104 "lite&threaded&shadow=1880&tap"
node tests/browser/runner.cjs fits sizes_ 1440 "lite&threaded&shadow=1816" "" 900
node tests/browser/runner.cjs effect servings_ 1104 "lite&threaded&shadow=1856"
node tests/browser/runner.cjs porch porch_ 960 "lite&shadow=1700&threaded"
node tests/browser/runner.cjs perks perks_ 1248 "lite&shadow=1800&threaded"
node tests/browser/runner.cjs storage quota_ 1176 "lite&shadow=1760&threaded"
```

- **scale** measures the projected width of the 120 m neighborhood from the same spot at 16 sizes. It checks the camera, ground contact, radius and scene. At the final height, the street should occupy less than half a pixel at this window size. The second command hides the aiming dot for screenshots looking straight down at five heights. Check the corresponding `DISTRICT` lines for the projected distances between opposite road exits.
- **scale-ui** exercises the slider, watch button, eye-height display and world panel at ten viewport sizes from 320 to 1,224 px wide. It checks for clipping and overlaps even at the largest size and calorie totals.
- **gpu** records texture bindings across a large bite and checks the WebGPU limit of 16 fragment textures. The runner also rejects GPU validation errors from the browser console.
- **crossing** holds W while increasing size from 120× to 300,000×. It checks more than 2,600 positions on foot between the neighborhood, mountains, coast and global map. Each step must keep the same camera and lens, find ground beneath the player and match the distance walked along the sphere.
- **lap** holds W for a full circuit in Walk Earth. It checks the reference frame, position, direction, field of view, terrain contact and continuity of the camera, then looks down to check the shoes and the fork's reach.
- **earth** checks a forward scoop, a straight-down bite, a landing inside the hole, the walk out and Undo.
- **live** opens the scale test at its default quality, clicks Walk Earth, holds W for one circuit using the browser's normal animation loop, then looks down, eats and undoes the bite.
- **stance** alternates forward and downward cuts above the street at 14 sizes. It checks that a cut near the player's feet cannot carry them away from intact pavement.
- **grip** checks contact between the fork and cake at 63 sizes, including around the transitions from the garden to the forest and from the valley to the peaks.
- **grip** with the optional `cycle` argument spends all 48 points in the tool test, rotates through all fifteen utensils and takes a held bite at each size. You can also pass one specific tool ID from `src/cutlery.js`.
- **free-look** turns the camera between the lift and swallow with a captured mouse, preview pointer motion, touch, the right button and arrow keys. It checks that the fork stays loaded, the original target still determines the score and one bite produces just one credit.
- **carry** compares the same bite with and without a sharp turn at eight sizes, from the street to the last bite. It checks the landing point, score, volume, timing and heading, then looks up during a held stroke to confirm the next bite stops at empty sky.
- **turn-live** uses the browser's normal animation loop and a real mouse press. The first command holds the button through pickup. The second taps once with pointer lock unavailable. Both turn the camera during the lift, check for drift at the mouth, open the body diagram, buy and refund a rank, then spend the point on Arm. They reload the save to check the purchase and the original calorie total.
- **diagram** spends and refunds points, changes tabs, undoes a bite, checks all fifteen tools and tests leader alignment, keyboard access and compact layouts. Each visible pin must lie inside its own region on the side closest to its label. It checks that all six upgrade levels follow the player when tools change.
- **play-card** runs the headlight comparison in real time. It clicks Try all tools, selects the fork, taps Space, undoes the bite, presses Shift+1 and taps Space with the shovel. It checks the two volume and calorie totals, the aim after undo, and that Scale Test leaves browser saves untouched.
- **first-portions** taps the same headlight once with each of the fifteen utensils and checks the seed, amount, calories and visible drips on the ladle. Run it with standard motion enabled.
- **tools** checks locked and unlocked shortcuts, same-frame and queued switches, save restoration and actual metal contact. It compares all fifteen held strokes against one point on the car. The point must stay fixed after every undo. Add `detail` to see each casting at contact and the hole left by the cut.
- **sight** projects the actual steel in the resting hand at four sizes in eight windows. It checks for a clear center dot and tests that the wheel shows all 15 tools at their 13 distinct lengths at each size.
- **support** casts each deformed cake vertex against the actual metal after pickup, both steady and in a turn. At four player sizes, the six tools that carry cake on a surface must keep the food within 2 mm of it in the hand's 1× frame. The first command uses holds. The second taps once. The two forks and the tongs intentionally pierce or pinch the sponge and use the separate grip test.
- **fits** checks the body and tool layouts for overflow on phones, tablets, laptops and desktops.
- **drawer** uses the Scale Test controls and checks equipping, timed swaps, refunds, real contact, calories, and responsive layouts. The test also verifies that leaving the tool test restores the previous choices.
- **porch** checks that a crouching player can step out from under the projecting porch at almost five times starting size.
- **perks** spends all eight ranks in one upgrade, refunds one and buys a different perk. It checks the milestone display, pause, hold, release, a miss, and the small-screen menus.
- **effect** resets the scene between matched strokes and verifies that each tool and upgrade changes what the player actually lifts, how long the cycle takes or how far they walk. It writes the measured values to `servings_effects.json`. The Grip and Palate trials use identical first bites, then repeat in the same cavity or turn to a new flavor.
- **storage** simulates a failed save in its isolated profile. It checks that the warning is visible and that reloading restores the previous successful save.

## Full playthrough and reload

```sh
node tests/browser/runner.cjs journey tour_ 1008 "lite&shadow=1728&threaded&ahead&quiet"
node tests/browser/runner.cjs journey fast_ 896 "lite&shadow=1728&threaded&ahead&quiet&rapid"
node tests/browser/runner.cjs journey long_ 896 "lite&shadow=1728&threaded&ahead&quiet&rapid&repeat&depthFirst&fullHold&strong&early&still&kitchen&scenic&avenue&sixty"
node tests/browser/runner.cjs journey set_ 896 "lite&shadow=1728&threaded&ahead&quiet&rapid&repeat&depthFirst&fullHold&strong&early&still&kitchen&scenic&avenue"
node tests/browser/runner.cjs journey taps_ 896 "lite&shadow=1728&threaded&ahead&quiet&rapid&still&kitchen&scenic&avenue"
node tests/browser/runner.cjs journey exit_ 896 "lite&shadow=1728&threaded&ahead&quiet&rapid&repeat&depthFirst&fullHold&strong&early&still&kitchen&street"
node tests/browser/runner.cjs journey direct_ 896 "lite&shadow=1728&threaded&ahead&quiet&rapid&repeat&depthFirst&fullHold&strong&still&early&rush"
node tests/browser/runner.cjs journey switch_ 896 "lite&shadow=1728&threaded&ahead&quiet&rapid&repeat&depthFirst&fullHold&strong&early&still"
node tests/browser/runner.cjs journey honey_ 896 "lite&shadow=1728&threaded&ahead&quiet&rapid&repeat&depthFirst&fullHold&early&still"
node tests/browser/pacing.mjs tour_ fast_ long_ set_ taps_ exit_ direct_ switch_ honey_
node tests/browser/party-pacing.mjs tests/browser/set_.json
node tests/browser/by-scale.mjs tour_ fast_ long_ set_ taps_ exit_ direct_ switch_ honey_
node tests/browser/runner.cjs reassign pins_ 1440 "threaded&shadow=3072" switch_save650 900
node tests/browser/runner.cjs revisit reload_ 992 "lite&shadow=2048&threaded" tour_,25,650,3000
node tests/browser/runner.cjs rebuild compare_ 992 "lite&shadow=2048&threaded" long_,250,1500,3000
node tests/browser/runner.cjs resume continue_ 1328 "lite&threaded&shadow=2056" tour_save3000
node tests/browser/runner.cjs profile profile_ 1104 "lite&shadow=1920&threaded" tour_save3000
node tests/browser/runner.cjs session live_ 1112 "lite&threaded&shadow=1728" set_save1500
```

Each journey plays from the starting car to the last bite, spends upgrades, checks for a single scene and camera, undoes the finish and takes the last bite again. These tests can take several minutes apiece. Append a short attempt limit such as `100` to a journey command for a smoke test.

Add `&timings` to the journey flags to log synchronous steps that take over 65 ms on the host. Each `FRAME` line includes the bite counter, method and elapsed milliseconds. Nested calls can appear together, so their times can overlap. The counter advances at the swallow. A slow cut after 100 swallows belongs to bite 101. These readings use real time and are separate from the player's simulated clock.

The first route mixes upgrades. The second prioritizes Jaw and Wrist with short rests between clicks. The `kitchen` routes use the number keys to equip earned tools. The `long_` and `set_` routes prioritize Jaw and Arm, hold Space and follow the street to the fields at 60 and 20 simulation steps per second. The `taps_` route takes individual bites, prioritizes Jaw and Wrist and also follows the street into the fields. The `street` route leaves earlier, after the carving fork. The `rush` route tries to leave town immediately. The last two use 20 steps per second with and without manual tool switches. Remove `quiet` to render the scale checkpoints. The player spends points after swallowing and equips only earned tools.

**reassign** loads the 650-bite checkpoint from a tool switching route in a separate profile. It refunds ranks, clicks the actual jaw, left wrist and leg, checks the measurements before and after each purchase and reloads the save. The test compares calories, levels, remaining points, equipped tool and all three diagram measurements after reloading.

The routes use ordinary inputs and the actual cuts, movement, upgrade costs and tool animations. They advance the game clock in steps no larger than 50 ms, draw selected checkpoints and let the worker finish between simulation steps. The `seconds` value in each summary is simulated active play time. Time for reflection, menus, machine-specific stalls and reading the upgrade cards is excluded. The measured duration depends on the route. These tests check the two-hour target without enforcing a timer in the game.

`pacing.mjs` takes the prefixes of completed journeys. Compare `set_` and `taps_` to see how holding and single taps play out with the appropriate tools. The `longestGap` column measures the longest wait between body points. The `last8` column counts points earned in the final eight minutes. Older runs report the point on the same bite when the automated player spent it. It compares their milestone timings, confirms every bite and upgrade is accounted for and writes and reads each entire game with the real save code, using an in-memory store.

The `by-scale.mjs` script measures the first successful bite beyond the town boundary, the first vanilla bite on a snowy summit if one occurs and the first strokes spanning 200 m, 1 km, 100 km and 1,000 km. It compares the clock with the in-game records and reports time in town separately from first exit.

The last five commands reopen real checkpoints. **revisit** compares the camera and five rays into the restored cuts, attempts another bite when in reach, then reloads the saved pages. It accounts for the brief rise and fall of the camera during a step. **rebuild** compares sequential and parallel recovery of the same save. It checks the geometry of every surviving cavity, five rays, body size, tool, upgrades and score. **resume** continues an unfinished run, checks the world and upgrade panels, undoes a bite and resets the game in the isolated browser. **profile** measures rendering and ray tests looking down and ahead. Use the same checkpoint prefix you used for the corresponding journey.

**session** resumes the 20 Hz nine-tool route at 1,500 bites. It refunds an owned rank, spends the point in another skill, switches between the cake server and carving fork, walks while holding Space through the next save page and checks that the time and progression stay in sync with the browser's live animation loop. It then undoes six bites, takes another bite and reloads the save. This check uses several minutes of real time.

To repeat the last few dozen cuts, choose a checkpoint where roughly 1% of Earth has been eaten. The exact count changes with the route. For example, the 20 Hz nine-tool run reached this checkpoint after 3,972 bites.

```sh
node tests/browser/runner.cjs last-stretch landing_ 896 "lite&threaded&shadow=1728&ahead&quiet&rapid&repeat&depthFirst&fullHold&strong&early&still&kitchen&scenic&avenue&timings&landings" set_save3972
```

**last-stretch** restores that save, records each grip and repeats the search for a foothold on the remaining cake whenever a cut goes all the way through. The two results must agree. The output includes every landing direction and the time the search took. The test also undoes the final bite and checks that eating it again works.

To check the ending, use the last checkpoint from a completed journey that spent all 48 points. Replace the bite count below with the one printed for your run.

```sh
node tests/browser/runner.cjs finale results_ 1440 "threaded&shadow=2560" set_save4009 960
```

**finale** loads the completed world from browser storage. It checks the score, time, tool and flavor totals, the full body diagram and the world summary. It also checks that the results buttons remain reachable in portrait and landscape.

## Capture free look and the upgrade screen

```sh
node tests/browser/runner.cjs look-film first_ 1440 "threaded&shadow=3584&record&audio" "" 900
node tests/browser/verify-clip.cjs tests/browser/first_look.mp4 look --audio
```

The 15-second take keeps one camera. It turns away from the headlight while carrying cake, spends the first point on Jaw and returns to the car with the butter knife. A drawn pointer tracks the mouse because the recording excludes the operating system cursor.

## Compare the tools

Record six cuts on the same headlight in unlock order, from the steel spatula through the ice cream scoop. This 18-second clip holds the aim, body size and upgrades constant.

```sh
node tests/browser/runner.cjs sampler six_ 1600 "threaded&shadow=3584&middle&record&audio" "" 900
node tests/browser/verify-clip.cjs tests/browser/six_tasting.mp4 middle --audio
```

For a longer tour and a side-by-side comparison, run the following commands.

```sh
node tests/browser/runner.cjs sampler gear_ 1440 "threaded&shadow=3584&record&audio" "" 900
node tests/browser/verify-clip.cjs tests/browser/gear_tasting.mp4 gear --audio
node tests/browser/runner.cjs sampler pair_ 1440 "threaded&shadow=3584&compare" "" 900
```

The 40-second recording uses ten takes in Scale Test. The fork, knife, server and shovel hit the same headlight. The test checks the first cut seed and volume, metal contact on every bite, and the second stroke with the tongs, spatula and shovel. The tool comparison and free look recordings use real gameplay, a presentation overlay and the game audio. Omit `&audio` and `--audio` for a silent capture.

The last command makes `pair_compare.jpg` from two first-person frames at the same moment in the lift. It checks the aim point and seed, then reads tool lengths, volumes and calories from the two runs.

Regenerate the transparent menu portraits and the comparison plate from the models with the following commands. The catalog uses one common scale across the set.

```sh
node tools/portraits.mjs
node tools/portraits.mjs --catalog
node tests/browser/runner.cjs lineup tray_ 1600 "" "" 770
```

## Capture a walk

```sh
node tests/browser/runner.cjs film walk_ 1536 "threaded&shadow=4096&record"
```

This creates `tests/browser/walk_walk.mp4` using Chrome's WebCodecs H.264 encoder. The first 23 seconds accelerate growth over the lane. The readout gives eye height at every frame. The rest shows walking and eating at the normal game speed for that size. Use `samples` in place of `record` for a shorter visual check. The recording hides the menus and has no sound.

To capture just the continuous trip from Sycamore Lane back to Sycamore Lane, use the following command. It holds W at the normal walk speed and looks down a few times to show the terrain underfoot.

```sh
node tests/browser/runner.cjs circuit full_ 1280 "threaded&shadow=4096&record"
```

Look for `tests/browser/full_circuit.mp4` and the still frames alongside it. The distance counter integrates changes in the local up vector along the reference sphere. The final position is measured against the original starting point. To check the duration and seek to nine frames in each recording, run the following commands.

```sh
node tests/browser/verify-clip.cjs tests/browser/walk_walk.mp4
node tests/browser/verify-clip.cjs tests/browser/full_circuit.mp4 lap
```
