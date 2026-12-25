/**
 * Filament Rheostat — Core Canvas, Game Loop & Rendering System
 */

const CONFIG = {
  WIDTH: 960,
  HEIGHT: 540,
  BG_COLOR: "#10141c",
  GRID_COLOR: "rgba(148, 163, 184, 0.06)",
  GRID_SIZE: 32,
  ACCENT_AMBER: "#ffa62b",
  TEXT_PRIMARY: "#e2e8f0",
  TEXT_MUTED: "#64748b",
  MAX_DT: 0.05,
};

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
    this.isRunning = false;

    this.loop = this.loop.bind(this);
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
  }

  render(ctx) {
    this.clear(ctx);
    this.drawGrid(ctx);
    this.drawHUD(ctx);
  }

  clear(ctx) {
    ctx.fillStyle = CONFIG.BG_COLOR;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  drawGrid(ctx) {
    ctx.strokeStyle = CONFIG.GRID_COLOR;
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let x = CONFIG.GRID_SIZE; x < this.width; x += CONFIG.GRID_SIZE) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
    }

    for (let y = CONFIG.GRID_SIZE; y < this.height; y += CONFIG.GRID_SIZE) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
    }

    ctx.stroke();
  }

  drawHUD(ctx) {
    const pulse = 0.65 + 0.35 * Math.sin(this.elapsed * 2.5);

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Title
    ctx.fillStyle = CONFIG.TEXT_PRIMARY;
    ctx.font = "600 32px system-ui, -apple-system, sans-serif";
    ctx.fillText("FILAMENT RHEOSTAT", this.width / 2, this.height / 2 - 16);

    // Subtle status indicator
    ctx.fillStyle = `rgba(255, 166, 43, ${pulse.toFixed(2)})`;
    ctx.font = "500 14px monospace";
    ctx.fillText("SYSTEM INITIALIZED — READY", this.width / 2, this.height / 2 + 22);

    // FPS readout in top-right corner
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillStyle = CONFIG.TEXT_MUTED;
    ctx.font = "12px monospace";
    ctx.fillText(`${this.fps} FPS`, this.width - 14, 12);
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
