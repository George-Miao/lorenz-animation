# Lorenz animation

![Gold and copper trails around the two wings of the Lorenz attractor.](assets/lorenz-attractor.webp)

Gold and copper trails move along a Lorenz attractor. Drag to rotate the view. Tap the button in the bottom right to pause or resume. For keyboard control, press Tab to select the canvas, then use the arrow keys to rotate and Space to pause or resume. If you prefer reduced motion, the animation starts paused.

## Run locally

Open `index.html` in a browser. Without WebGL, the page shows a still image instead of the animation. No build step is necessary.

To use a local server, run these commands in the project directory:

```sh
python3 -m http.server 8076 --bind 127.0.0.1
```

Open <http://127.0.0.1:8076/>.

## How it works

`orbit.js` solves the Lorenz equations with a fourth-order Runge-Kutta method. It uses σ = 10, ρ = 28, and β = 8/3. It stores the path on the GPU once.

WebGL draws the path as a thin ribbon. Each trail starts at a random point and travels once around one wing. Its tail dims behind the bright tip. The trail keeps moving as it fades out. The renderer adds a soft glow from small copies of each frame and keeps the original lines sharp.
