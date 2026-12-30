# Factory in real 3D (prototype)

`factory.js` builds the whole factory in 3D from the room's layout (`layout.json`, exported from
`src/components/worker-room/layout.ts`), using the robot from `../robot-sprites/robot.js`. `factory.html` renders it with
real lighting and shadows; `fshot.py` takes pictures of it in a headless browser. Next step: move it into Studio as a
live view driven by the same agent states and handoffs as the 2D room.
