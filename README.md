# Industrial Robot Cell Lab

A browser-based SCARA-style pick-and-place simulation. Select one of three synthetic trays, replay or scrub the arm motion, compare dispatch rules and export the cycle log.

[Open the live simulator](https://ehsan-ch.github.io/industrial-robot-cell-lab/)

On the mixed tray, FIFO finishes in **45.68 seconds** and choosing the shortest approach finishes in **46.26 seconds**. The shortest-approach rule saves **0.55 seconds** on the alternating tray and **0.18 seconds** on the grouped tray. Local approach time captures the movement to the next pick. The rest of that part’s transfer and the next starting pose can change the overall result.

## Run locally

Start `python -m http.server 8802 --bind 127.0.0.1` from this folder, then open `http://127.0.0.1:8802/`. Run `node --test test-cell.mjs` with Node 22 or later. The simulator and tests have no package dependencies.

## Model

- A two-joint arm with links of 0.48 m and 0.39 m uses a fixed inverse-kinematics branch. Each horizontal motion uses synchronized linear interpolation in joint space with respective speed limits of 1.6 and 2.1 rad/s. Time is the larger of the two joint travel times.
- Lift travel is 0.18 m at 0.75 m/s. Grip and release each use 0.12-second dwell. A part is carried from the end of grip to the end of release. All horizontal moves happen at the raised position.
- Both rules start at the same home pose, see the same 16 parts and use the same destinations. FIFO takes the declared arrival order, with all parts available at time zero. Shortest approach chooses the smallest current joint travel time and breaks ties by arrival order. The total includes raising the empty gripper after the last drop.
- Throughput extrapolates a single tray cycle, without pallet loading time or return-to-home travel. The model excludes acceleration, position error, joint limits and collision checking. It contains no hardware control interface and does not validate a real industrial cell.
