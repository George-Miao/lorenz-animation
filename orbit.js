(() => {
  'use strict';

  const canvas = document.querySelector('#orbit');
  const gl = canvas.getContext('webgl', { antialias: false, depth: false, stencil: false });
  if (!gl) {
    const still = new Image();
    still.className = 'still';
    still.alt = 'Gold and copper trails around the two wings of the Lorenz attractor.';
    still.src = 'assets/lorenz-attractor.webp';
    canvas.replaceWith(still);
    return;
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const playback = document.querySelector('#playback');

  // Store both edges of one ribbon. Each pair has the same position and tangent.
  const count = 25200, step = 1 / 300, stride = 11;
  const vertices = new Float32Array(count * 2 * stride);
  const a = new Float64Array(3), b = new Float64Array(3);
  const c = new Float64Array(3), d = new Float64Array(3);
  function velocity(x, y, z, v) {
    v[0] = 10 * (y - x);
    v[1] = x * (28 - z) - y;
    v[2] = x * y - (8 / 3) * z;
  }

  const loops = [];
  const wingCenter = Math.sqrt((8 / 3) * (28 - 1));
  let wing = 0, lastAngle = 0, winding = 0, first = 0;
  let x = 0.1, y = 0, z = 0;
  for (let i = -6600; i < count; i++) {
    velocity(x, y, z, a);
    velocity(x + step * a[0] / 2, y + step * a[1] / 2, z + step * a[2] / 2, b);
    velocity(x + step * b[0] / 2, y + step * b[1] / 2, z + step * b[2] / 2, c);
    velocity(x + step * c[0], y + step * c[1], z + step * c[2], d);
    x += step / 6 * (a[0] + 2 * b[0] + 2 * c[0] + d[0]);
    y += step / 6 * (a[1] + 2 * b[1] + 2 * c[1] + d[1]);
    z += step / 6 * (a[2] + 2 * b[2] + 2 * c[2] + d[2]);
    if (i >= 0) {
      velocity(x, y, z, d);
      // Count turns around the equilibrium of each wing in the x-z plane.
      const angle = Math.atan2(z - 27, Math.abs(x) - wingCenter) / (2 * Math.PI);
      if (Math.sign(x) !== wing) {
        wing = Math.sign(x);
        winding = 0;
        first = i;
      } else {
        const delta = angle - lastAngle;
        winding += delta - Math.round(delta);
      }
      lastAngle = angle;
      while (first < i && winding - vertices[2 * first * stride + 9] >= 1) {
        loops.push({ first, last: i });
        first += 12;
      }
      const t = i * step;
      const gold = 0.5 + 0.5 * Math.sin(4.1 * t + 1.7 * Math.sin(t));
      const endFade = Math.min(1, i / 60, (count - 1 - i) / 60);
      const light = endFade * (0.48 + 0.23 * Math.sin(7.1 * t + Math.cos(2.3 * t)));
      for (let side = 0; side < 2; side++) {
        const j = (2 * i + side) * stride;
        vertices[j] = x;
        vertices[j + 1] = y;
        vertices[j + 2] = z - 25;
        vertices[j + 3] = d[0];
        vertices[j + 4] = d[1];
        vertices[j + 5] = d[2];
        vertices[j + 6] = light;
        vertices[j + 7] = light * (0.52 + 0.26 * gold);
        vertices[j + 8] = light * (0.49 - 0.17 * gold);
        vertices[j + 9] = winding;
        vertices[j + 10] = side * 2 - 1;
      }
    }
  }

  const vertexSource = `
    attribute vec3 position, tangent, color;
    attribute vec2 path; // Winding in turns and side of the ribbon.
    uniform vec3 right, up, front;
    uniform vec4 layoutBox; // Center in clip coordinates, then clip units per CSS pixel.
    uniform float scale;
    uniform vec3 trail; // Start winding, head progress, and intensity. Negative intensity draws the base.
    varying mediump vec3 tint;
    varying mediump float edge, age;
    void main() {
      vec3 p = vec3(dot(position, right), dot(position, up), dot(position, front));
      vec3 v = vec3(dot(tangent, right), dot(tangent, up), dot(tangent, front));
      float w = 118.0 - p.z;
      vec2 direction = w * v.xy + v.z * p.xy;
      vec2 normal = vec2(-direction.y, direction.x) * inversesqrt(max(dot(direction, direction), 0.000001));
      edge = 2.5 * path.y;
      vec2 pixel = p.xy * (118.0 * scale / w) + normal * edge;
      gl_Position = vec4(layoutBox.xy + pixel * layoutBox.zw, 0.0, 1.0);

      if (trail.z < 0.0) {
        age = 1.0;
        tint = color * 0.55;
      } else {
        age = trail.y - (path.x - trail.x);
        float head = 1.0 - smoothstep(0.035, 0.18, age);
        float tail = 1.0 - smoothstep(0.0, 0.90, age);
        tint = trail.z * tail * (2.1 * color + head * vec3(0.68, 0.51, 0.28));
      }
    }`;
  const fragmentSource = `
    precision mediump float;
    varying mediump vec3 tint;
    varying mediump float edge, age;
    uniform float pixelRatio;
    void main() {
      // Only the outer pixel blends with the background. The center has a uniform fill.
      float distanceToEdge = 0.62 - abs(edge);
      float core = clamp(distanceToEdge * pixelRatio + 0.5, 0.0, 1.0);
      float rim = max(0.0, 1.0 - abs(edge) / 2.0);
      // Cut across the ribbon at the head instead of fading its tip along the path.
      #ifdef PIXEL_CAP
        float cap = clamp(age / max(fwidth(age), 0.00001) + 0.5, 0.0, 1.0);
      #else
        float cap = step(0.0, age);
      #endif
      vec3 rgb = tint * cap * (core + 0.04 * rim * rim);
      gl_FragColor = vec4(rgb, rgb.r);
    }`;

  function shader(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  function link(vertex, fragment, position) {
    const program = gl.createProgram();
    const vs = shader(gl.VERTEX_SHADER, vertex), fs = shader(gl.FRAGMENT_SHADER, fragment);
    gl.bindAttribLocation(program, 0, position);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return program;
  }

  const uvPrecision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision ? 'highp' : 'mediump';
  const filterVertex = `
    attribute vec2 corner;
    varying ${uvPrecision} vec2 uv;
    void main() {
      uv = corner * 0.5 + 0.5;
      gl_Position = vec4(corner, 0.0, 1.0);
    }`;
  const filterFragment = `
    precision ${uvPrecision} float;
    varying ${uvPrecision} vec2 uv;
    uniform sampler2D light, scene;
    uniform vec2 offset;
    uniform bool composite;
    void main() {
      vec2 a = offset, b = vec2(offset.x, -offset.y);
      vec3 glow = 0.25 * (texture2D(light, uv - a).rgb + texture2D(light, uv + a).rgb
                         + texture2D(light, uv - b).rgb + texture2D(light, uv + b).rgb);
      if (composite) {
        vec4 sharp = texture2D(scene, uv);
        // Keep the core sharp. Add warm light where nearby strokes overlap.
        glow *= vec3(0.72, 0.57, 0.43) * (0.06 + 0.32 * smoothstep(0.08, 0.42, glow.r));
        gl_FragColor = sharp + vec4(glow, glow.r);
      } else {
        gl_FragColor = vec4(glow, glow.r);
      }
    }`;

  let uniforms, program, ribbon, triangle, filter, offset, composite, targets;
  function prepare() {
    const cap = gl.getExtension('OES_standard_derivatives')
      ? '#extension GL_OES_standard_derivatives : enable\n#define PIXEL_CAP\n' : '';
    program = link(vertexSource, cap + fragmentSource, 'position');
    filter = link(filterVertex, filterFragment, 'corner');
    gl.useProgram(filter);
    offset = gl.getUniformLocation(filter, 'offset');
    composite = gl.getUniformLocation(filter, 'composite');
    gl.uniform1i(gl.getUniformLocation(filter, 'light'), 0);
    gl.uniform1i(gl.getUniformLocation(filter, 'scene'), 1);
    triangle = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    targets = [1, 4, 8, 16, 32].map(divisor => {
      const texture = gl.createTexture(), buffer = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      return { divisor, texture, buffer, width: 0, height: 0 };
    });

    gl.useProgram(program);
    ribbon = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ribbon);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    let floats = 0;
    for (const [name, size] of [['position', 3], ['tangent', 3], ['color', 3], ['path', 2]]) {
      const index = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride * 4, floats * 4);
      floats += size;
    }
    uniforms = Object.fromEntries(['right', 'up', 'front', 'layoutBox', 'scale', 'trail', 'pixelRatio']
      .map(name => [name, gl.getUniformLocation(program, name)]));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
  }

  function filterInto(source, destination, radius) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, destination ? destination.buffer : null);
    const size = destination || targets[0];
    gl.viewport(0, 0, size.width, size.height);
    gl.bindTexture(gl.TEXTURE_2D, source.texture);
    gl.uniform2f(offset, radius / source.width, radius / source.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function addBloom() {
    gl.useProgram(filter);
    gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, targets[0].texture);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(composite, 0);
    // Average the scene into smaller images. Add them back to spread light over several widths.
    for (let i = 1; i < targets.length; i++) {
      filterInto(targets[i - 1], targets[i], i === 1 ? 1 : 0.75);
    }
    gl.enable(gl.BLEND);
    for (let i = targets.length - 1; i > 1; i--) filterInto(targets[i], targets[i - 1], 0.75);
    gl.disable(gl.BLEND);
    gl.uniform1i(composite, 1);
    filterInto(targets[1], null, 0.65);

    gl.bindBuffer(gl.ARRAY_BUFFER, ribbon);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride * 4, 0);
    gl.useProgram(program);
    gl.enable(gl.BLEND);
  }

  const active = [];
  const minLife = 3, maxLife = 5, fadeTime = 0.6;
  // Start with trails of different ages. All births use the animation clock, including these.
  let nextBirth = -maxLife;
  function drawTrails(now) {
    while (nextBirth <= now) {
      const loop = loops[Math.floor(Math.random() * loops.length)];
      const life = minLife + Math.random() * (maxLife - minLife);
      active.push({ loop, born: nextBirth, life });
      nextBirth += 0.13 + Math.random() * 0.22;
    }
    for (let i = active.length - 1; i >= 0; i--) {
      const { loop, born, life } = active[i];
      const age = now - born;
      if (age >= life) {
        active[i] = active[active.length - 1];
        active.pop();
        continue;
      }
      const fade = Math.min(1, age / 0.16, (life - age) / fadeTime);
      gl.uniform3f(uniforms.trail, vertices[2 * loop.first * stride + 9],
        age / life, fade * fade * (3 - 2 * fade));
      gl.drawArrays(gl.TRIANGLE_STRIP, 2 * loop.first, 2 * (loop.last - loop.first + 1));
    }
  }

  let elapsed = 0, cameraTime = 0, previous = null, frame = 0;
  let paused = motion.matches, lost = false;
  let yawOffset = 0, pitchOffset = 0, radiansPerPixel;
  let pointer = null, lastX, lastY;
  const limitPitch = angle => Math.max(-1.48, Math.min(1.48, angle));
  const autoPitch = () => 0.71 + 0.17 * Math.cos(cameraTime * 0.023);

  function rotate(horizontal, vertical) {
    yawOffset += horizontal;
    const base = autoPitch();
    pitchOffset = limitPitch(limitPitch(base + pitchOffset) + vertical) - base;
    if (paused && !lost && !frame) {
      frame = requestAnimationFrame(() => { frame = 0; draw(); });
    }
  }

  function draw() {
    const yaw = 0.65 + cameraTime * 0.033 + yawOffset;
    const pitch = limitPitch(autoPitch() + pitchOffset);
    const roll = -0.19 + 0.055 * Math.sin(cameraTime * 0.015);
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const sp = Math.sin(pitch), cp = Math.cos(pitch);
    const sr = Math.sin(roll), cr = Math.cos(roll);
    gl.uniform3f(uniforms.right, cr * cy + sr * sp * sy, cr * sy - sr * sp * cy, sr * cp);
    gl.uniform3f(uniforms.up, cr * sp * sy - sr * cy, -cr * sp * cy - sr * sy, cr * cp);
    gl.uniform3f(uniforms.front, -cp * sy, cp * cy, sp);
    gl.uniform3f(uniforms.trail, 0, 0, -1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets[0].buffer);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, count * 2);
    drawTrails(elapsed);
    addBloom();
  }

  let resolution;
  function resize() {
    if (lost) return;
    // Moving between displays can change pixel density without a window resize.
    if (!resolution || !resolution.matches) {
      if (resolution) resolution.removeEventListener('change', resize);
      resolution = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
      resolution.addEventListener('change', resize);
    }
    const w = canvas.clientWidth, h = canvas.clientHeight;
    radiansPerPixel = Math.PI / Math.min(w, h);
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(4e6 / (w * h)));
    const width = Math.round(w * ratio), height = Math.round(h * ratio);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    for (const target of targets) {
      const tw = Math.max(1, Math.ceil(width / target.divisor));
      const th = Math.max(1, Math.ceil(height / target.divisor));
      if (tw === target.width && th === target.height) continue;
      target.width = tw;
      target.height = th;
      gl.bindTexture(gl.TEXTURE_2D, target.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    const portrait = w / h < 0.85;
    gl.viewport(0, 0, width, height);
    gl.uniform4f(uniforms.layoutBox, portrait ? 0 : 0.1, portrait ? 0.14 : 0.08, 2 / w, 2 / h);
    gl.uniform1f(uniforms.scale, Math.min(w * (portrait ? 1.30 : 1.04) / 59, h * 0.69 / 35));
    gl.uniform1f(uniforms.pixelRatio, ratio);
    draw();
  }

  function tick(now) {
    // Do not catch up on a gap in frame delivery after a focus change.
    if (previous !== null) {
      const dt = Math.min((now - previous) / 1000, 1 / 30);
      elapsed += dt;
      if (pointer === null) cameraTime += dt;
    }
    previous = now;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = null;
    playback.hidden = lost;
    playback.classList.toggle('paused', paused);
    playback.title = paused ? 'Resume animation' : 'Pause animation';
    playback.setAttribute('aria-label', playback.title);
    if (!paused && !lost && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function togglePlayback() {
    paused = !paused;
    sync();
  }
  playback.addEventListener('click', togglePlayback);
  canvas.addEventListener('pointerdown', event => {
    if (pointer !== null || !event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer) return;
    rotate((event.clientX - lastX) * radiansPerPixel, (event.clientY - lastY) * radiansPerPixel);
    lastX = event.clientX;
    lastY = event.clientY;
  });
  function endDrag() {
    if (pointer === null) return;
    if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer = null;
    canvas.classList.remove('dragging');
  }
  function finishPointer(event) {
    if (event.pointerId === pointer) endDrag();
  }
  canvas.addEventListener('pointerup', finishPointer);
  canvas.addEventListener('pointercancel', finishPointer);
  canvas.addEventListener('lostpointercapture', finishPointer);
  window.addEventListener('blur', endDrag);
  canvas.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const step = Math.PI / 24;
    switch (event.key) {
      case 'ArrowLeft': rotate(-step, 0); break;
      case 'ArrowRight': rotate(step, 0); break;
      case 'ArrowUp': rotate(0, -step); break;
      case 'ArrowDown': rotate(0, step); break;
      case ' ':
        if (!event.repeat) togglePlayback();
        break;
      default: return;
    }
    event.preventDefault();
  });
  motion.addEventListener('change', () => { paused = motion.matches; sync(); });
  document.addEventListener('visibilitychange', sync);
  const resetClock = () => { previous = null; };
  window.addEventListener('blur', resetClock);
  window.addEventListener('focus', resetClock);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    sync();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    prepare();
    resize();
    sync();
  });
  window.addEventListener('resize', resize);
  prepare();
  resize();
  sync();
})();
