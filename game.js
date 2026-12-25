(() => {
  "use strict";

  // Logical game resolution (16:9)
  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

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
    if (PREVENT_DEFAULT_KEYS.has(event.code)) {
      event.preventDefault();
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

  // Game loop state
  let lastTimestamp = 0;

  function update(dt) {
    // Update game state here (dt is in seconds)
    void dt;
  }

  function render() {
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Placeholder background & status text
    ctx.fillStyle = "#161a23";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.fillStyle = "#8b95a5";
    ctx.font = "20px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `Canvas Ready (${LOGICAL_WIDTH}x${LOGICAL_HEIGHT})`,
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT / 2
    );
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
