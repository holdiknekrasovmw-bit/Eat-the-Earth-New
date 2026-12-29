---
kind: game
engine: three.js
---

# Eat the Earth · True Scale

It’s your birthday on Sycamore Lane. You ask your neighbors to save you a piece. A flying saucer blots out the sun and snatches a striped party hat. A neighbor tries to catch you as the beam pulls you up.

Two aliens have turned Earth into cake. One gives you the job of eating the whole thing. The other has a fork ready in case you can’t.

Start beside the red hatchback on Sycamore Lane. Follow the same car, its street, the bend in the river and the Pacific coast as you grow. The neighborhood is 120 by 180 metres. The planet is 12,742 km across. Walk straight ahead at full size and you can circle Earth and arrive back above the same houses.

## Remix Eat the Earth

This is the source for [Eat the Earth 1.2.41](https://patch.gg/play/jakey/eat-the-earth) by [@jakey](https://patch.gg/jakey). You can remix it on Patch under the [Patch license](LICENSE).

Use **Remix** on the game page, or run `pch remix jakey/eat-the-earth` and clone your new project with `pch clone`. In the cloned folder, use Node.js 24 and npm.

```sh
npm ci
npm run build
```

Open **The Earth Is Cake - True Scale.html** to play. To build the web version, run `node build.cjs --web dist`. Serve the contents of `dist` over HTTP. From your own remix, `pch init --files dist` creates a release configuration for that project.

For a first change, try the utensil progression in [src/cutlery.js](src/cutlery.js) or the cake recipes in [src/recipes.js](src/recipes.js). Rebuild to see your changes. The [build guide](#build) covers the scale preview and tests. Third-party notices are in [licenses](licenses) and [the Outfit font license](src/interface/outfit-OFL.txt).

## Play

The title shows Earth as a rotating layer cake. With reduced motion enabled, the globe and its surroundings stay still.

Open **The Earth Is Cake - True Scale.html** in a desktop browser with graphics acceleration. Chrome with WebGPU is the primary target. Three.js can fall back to WebGL2. All three HTML files include the engine, physics, textures and workers and work offline.

Choose **Play** for the 42.8-second birthday scene, or **Continue** to return to a save. You land back at the birthday table and ask “What the hell just happened?” before following your neighbor’s gaze to the street. If your first scoop takes a piece out of that car, its owner objects. **Esc** skips to the street. A click or **E** can skip straight into your first scoop. The game only requests mouse capture when you click during live play. **M** toggles sound without skipping. Dialogue is captioned. Reduced motion switches to fixed views of the action and keeps the interface still.

The opening pauses when the tab is hidden. It adds no time, scoops or calories to the run. Three changes in size prompt brief remarks as you play.

A fresh run is tuned for at least two hours of active play. Your route, your cuts, upgrades and time spent exploring affect the length. You can finish as soon as you eat the last piece. The top bar tracks the next upgrade while the world panel shows how much of Earth you have eaten. This fraction stays tiny for much of the game, then grows quickly once a single scoop spans a continent.

| Control | Action |
| --- | --- |
| Click or tap E | Scoop at the center dot |
| Hold the mouse button | Lift a thicker piece of cake |
| Hold E | Scoop repeatedly. Release to finish the current scoop. A miss stops the sequence. |
| Hold and drag | Steer the cut. Once the cake lifts, drag to turn the view. |
| Move mouse | Look around after the first click |
| Right drag or arrow keys | Look around without scooping |
| W A S D and Shift | Walk and run, including while eating |
| Space | Jump. You can steer in the air and land on nearby surfaces. |
| C | Crouch to reach low surfaces or stand back up |
| Z | Cancel a scoop or undo a recent solo swallow |
| M | Toggle sound |
| P | Choose a neighbor and see them use the equipped utensil |
| U | Open the body diagram and spend or refund points |
| Q or Shift+Q | Cycle forward or backward through owned tools |
| 1–9, 0, Shift+1–5 | Equip a particular tool. An active scoop finishes first. |
| F | Open the tool wheel |
| B | Read the flavor book |
| G | View the world summary. Open Widest piece for time in town and first crossings. |
| H | Show or hide help |
| Esc | Pause and release the cursor. Press again to resume. |

## Play together

Two to four people can share one Earth. Choose **Co-op → Host a game**. The host can continue an existing Earth. A guest keeps their separate solo save.

- To try two seats on one computer, open the same HTML file in two tabs of one browser profile. Join the host’s six-character room code in the other tab.
- To use separate devices, the host needs Node.js and a trusted local network. Use [the launchers](HOW%20TO%20PLAY%20TOGETHER.md) or run `node server.cjs --lan --open`. Give friends the invite link. Only the host runs the server. A browser can use WebGL2 at a local network address where WebGPU is unavailable.
- Return with the same launcher, address and browser profile to resume. Direct files and the server have separate browser storage. A room code only lasts for the session.

The host saves the shared cuts, growth and progress. Everyone chooses their own character and tool. Each piece counts toward calories once. The shared total unlocks tools for everyone. Growth adjusts as players come and go. Adding a player never changes size on the spot. The extra growth cost tapers off near the planet’s final layers. Friends can scoop from different spots at the same time. If both reach for the same spot, only one fork gets it. Shared swallows cannot be undone.

## Leaderboard

Open the trophy on the home screen, choose **Leaderboard** in Settings, or open it from the results. Each board shows the fastest 50 players and your own best time and rank. Only active play counts. You can pause, save, and continue later.

Finish Earth while signed in to Patch to rank. A run with any shared scoop counts as **Co-op**, even if the host finishes alone later. Everyone playing together at the finish gets the host’s time. **Solo** and **Co-op** records are independent. Guests can sign in from the board after finishing. A new game keeps your records.

Already finished? Open the title screen in the same browser and profile you used to play. While signed in, you’ll automatically submit the time from a completed save with a full timer. The host keeps the shared world. Older guest visits can count only if the guest’s own browser kept a finish time. If you played signed out and started over, open the matching board and sign in. Choose **Submit** if you see your saved time there. Only your fastest time on each board counts.

The standalone build keeps times on the device. For a Patch remix, [leaderboards.json](leaderboards.json) defines the two player-submitted stats. Merge these with any existing stats on your project before running `pch game settings owner/slug --stats leaderboards.json`. Patch archives stats omitted from that file. Use `pch dev owner/slug dist --no-push` to test with sandbox players.

## Language, graphics and music

Choose **New game** below Continue or See results on the home screen, or in **Escape → Settings**, to start again. Cancel keeps your current run. Confirming replaces the save, including any completed result, while keeping your character, language, audio and graphics preferences. Leave a co-op room before starting a new game.

Choose **Language** for English, Spanish, Brazilian Portuguese, French, German, Italian, Polish, Russian, Japanese, Korean or Simplified Chinese. The menus, subtitles and hints follow your selection. Spoken dialogue stays in English.

**Graphics** opens from the title screen or **Settings**. **Auto** adjusts resolution, shadows, effects and grass density as you play. It remembers a stable setting on this device. The percentage beside the render size shows the current scale. Choosing a manual preset or your own settings turns Auto off. You can switch it back on in the same panel. **Balanced** renders at 85% resolution and **Performance** at 70%. Adjust individual settings for a custom mix. The choice stays on this device. To start in a specific preset before the first draw, append `?quality=auto`, `?quality=balanced`, `?quality=performance` or `?quality=quality` to the game URL. This overrides the stored preference for the current launch. Select **Apply** in the graphics panel to save a change.

**Continue** reuses parts of the street and props that this browser has already rebuilt. The cache fills in the background. A new device or a browser that has cleared the cache needs to rebuild the scene from the saved game. On smaller devices, old cuts in long saves use fewer triangles inside the cake. Their outlines, scoring and collision checks stay the same.

On the home screen, a quiet piano and marimba loop accompanies the rotating Earth. If your browser starts silently, click or tap the globe. Use the speaker button or press **M** to mute or restore all sound. The setting follows you into the game and back home.

The bassoon on Sycamore Lane sounds like it has a question. The clarinet takes its time answering. Walk to the valley or grow above the rooftops to hear how the nine pieces change with your surroundings and size.

## Reading the HUD

The ring around the aiming dot appears when cake is within reach. The top left shows your calories, size and progress toward the next upgrade. The slice beside your calorie count changes to the last flavor you swallowed. Undoing a scoop restores the previous slice. The tool in hand and the next unlock sit in the lower left. The lower right keeps the flavor count and unspent points visible. A soft chime marks the first taste of a new flavor. Its slice appears near the book for two seconds, or below Pause on a short screen. Reduced motion keeps the plate still. Later scoops use the short message at the bottom. Calories arrive after swallowing.

**Body**, **Tools**, **Flavors**, **World** and **Settings** open over your paused view. Press **Esc** to open **Settings**, then choose **Controls** to see the keys. Press **Esc** to go back to Settings and again to resume. On touch screens, use the left side to walk and the right side to look. Tap to scoop at the dot. Swipe to turn through the flavor book. Tap a utensil on the wheel, or slide from the center and release. On small screens, use the two groups above the anatomy diagram to switch between all six upgrades. Each group places its three pins on the side nearest the text.

The flavor book has twenty photo clues. Twelve flavors are in town from the start. The other eight show the size you need to reach them. At 3.75× try a fresh patch of the main street, then at 6.25× scoop a piece from a front lawn. Look farther afield as you grow, from farm fields and snowy peaks to the open ocean and continental plains. A slice replaces each photo when you taste that flavor. Old cuts keep their original filling.

The globe in World uses your current coordinates, even after you walk away from the original street. Select **Widest piece** for the timing of each width milestone.

## Characters

Press **P** or choose **Character** in **Settings** to play as Hal, Nia, Mack or Dot. Select a neighbor again after they finish eating to replay it. The picker uses your current utensil, leaves your progress untouched and shows portraits when reduced motion is enabled. Each neighbor has their own hands, cuffs and footwear. All four share the same gameplay measurements.

Open **The Earth Is Cake - Neighbors.html** to compare the full characters. Press **M** or click **Mailbox** to see a complete cut, lift and swallow. Drag or use A/D to rotate, Z to zoom and R to face forward. **Shift+M** replays the mailbox cut at half speed and keeps your view. A utensil change during a scoop queues up for the next one. Use **W** to walk, **Space** to taste a piece and **1–9**, **0** and **Shift+1–5** to change tools. **H** hides the controls and **S** toggles sound. This is a local view of the same characters you see in co-op. Each cut starts with a fresh mailbox and the preview never writes to the player's save.

## The first scoop

Tap the seam on the headlight to take a quick scoop. Hold the mouse button for a thicker piece. A small drag before the points land changes the cut angle. Rock the handle while the tip is planted to change the leverage. As soon as the cake comes away, the same drag turns the view. A held stroke gives you a little longer to inspect what you picked up.

Try the exposed red velvet on the second scoop. It offers less resistance than the coating. The steel flexes very slightly as you press, the wrist yields against the pull of the cake, and the edge springs back when the last strands part. A spoon carries the cake on its bowl. A fork pins it with its tines. If you skim air, aim again at the solid edge. Only a swallowed piece awards calories.

## Tools

Each utensil unlocks at a total calorie count. Every scoop you eat anywhere on Earth adds to the same counter. You can keep using your favorite tool. In co-op, everyone contributes to the same total. The next tool and its target appear below the tool in your hand. A gold dot marks a new unlock. Press **F** to inspect it.

Press **F** to open the tool wheel. Click a wedge, or hold in the center and drag to a tool. Use the arrow keys to inspect any tool and Enter to equip an unlocked one. The steel, teal enamel and narrow brass collars match the original fork. The length beside the selected utensil follows your growth. Try pressing **Z** after the first swallow, switching to the butter knife and comparing the next scoop at the same spot.

| Key | Tool | When available | Cut |
| --- | --- | --- | --- |
| 1 | Dessert fork | Start | Pierce and pull |
| 2 | Butter knife | Start | Shallow ribbon, 33% wider |
| 3 | Tablespoon | 25K calories | Oval scoop, 28% faster |
| 4 | Cake server | 125K calories | Slice, 25% wider |
| 5 | Carving fork | 2M calories | Two long tines, 70% deeper on a hold |
| 6 | Serving tongs | 6M calories | Hinged jaws, 32% faster in exposed cake |
| 7 | Steel spatula | 20M calories | Flat slab, another 15% wider on a repeated flavor |
| 8 | Melon baller | 52M calories | Twist a round ball out of the cake |
| 9 | Ladle | 140M calories | Watch the filling drip off the rim. Gain 27% width on water, blueberry or a flavor change |
| 0 | Pizza cutter | 450M calories | Hold and walk forward to cut a long strip |
| Shift+1 | Steel shovel | 2.5B calories | Dig 30% wider into exposed cake |
| Shift+2 | Ice cream scoop | 23B calories | Roll a large scoop into the bowl and release it with the lever |
| Shift+3 | Whisk | 400B calories | Whip the sponge into the wires and lift it with the frosting |
| Shift+4 | Star cookie cutter | 4T calories | Stamp out a five-pointed star and lift it whole |
| Shift+5 | Golden fork | 150T calories | Tear out a chunk with four deep grooves |

The tablespoon and cake server equip as you unlock them, unless you have already chosen a tool yourself. The server is a good choice for single taps. Hold with the carving fork to go deeper. Use the spatula as you work through a stretch of the same flavor, then try the ladle when you reach water. Body size still determines when you earn upgrade points.

**Returning players** keep previously earned tools, their equipped utensil and the original cuts. The four changed shortcuts are **8** for the melon baller, **9** for the ladle, **0** for the pizza cutter and **Shift+1** for the shovel.

## Grow and save

Growth follows the volume swallowed. The first scoop anywhere earns one point. Another 47 come from size milestones. At ten times your starting size you have earned 16 points. By 65× you have earned 34. The last one arrives at 900,000×, while there is still time to use it. Press **U** and click the highlighted part of the diagram or **+** beside its label. Choose **−** for a free refund. All 15 tools share these upgrades. Your widest piece is recorded in the World panel.

At 2.7× you can spend a third point on a single body part. At 2.74× you have six points in total. In a solo game that happens around 82,400 calories. Try three ranks of Jaw and three of Wrist, then switch between the tablespoon and the cake server at 125K total calories. Earlier saves keep their choices and automatically receive any newly earned points.

The controls stay in place while their icons respond to a press. A swallow briefly highlights calories and any new point. Buying a rank highlights its part of the diagram. Refunding a rank clears a mark on the track. In the tool wheel, the center shows the tool under inspection and the pink highlight stays on your equipped tool.

- **Jaw** makes each piece wider. One point gives you 9% more width across a surface, such as the hood of a car. The maximum is 36%.
- **Wrist** speeds up scooping and swallowing by up to 48%, so you can scoop again sooner. **Legs** speeds up walking, running and crouched movement by up to 108%.
- **Arm** lets you lift a thicker piece from the same spot. The first rank gives 15% more depth on a tap and 18% more on a hold. The maximums are 60% and 72%. Tool reach stays the same.
- **Grip** gives up to 72% extra depth when you aim at the exposed layers inside an existing hole.
- **Palate** widens the first scoop of a different flavor by up to 24%. If you eat chocolate, lemon and lemon again, only the first lemon piece gets the bonus.
- The first two ranks are open from the start. The other six become available at 2.7×, 5.25×, 11×, 24×, 65× and 145×.

The main game saves your character, scoops, tool choice and upgrades in browser storage. Reopen the same file in the same browser profile to continue. Reloading thousands of cuts can take a little while. The game warns you if storage fails. Undo remembers up to 32 recent scoops in this session. It reverses any automatic tilt from growing while keeping deliberate turns and movement. Reset replaces the current run after confirmation.

The **One Planet** prototype keeps its own saves. Its 24 km globe puts the same cut at a different location, so this edition starts fresh. You can still open the original file to continue that game.

Active time starts when you move or eat, pauses in menus and hidden tabs, and stops counting after 12 seconds of inactivity. Undo keeps the time played. Your time in town tracks where you stand. Earlier True Scale saves retain all cuts, spent ranks and upgrade credit. The version 4 loader converts points earned from former collectibles to credit and restores the recorded time of your first snowy summit. If a previous crossing has no timestamp, its label reads Reached. The town clock for an older save counts time since the update.

## Check the scale

To see the sky change, stop above the mountains and look just above the ridgeline. As you grow, the clouds pass below you, stars come into view and a blue edge forms where the ocean meets space. Walk or look around to follow that edge from coast to coast.

**The Earth Is Cake - Scale Test.html** is an unsaved sandbox. Choose **Watch** for a 40-second continuous rise, or drag the slider. Watch the district shrink to a few pixels in the valley and disappear along the coast. The camera stays over the same spot. The size multiplier drives appetite, stride and reach. Eye height shows the actual distance from the ground to the camera as your stance changes.

Select **Play here** at any size. The preview leaves the cake intact until you take a scoop. **Walk Earth** puts your feet on the starting street at the size reached on the last scoop of a normal game. Look down at the coast between your sneakers. Hold **W** to walk around the planet in about 39 seconds at that size. Aim a little ahead to scoop the surface and stand on the rim. Aim straight down to drop into the exposed filling and walk up the side to climb out. Press **G** and choose **Change starting size** to return to the slider.

To compare a fork and a shovel at 1×, select **Try all tools** and **Keep eating**. Tap E once at the headlight. Wait for the hand to come back, press **Z** to undo, press **Shift+1** for the shovel, and tap E again at the same spot. Compare the exposed sponge, the piece on the utensil and the calories awarded at the swallow. A clean first tap with the dessert fork at the standard starting angle takes about 92 cm³ of red velvet and earns 31 calories. With the steel shovel at that same point you get about 529 cm³ and 176 calories.

Choose **Try all tools** on the size slider or in the Body or Tools tab to try all 15 tools with 48 points. **Exit tool test** restores your previous selections. The preview leaves the main save alone.

## Build

Use Node.js 22.14 or newer and npm. Run these commands from the extracted folder.

```sh
npm ci
npm test
npm run build
npm run build:playtest
npm run build:neighbors
```

The build commands create three standalone HTML files. The maps, fonts, cover, tool portraits and flavor images are included. The original filenames and save key remain unchanged. Run `node tools/portraits.mjs` after changing a utensil model. See [Browser checks](tests/browser/README.md) for the flavor images and [Rebuilding the scenery](tools/README.md) for optional texture tools and data credits.

The score and menu headings use Sycamore Bake, a set of original letters and numbers drawn for the game. The outlines live in `tools/bake-lettering.py`. To edit them, install fonttools and brotli in a Python environment, run `python3 tools/bake-lettering.py`, then rebuild all three files. The compiled font is included for ordinary builds. The smaller text uses Outfit under the SIL Open Font License. All three files include its license from `src/interface/outfit-OFL.txt`.

Character shapes and clothing are in `src/figure-*.js`. The shared skeleton, walking, gestures, tool reach and street preview are in `src/neighbor-*.js`. After editing a face or an outfit, run `node tools/occlusion.mjs` to rebuild local contact shadows, then `node tools/standees.cjs` to update reduced-motion stills. Both commands accept an optional character ID such as `nia`. The latter needs Playwright and Chrome. These assets are already baked for normal builds.

The globe in `src/location-chart.js` projects the land outlines in `src/coasts.json` onto an orthographic view. It only draws when you open World.

## How contact works

- **Reach and pressure.** `arm.js` fits a 312 mm upper arm and a 269 mm forearm to the active handle. The straight distance between the shoulder and wrist stays within 424 mm at starting size. `fork.js` and `flatware.js` sample four paths on the metal, including the moving jaws of the tongs. `pressure.js` combines measured insertion, the shape of the tool, the firmness of the press and the resistance of the flavor. Exposed filling yields earlier.
- **Soft surfaces.** `impression.js` refines just the triangles under the steel and moves them as the points press. A short crease follows the coming cut. While the fork is pressing, the game prepares the rim of the hole in stages. It checks the contact point again when the piece breaks free, in case the object moved. The new edge flexes with the load on the fork. The original triangles are restored after each draw, including interrupted draws. `crust.js` and `terrain-cut.js` continue cutting icing on older patches after the intact layer at that spot has gone.
- **Separation and carry.** `sponge.js` checks the metal against the actual triangles. For a very thin surface the hand can ease back along the same stroke to find contact. Bonds along the tear stretch and break irreversibly. Their pull feeds the wrist spring. `cradle.js` seats food on the metal of a blade or bowl. Original coordinates keep the cake texture in place during deformation. `crumbs.js` handles loose flakes, thinning strands and traces left on the utensil.
- **Eating and scoring.** `mouth.js` models an opening below the eyes in head space. It guides the loaded tool from the measured shape of the bite and compresses the front and trailing edges in sequence. `taste.js` waits for contact, transfer of the full piece and withdrawal of the tool before recording volume. An interrupted transfer restores the original cut and releases the hand. For playability, the largest portions compress to fit the hand and mouth. Their original edible volume still determines calories and growth.
- **Landing after a deep bite.** If the cut goes through the ground, `topography.js` finds the nearest suitable surface on the remaining cake. A representative triangle in each patch sets a lower bound for the search. This skips thousands of small old cuts without changing the winning face. Temporary dents keep the cached volume and footing when their original triangles return. A real change still forces a fresh measurement.
- **Feedback.** `src/bites-sound.js` draws on 53 edited ElevenLabs effects in `src/foley.js`. Contact with the surface, penetration, release, mouth contact, withdrawal and swallowing each trigger their own sounds. The mix follows the tool, filling and volume of the bite. Footsteps follow distance walked on solid ground. Co-op places nearby effects in the direction of the other player. Reduced motion softens the wrist arc and disables the lean.

This is a real-time approximation using a cut mesh, local deformations, springs and constraints. The mouth stays outside the first-person field of view. There is no separate facial animation or full volumetric simulation of the cake.

## Story and shared play

- On the final bite, `src/ending.js` plays one 50-second film. `src/championship.js` directs the arena, contestants, prize and dessert service with the same clock as the voices and captions. Enter, Space, Escape or a tap cuts to the results. **Replay ending** plays the scene from the score, including on a finished save. Reduced motion starts on the score. In a room, each player controls their own playback.
- The wide shot renders the stadium at full resolution. For close-ups, `src/champ-lens.js` renders the stands separately so the portrait blur stays behind the performers. The Golden fork in `src/champ-fork.js` shares its casting with the one in play. The stereo score starts at time zero. `tests/championship.test.mjs` checks the musical cues and the contact of all four tines with the Sun.
- `tests/browser/README.md` includes the end-to-end score checks, co-op test, frame previews and video export.

- `src/birthday-film.js` directs the opening on Sycamore Lane. `src/film-timing.js` maps each shot to the action and selects fixed views for reduced motion. `src/party-film.js` seats the other three characters across the table. `src/party-hat.js` fits each paper hat to the animated hair, including the party hairstyles for Hal and Nia. The beam lifts a guest’s striped hat and drops it onto the smaller alien. When you land back at the table, the candle is still burning. `src/film-lens.js` follows the focus of each shot and lights the scene when the ship arrives.
- `src/party-lines.js` puts the voices and captions on one clock. `src/party-acting.js` times the hands, blinks and mouth shapes to each performance. `src/party-speech.js` stores jaw opening, rounding and lip width at 60 Hz. The dialogue follows the seating plan for all four player choices.
- `src/party-beats.js` positions the guests and sets their lines of sight. Eyes shift first, followed by the head and shoulders. During the lift one neighbor reaches up, one ducks and the other waves overhead. After the landing, a wide view holds on the three reactions before the neighbor glances toward the car. `tests/party-motion.test.mjs` checks the rig through every guest shot.
- `src/tractor.js` animates the player reaching back toward the table as the beam pulls them into the air. The saucer’s iris opens over the banner. In `src/briefing.js` the viewport shutters close as the captain leans in. The crew use the finale’s faces with flight suits reserved for the opening. `src/wish-earth.js` splits the world map along two meridians and lines both cut faces with red velvet. `src/intro.js` restores the camera, hand, lights and lens after each frame, including skips.
- `src/story.js` synchronizes the original stereo music, dialogue, garden ambience and effects. The score pauses with the film, follows mute and stops at the handoff. The birthday guests, the player and the aliens use offline ElevenLabs recordings. Sound supplied vocal reactions. The ship’s engine, shutter effects and staggered gasps share the opening clock. The abduction, return and car reactions use the original ElevenLabs voices at their recorded pitch. The neighbor’s car line waits for a successful cut in live play. The opening crew’s pitch layers and vocal modulation are mixed into the recordings before packaging. `src/alien-dialogue.js` samples the jaw and lip shapes in `src/briefing-speech.js` for the ship and the championship.
- `src/whisk.js` shares wire positions between the utensil and its coating. `src/grip-seat.js` prepares the folds once per serving. `src/whisk-cream.js` reveals matching sponge and cream along the wires and clears them as the food is eaten.
- `src/neighbor-dining.js` places the grip using the tool’s dimensions and the character’s reach. `src/figure-elbow.js` compresses the inside of a bend and rolls the skin across its outside. `src/coop-actors.js` tracks the working edge using the other player’s contact point and surface normal.
- `src/party.js` transfers the host’s history and tracks active seats. `src/shared-cuts.js` orders swallows. For nearby props, `src/shared-lift.js` draws the cut and the matching forkful before the bite counts. It restores the original meshes immediately after each render. A canceled cut never enters the ledger.
- `server.cjs` serves the self-contained game and relays room traffic. The play build has no dependency on this server for solo play. To package a local network copy after building, use `node tools/pack-coop.cjs dist`.

## Parallel startup

The standalone page can still run directly from disk. The build stores its workers as inert text, packs the voice recordings losslessly and feeds Rapier through the browser’s [decompression stream](https://developer.mozilla.org/en-US/docs/Web/API/DecompressionStream) for [WebAssembly streaming](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static). There is no extra asset server.

- Startup overlaps street and landscape generation with device initialization, vehicle assembly, texture work and [asynchronous pipeline creation](https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/createRenderPipelineAsync). Only identical shader source on the same device can reuse a warmed shader module. The temporary cache ends at the end of startup.
- A separate worker decodes the original street reflection, icing and indirect light maps in parallel with world building. It transfers the three completed buffers to the renderer. A blocked worker falls back to the identical decoder on the page.
- On Continue, pavement, terrain and object workers run in parallel. Lot surfaces join the pavement jobs after house batching. At eight logical cores the game starts one dedicated object worker, at twelve it can use two, and at fourteen it can use three. At sixteen or more a repeated tree cut can get a fourth. Each handles up to three objects with a limit of four consecutive cuts per object, six for vehicles and twelve for flower beds. The simulation still verifies each source fragment and applies physics and game state in save order.
- For repeated cuts on trees, houses and vehicles, workers can reuse finished geometry from IndexedDB (`earth-cake.replay`). A surviving fixed house can resume from its last matching surface and collider. The hand uses a simpler moving copy for unusually dense pieces, keeping the open edges, solver geometry, scores and Undo intact.
- On devices reporting at least six logical cores, the same database can store up to 1,536 early street cuts in groups of 12. After the initial snapshot only changed groups need rewriting. A build change, mismatched stroke, missing page or invalid surface triggers ordinary replay. The budget for all reconstruction data is 384 MiB. The save lives separately and still contains every stroke.
- Wide cuts around Sycamore Lane sample the neighborhood's original cake fillings at each point on the wall and the lifted piece. The flavor at the crosshair determines the collection entry. After changing the town layout or recipes, run `node tools/bake-fillings.cjs game.html > src/street-fillings.js` against a recent build, then rebuild the game.
- The loading pass packs restored terrain before upload. A steep downward save can use a hidden frame to prepare the street for the first turn. The upload queue remembers meshes already drawn and filters duplicate geometry. Grass tiles share the same shader graph and retain their own tile data.
- The rigid-body simulation still steps at the same rate. It skips the soft-body scan only in a world without soft bodies. On compatible WebGPU devices, scattered falling pieces can repaint the rectangle containing the old and new shadow bounds on the full-resolution sun map. That pass uses the wind phase of the last full map for ornamental leaves, while the visible leaves keep moving. Changing the shadow projection, format or resolution forces a full redraw.
- During play, the hand's approach gives the cutter time to prepare the pressure field. A changed aim still has to match before use.

- Mobile Safari uses WebGPU when available. The game prepares the birthday and the first street view on up to four WebGPU workers. Workers share compiled shader results through the browser’s cache. The main device still constructs every pipeline. Immediate skip includes the car, fork and first scoop. Other cuts can finish compiling during the opening.
- A pending Play, Continue or New game shows progress in the title button. If startup stops reporting progress for 12 seconds with the tab visible, you can retry with reduced graphics. This does not automatically reload the page or replace a save. See [mobile browser checks](tests/browser/mobile/README.md) for the fresh-shader and recovery tests.

When profiling, time from opening the file through an immediate Play or Continue and the first controllable frame. Check turns immediately on entry and while objects are still moving. A timer that ends after replay misses the cost of preparing the GPU and showing the menu.

## Rendering

- `src/radiance.js` reconstructs the HDR sky from the cloud panorama and sun direction. `src/light.js` captures the street into a half-float cube map while the cars are hidden. Three.js filters the environment by roughness. The WebGPU game loads this filtered cube, the untouched street's icing map and its diffuse lighting volume from a lossless capture. Use `?liveprobe` for live generation and see [Rebuilding the scenery](tools/README.md) for the bake command. A local projection follows the road and building lines. Static reflections cannot track moving objects.
- `src/surfaces.js` builds reusable normal and roughness maps for the street, plants, vehicles, tools and characters. Cut surfaces keep the source UVs. The ocean, globe, atmosphere and cake interiors use specialized shaders.
- The build stores the street and valley height arrays at their original precision. On supported devices, workers build the terrain and paint the neighborhood at the same time. If the browser cannot prepare them in parallel, it uses the same generation code locally.
- On Continue, workers reconstruct and trim overlapping terrain cuts in batches. They keep the original bite order for collision and surface changes. If workers are unavailable, the same cutters run locally. Restored objects can settle silently during loading and on the initial menu. Returning to the menu during play still pauses physics.
- The title opens with a single frame baked by `node tools/title-shots.cjs` from `src/title-globe.js`. Regeneration uses Chrome, Playwright and sharp. Normal builds use the included WebP. Once the game is ready, the globe uses the planet's decoded maps and stops drawing on exit.
- In WebGPU, the main scene and utensil render with four coverage samples on supported devices. One fullscreen triangle composites the resolved images. On desktop the title can prepare nearby geometry in small batches until you start playing. This preparation never blocks the Continue button.
- `src/start-shaders.js` requests common render pipelines while the street is built. The live renderer still creates and validates its own pipelines. `?noearlygpu` skips the requests. After a renderer or shader change, the optional `tools/bake-pipelines.cjs` documents how to refresh the descriptor list from disposable runs. It contains shader code and pipeline settings only.
- `src/indirect.js` bakes bounce light and sky visibility for the block. The shadow map, moving canopy shadows, ambient occlusion and short contact rays anchor objects to their surroundings. `src/finish.js` compresses highlights and grades the image after the bloom and hand passes.
- `src/temporal.js` uses eight subpixel offsets, reverse depth and a neighborhood color clamp for the world. Keep the history and draw textures separate during intro preloading. The hand and HUD always use the current pose. During cuts the world uses a fresh sample too. There is no motion blur.
- Small viewports use a lower pixel cap and smaller shadow, occlusion and bloom buffers. WebGPU uses the full captured reflection map at both sizes. The WebGL2 fallback omits temporal accumulation, ambient occlusion and screen-space contact rays. It keeps multisampling, the HDR environment, material maps, shadows, glow and the film curve.

- While reaching, the cutter fits the new serving to a sampled model of the tool. At separation, the hand checks the actual metal against the cut triangles, including thin edges. Steering or movement can trigger a fresh fit. On WebGPU a stationary roof cut refreshes the sun rays near the hole on the following frame. Moving parts, larger cuts, a new light position or undo refresh the full shadow.

## World and simulation

- `src/atmosphere.js` and `src/light.js` use the player’s position to place the blue rim. When a large bite crosses the horizon, they check closer points on the sphere until they find surviving crust. The sky uses that projected edge. Undo invalidates the cached edge, even if you take another bite immediately. `src/finish.js` blends in the landscape colors as you leave the street.
- `src/dimensions.js` defines the 6,371,000 m reference radius. One world unit is one metre. `src/earth-space.js` places the origin on the street for precision at fork scale. The fictional neighborhood sits on a stylized section of the California coast near 36.0444° N, 121.558° W.
- `src/valley.js` curves the river valley and its scenery onto the same surface as `src/continents.js`. Adjacent meshes share edges. `src/shore-grid.js` allocates equal texture space per doubling in distance outside the valley. `src/shore-paint.js` and `src/earth-space.js` blend colors and heights radially into the global data. The relief and vegetation are stylized. The globe and the street keep their dimensions throughout the game.
- `src/sphere-walk.js` carries the local up direction, heading and camera around the sphere. `src/footsteps.js` plants each shoe and follows the body through a fall. If a bite removes the entire supporting column, a short step carries you to surviving cake. One scene and one first-person camera remain active. The hand has a separate close-up render pass.
- `src/growth.js` adds measured cake volume to accumulated body volume and inverts that curve to get size. Swallowing moves the eyes, reach and stride together. At high mass the cuts get proportionally wider while eye height stays close to the surface. At the reference final size of about 3.375 million times starting size, standing eye height is roughly 596 km.
- `src/cutlery.js` reads the world’s calorie total for tool ownership. Older saves keep every slot through the highest utensil they earned. `src/cutlery-ui.js` draws the tool wheel and formats real lengths. `src/flatware.js` and `src/kitchen.js` fit a new casting, contact paths and moving parts to a common handle. `src/arm.js` solves the changed lever with fixed arm lengths.
- `src/anatomy.js` draws a human figure with muscle groups and a skeletal overlay. `src/tasting-ui.js` attaches controls and leader lines to the six upgrades at each screen size. The diagram is independent of the character model.
- `src/walk.js` steers the tool until the cake comes loose. Look input releases the temporary world anchor in `src/fork.js`. `src/cradle.js` uses the carried triangles to settle a load on a blade or in a bowl. It samples the actual metal on a millimetre grid. `src/sponge.js` holds the underside in contact while the rest of the bite flexes, then releases it as the utensil leaves the mouth. `src/taste.js` skips automatic centering when the player turns.
- `src/tasting.js` combines ranks, flavor, tool and exposed filling. `src/journey.js` and `src/bite-log.js` store the run under `earth-cake.scale.v1`. The original tool IDs and review bits stay with the utensil when shortcuts move. The save header records how many cuts predate the new order. Only those cuts count toward previous regional, width and size requirements. New strokes also record their cut profile so loading an earlier game preserves the shape of each old hole. Saves keep full-precision cuts in immutable pages and a short editable tail. New pages are written before the main record so a failed write leaves the previous save available.
- `src/reach.js` and `src/tear.js` use aim, stroke and stance to shape a bite. The same data drives the main thread, worker and save replay. `src/taste.js` tests the paving, crust and exposed filling for support.
- `src/restore.js` prepares the interior of up to six saved cuts in advance. Before using any result, it compares the sampled terrain and earlier holes with the restored world. All geometry edits commit in their original order. Older strokes and changed surfaces use the sequential path.
- `src/ground.js`, `src/terrain-cut.js` and `src/topography.js` cut pavement, buildings, terrain and earlier holes. A worker holds the working geometry. A spatial index narrows aim and footing checks. `src/ray-sections.js` groups triangles in draw order using bounds from the intact mesh, so a restored triangle is still reachable after Undo. `src/forkful.js` builds a connected piece of sponge for wide bites. `src/sponge.js` checks contact with the current piece of cutlery. `src/crumb-volume.js` shares one texture across three sponge fields, leaving room for the coast, globe and shadows on a 16-texture WebGPU device.
- `src/serving.js` samples edible volume inside the cutter. The stretch along the normal applies once to the radial volume and the corresponding mesh. The code preserves the original shape of older strokes. An earlier cut cannot pay twice. Near the end it checks what remains against the planet's volume so tiny crumbs cannot prevent completion.
- For a planet-sized stroke, `src/tear.js` bounds the distance from the blade to each small patch. When the entire patch lies inside or outside the new bite, `src/terrain-cut.js` can remove it or leave it alone without transferring all its triangles to the worker. Patches near the edge still get a full cut. `src/serving.js` and `src/topography.js` reuse volume and footing measurements on unchanged meshes. Undo checks the position and index buffers and their versions before reusing a result.
- `src/walk-surface.js` follows the remaining triangles of a cut object. At larger sizes, the needles of a settling pine yield to the body while the bark and the exposed center of the trunk retain collision.
- A cut through a street tree or timber fence can disconnect a branch, foliage, board or rail. Disconnected parts fall, remain edible and participate in undo. Wires follow surviving supports and collide with the terrain. Their exact resting shape can vary when replaying a save. Distant foliage batches do not simulate individual falling branches.
- `src/gravity.js` samples four-metre tiles under moving objects. The last street boundary at −90 m lies inside a tile that starts at −92 m. Collision checks, terrain edits and Undo use the same grid origin so a fallen tree can come to rest without each branch rebuilding its support.

## Movement and scenery

The first-person walking cycle carries a planted foot through each growth step. The ground shadow follows the character, the moving grip and the equipped utensil. Look down and strafe right after swallowing to see the next step.

The orange station wagon on the farm road, the pump house at the base of the water tower, farm buildings and gardens are part of the edible world. Try cutting through the wagon's sunroof or the valve outside Water Works, then press **Z** to restore it. The farm and traffic batches retain their original identities for replays. Regenerate the reflections and icing after major street edits using [the scenery instructions](tools/README.md).

## Verification

`npm test` exercises street dimensions, the projected size of the town at full height, coastal relief, globe seams, a walk over both poles, growth, eating, texture sampling, foot placement, forward utensil contact, mouth alignment, wrist motion, undo, upgrades and save isolation. `tests/large-strokes.test.mjs` includes a shovel cut from a full run, compares the accelerated tests with direct sampling and checks that the grass and curb stay divided into small pieces. The [browser checks](tests/browser/README.md) cover the slider, WebGPU limits, the walk into the mountains while growing, a full circuit, eating underfoot, full playthroughs, saves and recording.

[Official website](https://eattheearth.io/)
