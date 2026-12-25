/**
 * Filament Rheostat — Vacuum Tube Laboratory Environment & Main Menu
 */

const CONFIG = {
  WIDTH: 960,
  HEIGHT: 540,
  FLOOR_Y: 424,
  BG_TOP: "#090c12",
  BG_BOTTOM: "#131924",
  ACCENT_AMBER: "#ffa62b",
  ACCENT_CYAN: "#38bdf8",
  TEXT_PRIMARY: "#e2e8f0",
  TEXT_MUTED: "#64748b",
  MAX_DT: 0.05,
};

class SoundManager {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.humOsc = null;
    this.humGain = null;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
    return this.ctx;
  }

  startAmbience() {
    const ctx = this.ensureContext();
    if (!ctx || this.humOsc) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(60, ctx.currentTime);
    gain.gain.setValueAtTime(0.025, ctx.currentTime);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    this.humOsc = osc;
    this.humGain = gain;
  }

  updateAmbience(intensity) {
    if (!this.enabled || !this.humGain || !this.ctx) return;
    const targetGain = 0.015 + intensity * 0.03;
    this.humGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.1);
  }

  stopAmbience() {
    if (this.humOsc) {
      this.humOsc.stop();
      this.humOsc.disconnect();
      this.humOsc = null;
      this.humGain = null;
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) {
      this.stopAmbience();
    } else {
      this.startAmbience();
    }
    return this.enabled;
  }

  playClick(freq = 520, duration = 0.06) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.6, ctx.currentTime + duration);

    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }
}

class Player {
  constructor(x, y, sound) {
    this.x = x;
    this.y = y;
    this.w = 28;
    this.h = 52;
    this.vx = 0;
    this.vy = 0;

    this.moveSpeed = 250;
    this.accel = 1900;
    this.friction = 1700;
    this.gravity = 1350;
    this.jumpForce = -520;

    this.isGrounded = true;
    this.facing = 1;
    this.walkCycle = 0;
    this.idleTime = 0;
    this.hitFlash = 0;
    this.sound = sound;
  }

