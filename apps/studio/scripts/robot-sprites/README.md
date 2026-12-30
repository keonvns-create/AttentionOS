# Robot sprites

The factory's robots are a 3D model built in code (`robot.js`) and animated in code (`anim.js`). This folder renders
them, at the factory's camera angle, into the sprite sheets in `apps/studio/public/robots/` (12 frames each, 200x300
per frame, feet at 100,270).

To render them again after changing the robot:

1. In this folder: `npm i --no-save three` (the page loads `./node_modules/three`).
2. Serve the folder: `python3 -m http.server 8765 --bind 127.0.0.1`.
3. With Python Playwright and Chrome installed:

```
python3 sheets.py "anim=idle&yaw=45@../../public/robots/idle.png" \
  "anim=work&yaw=45@../../public/robots/work.png" \
  "anim=walk&yaw=90@../../public/robots/walk-down.png" \
  "anim=walk&yaw=180@../../public/robots/walk-up.png"
```

`yaw` turns the robot: 45 faces the viewer, 90 walks to the lower right, 180 walks to the upper right. The room
mirrors these for the left.
