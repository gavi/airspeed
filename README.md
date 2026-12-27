# Airspeed · North Sound

[Play Airspeed](https://gavi.github.io/airspeed/) · [Watch the original flight](https://x.com/neogaru/status/2137050342248288354) · [Play Fall Line](https://gavi.github.io/fall-line/)

A wingsuit game in a fictional fjord. Drop from a 555 m cliff, bank between the walls, pull up over a ridge and land on an island. Play solo or invite a second pilot to race in real time.

![Two pilots banking through North Sound](src/cover.jpg)

## Valley run

Follow the gold markers and the turn arrow. Tap Climb as you approach the green gate over the ridge. Open your parachute near the last gate. Aim for the grass and brake before touchdown.

A timed finish requires at least six of the nine gates and a safe landing. Each missed gate adds three seconds. In a race the lower adjusted time wins. A qualifying finish beats any other landing, which beats a crash. If neither pilot qualifies and both have the same landing status, gates decide the winner, then distance.

For the wider original course, choose **Ring run** or **Scenic flight**. Both are solo.

## Race a friend

1. In the [online game](https://gavi.github.io/airspeed/), select **Race a friend** and **Create room**. Share the link or the 12-character code with one friend. Stay in the room.
2. Your friend opens the invite and taps **Join**, or pastes the code under **Race a friend**.
3. Both pilots tap **Ready to race**. After the countdown, you fly in orange and your rival appears in turquoise. Keep the game in the foreground. Online races cannot be paused.
4. Finish first or crash and the camera follows your rival. Select **Rematch** on both screens to race again.

The hosted game uses the existing [Fall Line WebSocket relay](https://github.com/gavi/fall-line/tree/main/relay) on Cloudflare. Rooms accept two pilots for up to 30 minutes. Share the invitation only with your intended opponent. The invitation is in the URL fragment. The relay exchanges race events and flight state with the other player and does not store race results. Scores are client-reported for friendly competition. A dropped connection ends the round.

The relay accepts the public GitHub Pages origin. Local and offline copies support solo flights and link to the online game for multiplayer.

## Play

| Action | Keyboard | Touch or mouse |
| --- | --- | --- |
| Start a valley run | Space | Valley run |
| Start without rings | | Scenic flight |
| Bank or steer | Left / Right or A / D | Drag sideways |
| Dive or speed up under canopy | Up or W | Drag up |
| Pull up or brake under canopy | Hold Down or S | Drag down |
| Make a short climb | F | Tap Climb, then tap Cancel to stop early |
| Deploy once airborne | P or Space | Open chute |
| Switch between chase and first person | C | Camera icon |
| Pause or resume solo | Escape | Pause icon or Resume |
| Restart solo | R | Pause, then Restart solo |

**Climbing trades speed for height.** The easiest way to try it is to start a Scenic flight and tap **Climb** after the initial dive. An early tap queues the pull until you reach 140 km/h. The assist holds the pitch control for 3.25 seconds. You can bank throughout, though a hard turn reduces the height you gain. A manual dive or pull cancels the assist. With the parachute open, pulling back brakes the descent.

The green up arrow shows your actual climb rate in metres per second. M AGL is ground clearance and can increase even when you are descending over a drop.

The chute takes about 1.6 seconds to inflate and stays open for the rest of the run. Follow the chute prompt near the end of the gorge. The speaker button mutes wind and flight effects.

## Run locally

Use Node.js 22 or newer with npm. From this directory, run the following commands.

```sh
npm ci
npm test
npm run build
npm start
```

Open [the local preview](http://127.0.0.1:4173/). Set PORT to change the loopback port. The build writes a single self-contained file to `dist/index.html`. Rebuild after editing the source, then refresh the page. The game prefers WebGPU and falls back to WebGL 2. Add `?mobile` for the lighter rendering profile or `?gl2` to check the fallback.

## Design

- `src/body.js` adapts the skeletal dimensions, two-link joint solver and continuous clothing surfaces from [Fall Line](https://github.com/gavi/fall-line).
- `src/pilot.js` defines the launch, glide, bank and canopy poses. The head looks into the next turn. The wingsuit panels follow the elbows, wrists and legs.
- `src/dynamics.js` integrates the flight at 120 steps per second. The terrain used for collision also shapes the valley in `src/valley.js`. This is an arcade model. The canopy, trees and buildings are decorative and have no individual collision shapes.
- `src/course.js` defines the valley and predictive steering cues. `src/race.js` handles two-player timing, interpolation, scoring and rematches.
- `test.js` covers flight controls, poses, terrain, both racing lanes, timing and multiplayer results.

## Credits

The starting idea came from [a cliff jump shared by François Fleuret](https://x.com/francoisfleuret/status/2136737532490502385). The character and rendering pipeline build on Fall Line. The sky and surface textures are from Poly Haven under CC0. See `src/assets/CREDITS.txt` for links. The build includes license notices for Inter, Barlow Condensed and gl-matrix.