  update(dt, keys, platforms = [], conveyors = []) {
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt);
    }

    const moveLeft = keys["ArrowLeft"] || keys["KeyA"];
    const moveRight = keys["ArrowRight"] || keys["KeyD"];
    const jumpPressed = keys["ArrowUp"] || keys["KeyW"] || keys["Space"];

    let dir = 0;
    if (moveLeft) dir -= 1;
    if (moveRight) dir += 1;

    if (dir !== 0) {
      this.facing = dir;
      this.vx += dir * this.accel * dt;
      if (Math.abs(this.vx) > this.moveSpeed) {
        this.vx = dir * this.moveSpeed;
      }
    } else {
      const decel = this.friction * dt;
      if (Math.abs(this.vx) <= decel) {
        this.vx = 0;
      } else {
        this.vx -= Math.sign(this.vx) * decel;
      }
    }

    if (jumpPressed && this.isGrounded) {
      this.vy = this.jumpForce;
      this.isGrounded = false;
      if (this.sound) this.sound.playClick(320, 0.08);
    }

    // Gravity
    this.vy += this.gravity * dt;

    // Integrate position
    this.prevX = this.x;
    const prevY = this.y;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Horizontal boundary collision
    const minX = this.w / 2 + 14;
    const maxX = CONFIG.WIDTH - this.w / 2 - 14;
    if (this.x < minX) {
      this.x = minX;
      this.vx = 0;
    } else if (this.x > maxX) {
      this.x = maxX;
      this.vx = 0;
    }

    // Platform & ground detection
    this.isGrounded = false;
    const halfW = this.w * 0.42;

    if (this.vy >= 0) {
      for (const p of platforms) {
        const withinX = this.x + halfW > p.x && this.x - halfW < p.x + p.w;
        const crossedTop = prevY <= p.y + 2 && this.y >= p.y;
        if (withinX && crossedTop) {
          this.y = p.y;
          this.vy = 0;
          this.isGrounded = true;
          break;
        }
      }
      if (!this.isGrounded) {
        for (const c of conveyors) {
          const withinX = this.x + halfW > c.x && this.x - halfW < c.x + c.w;
          const crossedTop = prevY <= c.y + 2 && this.y >= c.y;
          if (withinX && crossedTop) {
            this.y = c.y;
            this.vy = 0;
            this.isGrounded = true;
            break;
          }
        }
      }
    }

    if (this.y >= CONFIG.FLOOR_Y) {
      this.y = CONFIG.FLOOR_Y;
      this.vy = 0;
      this.isGrounded = true;
    }

    // Animation timers
    if (this.isGrounded && Math.abs(this.vx) > 12) {
      this.walkCycle += dt * (Math.abs(this.vx) / 28);
    } else {
      this.walkCycle = 0;
    }
    this.idleTime += dt;
  }

  render(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    if (this.hitFlash > 0 && Math.floor(this.hitFlash * 30) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    // Subtle ground shadow
    const shadowScale = Math.max(0.4, 1 - (CONFIG.FLOOR_Y - this.y) / 180);
    ctx.fillStyle = `rgba(0, 0, 0, ${0.42 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(0, 2, 16 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(this.facing, 1);

    const isMoving = this.isGrounded && Math.abs(this.vx) > 12;
    const bob = isMoving
      ? Math.abs(Math.sin(this.walkCycle)) * -3
      : Math.sin(this.idleTime * 2.5) * 1;
    const legSwing = isMoving
      ? Math.sin(this.walkCycle) * 0.55
      : !this.isGrounded
        ? 0.35
        : 0;
    const armSwing = isMoving
      ? -Math.sin(this.walkCycle) * 0.45
      : !this.isGrounded
        ? -0.5
        : 0;

    ctx.translate(0, bob);

    // Back leg
    this.drawLimb(ctx, -3, -18, 6, 18, -legSwing, "#1e293b");
    // Front leg
    this.drawLimb(ctx, 2, -18, 6, 18, legSwing, "#334155");

    // Power pack on back
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.2;
    ctx.fillRect(-13, -38, 7, 18);
    ctx.strokeRect(-13, -38, 7, 18);

    // Power pack glowing cell
    ctx.fillStyle = CONFIG.ACCENT_AMBER;
    ctx.fillRect(-11, -34, 3, 8);

    // Torso (insulated lab suit)
    ctx.fillStyle = "#475569";
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-8, -40, 16, 23, 4);
    ctx.fill();
    ctx.stroke();

    // Chestamber indicator
    ctx.fillStyle = CONFIG.ACCENT_CYAN;
    ctx.fillRect(1, -34, 4, 3);

    // Head / Helmet
    ctx.fillStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.roundRect(-8, -54, 16, 14, 5);
    ctx.fill();

    // Glowing Visor
    ctx.save();
    ctx.shadowColor = "rgba(255, 166, 43, 0.85)";
    ctx.shadowBlur = 8;
    ctx.fillStyle = CONFIG.ACCENT_AMBER;
    ctx.fillRect(1, -50, 7, 5);
    ctx.restore();

    // Front arm
    this.drawLimb(ctx, 0, -37, 5, 15, armSwing, "#64748b");

    ctx.restore();
  }

  drawLimb(ctx, x, y, w, h, angle, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-w / 2, 0, w, h, 2.5);
    ctx.fill();
    ctx.restore();
  }
}

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");

    this.width = CONFIG.WIDTH;
    this.height = CONFIG.HEIGHT;
    this.canvas.width = this.width;
    this.canvas.height = this.height;

    this.lastTime = 0;
    this.elapsed = 0;
    this.fps = 0;
    this.shakeTime = 0;
    this.isRunning = false;

    this.state = "MENU"; // "MENU" | "PLAYING" | "FAILED" | "WIN"
    this.selectedLevel = 1;
    this.unlockedLevel = 1;
    this.resistance = 0.5; // Node A: 0.0 (max glow) -> 1.0 (min glow)
    this.resistanceB = 0.5; // Node B (Level 2+)
    this.tutorialStep = 0;
    this.sound = new SoundManager();
    this.keys = {};
    this.player = new Player(100, CONFIG.FLOOR_Y, this.sound);

    this.chambers = this.createChambers();
    this.platforms = [];
    this.conveyors = [];
    this.barriers = [];
    this.hazards = [];
    this.goal = { x: 710, y: 294 };
    this.loadLevel(this.selectedLevel);
    this.cables = this.createCables();
    this.particles = this.createParticles(36);
    this.sparks = [];

    this.initInput();
    this.initUI();
    this.loop = this.loop.bind(this);
  }

  initInput() {
    window.addEventListener("keydown", (e) => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      this.keys[e.code] = true;
    });

    window.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
    });

    window.addEventListener("blur", () => {
      this.keys = {};
    });
  }

  initUI() {
    const mainMenu = document.getElementById("main-menu");
    const levelPanel = document.getElementById("level-select-panel");
    const instructionsPanel = document.getElementById("instructions-panel");
    const failurePanel = document.getElementById("failure-panel");
    const winPanel = document.getElementById("win-panel");
    const winDesc = document.getElementById("win-desc");
    const btnNextLevel = document.getElementById("btn-next-level");
    const inGameControls = document.getElementById("in-game-controls");
    const rheostatConsole = document.getElementById("rheostat-console");
    const slider = document.getElementById("rheostat-slider");
    const resValueEl = document.getElementById("rheostat-value");
    const sliderB = document.getElementById("rheostat-slider-b");
    const resValueBEl = document.getElementById("rheostat-value-b");
    const rheostatBRow = document.getElementById("rheostat-b-row");
    const coilOutputEl = document.getElementById("coil-output");

    this.syncRheostatUI = () => {
      const pct = Math.round(this.resistance * 100);
      const glowPct = Math.round(this.getCoilIntensity() * 100);
      slider.value = pct;
      resValueEl.textContent = `${pct} \u03A9`;
      coilOutputEl.textContent = `COIL GLOW: ${glowPct}%`;

      if (rheostatBRow) {
        rheostatBRow.classList.toggle("hidden", this.selectedLevel < 2);
      }
      if (sliderB && resValueBEl) {
        const pctB = Math.round(this.resistanceB * 100);
        sliderB.value = pctB;
        resValueBEl.textContent = `${pctB} \u03A9`;
      }
    };

    this.updateLevelCards = () => {
      document.querySelectorAll(".level-card").forEach((card) => {
        const lvl = Number(card.dataset.level) || 1;
        card.classList.toggle("locked", lvl > this.unlockedLevel);
      });
    };
    this.updateLevelCards();

    this.showFailurePanel = () => {
      [mainMenu, levelPanel, instructionsPanel, winPanel].forEach((p) => p.classList.remove("active"));
      failurePanel.classList.add("active");
      rheostatConsole.classList.add("hidden");
    };

    this.showWinPanel = () => {
      [mainMenu, levelPanel, instructionsPanel, failurePanel].forEach((p) => p.classList.remove("active"));
      const hasNext = this.selectedLevel < 4;
      btnNextLevel.style.display = hasNext ? "block" : "none";
      winDesc.textContent =
        this.selectedLevel === 1
          ? "Level 1 cleared! Level 2 (Series Load) is now unlocked."
          : hasNext
            ? `Level ${this.selectedLevel} stabilized! Proceed to the next sector.`
            : "All laboratory stages stabilized!";
      winPanel.classList.add("active");
      rheostatConsole.classList.add("hidden");
    };

    const showPanel = (panel) => {
      [mainMenu, levelPanel, instructionsPanel, failurePanel, winPanel].forEach((p) => p.classList.remove("active"));
      if (panel) panel.classList.add("active");
    };

    const updateSoundLabels = () => {
      const text = this.sound.enabled ? "ON" : "OFF";
      document.getElementById("sound-status").textContent = text;
      document.getElementById("sound-status-ingame").textContent = text;
      document.getElementById("btn-sound").setAttribute("aria-pressed", String(this.sound.enabled));
    };

    document.getElementById("btn-play").addEventListener("click", () => {
      this.sound.playClick(640, 0.09);
      this.sound.startAmbience();
      this.loadLevel(this.selectedLevel);
      this.state = "PLAYING";
      showPanel(null);
      inGameControls.classList.remove("hidden");
      rheostatConsole.classList.remove("hidden");
      this.syncRheostatUI();
    });

    document.getElementById("btn-levels").addEventListener("click", () => {
      this.sound.playClick(480);
      showPanel(levelPanel);
    });

    document.getElementById("btn-instructions").addEventListener("click", () => {
      this.sound.playClick(480);
      showPanel(instructionsPanel);
    });

    document.getElementById("btn-levels-back").addEventListener("click", () => {
      this.sound.playClick(380);
      showPanel(mainMenu);
    });

    document.getElementById("btn-instructions-back").addEventListener("click", () => {
      this.sound.playClick(380);
      showPanel(mainMenu);
    });

    const handleSoundToggle = () => {
      this.sound.toggle();
      updateSoundLabels();
      if (this.sound.enabled) this.sound.playClick(580);
    };

    document.getElementById("btn-sound").addEventListener("click", handleSoundToggle);
    document.getElementById("btn-sound-ingame").addEventListener("click", handleSoundToggle);

    document.getElementById("btn-menu-return").addEventListener("click", () => {
      this.sound.playClick(380);
      this.state = "MENU";
      inGameControls.classList.add("hidden");
      rheostatConsole.classList.add("hidden");
      showPanel(mainMenu);
    });

    document.getElementById("btn-retry").addEventListener("click", () => {
      this.sound.playClick(560, 0.08);
      this.loadLevel(this.selectedLevel);
      this.state = "PLAYING";
      showPanel(null);
      inGameControls.classList.remove("hidden");
      rheostatConsole.classList.remove("hidden");
      this.syncRheostatUI();
    });

    document.getElementById("btn-fail-menu").addEventListener("click", () => {
      this.sound.playClick(380);
      this.state = "MENU";
      inGameControls.classList.add("hidden");
      rheostatConsole.classList.add("hidden");
      showPanel(mainMenu);
    });

    btnNextLevel.addEventListener("click", () => {
      this.sound.playClick(640, 0.09);
      this.loadLevel(this.selectedLevel + 1);
      this.state = "PLAYING";
      showPanel(null);
      inGameControls.classList.remove("hidden");
      rheostatConsole.classList.remove("hidden");
      this.syncRheostatUI();
    });

    document.getElementById("btn-win-restart").addEventListener("click", () => {
      this.sound.playClick(560, 0.08);
      this.loadLevel(this.selectedLevel);
      this.state = "PLAYING";
      showPanel(null);
      inGameControls.classList.remove("hidden");
      rheostatConsole.classList.remove("hidden");
      this.syncRheostatUI();
    });

    document.getElementById("btn-win-menu").addEventListener("click", () => {
      this.sound.playClick(380);
      this.state = "MENU";
      inGameControls.classList.add("hidden");
      rheostatConsole.classList.add("hidden");
      showPanel(mainMenu);
    });

    slider.addEventListener("input", (e) => {
      this.setResistance(Number(e.target.value) / 100);
    });
    slider.addEventListener("change", (e) => e.currentTarget.blur());

    if (sliderB) {
      sliderB.addEventListener("input", (e) => {
        this.setResistanceB(Number(e.target.value) / 100);
      });
      sliderB.addEventListener("change", (e) => e.currentTarget.blur());
    }

    document.getElementById("btn-res-down").addEventListener("click", (e) => {
      this.sound.playClick(440, 0.04);
      this.setResistance(this.resistance - 0.05);
      e.currentTarget.blur();
    });

    document.getElementById("btn-res-up").addEventListener("click", (e) => {
      this.sound.playClick(520, 0.04);
      this.setResistance(this.resistance + 0.05);
      e.currentTarget.blur();
    });

    document.querySelectorAll(".level-card").forEach((card) => {
      card.addEventListener("click", () => {
        const lvl = Number(card.dataset.level) || 1;
        if (lvl > this.unlockedLevel) {
          this.sound.playClick(200, 0.06);
          return;
        }
        this.sound.playClick(540);
        document.querySelectorAll(".level-card").forEach((c) => c.classList.remove("selected"));
        card.classList.add("selected");
        this.selectedLevel = lvl;
      });
    });
  }

  setResistance(value) {
    const prev = this.resistance;
    this.resistance = Math.min(1, Math.max(0, value));
    if (this.tutorialStep === 2 && Math.abs(this.resistance - prev) > 0.001) {
      this.tutorialStep = 3;
    }
    if (this.syncRheostatUI) {
      this.syncRheostatUI();
    }
  }

  setResistanceB(value) {
    this.resistanceB = Math.min(1, Math.max(0, value));
    if (this.syncRheostatUI) {
      this.syncRheostatUI();
    }
  }

  getCoilIntensity(node = "A") {
    const res = node === "B" && this.selectedLevel >= 2 ? this.resistanceB : this.resistance;
    return Math.max(0.15, 1 - res * 0.85);
  }

  getConveyorSpeed(node = "A") {
    return 145 * this.getCoilIntensity(node);
  }

  createBarriers() {
    return [
      { x: 270, y1: 356, y2: 424, offset: 0.0 },
      { x: 690, y1: 356, y2: 424, offset: 0.0 },
      { x: 480, y1: 136, y2: 204, offset: 3.0 },
    ];
  }

  getBarrierPhase(barrier) {
    const cycle = 6.0;
    const speedMult = this.resistance < 0.25 ? 1.4 : this.resistance > 0.75 ? 0.8 : 1.0;
    const t = (this.elapsed * speedMult + barrier.offset) % cycle;
    if (t < 2.5) return { state: "CYAN", color: "#38bdf8", label: "SAFE", progress: t / 2.5 };
    if (t < 4.0) return { state: "AMBER", color: "#ffa62b", label: "WARN", progress: (t - 2.5) / 1.5 };
    return { state: "RED", color: "#ef4444", label: "LOCK", progress: (t - 4.0) / 2.0 };
  }

  createConveyors() {
    return [
      { x: 70, y: 414, w: 180, h: 10, dir: 1, offset: 0, node: "A" },
      { x: 710, y: 414, w: 180, h: 10, dir: -1, offset: 0, node: "B" },
      { x: 295, y: 266, w: 140, h: 8, dir: 1, offset: 0, node: "A" },
      { x: 525, y: 266, w: 140, h: 8, dir: -1, offset: 0, node: "B" },
    ];
  }

  loadLevel(levelNum) {
    this.selectedLevel = levelNum;
    this.tutorialStep = levelNum === 1 ? 0 : -1;
    this.player.x = 100;
    this.player.y = CONFIG.FLOOR_Y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.hitFlash = 0;
    this.setResistance(levelNum === 1 ? 0.65 : 0.5);

    if (levelNum === 1) {
      // Guided beginner-friendly stage: simple platforms, calm conveyor, 1 barrier
      this.platforms = [
        { x: 170, y: 354, w: 160, h: 14, accent: CONFIG.ACCENT_CYAN },
        { x: 580, y: 294, w: 200, h: 14, accent: CONFIG.ACCENT_AMBER },
      ];
      this.conveyors = [
        { x: 240, y: 414, w: 180, h: 10, dir: 1, offset: 0 },
      ];
      this.barriers = [
        { x: 520, y1: 356, y2: 424, offset: 0.0 },
      ];
      this.hazards = [
        { x: 455, y: CONFIG.FLOOR_Y, w: 32, h: 34, offset: 0, alwaysHot: true },
      ];
      this.goal = { x: 710, y: 294 };
    } else {
      this.platforms = this.createPlatforms();
      this.conveyors = this.createConveyors();
      this.barriers = this.createBarriers();
      this.hazards = [
        { x: 380, y: CONFIG.FLOOR_Y, w: 36, h: 38, offset: 0.0, alwaysHot: false },
        { x: 580, y: CONFIG.FLOOR_Y, w: 36, h: 38, offset: 2.5, alwaysHot: false },
        { x: 785, y: 344, w: 32, h: 32, offset: 1.2, alwaysHot: false },
      ];
      this.goal = { x: 480, y: 204 };
    }
  }

  createPlatforms() {
    return [
      { x: 90, y: 344, w: 170, h: 14, accent: CONFIG.ACCENT_CYAN },
      { x: 700, y: 344, w: 170, h: 14, accent: CONFIG.ACCENT_CYAN },
      { x: 295, y: 274, w: 140, h: 14, accent: CONFIG.ACCENT_AMBER },
      { x: 525, y: 274, w: 140, h: 14, accent: CONFIG.ACCENT_AMBER },
      { x: 390, y: 204, w: 180, h: 14, accent: CONFIG.ACCENT_AMBER },
    ];
  }

  createChambers() {
    return [
      { x: 190, y: 165, w: 84, h: 225, coils: 6, heat: 0.72, phase: 0.4, label: "AUX-01" },
      { x: 480, y: 110, w: 136, h: 280, coils: 8, heat: 1.0, phase: 0.0, label: "MAIN RHEOSTAT" },
      { x: 770, y: 175, w: 84, h: 215, coils: 6, heat: 0.65, phase: 1.8, label: "AUX-02" },
    ];
  }

  createCables() {
    return [
      { x1: 70, y1: 445, cx1: 110, cy1: 445, cx2: 140, cy2: 405, x2: 165, y2: 405, width: 6, color: "#1e293b", pulse: true },
      { x1: 215, y1: 405, cx1: 290, cy1: 405, cx2: 340, cy2: 438, x2: 430, y2: 412, width: 7, color: "#273449", pulse: true },
      { x1: 530, y1: 412, cx1: 610, cy1: 435, cx2: 680, cy2: 405, x2: 745, y2: 405, width: 7, color: "#273449", pulse: true },
      { x1: 795, y1: 405, cx1: 840, cy1: 405, cx2: 870, cy2: 445, x2: 910, y2: 445, width: 6, color: "#1e293b", pulse: false },
      { x1: 190, y1: 148, cx1: 190, cy1: 68, cx2: 370, cy2: 52, x2: 480, y2: 92, width: 4, color: "#334155", pulse: true },
      { x1: 480, y1: 92, cx1: 590, cy1: 52, cx2: 770, cy2: 68, x2: 770, y2: 158, width: 4, color: "#334155", pulse: true },
    ];
  }

  createParticles(count) {
    const list = [];
    for (let i = 0; i < count; i++) {
      list.push({
        x: Math.random() * CONFIG.WIDTH,
        y: Math.random() * CONFIG.FLOOR_Y,
        r: 0.8 + Math.random() * 1.6,
        vy: -6 - Math.random() * 12,
        vx: (Math.random() - 0.5) * 6,
        alpha: 0.15 + Math.random() * 0.35,
      });
    }
    return list;
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastTime = performance.now();
    requestAnimationFrame(this.loop);
  }

  loop(timestamp) {
    if (!this.isRunning) return;

    const rawDt = (timestamp - this.lastTime) / 1000;
    this.lastTime = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), CONFIG.MAX_DT);

    if (rawDt > 0) {
      this.fps = Math.round(1 / rawDt);
    }

    this.update(dt);
    this.render(this.ctx);

    requestAnimationFrame(this.loop);
  }

  update(dt) {
    this.elapsed += dt;

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    if (this.state === "PLAYING") {
      this.player.update(dt, this.keys, this.platforms, this.conveyors);

      const resSpeed = 0.55;
      if (this.keys["KeyQ"] || this.keys["Minus"] || this.keys["BracketLeft"]) {
        this.setResistance(this.resistance - resSpeed * dt);
      }
      if (this.keys["KeyE"] || this.keys["Equal"] || this.keys["BracketRight"]) {
        this.setResistance(this.resistance + resSpeed * dt);
      }
      if (this.selectedLevel >= 2) {
        if (this.keys["KeyZ"]) this.setResistanceB(this.resistanceB - resSpeed * dt);
        if (this.keys["KeyC"]) this.setResistanceB(this.resistanceB + resSpeed * dt);
      }

      // Advance step-by-step tutorial in Level 1
      if (this.selectedLevel === 1) {
        if (this.tutorialStep === 0 && Math.abs(this.player.vx) > 20) {
          this.tutorialStep = 1;
        } else if (this.tutorialStep === 1 && !this.player.isGrounded) {
          this.tutorialStep = 2;
        }
        const rheostatEl = document.getElementById("rheostat-console");
        if (rheostatEl) {
          rheostatEl.classList.toggle("tutorial-highlight", this.tutorialStep === 2);
        }
      }
    }

    this.chambers.forEach((ch, idx) => {
      ch.heat = this.getCoilIntensity(idx === 2 ? "B" : "A");
    });
    this.sound.updateAmbience(this.getCoilIntensity("A"));

    for (const c of this.conveyors) {
      const convSpeed = this.getConveyorSpeed(c.node || "A");
      c.offset = (c.offset + convSpeed * c.dir * dt) % 24;
      if (c.offset < 0) c.offset += 24;
    }

    if (this.state === "PLAYING" && this.player.isGrounded) {
      for (const c of this.conveyors) {
        const onX = this.player.x > c.x && this.player.x < c.x + c.w;
        const onY = Math.abs(this.player.y - c.y) <= 12;
        if (onX && onY) {
          this.player.x += this.getConveyorSpeed(c.node || "A") * c.dir * dt;
          break;
        }
      }
    }

    if (this.state === "PLAYING") {
      const halfW = this.player.w * 0.42;
      const barrierHalfW = 6;
      for (const b of this.barriers) {
        const phase = this.getBarrierPhase(b);
        if (phase.state === "RED") {
          const hitX = Math.abs(this.player.x - b.x) < halfW + barrierHalfW;
          const hitY = this.player.y > b.y1 && this.player.y - this.player.h < b.y2;
          if (hitX && hitY) {
            const pushDir = (this.player.prevX ?? this.player.x) <= b.x ? -1 : 1;
            this.player.x = b.x + pushDir * (halfW + barrierHalfW + 1);
            this.player.vx = pushDir * 190;
            this.player.vy = -150;
            this.player.isGrounded = false;
            this.player.hitFlash = 0.3;
            this.shakeTime = 0.16;
            this.sound.playClick(160, 0.12);
          }
        }
      }

      // Check overheating glass anode hazards (only active when HOT)
      for (const h of this.hazards) {
        const hState = this.getHazardState(h);
        if (hState.active) {
          const hitX = Math.abs(this.player.x - h.x) < halfW + h.w * 0.4;
          const hitY = this.player.y > h.y - h.h && this.player.y - this.player.h < h.y;
          if (hitX && hitY) {
            this.state = "FAILED";
            this.shakeTime = 0.24;
            this.sound.playClick(120, 0.22);
            if (this.showFailurePanel) this.showFailurePanel();
            return;
          }
        }
      }

      // Check goal terminal (Win Condition)
      if (Math.abs(this.player.x - this.goal.x) < 24 && Math.abs(this.player.y - this.goal.y) < 36) {
        this.sound.playClick(780, 0.15);
        this.state = "WIN";
        if (this.selectedLevel >= this.unlockedLevel && this.unlockedLevel < 4) {
          this.unlockedLevel = this.selectedLevel + 1;
          if (this.updateLevelCards) this.updateLevelCards();
        }
        if (this.showWinPanel) this.showWinPanel();
      }
    }

    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < -10) {
        p.y = CONFIG.FLOOR_Y - 4;
        p.x = Math.random() * this.width;
      }
      if (p.x < 0) p.x = this.width;
      if (p.x > this.width) p.x = 0;
    }

    // Emit occasional sparks from HOT anodes
    if (this.state === "PLAYING" && this.sparks.length < 40) {
      for (const h of this.hazards) {
        if (this.getHazardState(h).active && Math.random() < 0.15) {
          this.spawnSparks(h.x, h.y - h.h * 0.7, 1, "#fca5a5");
        }
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 380 * dt;
      s.life -= dt;
      if (s.life <= 0) {
        this.sparks.splice(i, 1);
      }
    }
  }

  spawnSparks(x, y, count = 6, color = CONFIG.ACCENT_AMBER) {
    for (let i = 0; i < count && this.sparks.length < 45; i++) {
      this.sparks.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 140,
        vy: -40 - Math.random() * 110,
        life: 0.25 + Math.random() * 0.25,
        color,
      });
    }
  }

  render(ctx) {
    ctx.save();
    if (this.shakeTime > 0) {
      const mag = (this.shakeTime / 0.16) * 4;
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    this.drawBackground(ctx);
    this.drawWallEquipment(ctx);
    this.drawCables(ctx);
    this.drawFloor(ctx);
    this.drawChambers(ctx);
    this.drawPlatforms(ctx);
    this.drawConveyors(ctx);
    this.drawHazards(ctx);
    this.drawBarriers(ctx);
    if (this.state === "PLAYING") {
      this.drawGoal(ctx);
      if (this.selectedLevel === 1) {
        this.drawLevel1Guides(ctx);
        this.drawTutorialBanner(ctx);
      }
      this.player.render(ctx);
    }
    this.drawParticles(ctx);
    this.drawHUD(ctx);
    ctx.restore();
  }

  drawBackground(ctx) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, CONFIG.FLOOR_Y);
    bgGrad.addColorStop(0, CONFIG.BG_TOP);
    bgGrad.addColorStop(1, CONFIG.BG_BOTTOM);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.width, CONFIG.FLOOR_Y);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.06)";
    ctx.lineWidth = 1;
    for (let x = 80; x < this.width; x += 120) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CONFIG.FLOOR_Y);
      ctx.stroke();
    }

    const columns = [45, 315, 645, 915];
    for (const cx of columns) {
      const colGrad = ctx.createLinearGradient(cx - 14, 0, cx + 14, 0);
      colGrad.addColorStop(0, "#0b0f17");
      colGrad.addColorStop(0.5, "#1b2333");
      colGrad.addColorStop(1, "#0b0f17");
      ctx.fillStyle = colGrad;
      ctx.fillRect(cx - 14, 0, 28, CONFIG.FLOOR_Y);
    }

    const glow = ctx.createRadialGradient(480, 250, 20, 480, 250, 340);
    glow.addColorStop(0, "rgba(255, 140, 26, 0.14)");
    glow.addColorStop(0.5, "rgba(255, 140, 26, 0.04)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, this.width, CONFIG.FLOOR_Y);
  }

  drawWallEquipment(ctx) {
    this.drawTelemetryPanel(ctx, 100, 95, 110, 62, "#38bdf8");
    this.drawTelemetryPanel(ctx, 750, 95, 110, 62, "#ffa62b");
  }

  drawTelemetryPanel(ctx, x, y, w, h, accent) {
    ctx.save();
    ctx.fillStyle = "#0e141f";
    ctx.strokeStyle = "#293548";
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = "#070b12";
    ctx.fillRect(x + 8, y + 8, w - 16, h - 22);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i <= w - 20; i += 4) {
      const px = x + 10 + i;
      const py = y + 26 + Math.sin(i * 0.14 + this.elapsed * 3.5) * 8;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    const ledOn = Math.sin(this.elapsed * 4) > 0;
    ctx.fillStyle = ledOn ? accent : "#334155";
    ctx.beginPath();
    ctx.arc(x + 14, y + h - 7, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawCables(ctx) {
    for (const c of this.cables) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = c.color;
      ctx.lineWidth = c.width;
      ctx.beginPath();
      ctx.moveTo(c.x1, c.y1);
      ctx.bezierCurveTo(c.cx1, c.cy1, c.cx2, c.cy2, c.x2, c.y2);
      ctx.stroke();

      if (c.pulse) {
        ctx.strokeStyle = "rgba(255, 166, 43, 0.35)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([10, 26]);
        ctx.lineDashOffset = -this.elapsed * 45;
        ctx.beginPath();
        ctx.moveTo(c.x1, c.y1);
        ctx.bezierCurveTo(c.cx1, c.cy1, c.cx2, c.cy2, c.x2, c.y2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawFloor(ctx) {
    const floorGrad = ctx.createLinearGradient(0, CONFIG.FLOOR_Y, 0, this.height);
    floorGrad.addColorStop(0, "#1c2432");
    floorGrad.addColorStop(0.2, "#131924");
    floorGrad.addColorStop(1, "#090c12");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, CONFIG.FLOOR_Y, this.width, this.height - CONFIG.FLOOR_Y);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    for (let i = -4; i <= 4; i++) {
      const topX = this.width / 2 + i * 110;
      const botX = this.width / 2 + i * 165;
      ctx.beginPath();
      ctx.moveTo(topX, CONFIG.FLOOR_Y);
      ctx.lineTo(botX, this.height);
      ctx.stroke();
    }

    ctx.fillStyle = "#334155";
    ctx.fillRect(0, CONFIG.FLOOR_Y, this.width, 3);

    for (const ch of this.chambers) {
      const refl = ctx.createRadialGradient(
        ch.x,
        CONFIG.FLOOR_Y + 18,
        4,
        ch.x,
        CONFIG.FLOOR_Y + 18,
        ch.w * 1.15
      );
      refl.addColorStop(0, `rgba(255, 150, 40, ${0.22 * ch.heat})`);
      refl.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = refl;
      ctx.fillRect(ch.x - ch.w * 1.2, CONFIG.FLOOR_Y, ch.w * 2.4, 70);
    }
  }

  drawGoal(ctx) {
    const gx = this.goal.x;
    const gy = this.goal.y;
    const pulse = 0.65 + 0.35 * Math.sin(this.elapsed * 4);

    ctx.save();
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = CONFIG.ACCENT_CYAN;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(gx - 14, gy - 42, 28, 42, 4);
    ctx.fill();
    ctx.stroke();

    ctx.shadowColor = CONFIG.ACCENT_CYAN;
    ctx.shadowBlur = 12 * pulse;
    ctx.fillStyle = `rgba(56, 189, 248, ${pulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(gx, gy - 24, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = CONFIG.ACCENT_CYAN;
    ctx.font = "700 9px monospace";
    ctx.textAlign = "center";
    ctx.fillText("EXIT", gx, gy - 48);
    ctx.restore();
  }

  drawTutorialBanner(ctx) {
    const messages = [
      "STEP 1/4: MOVE LEFT & RIGHT USING [A / D] OR [ARROW KEYS]",
      "STEP 2/4: PRESS [SPACE] OR [W] TO JUMP ONTO PLATFORMS",
      "STEP 3/4: ADJUST RHEOSTAT WITH [Q / E] OR THE HIGHLIGHTED SLIDER",
      "STEP 4/4: CROSS THE GATE ON CYAN & REACH THE EXIT TERMINAL",
    ];
    const msg = messages[this.tutorialStep];
    if (!msg) return;

    ctx.save();
    const bw = 510;
    const bh = 28;
    const bx = (this.width - bw) / 2;
    const by = 46;

    ctx.fillStyle = "rgba(11, 15, 23, 0.82)";
    ctx.strokeStyle = this.tutorialStep === 2 ? CONFIG.ACCENT_CYAN : CONFIG.ACCENT_AMBER;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = CONFIG.TEXT_PRIMARY;
    ctx.font = "600 11px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(msg, this.width / 2, by + bh / 2);
    ctx.restore();
  }

  drawLevel1Guides(ctx) {
    ctx.save();
    ctx.font = "600 10px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(148, 163, 184, 0.78)";
    ctx.fillText("1. MOVE: A/D  JUMP: SPACE", 150, 326);
    ctx.fillText("2. RHEOSTAT: Q / E (OR SLIDER)", 330, 388);
    ctx.fillText("3. CROSS ON CYAN", 520, 326);
    ctx.restore();
  }

  getHazardState(h) {
    if (h.alwaysHot) return { phase: "HOT", active: true, color: "#ef4444", label: "HOT" };
    const t = (this.elapsed + (h.offset || 0)) % 5.0;
    if (t < 2.0) return { phase: "COOL", active: false, color: "#64748b", label: "COOL" };
    if (t < 3.2) return { phase: "WARN", active: false, color: "#ffa62b", label: "SURGE" };
    return { phase: "HOT", active: true, color: "#ef4444", label: "HOT" };
  }

  drawHazards(ctx) {
    const pulse = 0.65 + 0.35 * Math.sin(this.elapsed * 7);
    for (const h of this.hazards) {
      const hState = this.getHazardState(h);
      ctx.save();
      const left = h.x - h.w / 2;
      const top = h.y - h.h;

      if (hState.phase === "HOT") {
        const heatGlow = ctx.createRadialGradient(h.x, h.y - h.h * 0.5, 4, h.x, h.y - h.h * 0.5, h.w * 1.15);
        heatGlow.addColorStop(0, `rgba(239, 68, 68, ${(0.38 * pulse).toFixed(2)})`);
        heatGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = heatGlow;
        ctx.fillRect(left - 18, top - 18, h.w + 36, h.h + 22);

        ctx.shadowColor = "#ef4444";
        ctx.shadowBlur = 14 * pulse;
        const domeGrad = ctx.createLinearGradient(0, top, 0, h.y);
        domeGrad.addColorStop(0, "#fca5a5");
        domeGrad.addColorStop(0.45, "#ef4444");
        domeGrad.addColorStop(1, "#991b1b");
        ctx.fillStyle = domeGrad;
      } else if (hState.phase === "WARN") {
        const blink = 0.4 + 0.6 * Math.abs(Math.sin(this.elapsed * 14));
        ctx.strokeStyle = `rgba(255, 166, 43, ${blink.toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(left - 6, top - 6, h.w + 12, h.h + 6);
        ctx.setLineDash([]);
        ctx.fillStyle = `rgba(255, 166, 43, ${(0.45 + 0.35 * blink).toFixed(2)})`;
      } else {
        ctx.fillStyle = "#334155";
      }

      ctx.beginPath();
      ctx.roundRect(left + 4, top, h.w - 8, h.h - 6, [12, 12, 2, 2]);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = hState.color;
      ctx.lineWidth = 1.2;
      ctx.fillRect(left, h.y - 8, h.w, 8);
      ctx.strokeRect(left, h.y - 8, h.w, 8);

      ctx.fillStyle = hState.color;
      ctx.font = "700 9px monospace";
      ctx.textAlign = "center";
      ctx.fillText(hState.label, h.x, top - 8);
      ctx.restore();
    }
  }

  drawBarriers(ctx) {
    for (const b of this.barriers) {
      const phase = this.getBarrierPhase(b);
      ctx.save();

      // Emitter nodes
      for (const ey of [b.y1, b.y2]) {
        ctx.fillStyle = "#1e293b";
        ctx.strokeStyle = phase.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(b.x - 9, ey - 5, 18, 10, 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = phase.color;
        ctx.beginPath();
        ctx.arc(b.x, ey, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Beam / signal between emitters
      if (phase.state === "RED") {
        ctx.shadowColor = "#ef4444";
        ctx.shadowBlur = 14;
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y1 + 5);
        for (let y = b.y1 + 12; y < b.y2 - 5; y += 10) {
          const jitter = Math.sin(this.elapsed * 35 + y) * 3.5;
          ctx.lineTo(b.x + jitter, y);
        }
        ctx.lineTo(b.x, b.y2 - 5);
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#fecaca";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (phase.state === "AMBER") {
        const blink = 0.4 + 0.6 * Math.abs(Math.sin(this.elapsed * 10));
        ctx.strokeStyle = `rgba(255, 166, 43, ${blink.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(b.x, b.y1 + 5);
        ctx.lineTo(b.x, b.y2 - 5);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y1 + 5);
        ctx.lineTo(b.x, b.y2 - 5);
        ctx.stroke();
      }

      // Status tag & pre-change countdown bar above top emitter
      const aboutToChange = phase.progress > 0.75;
      const tagAlpha = aboutToChange ? 0.45 + 0.55 * Math.abs(Math.sin(this.elapsed * 16)) : 1;
      ctx.globalAlpha = tagAlpha;
      ctx.fillStyle = phase.color;
      ctx.font = "700 9px monospace";
      ctx.textAlign = "center";
      ctx.fillText(phase.label, b.x, b.y1 - 14);
      ctx.globalAlpha = 1;

      // Countdown progress bar
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(b.x - 12, b.y1 - 10, 24, 3);
      ctx.fillStyle = phase.color;
      ctx.fillRect(b.x - 12, b.y1 - 10, 24 * (1 - phase.progress), 3);

      ctx.restore();
    }
  }

  drawConveyors(ctx) {
    for (const c of this.conveyors) {
      const intensity = this.getCoilIntensity(c.node || "A");
      ctx.save();

      // Belt housing
      ctx.fillStyle = "#0f172a";
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(c.x, c.y, c.w, c.h, c.h / 2);
      ctx.fill();
      ctx.stroke();

      // Moving tread cleats
      ctx.beginPath();
      ctx.rect(c.x + 4, c.y + 1, c.w - 8, c.h - 2);
      ctx.clip();

      ctx.strokeStyle = `rgba(255, 166, 43, ${(0.35 + 0.55 * intensity).toFixed(2)})`;
      ctx.lineWidth = 2;
      for (let tx = c.x - 24 + c.offset; tx < c.x + c.w + 24; tx += 24) {
        ctx.beginPath();
        ctx.moveTo(tx, c.y + 2);
        ctx.lineTo(tx + 5 * c.dir, c.y + c.h / 2);
        ctx.lineTo(tx, c.y + c.h - 2);
        ctx.stroke();
      }
      ctx.restore();

      // End rollers
      const r = c.h / 2 - 1;
      for (const rx of [c.x + r + 1, c.x + c.w - r - 1]) {
        ctx.save();
        ctx.fillStyle = "#475569";
        ctx.beginPath();
        ctx.arc(rx, c.y + c.h / 2, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  drawPlatforms(ctx) {
    for (const p of this.platforms) {
      ctx.save();

      // Support struts under walkway
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x + 14, p.y + p.h);
      ctx.lineTo(p.x + 24, p.y + p.h + 14);
      ctx.moveTo(p.x + p.w - 14, p.y + p.h);
      ctx.lineTo(p.x + p.w - 24, p.y + p.h + 14);
      ctx.stroke();

      // Metallic walkway body
      const platGrad = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
      platGrad.addColorStop(0, "#475569");
      platGrad.addColorStop(0.35, "#334155");
      platGrad.addColorStop(1, "#0f172a");
      ctx.fillStyle = platGrad;
      ctx.fillRect(p.x, p.y, p.w, p.h);

      // Top non-slip grating / rim
      ctx.fillStyle = "#64748b";
      ctx.fillRect(p.x, p.y, p.w, 2);

      // Subtle glowing edge indicator
      ctx.fillStyle = p.accent;
      ctx.fillRect(p.x + 6, p.y + 5, 10, 2);
      ctx.fillRect(p.x + p.w - 16, p.y + 5, 10, 2);

      // Rivets
      ctx.fillStyle = "#94a3b8";
      for (let rx = p.x + 26; rx < p.x + p.w - 20; rx += 28) {
        ctx.fillRect(rx, p.y + 5, 2, 2);
      }

      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x, p.y, p.w, p.h);
      ctx.restore();
    }
  }

  drawChambers(ctx) {
    for (const ch of this.chambers) {
      this.drawVacuumChamber(ctx, ch);
    }
  }

  drawVacuumChamber(ctx, ch) {
    const left = ch.x - ch.w / 2;
    const top = ch.y;
    const bottom = ch.y + ch.h;
    const flicker = 0.88 + 0.12 * Math.sin(this.elapsed * 5 + ch.phase);
    const intensity = ch.heat * flicker;

    ctx.save();

    const innerGlow = ctx.createRadialGradient(
      ch.x,
      ch.y + ch.h / 2,
      8,
      ch.x,
      ch.y + ch.h / 2,
      ch.w * 0.9
    );
    innerGlow.addColorStop(0, `rgba(255, 166, 43, ${0.28 * intensity})`);
    innerGlow.addColorStop(1, "rgba(15, 23, 42, 0.2)");
    ctx.fillStyle = innerGlow;
    ctx.fillRect(left + 6, top + 16, ch.w - 12, ch.h - 32);

    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ch.x, top + 18);
    ctx.lineTo(ch.x, bottom - 18);
    ctx.stroke();

    this.drawTungstenCoils(ctx, ch, intensity);

    const glassGrad = ctx.createLinearGradient(left, 0, left + ch.w, 0);
    glassGrad.addColorStop(0, "rgba(148, 163, 184, 0.18)");
    glassGrad.addColorStop(0.18, "rgba(226, 232, 240, 0.06)");
    glassGrad.addColorStop(0.82, "rgba(226, 232, 240, 0.04)");
    glassGrad.addColorStop(1, "rgba(148, 163, 184, 0.2)");
    ctx.fillStyle = glassGrad;
    ctx.fillRect(left, top + 14, ch.w, ch.h - 28);

    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.fillRect(left + 8, top + 20, 5, ch.h - 40);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(left, top + 14, ch.w, ch.h - 28);

    this.drawChamberCap(ctx, left - 6, top, ch.w + 12, 18);
    this.drawChamberCap(ctx, left - 8, bottom - 18, ch.w + 16, 26);

    ctx.fillStyle = CONFIG.TEXT_MUTED;
    ctx.font = "600 10px monospace";
    ctx.textAlign = "center";
    ctx.fillText(ch.label, ch.x, bottom + 22);

    ctx.restore();
  }

  drawTungstenCoils(ctx, ch, intensity) {
    const startY = ch.y + 42;
    const endY = ch.y + ch.h - 42;
    const step = (endY - startY) / ch.coils;
    const coilRadius = ch.w * 0.26;

    ctx.save();
    ctx.shadowColor = `rgba(255, 136, 0, ${0.9 * intensity})`;
    ctx.shadowBlur = 18 * intensity;
    ctx.strokeStyle = `rgba(255, 196, 92, ${0.95 * intensity})`;
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";

    ctx.beginPath();
    for (let i = 0; i < ch.coils; i++) {
      const y0 = startY + i * step;
      const yMid = y0 + step * 0.5;
      const y1 = y0 + step;
      ctx.moveTo(ch.x - coilRadius, y0);
      ctx.bezierCurveTo(
        ch.x + coilRadius,
        y0 + step * 0.2,
        ch.x + coilRadius,
        yMid + step * 0.2,
        ch.x - coilRadius,
        y1
      );
    }
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(255, 240, 200, ${0.85 * intensity})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  drawChamberCap(ctx, x, y, w, h) {
    const capGrad = ctx.createLinearGradient(x, 0, x + w, 0);
    capGrad.addColorStop(0, "#1e293b");
    capGrad.addColorStop(0.35, "#475569");
    capGrad.addColorStop(0.7, "#334155");
    capGrad.addColorStop(1, "#0f172a");
    ctx.fillStyle = capGrad;
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
  }

  drawParticles(ctx) {
    ctx.save();
    for (const s of this.sparks) {
      ctx.fillStyle = s.color;
      ctx.globalAlpha = Math.max(0, s.life * 2.2);
      ctx.fillRect(s.x, s.y, 2.5, 2.5);
    }
    ctx.globalAlpha = 1;
    if (this.state === "PLAYING") {
      const halfW = this.player.w * 0.42;
      const barrierHalfW = 6;
      for (const b of this.barriers) {
        const phase = this.getBarrierPhase(b);
        if (phase.state === "RED") {
          const hitX = Math.abs(this.player.x - b.x) < halfW + barrierHalfW;
          const hitY = this.player.y > b.y1 && this.player.y - this.player.h < b.y2;
          if (hitX && hitY) {
            const pushDir = (this.player.prevX ?? this.player.x) <= b.x ? -1 : 1;
            this.player.x = b.x + pushDir * (halfW + barrierHalfW + 1);
            this.player.vx = pushDir * 190;
            this.player.vy = -150;
            this.player.isGrounded = false;
            this.player.hitFlash = 0.3;
            this.shakeTime = 0.16;
            this.sound.playClick(160, 0.12);
          }
        }
      }

      // Check overheating glass anode hazards (only active when HOT)
      for (const h of this.hazards) {
        const hState = this.getHazardState(h);
        if (hState.active) {
          const hitX = Math.abs(this.player.x - h.x) < halfW + h.w * 0.4;
          const hitY = this.player.y > h.y - h.h && this.player.y - this.player.h < h.y;
          if (hitX && hitY) {
            this.state = "FAILED";
            this.shakeTime = 0.24;
            this.sound.playClick(120, 0.22);
            if (this.showFailurePanel) this.showFailurePanel();
            return;
          }
        }
      }

      // Check goal terminal (Win Condition)
      if (Math.abs(this.player.x - this.goal.x) < 24 && Math.abs(this.player.y - this.goal.y) < 36) {
        this.sound.playClick(780, 0.15);
        this.state = "WIN";
        if (this.selectedLevel >= this.unlockedLevel && this.unlockedLevel < 4) {
          this.unlockedLevel = this.selectedLevel + 1;
          if (this.updateLevelCards) this.updateLevelCards();
        }
        if (this.showWinPanel) this.showWinPanel();
      }
    }

    for (const p of this.particles) {
      ctx.fillStyle = `rgba(255, 196, 112, ${p.alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawHUD(ctx) {
    ctx.save();
    if (this.state === "PLAYING") {
      const levelNames = ["COLD START", "SERIES LOAD", "HARMONIC SURGE", "OVERDRIVE"];
      const levelName = levelNames[this.selectedLevel - 1] || "CALIBRATION";

      // Top-left: Level & Objective
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = CONFIG.TEXT_PRIMARY;
      ctx.font = "700 13px system-ui, -apple-system, sans-serif";
      ctx.fillText(`LVL 0${this.selectedLevel} // ${levelName}`, 18, 12);

      ctx.fillStyle = CONFIG.ACCENT_AMBER;
      ctx.font = "11px monospace";
      ctx.fillText("OBJ: NAVIGATE GATES & REGULATE COIL LOAD", 18, 30);

      // Top-center: Barrier Phase Indicators
      const startX = this.width / 2 - 78;
      ctx.fillStyle = "rgba(11, 15, 23, 0.72)";
      ctx.strokeStyle = "#263042";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(startX, 10, 156, 26, 5);
      ctx.fill();
      ctx.stroke();

      this.barriers.forEach((b, idx) => {
        const phase = this.getBarrierPhase(b);
        const bx = startX + 26 + idx * 52;
        ctx.fillStyle = phase.color;
        ctx.beginPath();
        ctx.arc(bx - 10, 23, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = CONFIG.TEXT_PRIMARY;
        ctx.font = "600 10px monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(`G${idx + 1}`, bx - 2, 23);
      });

      // Bottom-right: Resistance, Conveyor Speed & Player Status
      const boxW = 228;
      const boxH = 56;
      const boxX = this.width - boxW - 16;
      const boxY = this.height - boxH - 14;

      ctx.fillStyle = "rgba(11, 15, 23, 0.78)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 6);
      ctx.fill();
      ctx.stroke();

      const resPct = Math.round(this.resistance * 100);
      const convSpeed = Math.round(this.getConveyorSpeed());
      const statusText =
        this.player.hitFlash > 0
          ? "SHOCKED"
          : !this.player.isGrounded
            ? "AIRBORNE"
            : "NOMINAL";
      const statusColor =
        this.player.hitFlash > 0
          ? "#ef4444"
          : !this.player.isGrounded
            ? CONFIG.ACCENT_AMBER
            : CONFIG.ACCENT_CYAN;

      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = "11px monospace";
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(`RES: ${resPct} \u03A9`, boxX + 12, boxY + 10);
      ctx.fillText(`CONV: ${convSpeed} px/s`, boxX + 106, boxY + 10);

      ctx.fillStyle = "#94a3b8";
      ctx.fillText("STATUS:", boxX + 12, boxY + 32);
      ctx.fillStyle = statusColor;
      ctx.fillText(statusText, boxX + 68, boxY + 32);
    }

    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillStyle = CONFIG.TEXT_MUTED;
    ctx.font = "12px monospace";
    ctx.fillText(`${this.fps} FPS`, this.width - 16, 14);
    ctx.restore();
  }
}

window.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("gameCanvas");
  if (!canvas) {
    console.error("Canvas element #gameCanvas not found.");
    return;
  }

  const game = new Game(canvas);
  game.start();
});
