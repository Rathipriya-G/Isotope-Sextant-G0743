/* ========================================
   G0743: Isotope Sextant — Phase 1 Foundation
   ======================================== */

(function () {
  'use strict';

  // ------------------------------------------------------------------
  // Configuration
  // ------------------------------------------------------------------
  const CONFIG = {
    particleCount: 40,
    ringCount: 3,
    fogOpacityBase: 0.15,
    fogOpacityVariance: 0.1,
    fogSpeedBase: 0.4,
    fogSpeedVariance: 0.3,
    ringRotationSpeedBase: 0.0008,
    ringRotationSpeedVariance: 0.0005,
    bgColor: '#05070a',
    ringColors: ['#00d9ff', '#7b2cff', '#ff2a2a'],
    particleColors: ['#00d9ff', '#7b2cff', '#a855f7', '#ffffff']
  };

  // ------------------------------------------------------------------
  // Canvas setup
  // ------------------------------------------------------------------
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  let width = 0;
  let height = 0;
  let centerX = 0;
  let centerY = 0;
  let animationId = null;
  let startTime = 0;

  // ------------------------------------------------------------------
  // Resize handling
  // ------------------------------------------------------------------
  function resize() {
    const container = canvas.parentElement;
    width = container.clientWidth;
    height = container.clientHeight;
    canvas.width = width;
    canvas.height = height;
    centerX = width / 2;
    centerY = height / 2;
  }

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);

  // ------------------------------------------------------------------
  // Particle system (atmospheric fog / dust)
  // ------------------------------------------------------------------
  class Particle {
    constructor() {
      this.init();
    }

    init() {
      this.x = Math.random() * width;
      this.y = Math.random() * height;
      this.vx = (Math.random() - 0.5) * 0.4;
      this.vy = (Math.random() - 0.5) * 0.4;
      this.size = Math.random() * 2 + 0.5;
      this.alpha = Math.random() * CONFIG.fogOpacityVariance + CONFIG.fogOpacityBase;
      this.color = CONFIG.particleColors[Math.floor(Math.random() * CONFIG.particleColors.length)];
      this.life = Math.random() * 100 + 50;
      this.age = 0;
      this.angle = Math.random() * Math.PI * 2;
      this.angleSpeed = (Math.random() - 0.5) * 0.002;
      this.orbitRadius = Math.random() * 300 + 100;
    }

    update() {
      this.x += this.vx;
      this.y += this.vy;
      this.angle += this.angleSpeed;

      // Gentle orbital drift around center
      this.x = centerX + Math.cos(this.angle) * this.orbitRadius;
      this.y = centerY + Math.sin(this.angle) * this.orbitRadius * 0.6;

      this.age += 1;

      // Wrap around screen edges
      if (this.x < 0) this.x = width;
      if (this.x > width) this.x = 0;
      if (this.y < 0) this.y = height;
      if (this.y > height) this.y = 0;

      // Fade and reset when old
      if (this.age >= this.life) {
        this.init();
      }
    }

    draw() {
      ctx.save();
      ctx.globalAlpha = this.alpha * (1 - this.age / this.life);
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const particles = [];
  for (let i = 0; i < CONFIG.particleCount; i++) {
    particles.push(new Particle());
  }

  // ------------------------------------------------------------------
  // Containment rings (cyclotron visual)
  // ------------------------------------------------------------------
  class Ring {
    constructor(index) {
      this.index = index;
      this.radius = 80 + index * 90;
      this.rotation = Math.random() * Math.PI * 2;
      this.speed = CONFIG.ringRotationSpeedBase + Math.random() * CONFIG.ringRotationSpeedVariance;
      if (index % 2 === 1) this.speed = -this.speed;
      this.color = CONFIG.ringColors[index % CONFIG.ringColors.length];
      this.segmentCount = 12 + index * 4;
      this.gapOffset = Math.random() * Math.PI * 2;
    }

    update(time) {
      this.rotation += this.speed;
    }

    draw() {
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(this.rotation);

      ctx.lineWidth = 2 + this.index;
      ctx.strokeStyle = this.color;
      ctx.shadowColor = this.color;
      ctx.shadowBlur = 12 + this.index * 4;
      ctx.globalAlpha = 0.7;

      ctx.beginPath();
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Draw machine segments / notches
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < this.segmentCount; i++) {
        const angle = (i / this.segmentCount) * Math.PI * 2 + this.gapOffset;
        const inner = this.radius - 8;
        const outer = this.radius + 8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  const rings = [];
  for (let i = 0; i < CONFIG.ringCount; i++) {
    rings.push(new Ring(i));
  }

  // ------------------------------------------------------------------
  // Core drawing
  // ------------------------------------------------------------------
  function drawBackground() {
    ctx.save();
    ctx.fillStyle = CONFIG.bgColor;
    ctx.fillRect(0, 0, width, height);

    // Radial glow at center
    const gradient = ctx.createRadialGradient(
      centerX, centerY, 0,
      centerX, centerY, Math.max(width, height) * 0.6
    );
    gradient.addColorStop(0, 'rgba(0, 217, 255, 0.06)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  function drawFog() {
    ctx.save();
    ctx.fillStyle = '#00d9ff';
    ctx.globalCompositeOperation = 'screen';
    for (const p of particles) {
      p.draw();
    }
    ctx.restore();
  }

  function drawRings(time) {
    for (const ring of rings) {
      ring.update(time);
      ring.draw();
    }
  }

  function drawCenterCore() {
    ctx.save();
    ctx.translate(centerX, centerY);
    const pulse = Math.sin(Date.now() * 0.003) * 0.3 + 0.7;
    const size = 14 + pulse * 6;

    ctx.fillStyle = '#00d9ff';
    ctx.shadowColor = '#00d9ff';
    ctx.shadowBlur = 15 * pulse;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, Math.PI * 2);
    ctx.fill();

    // Inner dark core
    ctx.fillStyle = '#05070a';
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawMachinery() {
    ctx.save();
    ctx.translate(centerX, centerY);

    // Four corner struts
    ctx.strokeStyle = 'rgba(0, 217, 255, 0.15)';
    ctx.lineWidth = 2;
    const strutLen = Math.min(width, height) * 0.35;
    const strutPositions = [
      { x: -strutLen, y: -strutLen },
      { x: strutLen, y: -strutLen },
      { x: -strutLen, y: strutLen },
      { x: strutLen, y: strutLen }
    ];

    for (const pos of strutPositions) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    }

    ctx.restore();
  }

  // ------------------------------------------------------------------
  // Animation loop
  // ------------------------------------------------------------------
  function animate(timestamp) {
    if (!startTime) startTime = timestamp;
    const time = timestamp - startTime;

    drawBackground();
    drawMachinery();
    drawRings(time);
    drawCenterCore();
    drawFog();

    animationId = requestAnimationFrame(animate);
  }

  // ------------------------------------------------------------------
  // Start button handling
  // ------------------------------------------------------------------
  const startBtn = document.getElementById('start-btn');

  function startGame() {
    if (startBtn) {
      startBtn.textContent = 'INITIALIZING…';
      startBtn.disabled = true;
    }

    // Fade out the title screen after a short delay
    setTimeout(() => {
      const titleScreen = document.getElementById('title-screen');
      if (titleScreen) {
        titleScreen.style.opacity = '0';
        titleScreen.style.transition = 'opacity 0.6s ease';
        setTimeout(() => {
          titleScreen.style.display = 'none';
        }, 600);
      }

      // Animation loop continues; game mechanics will be added in later phases.
    }, 600);
  }

  if (startBtn) {
    startBtn.addEventListener('click', startGame);
    startBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        startGame();
      }
    });
  }

  // ------------------------------------------------------------------
  // Error handling
  // ------------------------------------------------------------------
  window.addEventListener('error', (e) => {
    console.error('G0743 runtime error:', e.message);
  });

  // ------------------------------------------------------------------
  // Initialize
  // ------------------------------------------------------------------
  resize();
  animate();
})();