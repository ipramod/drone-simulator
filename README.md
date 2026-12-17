# Drone Simulator

Drone Simulator is a browser-based practice space for flying a quadcopter. You can fly with a keyboard, the on-screen sticks, a gamepad or a compatible USB radio. All flights are virtual. The simulator sends no commands to physical drones.

## Why this project exists

When a drone turns to face you, its left is your right. That small change makes a simple trip back to the landing pad surprisingly tricky.

You can practise that turn in the simulator without risking a real drone. If you miss the pad, reset the flight and try again. The flight guide shows what each stick does as you move it. Once you can fly a circuit, try the checkpoint course and compare your time, distance and battery use with the autopilot.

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

Press **B** or select **Brake** to stop more quickly in any control mode. Once the drone stops, the status reads **Hold active**. Stick movements and flight keys are ignored until you select **Release** or press **B** again. Center the sticks and release any movement keys before flying on.

Hold interrupts autopilot, return home or a powered landing. You can still choose **Home** or **Land** while locked. The clock and battery keep running, and low battery can still trigger a return or landing.

- **C** cycles through the cameras. **1–5** select Chase, FPV, Ground, Follow and Top.
- **Esc** pauses or resumes the flight.
- **H** starts the return home. **R** resets the drone on the pad.

### Camera views

**FPV (2)** shows the view through the front lens. In **Position Hold** and **Altitude Hold**, the camera keeps the horizon level as the drone leans and brakes. In **Manual (Acro)**, the camera tilts with the drone. Use **Q** or **E** to turn. **A** and **D** slide the drone sideways while the nose keeps pointing ahead.

**Chase (1)** stays behind the nose. **Follow (4)** tracks the direction of travel, then turns with the drone when you hover. **Ground (3)** watches from beside the landing pad. **Top (5)** looks straight down with north at the top.

### Collisions and recovery

Flying straight into a wall can break the rotors even at low speed. The motors cut out and the drone falls. Press **R**, select **Reset flight** or use your controller's takeoff button to return to the pad.

You can slide past a wall if you're moving faster along it than into it and the speed into the wall is below 2 m/s. A downward impact at 4.5 m/s or more counts as a crash. These thresholds apply only to the simulator.

### Control modes

Choose a mode in the hangar or open **Controls** during a flight. The labels under the sticks show **Centered** when you let go and **Locked** when the brake has stopped the drone.

- **Position Hold** is the default. Release both sticks to slow down and hold your position and altitude. In **Auto hover**, you can move either stick to fly again.
- **Altitude Hold** keeps your height when you center the throttle. The drone levels out and coasts when you release the right stick. It drifts with the breeze outdoors.
- **Manual (Acro)** uses simplified rate controls. The drone keeps its tilt when you center the right stick. Level it yourself and adjust the throttle to stay airborne.

The outdoor maps simulate a steady 0.8 m/s breeze toward the east. The indoor room has still air. Stopping distance increases with speed, so leave room to slow down. The flight model approximates common control modes and assumes reliable positioning.

### Using a drone transmitter

1. Connect your transmitter with a USB data cable. Choose **Joystick** or **Simulator** mode on the transmitter. The simulator only reads controller inputs. You don't need to connect an aircraft.
2. Open **Set up** in the hangar. Move a stick or press a button with the browser tab focused. Select your transmitter if more than one device appears.
3. Put both sticks in the middle, including the throttle. Select **Calibrate sticks** and follow the four Mode 2 prompts. Return the stick to the middle after each movement.
4. Check the preview. Use **Learn** to change an axis or **Set center** to correct a small offset. If the sticks drift, increase the dead zone slightly.
5. Under **Buttons and switches**, select **Learn** beside an action, then press a button or flip a switch. For a two-position switch, flip it back and activate it again to repeat the action.
6. Center both sticks and select **Use controller**. The browser saves your layout and can reconnect a single configured transmitter on the next visit.

The transmitter or its simulator adapter must appear as a game controller with at least four analog axes. On Windows, press **Win + R**, enter `joy.cpl` and check that moving the sticks changes the readings. Use the simulator in its own browser tab on localhost or HTTPS.

### Using a gamepad

Connect your gamepad to your computer over USB or Bluetooth. Click inside the simulator tab, press a button and release it. A single gamepad with a standard browser mapping connects automatically. Center both sticks before takeoff.

| Action | Xbox | PlayStation |
| --- | --- | --- |
| Start flying, take off or land | A | Cross (×) |
| Brake or release | B | Circle |
| Change camera | Y | Triangle |
| Pause or resume | Menu | Options |

If the controls differ, open **Set up** in the hangar. Check the stick preview and use **Buttons and switches** to change the bindings. You can also fly with the keyboard or on-screen sticks.

## Sound

Click anywhere in the simulator or press a key to enable audio. If you fly with a gamepad or USB radio, do this once after opening the page.

Use the speaker button in the hangar or during a flight to adjust **Flight sounds** and **Hangar music** separately. **Mute all sounds** keeps both volume settings. The browser remembers your choices between visits.

The motors change pitch as you climb or descend, and wind noise increases with speed. At 15% battery, a pair of beeps repeats every eight seconds. A crash cuts the motors and plays the impact and rotor sounds once.

## Run a production build

After installing the dependencies, stop the development server and run the following commands from the project folder.

```sh
npm run build
npm start
```

The production server also uses [http://localhost:3000](http://localhost:3000) by default. Use HTTPS when hosting the simulator so browsers can access controllers.

## Working on the code

- `src/app` contains the hangar, controller setup and flight instruments.
- `src/audio` mixes the live motor, wind and battery sounds with the original WAV clips in `public/audio`. Run `npm run audio` to regenerate the clips after editing `scripts/render-audio.ts`.
- `src/sim` handles movement, collisions, navigation and battery use.
- `src/view` builds the scenery, draws the aircraft and renders the flight with WebGL 2.
- `tests` covers flight behaviour, controller input and the three environments.

Run `npm run check` to check TypeScript and run the tests. To run just the tests, use `npm test`.

### Battery forecast

The flight panel uses a small neural network to estimate how much charge the next ten seconds will use at the current speed and climb rate. The autopilot uses separate navigation rules.

To reproduce the model, run `npm run train`. The script generates 1,200 simulated flights for training and 300 more for testing. It compares the model with a prediction based on average battery use and writes the weights and results to `src/sim/battery.json`. The estimates apply only to the simulator.

## License

Drone Simulator is available under the [MIT License](LICENSE).
