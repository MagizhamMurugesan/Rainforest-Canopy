(() => {
  "use strict";

  // Logical game resolution (16:9)
  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // --- Web Audio API Sound & Rainforest Ambience ---
  const AudioEngine = (() => {
    let audioCtx = null;
    let masterGain = null;
    let ambienceStarted = false;
    let muted = false;

    function ensureContext() {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = muted ? 0 : 0.6;
        masterGain.connect(audioCtx.destination);
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      if (!ambienceStarted) {
        startAmbience();
      }
      return audioCtx;
    }

    function startAmbience() {
      if (!audioCtx || ambienceStarted) return;
      ambienceStarted = true;

      // Soft rainforest breeze (filtered noise)
      const bufferSize = audioCtx.sampleRate * 2;
      const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i];
      }

      const whiteNoise = audioCtx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      const filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 380;

      const breezeGain = audioCtx.createGain();
      breezeGain.gain.value = 0.08;

      whiteNoise.connect(filter);
      filter.connect(breezeGain);
      breezeGain.connect(masterGain);
      whiteNoise.start();
    }

    function playTone(freqStart, freqEnd, duration, type = "sine", volume = 0.2) {
      const ctx = ensureContext();
      if (!ctx || muted) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(masterGain);

      osc.start(now);
      osc.stop(now + duration);
    }

    return {
      unlock: ensureContext,
      playJump() {
        playTone(260, 520, 0.14, "sine", 0.18);
      },
      playSeed() {
        playTone(587, 880, 0.12, "triangle", 0.22);
        setTimeout(() => playTone(880, 1175, 0.14, "sine", 0.16), 60);
      },
      playHit() {
        playTone(180, 75, 0.22, "sawtooth", 0.2);
      },
      playClick() {
        playTone(440, 620, 0.07, "triangle", 0.15);
      },
      toggleMute() {
        muted = !muted;
        if (masterGain && audioCtx) {
          masterGain.gain.setValueAtTime(muted ? 0 : 0.6, audioCtx.currentTime);
        }
        return muted;
      },
      isMuted() {
        return muted;
      },
    };
  })();

  // Particle system for visual polish
  const PARTICLES = [];

  function spawnParticles(x, y, color, count = 10, speed = 120) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const mag = speed * (0.5 + Math.random() * 0.7);
      PARTICLES.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 30,
        life: 0.4 + Math.random() * 0.25,
        maxLife: 0.65,
        radius: 2.5 + Math.random() * 2.5,
        color,
      });
    }
  }

  function updateParticles(dt) {
    for (let i = PARTICLES.length - 1; i >= 0; i--) {
      const pt = PARTICLES[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 280 * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        PARTICLES.splice(i, 1);
      }
    }
  }

  function drawParticles() {
    for (const pt of PARTICLES) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Keyboard input state
  const keys = Object.create(null);
  const PREVENT_DEFAULT_KEYS = new Set([
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "Space",
  ]);

  function handleKeyDown(event) {
    AudioEngine.unlock();
    if (PREVENT_DEFAULT_KEYS.has(event.code)) {
      event.preventDefault();
    }
    if (event.code === "KeyM") {
      AudioEngine.toggleMute();
    }
    keys[event.code] = true;
  }

  function handleKeyUp(event) {
    keys[event.code] = false;
  }

  function handleWindowBlur() {
    for (const code in keys) {
      keys[code] = false;
    }
  }

  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  window.addEventListener("blur", handleWindowBlur);

  // Responsive canvas scaling while preserving logical aspect ratio
  function resizeCanvas() {
    const windowWidth = window.innerWidth;
    const windowHeight = window.innerHeight;
    const targetAspect = LOGICAL_WIDTH / LOGICAL_HEIGHT;
    const windowAspect = windowWidth / windowHeight;

    let displayWidth;
    let displayHeight;

    if (windowAspect > targetAspect) {
      displayHeight = windowHeight;
      displayWidth = displayHeight * targetAspect;
    } else {
      displayWidth = windowWidth;
      displayHeight = displayWidth / targetAspect;
    }

    const dpr = window.devicePixelRatio || 1;

    canvas.style.width = `${Math.floor(displayWidth)}px`;
    canvas.style.height = `${Math.floor(displayHeight)}px`;

    canvas.width = Math.floor(LOGICAL_WIDTH * dpr);
    canvas.height = Math.floor(LOGICAL_HEIGHT * dpr);

    // Scale context so all drawing uses logical coordinates (0..LOGICAL_WIDTH, 0..LOGICAL_HEIGHT)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  // --- Rainforest Environment Data ---

  const VINES = [
    { x: 110, length: 240, swaySpeed: 1.1, phase: 0.2, leafCount: 8, color: "#2d7a3e" },
    { x: 240, length: 170, swaySpeed: 1.4, phase: 1.5, leafCount: 6, color: "#3b944b" },
    { x: 470, length: 140, swaySpeed: 0.9, phase: 2.3, leafCount: 5, color: "#266b36" },
    { x: 790, length: 185, swaySpeed: 1.25, phase: 0.9, leafCount: 6, color: "#338544" },
    { x: 1020, length: 220, swaySpeed: 1.0, phase: 1.8, leafCount: 7, color: "#2b733b" },
    { x: 1175, length: 260, swaySpeed: 1.35, phase: 2.9, leafCount: 9, color: "#235e30" },
  ];

  const POLLEN_MOTES = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 173) % LOGICAL_WIDTH,
    y: 90 + ((i * 97) % 520),
    radius: 1.5 + (i % 3) * 0.9,
    speedY: 8 + (i % 5) * 3,
    driftAmp: 12 + (i % 4) * 6,
    phase: i * 0.7,
  }));

  // Level Definitions
  const LEVELS = [
    // Level 1: Structured Tutorial Challenge
    {
      platforms: [
        { x: 450, y: 555, w: 200, h: 26, type: "branch" },
        { x: 730, y: 480, w: 200, h: 26, type: "branch" },
        { x: 970, y: 400, w: 200, h: 24, type: "branch" },
        { x: 680, y: 310, w: 210, h: 24, type: "canopy" },
        { x: 390, y: 230, w: 210, h: 24, type: "canopy" },
        { x: 130, y: 155, w: 190, h: 24, type: "canopy", isFinish: true },
      ],
      seeds: [
        { x: 230, y: 612, radius: 10, phase: 0.2 },
        { x: 360, y: 612, radius: 10, phase: 0.9 },
        { x: 550, y: 529, radius: 10, phase: 1.5 },
        { x: 830, y: 454, radius: 10, phase: 2.1 },
        { x: 1070, y: 374, radius: 10, phase: 0.6 },
        { x: 785, y: 284, radius: 10, phase: 1.3 },
        { x: 495, y: 204, radius: 10, phase: 2.4 },
        { x: 225, y: 129, radius: 10, phase: 1.8 },
      ],
    },
    // Level 2: Challenging Rainforest Arena (more platforms, wider gaps, complex seed placements)
    {
      platforms: [
        // Lower split branches
        { x: 250, y: 545, w: 155, h: 26, type: "branch" },
        { x: 860, y: 545, w: 155, h: 26, type: "branch" },
        // Mid-lower stepping branches with wider gaps
        { x: 540, y: 465, w: 160, h: 26, type: "branch" },
        { x: 100, y: 400, w: 145, h: 24, type: "branch" },
        { x: 1020, y: 395, w: 150, h: 24, type: "branch" },
        // Upper-mid canopy
        { x: 340, y: 325, w: 150, h: 24, type: "canopy" },
        { x: 750, y: 315, w: 150, h: 24, type: "canopy" },
        // High canopy & finish
        { x: 545, y: 230, w: 145, h: 24, type: "canopy" },
        { x: 830, y: 150, w: 165, h: 24, type: "canopy", isFinish: true },
      ],
      seeds: [
        // Floor & jump-arc seeds
        { x: 460, y: 612, radius: 10, phase: 0.3 },
        { x: 760, y: 612, radius: 10, phase: 1.4 },
        // Lower branches
        { x: 325, y: 519, radius: 10, phase: 0.8 },
        { x: 935, y: 519, radius: 10, phase: 2.0 },
        // Mid-air arc between lower and center branch
        { x: 465, y: 470, radius: 10, phase: 1.1 },
        { x: 620, y: 439, radius: 10, phase: 2.5 },
        // Outer high branches
        { x: 170, y: 374, radius: 10, phase: 0.5 },
        { x: 1095, y: 369, radius: 10, phase: 1.9 },
        // Upper canopy
        { x: 415, y: 299, radius: 10, phase: 2.3 },
        { x: 825, y: 289, radius: 10, phase: 0.9 },
        // High canopy & finish
        { x: 615, y: 204, radius: 10, phase: 1.6 },
        { x: 912, y: 124, radius: 10, phase: 2.7 },
      ],
      hazards: [
        // Two falling thorny leaves at different speeds
        { type: "falling", x: 465, startY: 70, endY: 638, speedY: 110, radius: 12, phase: 0.0 },
        { type: "falling", x: 760, startY: 70, endY: 638, speedY: 155, radius: 12, phase: 1.8 },
        // Two swinging thorny branches with opposite phases & different speeds
        { type: "swing", anchorX: 415, anchorY: 150, length: 145, amplitude: 0.65, speed: 1.7, radius: 13, phase: 0.5 },
        { type: "swing", anchorX: 825, anchorY: 150, length: 135, amplitude: 0.6, speed: 2.2, radius: 13, phase: 2.6 },
        // Horizontal floor patrol & vertical canopy patrol
        { type: "patrol", minX: 520, maxX: 720, y: 618, speed: 1.6, radius: 13, phase: 1.2 },
        { type: "vpatrol", x: 615, minY: 155, maxY: 315, speed: 2.0, radius: 12, phase: 0.4 },
      ],
    },
  ];

  let PLATFORMS = [];
  let SEEDS = [];
  let HAZARDS = [];

  function loadLevel(levelNumber) {
    const index = (levelNumber - 1) % LEVELS.length;
    const def = LEVELS[index];
    PLATFORMS = def.platforms.map((p) => ({ ...p }));
    SEEDS = def.seeds.map((s) => ({ ...s, collected: false }));
    HAZARDS = (def.hazards || []).map((h) => ({
      ...h,
      x: h.x ?? h.anchorX ?? h.minX,
      y: h.y ?? h.startY ?? h.minY ?? h.anchorY,
    }));
  }

  loadLevel(1);

  const FLOWERS = [
    { x: 95, y: 642, color: "#ff6b6b", center: "#ffd166", scale: 1.0 },
    { x: 310, y: 644, color: "#ff9f1c", center: "#fff3b0", scale: 0.85 },
    { x: 560, y: 640, color: "#f72585", center: "#ffe66d", scale: 1.05 },
    { x: 760, y: 643, color: "#ffbe0b", center: "#fb5607", scale: 0.9 },
    { x: 980, y: 641, color: "#ff5c8a", center: "#fff07c", scale: 1.0 },
    { x: 1145, y: 644, color: "#ff7b54", center: "#ffd56b", scale: 0.85 },
  ];

  // --- Drawing Helpers ---

  function drawSkyAndSunbeams() {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    skyGrad.addColorStop(0, "#1d5c63");
    skyGrad.addColorStop(0.35, "#3a8e7c");
    skyGrad.addColorStop(0.7, "#76c893");
    skyGrad.addColorStop(1, "#b5e48c");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Warm sun glow in upper-left canopy
    const sunGrad = ctx.createRadialGradient(220, 80, 20, 220, 80, 420);
    sunGrad.addColorStop(0, "rgba(255, 245, 180, 0.45)");
    sunGrad.addColorStop(0.5, "rgba(255, 230, 140, 0.14)");
    sunGrad.addColorStop(1, "rgba(255, 230, 140, 0)");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Diagonal sunbeams filtering through the trees
    ctx.save();
    const beams = [
      { x: 140, wTop: 70, wBot: 210, alpha: 0.09 },
      { x: 380, wTop: 90, wBot: 260, alpha: 0.07 },
      { x: 720, wTop: 65, wBot: 190, alpha: 0.06 },
      { x: 960, wTop: 80, wBot: 220, alpha: 0.05 },
    ];
    for (const beam of beams) {
      const beamGrad = ctx.createLinearGradient(beam.x, 0, beam.x + 180, LOGICAL_HEIGHT);
      beamGrad.addColorStop(0, `rgba(255, 248, 196, ${beam.alpha})`);
      beamGrad.addColorStop(1, "rgba(255, 248, 196, 0)");
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(beam.x, 0);
      ctx.lineTo(beam.x + beam.wTop, 0);
      ctx.lineTo(beam.x + beam.wBot + 220, LOGICAL_HEIGHT);
      ctx.lineTo(beam.x + 140, LOGICAL_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawDistantJungle() {
    // Far misty ridge
    ctx.fillStyle = "#2b7a6b";
    ctx.beginPath();
    ctx.moveTo(0, 440);
    ctx.quadraticCurveTo(210, 350, 440, 410);
    ctx.quadraticCurveTo(720, 470, 960, 375);
    ctx.quadraticCurveTo(1140, 320, LOGICAL_WIDTH, 390);
    ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.lineTo(0, LOGICAL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Distant silhouette tree tops
    ctx.fillStyle = "#226656";
    for (let x = -40; x < LOGICAL_WIDTH + 60; x += 75) {
      const h = 390 + Math.sin(x * 0.03) * 35;
      ctx.beginPath();
      ctx.arc(x, h, 55, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft atmospheric mist band
    const mistGrad = ctx.createLinearGradient(0, 360, 0, 560);
    mistGrad.addColorStop(0, "rgba(181, 228, 140, 0)");
    mistGrad.addColorStop(0.5, "rgba(205, 240, 180, 0.18)");
    mistGrad.addColorStop(1, "rgba(181, 228, 140, 0)");
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, 360, LOGICAL_WIDTH, 200);
  }

  function drawTreeTrunk(x, width, topY, bottomY, color, highlightColor) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - width * 0.45, topY);
    ctx.quadraticCurveTo(x - width * 0.35, (topY + bottomY) * 0.5, x - width * 0.75, bottomY);
    ctx.lineTo(x + width * 0.75, bottomY);
    ctx.quadraticCurveTo(x + width * 0.35, (topY + bottomY) * 0.5, x + width * 0.45, topY);
    ctx.closePath();
    ctx.fill();

    // Subtle sunlit bark highlight on left side
    ctx.fillStyle = highlightColor;
    ctx.beginPath();
    ctx.moveTo(x - width * 0.42, topY);
    ctx.quadraticCurveTo(x - width * 0.32, (topY + bottomY) * 0.5, x - width * 0.65, bottomY);
    ctx.lineTo(x - width * 0.35, bottomY);
    ctx.quadraticCurveTo(x - width * 0.15, (topY + bottomY) * 0.5, x - width * 0.18, topY);
    ctx.closePath();
    ctx.fill();
  }

  function drawMidgroundTrees() {
    const trunks = [
      { x: 95, w: 72, top: 40, color: "#3d2b24", hi: "#594036" },
      { x: 350, w: 54, top: 60, color: "#453229", hi: "#63493c" },
      { x: 640, w: 62, top: 30, color: "#3b2922", hi: "#543c32" },
      { x: 930, w: 58, top: 50, color: "#453229", hi: "#63493c" },
      { x: 1185, w: 80, top: 20, color: "#36251f", hi: "#4f382f" },
    ];

    for (const t of trunks) {
      drawTreeTrunk(t.x, t.w, t.top, 660, t.color, t.hi);
    }

    // Lush layered canopy clusters at the top
    const canopyClusters = [
      { x: 60, y: 40, r: 95, c: "#1b5e32" },
      { x: 180, y: 25, r: 105, c: "#237a40" },
      { x: 330, y: 45, r: 90, c: "#2d934c" },
      { x: 480, y: 20, r: 100, c: "#1f6f39" },
      { x: 640, y: 35, r: 110, c: "#288545" },
      { x: 810, y: 25, r: 95, c: "#21733b" },
      { x: 960, y: 45, r: 105, c: "#2e964e" },
      { x: 1120, y: 25, r: 100, c: "#1d6334" },
      { x: 1240, y: 45, r: 95, c: "#17522b" },
    ];

    for (const cluster of canopyClusters) {
      ctx.fillStyle = cluster.c;
      ctx.beginPath();
      ctx.arc(cluster.x, cluster.y, cluster.r, 0, Math.PI * 2);
      ctx.fill();

      // Sunlit leaf highlight
      ctx.fillStyle = "rgba(167, 232, 114, 0.22)";
      ctx.beginPath();
      ctx.arc(cluster.x - cluster.r * 0.2, cluster.y - cluster.r * 0.2, cluster.r * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBranchPlatform(p) {
    const { x, y, w, h } = p;

    // Wooden branch body
    ctx.fillStyle = "#4d3528";
    ctx.beginPath();
    ctx.roundRect(x, y + 6, w, h - 6, 12);
    ctx.fill();

    // Bark underside shadow
    ctx.fillStyle = "#36241b";
    ctx.beginPath();
    ctx.roundRect(x + 4, y + h - 8, w - 8, 8, 6);
    ctx.fill();

    // Vibrant mossy top layer
    const mossGrad = ctx.createLinearGradient(x, y, x, y + 14);
    mossGrad.addColorStop(0, "#76c84d");
    mossGrad.addColorStop(1, "#388e3c");
    ctx.fillStyle = mossGrad;
    ctx.beginPath();
    ctx.roundRect(x - 4, y, w + 8, 13, 8);
    ctx.fill();

    // Small hanging moss tufts
    ctx.fillStyle = "#4caf50";
    for (let mx = x + 18; mx < x + w - 18; mx += 36) {
      ctx.beginPath();
      ctx.arc(mx, y + 12, 5, 0, Math.PI);
      ctx.fill();
    }
  }

  function drawCanopyPlatform(p) {
    const { x, y, w, h } = p;

    // Lush leafy underside
    ctx.fillStyle = "#1b5e32";
    ctx.beginPath();
    ctx.roundRect(x + 6, y + 6, w - 12, h - 4, 12);
    ctx.fill();

    // Overlapping foliage puffs along the canopy
    ctx.fillStyle = "#2d934c";
    for (let lx = x + 16; lx < x + w - 12; lx += 28) {
      ctx.beginPath();
      ctx.arc(lx, y + 12, 13, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bright sunlit canopy top surface
    const canopyGrad = ctx.createLinearGradient(x, y, x, y + 14);
    canopyGrad.addColorStop(0, "#99e265");
    canopyGrad.addColorStop(1, "#38b000");
    ctx.fillStyle = canopyGrad;
    ctx.beginPath();
    ctx.roundRect(x - 4, y, w + 8, 12, 8);
    ctx.fill();

    // Finish platform beacon/flag
    if (p.isFinish) {
      const allCollected = collectedSeedsCount === SEEDS.length;
      const flagX = x + 28;
      const flagTopY = y - 46;

      // Pole
      ctx.strokeStyle = "#f7e8c8";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(flagX, y);
      ctx.lineTo(flagX, flagTopY);
      ctx.stroke();

      // Pennant
      ctx.fillStyle = allCollected ? "#ffe66d" : "#ff9f1c";
      ctx.beginPath();
      ctx.moveTo(flagX, flagTopY);
      ctx.lineTo(flagX + 26, flagTopY + 9);
      ctx.lineTo(flagX, flagTopY + 18);
      ctx.closePath();
      ctx.fill();

      // Finish label
      ctx.fillStyle = allCollected ? "#ffe66d" : "#f7f9f2";
      ctx.font = "700 11px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("FINISH", flagX + 12, flagTopY - 8);
    }
  }

  function drawPlatform(p) {
    if (p.type === "canopy") {
      drawCanopyPlatform(p);
    } else {
      drawBranchPlatform(p);
    }
  }

  function drawVine(vine, time) {
    const sway = Math.sin(time * vine.swaySpeed + vine.phase) * 14;
    const startX = vine.x;
    const startY = 0;
    const endX = vine.x + sway;
    const endY = vine.length;
    const cpX = vine.x + sway * 0.45;
    const cpY = vine.length * 0.5;

    ctx.strokeStyle = "#22572e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(cpX, cpY, endX, endY);
    ctx.stroke();

    // Leaves along the vine
    ctx.fillStyle = vine.color;
    for (let i = 1; i <= vine.leafCount; i++) {
      const t = i / (vine.leafCount + 1);
      const invT = 1 - t;
      const lx = invT * invT * startX + 2 * invT * t * cpX + t * t * endX;
      const ly = invT * invT * startY + 2 * invT * t * cpY + t * t * endY;
      const dir = i % 2 === 0 ? 1 : -1;

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(dir * 0.6 + sway * 0.01);
      ctx.beginPath();
      ctx.ellipse(dir * 8, 0, 9, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawFlower(f) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(f.scale, f.scale);

    // Stem
    ctx.strokeStyle = "#2d7a3e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(0, 0);
    ctx.stroke();

    // Petals
    ctx.fillStyle = f.color;
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.ellipse(
        Math.cos(angle) * 6,
        Math.sin(angle) * 6,
        5,
        3.5,
        angle,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Center
    ctx.fillStyle = f.center;
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawForestFloor() {
    // Rich soil base
    const earthGrad = ctx.createLinearGradient(0, 645, 0, LOGICAL_HEIGHT);
    earthGrad.addColorStop(0, "#3d2a20");
    earthGrad.addColorStop(1, "#211610");
    ctx.fillStyle = earthGrad;
    ctx.fillRect(0, 648, LOGICAL_WIDTH, LOGICAL_HEIGHT - 648);

    // Lush grass & moss top strip
    const grassGrad = ctx.createLinearGradient(0, 636, 0, 662);
    grassGrad.addColorStop(0, "#76c84d");
    grassGrad.addColorStop(1, "#2e7d32");
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, 638, LOGICAL_WIDTH, 20);

    // Grass blades & small ferns along the floor
    ctx.fillStyle = "#52b788";
    for (let gx = 10; gx < LOGICAL_WIDTH; gx += 22) {
      const h = 10 + ((gx * 13) % 10);
      ctx.beginPath();
      ctx.moveTo(gx, 640);
      ctx.lineTo(gx + 5, 640 - h);
      ctx.lineTo(gx + 10, 640);
      ctx.closePath();
      ctx.fill();
    }

    for (const flower of FLOWERS) {
      drawFlower(flower);
    }
  }

  function drawSeed(seed, time) {
    if (seed.collected) return;

    const bob = Math.sin(time * 3.5 + seed.phase) * 4;
    const pulse = 1 + Math.sin(time * 4.5 + seed.phase) * 0.15;
    const sx = seed.x;
    const sy = seed.y + bob;

    ctx.save();

    // Outer soft glow
    const glow = ctx.createRadialGradient(sx, sy, 2, sx, sy, seed.radius * 2.4 * pulse);
    glow.addColorStop(0, "rgba(255, 245, 130, 0.85)");
    glow.addColorStop(0.5, "rgba(140, 255, 140, 0.32)");
    glow.addColorStop(1, "rgba(140, 255, 140, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, seed.radius * 2.4 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Teardrop seed body
    ctx.fillStyle = "#ffe66d";
    ctx.strokeStyle = "#e09f3e";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy - seed.radius);
    ctx.quadraticCurveTo(sx + seed.radius, sy, sx, sy + seed.radius);
    ctx.quadraticCurveTo(sx - seed.radius, sy, sx, sy - seed.radius);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner bright core
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(sx - 2, sy - 1, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Tiny green sprout leaf on top
    ctx.fillStyle = "#70e000";
    ctx.beginPath();
    ctx.ellipse(sx + 4, sy - seed.radius - 1, 4.5, 2.5, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawPollenMotes(time) {
    for (const mote of POLLEN_MOTES) {
      const y = (mote.y - time * mote.speedY) % 560;
      const wrappedY = y < 60 ? y + 560 : y;
      const x = mote.x + Math.sin(time * 0.9 + mote.phase) * mote.driftAmp;

      ctx.fillStyle = "rgba(255, 246, 179, 0.55)";
      ctx.beginPath();
      ctx.arc(x, wrappedY, mote.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawForegroundFraming() {
    // Dark silhouette leaves in bottom corners for depth
    ctx.fillStyle = "#133a20";
    const corners = [
      { x: 0, y: 720, r: 95 },
      { x: 70, y: 725, r: 70 },
      { x: 1280, y: 720, r: 95 },
      { x: 1210, y: 725, r: 70 },
    ];
    for (const c of corners) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const FLOOR_Y = 638;

  // Player (Cute Rainforest Explorer)
  const player = {
    x: 90,
    y: FLOOR_Y - 56,
    width: 34,
    height: 56,
    vx: 0,
    vy: 0,
    maxSpeed: 300,
    accel: 2200,
    friction: 1800,
    jumpForce: -560,
    gravity: 1350,
    facing: 1, // 1 = right, -1 = left
    onGround: true,
    state: "idle", // "idle" | "walk" | "jump" | "fall"
    animTime: 0,
    invulnTimer: 0,
  };

  // Scoring & Game State Machine ("start" | "playing" | "levelComplete" | "gameOver" | "victory")
  const GAME_TITLE = "Canopy Quest";
  const POINTS_PER_SEED = 100;
  const MAX_LIVES = 3;
  const LEVEL_TIME_LIMIT = 60;
  let gameState = "start";
  let score = 0;
  let lives = MAX_LIVES;
  let collectedSeedsCount = 0;
  let level = 1;
  let timeRemaining = LEVEL_TIME_LIMIT;
  let loseReason = "";

  // Overlay button bounds (logical coordinates)
  const NEXT_BTN = {
    x: LOGICAL_WIDTH / 2 - 90,
    y: LOGICAL_HEIGHT / 2 + 24,
    w: 180,
    h: 44,
  };
  const MENU_BTN = {
    x: LOGICAL_WIDTH / 2 + 12,
    y: LOGICAL_HEIGHT / 2 + 24,
    w: 160,
    h: 44,
  };
  const MUTE_BTN = {
    x: LOGICAL_WIDTH - 460 - 44,
    y: 16,
    w: 44,
    h: 48,
  };

  let mousePos = { x: -1, y: -1 };

  function checkLevelCompletion() {
    if (gameState !== "playing" || collectedSeedsCount < SEEDS.length || !player.onGround) {
      return;
    }

    const finishPlatform = PLATFORMS.find((p) => p.isFinish);
    if (!finishPlatform) return;

    const onFinishX =
      player.x + player.width > finishPlatform.x &&
      player.x < finishPlatform.x + finishPlatform.w;
    const onFinishY = Math.abs(player.y + player.height - finishPlatform.y) < 2;

    if (onFinishX && onFinishY) {
      player.vx = 0;
      player.vy = 0;
      player.state = "idle";
      gameState = level >= LEVELS.length ? "victory" : "levelComplete";
    }
  }

  function resetPlayerForLevel() {
    player.x = 90;
    player.y = FLOOR_Y - player.height;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.onGround = true;
    player.state = "idle";
    player.invulnTimer = 0;
  }

  function startGame() {
    score = 0;
    lives = MAX_LIVES;
    level = 1;
    collectedSeedsCount = 0;
    timeRemaining = LEVEL_TIME_LIMIT;
    loseReason = "";
    gameState = "playing";
    resetPlayerForLevel();
    loadLevel(1);
  }

  function startNextLevel() {
    level += 1;
    gameState = "playing";
    loseReason = "";
    timeRemaining = LEVEL_TIME_LIMIT;
    collectedSeedsCount = 0;
    resetPlayerForLevel();
    loadLevel(level);
  }

  function restartCurrentLevel() {
    score = 0;
    lives = MAX_LIVES;
    gameState = "playing";
    loseReason = "";
    timeRemaining = LEVEL_TIME_LIMIT;
    collectedSeedsCount = 0;
    resetPlayerForLevel();
    loadLevel(level);
  }

  function goToMainMenu() {
    score = 0;
    lives = MAX_LIVES;
    level = 1;
    collectedSeedsCount = 0;
    timeRemaining = LEVEL_TIME_LIMIT;
    loseReason = "";
    gameState = "start";
    resetPlayerForLevel();
    loadLevel(1);
  }

  function handleOverlayAction() {
    if (gameState === "start" || gameState === "victory") {
      startGame();
    } else if (gameState === "levelComplete") {
      startNextLevel();
    } else if (gameState === "gameOver") {
      restartCurrentLevel();
    }
  }

  function isInsideRect(x, y, rect) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  canvas.addEventListener("mousemove", (event) => {
    const rect = canvas.getBoundingClientRect();
    mousePos.x = ((event.clientX - rect.left) * LOGICAL_WIDTH) / rect.width;
    mousePos.y = ((event.clientY - rect.top) * LOGICAL_HEIGHT) / rect.height;

    const hoveringMute = isInsideRect(mousePos.x, mousePos.y, MUTE_BTN);
    const hoveringOverlay =
      gameState !== "playing" &&
      (isInsideRect(mousePos.x, mousePos.y, NEXT_BTN) ||
        (gameState !== "start" && isInsideRect(mousePos.x, mousePos.y, MENU_BTN)));

    canvas.style.cursor = hoveringMute || hoveringOverlay ? "pointer" : "default";
  });

  canvas.addEventListener("click", (event) => {
    AudioEngine.unlock();
    const rect = canvas.getBoundingClientRect();
    const scaleX = LOGICAL_WIDTH / rect.width;
    const scaleY = LOGICAL_HEIGHT / rect.height;
    const clickX = (event.clientX - rect.left) * scaleX;
    const clickY = (event.clientY - rect.top) * scaleY;

    if (isInsideRect(clickX, clickY, MUTE_BTN)) {
      AudioEngine.toggleMute();
      AudioEngine.playClick();
      return;
    }

    if (gameState === "playing") return;

    if (isInsideRect(clickX, clickY, NEXT_BTN)) {
      AudioEngine.playClick();
      handleOverlayAction();
    } else if (gameState !== "start" && isInsideRect(clickX, clickY, MENU_BTN)) {
      AudioEngine.playClick();
      goToMainMenu();
    }
  });
  let lastTimestamp = 0;
  let elapsedTime = 0;

  function updatePlayer(dt) {
    const moveLeft = keys.ArrowLeft || keys.KeyA;
    const moveRight = keys.ArrowRight || keys.KeyD;
    const jumpPressed = keys.Space || keys.ArrowUp;

    if (moveLeft && !moveRight) {
      player.vx -= player.accel * dt;
      if (player.vx < -player.maxSpeed) player.vx = -player.maxSpeed;
      player.facing = -1;
    } else if (moveRight && !moveLeft) {
      player.vx += player.accel * dt;
      if (player.vx > player.maxSpeed) player.vx = player.maxSpeed;
      player.facing = 1;
    } else {
      // Smooth deceleration
      if (player.vx > 0) {
        player.vx = Math.max(0, player.vx - player.friction * dt);
      } else if (player.vx < 0) {
        player.vx = Math.min(0, player.vx + player.friction * dt);
      }
    }

    if (jumpPressed && player.onGround) {
      player.vy = player.jumpForce;
      player.onGround = false;
      AudioEngine.playJump();
      spawnParticles(player.x + player.width / 2, player.y + player.height, "#b5e48c", 6, 80);
    }

    player.vy += player.gravity * dt;

    // Horizontal movement & canvas bounds
    player.x += player.vx * dt;
    if (player.x < 0) {
      player.x = 0;
      player.vx = 0;
    } else if (player.x + player.width > LOGICAL_WIDTH) {
      player.x = LOGICAL_WIDTH - player.width;
      player.vx = 0;
    }

    // Vertical movement & one-way platform + floor collision
    const prevBottom = player.y + player.height;
    player.y += player.vy * dt;
    if (player.y < 0) {
      player.y = 0;
      if (player.vy < 0) player.vy = 0;
    }
    const newBottom = player.y + player.height;

    player.onGround = false;

    if (player.vy >= 0) {
      for (const p of PLATFORMS) {
        const withinX =
          player.x + player.width * 0.8 > p.x &&
          player.x + player.width * 0.2 < p.x + p.w;
        if (withinX && prevBottom <= p.y + 4 && newBottom >= p.y) {
          player.y = p.y - player.height;
          player.vy = 0;
          player.onGround = true;
          break;
        }
      }
    }

    if (player.y + player.height >= FLOOR_Y) {
      player.y = FLOOR_Y - player.height;
      player.vy = 0;
      player.onGround = true;
    }

    // Animation state
    if (!player.onGround) {
      player.state = player.vy < 0 ? "jump" : "fall";
    } else if (Math.abs(player.vx) > 10) {
      player.state = "walk";
    } else {
      player.state = "idle";
    }

    player.animTime += dt;
    if (player.invulnTimer > 0) {
      player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    }
  }

  function updateHazards(dt) {
    for (const h of HAZARDS) {
      if (h.type === "falling") {
        h.y += h.speedY * dt;
        if (h.y > h.endY) {
          h.y = h.startY;
        }
      } else if (h.type === "swing") {
        const angle = Math.sin(levelTime * h.speed + h.phase) * h.amplitude;
        h.x = h.anchorX + Math.sin(angle) * h.length;
        h.y = h.anchorY + Math.cos(angle) * h.length;
      } else if (h.type === "patrol") {
        const t = (Math.sin(levelTime * h.speed + h.phase) + 1) * 0.5;
        h.x = h.minX + t * (h.maxX - h.minX);
      } else if (h.type === "vpatrol") {
        const t = (Math.sin(levelTime * h.speed + h.phase) + 1) * 0.5;
        h.y = h.minY + t * (h.maxY - h.minY);
      }

      if (player.invulnTimer > 0) continue;

      const closestX = Math.max(player.x, Math.min(h.x, player.x + player.width));
      const closestY = Math.max(player.y, Math.min(h.y, player.y + player.height));
      const dx = h.x - closestX;
      const dy = h.y - closestY;

      if (dx * dx + dy * dy <= h.radius * h.radius) {
        lives = Math.max(0, lives - 1);
        player.invulnTimer = 1.5;
        AudioEngine.playHit();
        spawnParticles(player.x + player.width / 2, player.y + player.height / 2, "#ff6b6b", 12, 140);

        if (lives <= 0) {
          gameState = "gameOver";
          loseReason = "Out of Lives!";
          player.vx = 0;
          player.vy = 0;
          player.state = "idle";
        } else {
          // Small knockback upward so the player can recover
          player.vy = -260;
          player.vx = player.x + player.width / 2 < h.x ? -180 : 180;
        }
        break;
      }
    }
  }

  function updateSeeds() {
    for (const seed of SEEDS) {
      if (seed.collected) continue;

      // Closest point on player's bounding box to the seed center
      const closestX = Math.max(player.x, Math.min(seed.x, player.x + player.width));
      const closestY = Math.max(player.y, Math.min(seed.y, player.y + player.height));
      const dx = seed.x - closestX;
      const dy = seed.y - closestY;

      if (dx * dx + dy * dy <= seed.radius * seed.radius) {
        seed.collected = true;
        score += POINTS_PER_SEED;
        collectedSeedsCount += 1;
        AudioEngine.playSeed();
        spawnParticles(seed.x, seed.y, "#ffe66d", 12, 130);
      }
    }
  }

  function drawHazards() {
    for (const h of HAZARDS) {
      ctx.save();

      if (h.type === "swing") {
        ctx.strokeStyle = "#7a2e2e";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(h.anchorX, h.anchorY);
        ctx.lineTo(h.x, h.y);
        ctx.stroke();
      }

      // Spiky crimson hazard body
      ctx.fillStyle = "#e63946";
      ctx.strokeStyle = "#ffb703";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner warning core
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius * 0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawExplorer(p, time) {
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 12) % 2 === 0) {
      return;
    }
    const cx = p.x + p.width / 2;
    const bottomY = p.y + p.height;

    // Ground shadow when on or near a surface
    if (p.onGround) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
      ctx.beginPath();
      ctx.ellipse(cx, bottomY, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(cx, bottomY);
    ctx.scale(p.facing, 1);

    // Animation parameters
    let bobY = 0;
    let bodyTilt = 0;
    let leftLegAngle = 0;
    let rightLegAngle = 0;
    let leftArmAngle = 0;
    let rightArmAngle = 0;
    let hatLift = 0;
    let scarfWave = Math.sin(time * 4) * 3;

    if (p.state === "idle") {
      bobY = Math.sin(time * 3.2) * 1.5;
      leftArmAngle = Math.sin(time * 3.2) * 0.06;
      rightArmAngle = -Math.sin(time * 3.2) * 0.06;
    } else if (p.state === "walk") {
      const cycle = p.animTime * 12;
      bobY = -Math.abs(Math.sin(cycle)) * 4;
      bodyTilt = 0.08;
      leftLegAngle = Math.sin(cycle) * 0.55;
      rightLegAngle = -Math.sin(cycle) * 0.55;
      leftArmAngle = -Math.sin(cycle) * 0.5;
      rightArmAngle = Math.sin(cycle) * 0.5;
      scarfWave = Math.sin(cycle * 1.2) * 5 - 4;
    } else if (p.state === "jump") {
      bodyTilt = -0.06;
      leftLegAngle = 0.35;
      rightLegAngle = -0.25;
      leftArmAngle = -2.2;
      rightArmAngle = -2.4;
      hatLift = -2;
      scarfWave = 8;
    } else if (p.state === "fall") {
      bodyTilt = 0.06;
      leftLegAngle = -0.25;
      rightLegAngle = 0.35;
      leftArmAngle = -1.1;
      rightArmAngle = -1.3;
      hatLift = -3;
      scarfWave = -10 + Math.sin(time * 14) * 3;
    }

    ctx.translate(0, bobY);
    ctx.rotate(bodyTilt);

    // Backpack (golden yellow, distinct from foliage)
    ctx.fillStyle = "#ffd166";
    ctx.strokeStyle = "#b57c1e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-16, -38, 12, 20, 5);
    ctx.fill();
    ctx.stroke();

    // Back leg
    ctx.save();
    ctx.translate(-4, -14);
    ctx.rotate(leftLegAngle);
    ctx.fillStyle = "#2b3a55";
    ctx.beginPath();
    ctx.roundRect(-4, 0, 8, 10, 3);
    ctx.fill();
    ctx.fillStyle = "#1d2d44";
    ctx.beginPath();
    ctx.roundRect(-4, 8, 10, 6, 3);
    ctx.fill();
    ctx.restore();

    // Front leg
    ctx.save();
    ctx.translate(4, -14);
    ctx.rotate(rightLegAngle);
    ctx.fillStyle = "#35496b";
    ctx.beginPath();
    ctx.roundRect(-4, 0, 8, 10, 3);
    ctx.fill();
    ctx.fillStyle = "#1d2d44";
    ctx.beginPath();
    ctx.roundRect(-4, 8, 10, 6, 3);
    ctx.fill();
    ctx.restore();

    // Back arm
    ctx.save();
    ctx.translate(-6, -33);
    ctx.rotate(leftArmAngle);
    ctx.fillStyle = "#e85d3f";
    ctx.beginPath();
    ctx.roundRect(-3, 0, 6, 13, 3);
    ctx.fill();
    ctx.fillStyle = "#ffcdb2";
    ctx.beginPath();
    ctx.arc(0, 14, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Torso (bright coral-orange explorer jacket)
    ctx.fillStyle = "#ff6b4a";
    ctx.strokeStyle = "#b83b24";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-10, -37, 20, 24, 7);
    ctx.fill();
    ctx.stroke();

    // Jacket collar / chest pocket detail
    ctx.fillStyle = "#ff8c69";
    ctx.beginPath();
    ctx.roundRect(1, -30, 6, 6, 2);
    ctx.fill();

    // Flowing teal scarf
    ctx.fillStyle = "#00e5ff";
    ctx.beginPath();
    ctx.moveTo(-8, -36);
    ctx.quadraticCurveTo(-18, -34 + scarfWave * 0.5, -24, -30 + scarfWave);
    ctx.quadraticCurveTo(-17, -26 + scarfWave * 0.5, -7, -32);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(-9, -38, 18, 6, 3);
    ctx.fill();

    // Head
    ctx.fillStyle = "#ffcdb2";
    ctx.strokeStyle = "#d49a7c";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(1, -46, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rosy cheek
    ctx.fillStyle = "rgba(255, 107, 107, 0.45)";
    ctx.beginPath();
    ctx.arc(7, -43, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Eye (with occasional blink in idle)
    const isBlinking = p.state === "idle" && Math.sin(time * 2.1) > 0.96;
    ctx.fillStyle = "#1d2d44";
    if (isBlinking) {
      ctx.fillRect(5, -47, 4, 1.5);
    } else {
      ctx.beginPath();
      ctx.arc(7, -47, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(7.6, -47.7, 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Explorer pith/safari hat
    ctx.save();
    ctx.translate(0, hatLift);
    // Hat brim
    ctx.fillStyle = "#f7e8c8";
    ctx.strokeStyle = "#bfa475";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(1, -53, 15, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hat crown
    ctx.fillStyle = "#fff3d6";
    ctx.beginPath();
    ctx.arc(1, -54, 9.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hat band
    ctx.fillStyle = "#d4a373";
    ctx.fillRect(-8, -56, 18, 3);
    ctx.restore();

    // Front arm
    ctx.save();
    ctx.translate(4, -33);
    ctx.rotate(rightArmAngle);
    ctx.fillStyle = "#ff6b4a";
    ctx.beginPath();
    ctx.roundRect(-3, 0, 6, 13, 3);
    ctx.fill();
    ctx.fillStyle = "#ffcdb2";
    ctx.beginPath();
    ctx.arc(0, 14, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function formatTime(seconds) {
    const totalSeconds = Math.max(0, Math.floor(seconds));
    const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const secs = String(totalSeconds % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  }

  function drawHUD() {
    const remainingSeeds = SEEDS.length - collectedSeedsCount;

    ctx.save();

    // Left HUD panel: Game Title & Level
    ctx.fillStyle = "rgba(13, 30, 22, 0.78)";
    ctx.strokeStyle = "rgba(167, 232, 114, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(20, 16, 290, 48, 14);
    ctx.fill();
    ctx.stroke();

    // Leaf emblem
    ctx.fillStyle = "#70e000";
    ctx.beginPath();
    ctx.ellipse(42, 40, 9, 5, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // Game Title
    ctx.fillStyle = "#f7f9f2";
    ctx.font = "700 18px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(GAME_TITLE, 60, 40);

    // Level pill
    ctx.fillStyle = "rgba(181, 228, 140, 0.2)";
    ctx.beginPath();
    ctx.roundRect(218, 26, 78, 28, 10);
    ctx.fill();

    ctx.fillStyle = "#b5e48c";
    ctx.font = "700 14px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`LVL ${level}`, 257, 40);

    // Lives (hearts) pill next to Level
    ctx.fillStyle = "rgba(13, 30, 22, 0.78)";
    ctx.strokeStyle = "rgba(167, 232, 114, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(322, 16, 108, 48, 14);
    ctx.fill();
    ctx.stroke();

    for (let i = 0; i < MAX_LIVES; i++) {
      const hx = 346 + i * 30;
      const hy = 40;
      ctx.fillStyle = i < lives ? "#ff5c8a" : "rgba(255, 255, 255, 0.18)";
      ctx.beginPath();
      ctx.arc(hx - 4, hy - 3, 5, 0, Math.PI * 2);
      ctx.arc(hx + 4, hy - 3, 5, 0, Math.PI * 2);
      ctx.moveTo(hx - 8.5, hy - 1);
      ctx.lineTo(hx, hy + 8);
      ctx.lineTo(hx + 8.5, hy - 1);
      ctx.fill();
    }

    // Right HUD panel: Score, Remaining Seeds, Timer
    const rightPanelW = 430;
    const rightPanelX = LOGICAL_WIDTH - rightPanelW - 20;
    ctx.fillStyle = "rgba(13, 30, 22, 0.78)";
    ctx.strokeStyle = "rgba(167, 232, 114, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(rightPanelX, 16, rightPanelW, 48, 14);
    ctx.fill();
    ctx.stroke();

    // Score
    ctx.fillStyle = "#ffe66d";
    ctx.font = "700 16px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`SCORE ${score}`, rightPanelX + 20, 40);

    // Divider 1
    ctx.strokeStyle = "rgba(167, 232, 114, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rightPanelX + 148, 26);
    ctx.lineTo(rightPanelX + 148, 54);
    ctx.stroke();

    // Mini seed icon + Remaining Seeds
    ctx.fillStyle = "#ffe66d";
    ctx.beginPath();
    ctx.moveTo(rightPanelX + 172, 31);
    ctx.quadraticCurveTo(rightPanelX + 179, 40, rightPanelX + 172, 49);
    ctx.quadraticCurveTo(rightPanelX + 165, 40, rightPanelX + 172, 31);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#70e000";
    ctx.beginPath();
    ctx.ellipse(rightPanelX + 175, 30, 3.5, 2, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f7f9f2";
    ctx.font = "600 16px system-ui, -apple-system, sans-serif";
    ctx.fillText(`SEEDS: ${remainingSeeds}`, rightPanelX + 190, 40);

    // Divider 2
    ctx.strokeStyle = "rgba(167, 232, 114, 0.25)";
    ctx.beginPath();
    ctx.moveTo(rightPanelX + 305, 26);
    ctx.lineTo(rightPanelX + 305, 54);
    ctx.stroke();

    // Countdown Timer (turns red when <= 10s)
    ctx.fillStyle = timeRemaining <= 10 ? "#ff6b6b" : "#b5e48c";
    ctx.font = "700 16px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`TIME ${formatTime(timeRemaining)}`, rightPanelX + rightPanelW - 20, 40);

    // Mute button
    const muteHover = isInsideRect(mousePos.x, mousePos.y, MUTE_BTN);
    ctx.fillStyle = muteHover ? "rgba(25, 52, 38, 0.9)" : "rgba(13, 30, 22, 0.78)";
    ctx.strokeStyle = "rgba(167, 232, 114, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(MUTE_BTN.x, MUTE_BTN.y, MUTE_BTN.w, MUTE_BTN.h, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = AudioEngine.isMuted() ? "#ff6b6b" : "#b5e48c";
    ctx.font = "700 16px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      AudioEngine.isMuted() ? "🔇" : "🔊",
      MUTE_BTN.x + MUTE_BTN.w / 2,
      MUTE_BTN.y + MUTE_BTN.h / 2 + 1
    );

    ctx.restore();
  }

  function drawTutorialHints() {
    ctx.save();
    ctx.font = "600 13px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const hints =
      level === 1
        ? [
            {
              text: "A / D or ← → to Move",
              x: 220,
              y: 565,
              visible: !SEEDS[0].collected || !SEEDS[1].collected,
            },
            {
              text: "SPACE or ↑ to Jump",
              x: 420,
              y: 510,
              visible: !SEEDS[2].collected,
            },
            {
              text: "Jump across gaps!",
              x: 690,
              y: 435,
              visible: !SEEDS[3].collected,
            },
          ]
        : [];

    for (const hint of hints) {
      if (!hint.visible) continue;
      const padX = 12;
      const textW = ctx.measureText(hint.text).width;
      const boxW = textW + padX * 2;

      ctx.fillStyle = "rgba(13, 30, 22, 0.72)";
      ctx.strokeStyle = "rgba(181, 228, 140, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(hint.x - boxW / 2, hint.y - 14, boxW, 28, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f7f9f2";
      ctx.fillText(hint.text, hint.x, hint.y);
    }

    // State overlays: Start, Level Complete, Game Over, Victory
    if (gameState !== "playing") {
      const isStart = gameState === "start";
      const isVictory = gameState === "victory";
      const isGameOver = gameState === "gameOver";

      const boxW = isStart ? 520 : 440;
      const boxH = isStart ? 250 : 190;
      const boxX = LOGICAL_WIDTH / 2 - boxW / 2;
      const boxY = LOGICAL_HEIGHT / 2 - boxH / 2 - 20;

      // Subtle backdrop dim
      ctx.fillStyle = "rgba(8, 18, 14, 0.45)";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      ctx.fillStyle = "rgba(13, 30, 22, 0.94)";
      ctx.strokeStyle = isGameOver ? "#e63946" : "#ffe66d";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 18);
      ctx.fill();
      ctx.stroke();

      let title = `Level ${level} Complete!`;
      let titleColor = "#ffe66d";
      let subtitle = `All ${SEEDS.length} seeds collected • Score: ${score} • Time Left: ${formatTime(timeRemaining)}`;
      let buttonLabel = "Next Level";
      let buttonColor = "#70e000";

      if (isStart) {
        title = GAME_TITLE;
        titleColor = "#b5e48c";
        subtitle = "Collect all glowing seeds and reach the FINISH flag!";
        buttonLabel = "Start Game";
      } else if (isVictory) {
        title = "Victory! Rainforest Mastered!";
        titleColor = "#ffe66d";
        subtitle = `Final Score: ${score} • Time Left: ${formatTime(timeRemaining)}`;
        buttonLabel = "Play Again";
      } else if (isGameOver) {
        title = loseReason || "Game Over!";
        titleColor = "#ff6b6b";
        subtitle = `Score: ${score} • Try Level ${level} again`;
        buttonLabel = "Restart Level";
        buttonColor = "#ff9f1c";
      }

      ctx.fillStyle = titleColor;
      ctx.font = "700 28px system-ui, -apple-system, sans-serif";
      ctx.fillText(title, LOGICAL_WIDTH / 2, boxY + 48);

      ctx.fillStyle = "#f7f9f2";
      ctx.font = "600 16px system-ui, -apple-system, sans-serif";
      ctx.fillText(subtitle, LOGICAL_WIDTH / 2, boxY + 88);

      if (isStart) {
        ctx.fillStyle = "#b5e48c";
        ctx.font = "500 14px system-ui, -apple-system, sans-serif";
        ctx.fillText(
          "Move: A / D or ← →   •   Jump: SPACE or ↑   •   Avoid red hazards!",
          LOGICAL_WIDTH / 2,
          boxY + 122
        );
      }

      const btnY = isStart ? boxY + 165 : boxY + 124;

      if (isStart) {
        NEXT_BTN.x = LOGICAL_WIDTH / 2 - 90;
        NEXT_BTN.w = 180;
        NEXT_BTN.y = btnY;

        ctx.fillStyle = buttonColor;
        ctx.beginPath();
        ctx.roundRect(NEXT_BTN.x, NEXT_BTN.y, NEXT_BTN.w, NEXT_BTN.h, 12);
        ctx.fill();

        ctx.fillStyle = "#0d1e16";
        ctx.font = "700 17px system-ui, -apple-system, sans-serif";
        ctx.fillText(buttonLabel, LOGICAL_WIDTH / 2, NEXT_BTN.y + NEXT_BTN.h / 2);
      } else {
        // Two side-by-side buttons: Primary action + Main Menu
        NEXT_BTN.w = 165;
        NEXT_BTN.x = LOGICAL_WIDTH / 2 - NEXT_BTN.w - 10;
        NEXT_BTN.y = btnY;

        MENU_BTN.w = 165;
        MENU_BTN.x = LOGICAL_WIDTH / 2 + 10;
        MENU_BTN.y = btnY;

        ctx.fillStyle = buttonColor;
        ctx.beginPath();
        ctx.roundRect(NEXT_BTN.x, NEXT_BTN.y, NEXT_BTN.w, NEXT_BTN.h, 12);
        ctx.fill();

        ctx.fillStyle = "#0d1e16";
        ctx.font = "700 16px system-ui, -apple-system, sans-serif";
        ctx.fillText(
          isGameOver ? "Restart" : buttonLabel,
          NEXT_BTN.x + NEXT_BTN.w / 2,
          NEXT_BTN.y + NEXT_BTN.h / 2
        );

        // Main Menu button
        ctx.fillStyle = "rgba(181, 228, 140, 0.2)";
        ctx.strokeStyle = "#b5e48c";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(MENU_BTN.x, MENU_BTN.y, MENU_BTN.w, MENU_BTN.h, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#f7f9f2";
        ctx.fillText(
          "Main Menu",
          MENU_BTN.x + MENU_BTN.w / 2,
          MENU_BTN.y + MENU_BTN.h / 2
        );
      }
    }

    ctx.restore();
  }

  function update(dt) {
    elapsedTime += dt;
    updateParticles(dt);
    if (gameState === "playing") {
      timeRemaining = Math.max(0, timeRemaining - dt);
      if (timeRemaining <= 0) {
        gameState = "gameOver";
        loseReason = "Time's Up!";
        player.vx = 0;
        player.vy = 0;
        player.state = "idle";
        return;
      }

      updatePlayer(dt);
      updateSeeds();
      updateHazards(dt);
      checkLevelCompletion();
    }
  }

  function render() {
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    drawSkyAndSunbeams();
    drawDistantJungle();
    drawMidgroundTrees();

    for (const vine of VINES) {
      drawVine(vine, elapsedTime);
    }

    for (const platform of PLATFORMS) {
      drawPlatform(platform);
    }

    drawForestFloor();

    for (const seed of SEEDS) {
      drawSeed(seed, elapsedTime);
    }

    drawHazards();
    drawExplorer(player, elapsedTime);
    drawParticles();
    drawPollenMotes(elapsedTime);
    drawForegroundFraming();
    drawTutorialHints();
    drawHUD();
  }

  function gameLoop(timestamp) {
    if (lastTimestamp === 0) {
      lastTimestamp = timestamp;
    }

    // Cap delta time to avoid huge jumps when tabbing back in
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.1);
    lastTimestamp = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);
})();
