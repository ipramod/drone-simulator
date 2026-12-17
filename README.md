# Drone Simulator

Drone Simulator is a browser-based practice space for flying a quadcopter. You can fly with a keyboard, the on-screen sticks, a gamepad or a compatible USB radio. All flights are virtual. The simulator sends no commands to physical drones.

## Why we built it

When a drone turns to face you, its left is your right. That small change makes a simple trip back to the landing pad surprisingly tricky.

We built this simulator so you can practise that turn, miss the pad and try again without risking a real drone. The flight guide shows what each stick does as you move it. Once you can fly a circuit, try the checkpoint course and compare your time, distance and battery use with the autopilot.

## Requirements

- [Node.js](https://nodejs.org/) 22.18 or newer with npm
- A browser with WebGL 2 and hardware acceleration enabled
- [Git](https://git-scm.com/) if you want to clone the repository

A keyboard or touchscreen is enough to fly. Gamepads and USB radios are optional. The maps and battery model are included, so you don't need API keys or a separate backend.

## Installation

Clone the repository and open the project folder.

```sh
git clone https://github.com/ipramod/drone-simulator.git
cd drone-simulator
```

If you downloaded the ZIP from GitHub, extract it and open a terminal in the folder containing `package.json` instead.

Install the dependencies and start the development server.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Press **Ctrl+C** in the terminal to stop the server. To start it again, run `npm run dev` from the project folder.

## Screenshots

[![Scout Mini in the hangar with the environment, flight mode and weather controls][hangar]][hangar]

|                            Alpine Valley at midday                            |                               Alpine Valley at sunset                                |
| :---------------------------------------------------------------------------: | :----------------------------------------------------------------------------------: |
| [![Swift R hovering beside the lake with the flight guide visible][day]][day] |           [![The same lakeside flight in sunset lighting][sunset]][sunset]           |
|                                   **Metro**                                   |                                   **Indoor Room**                                    |
|     [![Alpine X4 above the river, bridge and city skyline][metro]][metro]     | [![Scout Mini practising a low hover near the sofa and bookshelves][indoor]][indoor] |

[hangar]: docs/screenshots/hangar.jpg
[day]: docs/screenshots/alpine-day.jpg
[sunset]: docs/screenshots/alpine-sunset.jpg
[metro]: docs/screenshots/metro.jpg
[indoor]: docs/screenshots/indoor.jpg

## Your first flight

1. Pick **Scout Mini**, **Alpine Valley** and **Free flight**. Select **Start flying** and let the drone climb into a hover.
2. Tap **W** to move forward. Release it, then press **E** to turn the nose to the right. Tap **W** again and watch how the direction changes.
3. Press **H** to return to the pad and land. Use **R** to reset for another attempt.

Try **Metro** to fly between buildings and along the river, or **Indoor Room** for slow turns around furniture. **Checkpoint** gives you a route to fly. **Autopilot** flies it for you until you move a stick or press a flight key.

## Controls

| Action                          | Keyboard      | Sticks                   |
| ------------------------------- | ------------- | ------------------------ |
| Throttle · climb or descend     | Space / Shift | Left stick up / down     |
| Yaw · turn left or right        | Q / E         | Left stick left / right  |
| Pitch · fly forward or backward | W / S         | Right stick up / down    |
| Roll · slide left or right      | A / D         | Right stick left / right |

Release the keys or center both sticks to hover. Open **Controls** to show or hide the flight guide and on-screen sticks.

- **C** cycles through the cameras. **1–5** select Chase, FPV, Ground, Follow and Top.
- **Esc** pauses or resumes the flight.
- **H** starts the return home. **R** resets the drone on the pad.

### Using a controller

Connect a gamepad or put your USB radio in joystick mode. With the simulator tab active, press a controller button and release it. A single standard gamepad connects automatically.

For a radio or a custom layout, select **Set up** in the hangar. Choose the device, center both sticks and select **Set center**. Check the preview, use **Learn** to remap an axis and select **Use controller** to save the layout in this browser.

If the device doesn't appear, check that your operating system sees it as a game controller. Open the simulator directly in a browser tab on localhost or HTTPS. The browser must expose at least four analog axes.

## Run a production build

After installing the dependencies, stop the development server and run the following commands from the project folder.

```sh
npm run build
npm start
```

The production server also uses [http://localhost:3000](http://localhost:3000) by default. Use HTTPS when hosting the simulator so browsers can access controllers.

## Working on the code

- `src/app` contains the hangar, controller setup and flight instruments.
- `src/sim` handles movement, collisions, navigation and battery use.
- `src/view` builds the scenery, draws the aircraft and renders the flight with WebGL 2.
- `tests` covers flight behaviour, controller input and the three environments.

Run `npm run check` to check TypeScript and run the tests. To run just the tests, use `npm test`.

### Battery forecast

The flight panel uses a small neural network to estimate how much charge the next ten seconds will use at the current speed and climb rate. The autopilot uses separate navigation rules.

To reproduce the model, run `npm run train`. The script generates 1,200 simulated flights for training and 300 more for testing. It compares the model with a prediction based on average battery use and writes the weights and results to `src/sim/battery.json`. The estimates apply only to the simulator.

## License

Drone Simulator is available under the [MIT License](LICENSE).
