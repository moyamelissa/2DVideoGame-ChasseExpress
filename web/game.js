// =====================================================================
// Chasse Express – web version (HTML5 canvas)
// Port of the Python/Pygame game in "Chasse Express/" with the same rules,
// speeds (per frame at 60 FPS), assets and difficulty settings.
// Works with mouse and touch; scales to any screen while keeping 800x600 logic.
// =====================================================================
(() => {
  "use strict";

  // ---------- Settings (settings.py) ----------
  const WIDTH = 800;
  const HEIGHT = 600;
  const MAGPIE_BODY_RADIUS = 32;
  const COLORS = {
    black: "rgb(25,25,25)",
    white: "rgb(240,240,240)",
    blue: "rgb(50,110,210)",
    beak: "rgb(60,60,60)",
  };
  const DIFFICULTY_SETTINGS = {
    Facile:    { magpieCount: 1, speed: 3, ammo: 10, goal: 5,  time: 30 },
    Moyen:     { magpieCount: 2, speed: 5, ammo: 15, goal: 10, time: 30 },
    Difficile: { magpieCount: 4, speed: 8, ammo: 10, goal: 10, time: 30 },
  };
  const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

  // ---------- Languages (English / French) ----------
  const STRINGS = {
    fr: {
      title: "Chasse Express",
      Facile: "Facile", Moyen: "Moyen", Difficile: "Difficile",
      howTo: "Attrapez les pies avant la fin du temps !",
      startMouse: "Cliquez sur le chien pour commencer !",
      startTouch: "Touchez le chien pour commencer !",
      level: "Niveau",
      win: "Bravo ! Vous avez gagné !",
      lose: "Partie terminée !",
      backMouse: "Cliquez pour revenir au menu principal",
      backTouch: "Touchez pour revenir au menu principal",
      switchTo: "EN",
      pageTitle: "Chasse Express – jeu 2D",
      loading: "Chargement…",
      rotate: "Tournez votre téléphone pour un plus grand écran ↻",
      footer: "Chasse Express · Python & Pygame, version web en JavaScript · ",
      source: "Code source sur GitHub",
    },
    en: {
      title: "Express Hunting",
      Facile: "Easy", Moyen: "Medium", Difficile: "Hard",
      howTo: "Catch the magpies before time runs out!",
      startMouse: "Click the dog to start!",
      startTouch: "Tap the dog to start!",
      level: "Level",
      win: "Well done! You won!",
      lose: "Game over!",
      backMouse: "Click to return to the main menu",
      backTouch: "Tap to return to the main menu",
      switchTo: "FR",
      pageTitle: "Express Hunting – 2D game",
      loading: "Loading…",
      rotate: "Turn your phone sideways for a bigger screen ↻",
      footer: "Express Hunting · Python & Pygame, web version in JavaScript · ",
      source: "Source code on GitHub",
    },
  };

  function initialLanguage() {
    try {
      const saved = localStorage.getItem("chasse-lang");
      if (saved === "fr" || saved === "en") return saved;
    } catch (e) { /* storage may be blocked */ }
    const fromUrl = new URLSearchParams(location.search).get("lang");
    if (fromUrl === "fr" || fromUrl === "en") return fromUrl;
    return (navigator.language || "fr").toLowerCase().startsWith("fr") ? "fr" : "en";
  }
  let lang = initialLanguage();
  const t = (key) => STRINGS[lang][key];

  // Texts that live in the HTML page around the game
  function applyPageLanguage() {
    document.documentElement.lang = lang;
    document.title = t("pageTitle");
    const loading = document.getElementById("loading");
    if (loading) loading.textContent = t("loading");
    document.getElementById("rotate-hint").textContent = t("rotate");
    document.getElementById("footer-text").textContent = t("footer");
    document.getElementById("footer-link").textContent = t("source");
  }

  function toggleLanguage() {
    lang = lang === "fr" ? "en" : "fr";
    try { localStorage.setItem("chasse-lang", lang); } catch (e) { /* ignore */ }
    applyPageLanguage();
  }
  const STEP_MS = 1000 / 60;

  const TREE = { w: 150, h: 240, x: 55, y: HEIGHT - 110 - 240 / 2 - 10 };
  const DOG = { w: 200, h: 170, x: TREE.x + 150 + 18, y: HEIGHT - 170 };
  const BUTTONS = [
    { label: "Facile",    rect: { x: WIDTH / 2 - 120, y: 200, w: 240, h: 60 }, color: [120, 220, 120] },
    { label: "Moyen",     rect: { x: WIDTH / 2 - 120, y: 280, w: 240, h: 60 }, color: [220, 200, 80] },
    { label: "Difficile", rect: { x: WIDTH / 2 - 120, y: 360, w: 240, h: 60 }, color: [220, 80, 80] },
  ];
  const SOUND_BTN = { x: WIDTH - 54, y: 10, w: 44, h: 44 };
  const LANG_BTN = { x: WIDTH - 108, y: 10, w: 48, h: 44 };

  // ---------- Canvas & scaling ----------
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  let scale = 1;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    scale = canvas.width / WIDTH;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingQuality = "high";
  }
  window.addEventListener("resize", resize);

  // ---------- Assets ----------
  const IMAGE_FILES = {
    background: "assets/background.jpg",
    tree: "assets/tree.png",
    sheltie: "assets/sheltie.png",
    bird: "assets/bird.png",
    ammo: "assets/ammo.png",
    timer: "assets/timer.png",
  };
  const images = {};

  function loadImages() {
    return Promise.all(Object.entries(IMAGE_FILES).map(([key, src]) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { images[key] = img; resolve(); };
      img.onerror = () => resolve();          // game still runs without an image
      img.src = src;
    })));
  }

  // Audio is created on the first tap/click (browsers block sound before that)
  const audio = { muted: false, bark: null, music: null };
  function ensureAudio() {
    if (audio.bark) return;
    audio.bark = new Audio("assets/barking.mp3");
    audio.music = new Audio("assets/ambiance.mp3");
    audio.music.loop = true;
    audio.music.volume = 0.5;
  }
  function play(sound) {
    if (!sound || audio.muted) return;
    try { sound.currentTime = 0; const p = sound.play(); if (p) p.catch(() => {}); } catch (e) { /* ignore */ }
  }
  function stopMusic() {
    if (audio.music) { audio.music.pause(); audio.music.currentTime = 0; }
  }

  // ---------- Helpers ----------
  const rand = (min, max) => Math.random() * (max - min) + min;
  const randInt = (min, max) => Math.floor(rand(min, max + 1));
  const sign = () => (Math.random() < 0.5 ? -1 : 1);
  const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

  // ---------- Entities (entities.py) ----------
  class Magpie {
    constructor(speed) {
      this.x = MAGPIE_BODY_RADIUS;
      this.y = randInt(MAGPIE_BODY_RADIUS, HEIGHT - 150 - MAGPIE_BODY_RADIUS);
      this.vx = speed * rand(0.9, 1.2);
      this.vy = rand(-2, 2);
      this.flyingAway = false;
      this.flyAwayTimer = 0;
    }
    update(speed) {
      if (this.flyingAway) {
        this.y -= 12;
        this.flyAwayTimer -= 1;
        if (this.y < -MAGPIE_BODY_RADIUS || this.flyAwayTimer <= 0) this.respawn(speed);
      } else {
        this.x += this.vx;
        this.y += this.vy;
        let bounced = false;
        if (this.x < MAGPIE_BODY_RADIUS || this.x > WIDTH - MAGPIE_BODY_RADIUS) { this.vx *= -1; bounced = true; }
        if (this.y < MAGPIE_BODY_RADIUS || this.y > HEIGHT - 150 - MAGPIE_BODY_RADIUS) { this.vy *= -1; bounced = true; }
        if (bounced && this.vx === 0) this.vx = speed * sign();
        if (bounced && this.vy === 0) this.vy = speed * sign();
      }
    }
    respawn(speed) {
      this.x = randInt(100, WIDTH - 100);
      this.y = randInt(200, HEIGHT - 200);
      this.vx = speed * sign();
      this.vy = speed * sign();
      this.flyingAway = false;
    }
    checkHit(px, py, radius) {
      if (this.flyingAway) return false;
      const dx = px - this.x, dy = py - this.y;
      if (dx * dx + dy * dy <= radius * radius) {
        this.flyingAway = true;
        this.flyAwayTimer = 30;
        return true;
      }
      return false;
    }
  }

  class Dog {
    constructor() {
      this.x = DOG.x; this.y = DOG.y;
      this.jumpPhase = 0; this.jumping = false; this.jumpStarted = false;
    }
    startJump() { this.jumpStarted = true; this.jumping = true; this.jumpPhase = 0; }
    updateJump() {
      if (!this.jumping) return false;
      this.jumpPhase += 0.07;
      if (this.jumpPhase >= Math.PI) { this.jumping = false; return true; }
      return false;
    }
    drawY() { return this.jumping ? this.y - Math.round(30 * Math.abs(Math.sin(this.jumpPhase))) : this.y; }
    isClicked(px, py, slack) {
      return px >= this.x - slack && px <= this.x + DOG.w + slack && py >= this.y - slack && py <= this.y + DOG.h + slack;
    }
  }

  // ---------- Game state ----------
  const state = {
    screen: "menu",          // "menu" | "round"
    difficulty: null,
    pointer: { x: -100, y: -100, isMouse: true, inside: false },
    tapMark: null,           // crosshair shown briefly where a finger tapped
  };
  let round = null;

  function startRound(label) {
    const s = DIFFICULTY_SETTINGS[label];
    round = {
      label, ...s,
      score: 0,
      dog: new Dog(),
      magpies: [],
      released: false,
      timerStart: null,
      timeLeft: s.time,
      gameOver: false,
      win: false,
    };
    state.difficulty = label;
    state.screen = "round";
  }

  // ---------- Update (fixed 60 FPS step, like clock.tick(60)) ----------
  function update() {
    if (state.tapMark && performance.now() > state.tapMark.until) state.tapMark = null;
    if (state.screen !== "round") return;
    const r = round;
    if (r.dog.jumping && r.dog.updateJump()) {
      r.released = true;
      r.timerStart = performance.now();
    }
    if (!r.released) return;
    if (r.magpies.length === 0) {
      for (let i = 0; i < Math.max(1, r.magpieCount); i++) r.magpies.push(new Magpie(r.speed));
    }
    for (const m of r.magpies) m.update(r.speed);
    if (!r.gameOver) {
      const elapsed = Math.floor((performance.now() - r.timerStart) / 1000);
      r.timeLeft = Math.max(0, r.time - elapsed);
      if (r.score >= r.goal) { r.win = true; r.gameOver = true; }
      else if (r.ammo <= 0 || r.timeLeft <= 0) { r.win = false; r.gameOver = true; }
    }
  }

  // ---------- Drawing (ui.py) ----------
  function drawBackground() {
    if (images.background) ctx.drawImage(images.background, 0, 0, WIDTH, HEIGHT);
    else { ctx.fillStyle = "rgb(100,180,255)"; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
  }
  function drawTrees() {
    if (!images.tree) return;
    ctx.drawImage(images.tree, TREE.x, TREE.y, TREE.w, TREE.h);
    ctx.drawImage(images.tree, WIDTH - 55 - TREE.w, TREE.y, TREE.w, TREE.h);
  }
  function drawDog(y) {
    if (images.sheltie) ctx.drawImage(images.sheltie, DOG.x, y, DOG.w, DOG.h);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function outlinedText(text, x, y, font, fill) {
    ctx.font = font;
    ctx.textBaseline = "top";
    ctx.fillStyle = "#000";
    ctx.fillText(text, x + 4, y + 4);                     // shadow
    ctx.fillStyle = "#fff";
    for (const dx of [-2, 0, 2]) for (const dy of [-2, 0, 2]) if (dx || dy) ctx.fillText(text, x + dx, y + dy);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }

  function drawTitle() {
    const title = t("title");
    const stops = [[255, 140, 0], [34, 139, 34], [72, 61, 139], [30, 144, 255]];
    const font = `bold 76px ${FONT}`;
    ctx.font = font;
    const total = [...title].reduce((w, ch) => w + ctx.measureText(ch).width, 0);
    let x = WIDTH / 2 - total / 2;
    [...title].forEach((ch, i) => {
      const pos = (i / (title.length - 1)) * (stops.length - 1);
      const i0 = Math.floor(pos), i1 = Math.min(i0 + 1, stops.length - 1), t = pos - i0;
      const c = stops[i0].map((v, k) => Math.round(v + (stops[i1][k] - v) * t));
      outlinedText(ch, x, 70, font, `rgb(${c.join(",")})`);
      ctx.font = font;
      x += ctx.measureText(ch).width;
    });
  }

  function drawButton(b, hover) {
    const { x, y, w, h } = b.rect;
    roundRect(x, y, w, h, 22);
    ctx.fillStyle = `rgba(${b.color.join(",")},0.75)`;
    ctx.fill();
    ctx.lineWidth = hover ? 4 : 3;
    ctx.strokeStyle = hover ? "rgba(255,255,255,0.9)" : "rgba(200,200,220,0.55)";
    ctx.stroke();
    ctx.font = `bold 32px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff";
    ctx.fillText(t(b.label), x + w / 2, y + h / 2 + 1);
    ctx.textAlign = "left";
  }

  function drawSoundButton() {
    const { x, y, w, h } = SOUND_BTN;
    roundRect(x, y, w, h, 12);
    ctx.fillStyle = "rgba(245,248,255,0.85)";
    ctx.fill();
    ctx.strokeStyle = "rgba(120,120,140,0.6)";
    ctx.lineWidth = 2;
    ctx.stroke();
    // speaker
    ctx.fillStyle = "#333";
    ctx.beginPath();
    ctx.moveTo(x + 11, y + 18); ctx.lineTo(x + 17, y + 18); ctx.lineTo(x + 24, y + 11);
    ctx.lineTo(x + 24, y + 33); ctx.lineTo(x + 17, y + 26); ctx.lineTo(x + 11, y + 26);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#333"; ctx.lineWidth = 2.5;
    if (audio.muted) {
      ctx.beginPath(); ctx.moveTo(x + 28, y + 16); ctx.lineTo(x + 36, y + 28);
      ctx.moveTo(x + 36, y + 16); ctx.lineTo(x + 28, y + 28); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(x + 25, y + 22, 7, -0.9, 0.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + 25, y + 22, 12, -0.9, 0.9); ctx.stroke();
    }
  }

  function drawLangButton() {
    const { x, y, w, h } = LANG_BTN;
    roundRect(x, y, w, h, 12);
    ctx.fillStyle = "rgba(245,248,255,0.85)";
    ctx.fill();
    ctx.strokeStyle = "rgba(120,120,140,0.6)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = `bold 18px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#1f3b6d";
    ctx.fillText(t("switchTo"), x + w / 2, y + h / 2 + 1);
    ctx.textAlign = "left";
  }

  function drawMagpie(x, y) {
    const stroke = () => { ctx.lineWidth = 2; ctx.strokeStyle = "#000"; ctx.stroke(); };
    const ellipse = (cx, cy, rx, ry, fill) => {
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill; ctx.fill(); stroke();
    };
    const poly = (pts, fill) => {
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); stroke();
    };
    ellipse(x, y, 28, 12, COLORS.black);                                   // body
    ctx.beginPath(); ctx.ellipse(x + 5, y - 1, 15, 9, 0, 0, Math.PI * 2);  // white belly
    ctx.fillStyle = COLORS.white; ctx.fill();
    poly([[x - 28, y], [x - 60, y - 6], [x - 55, y + 6]], COLORS.blue);     // tail
    ellipse(x + 6, y - 5, 16, 9, COLORS.blue);                             // wing
    ctx.beginPath(); ctx.arc(x + 22, y - 6, 13, 0, Math.PI * 2);           // head
    ctx.fillStyle = COLORS.black; ctx.fill(); stroke();
    poly([[x + 34, y - 8], [x + 44, y - 12], [x + 36, y - 2]], COLORS.beak); // beak
    ctx.beginPath(); ctx.arc(x + 28, y - 10, 4, 0, Math.PI * 2); ctx.fillStyle = COLORS.white; ctx.fill();
    ctx.beginPath(); ctx.arc(x + 28, y - 10, 2, 0, Math.PI * 2); ctx.fillStyle = COLORS.black; ctx.fill();
  }

  function drawCrosshair(x, y) {
    ctx.strokeStyle = "rgba(255,0,0,0.55)";
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 22, y); ctx.lineTo(x + 22, y); ctx.moveTo(x, y - 22); ctx.lineTo(x, y + 22); ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.stroke();
  }

  function drawStatusPanel(r) {
    const groups = [
      { icon: null, text: lang === "fr" ? `${t("level")} : ${t(r.label)}` : `${t("level")}: ${t(r.label)}`, font: `bold 22px ${FONT}` },
      { icon: images.bird, text: `${r.score}/${r.goal}`, font: `bold 24px ${FONT}` },
      { icon: images.ammo, text: `${r.ammo}`, font: `bold 24px ${FONT}` },
      { icon: images.timer, text: `${r.timeLeft}s`, font: `bold 24px ${FONT}` },
    ];
    const icon = 30, gapIcon = 8, gapSection = 26, padX = 20, h = 52;
    let w = padX * 2 + gapSection * (groups.length - 1);
    for (const g of groups) {
      ctx.font = g.font;
      g.w = (g.icon ? icon + gapIcon : 0) + ctx.measureText(g.text).width;
      w += g.w;
    }
    const x0 = 10, y0 = 10;
    roundRect(x0 + 2, y0 + 6, w, h, 24); ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fill();
    roundRect(x0, y0, w, h, 24); ctx.fillStyle = "rgba(245,248,255,0.92)"; ctx.fill();
    ctx.strokeStyle = "rgba(200,200,220,0.8)"; ctx.lineWidth = 2; ctx.stroke();
    let x = x0 + padX;
    ctx.textBaseline = "middle";
    for (const g of groups) {
      if (g.icon) { ctx.drawImage(g.icon, x, y0 + (h - icon) / 2, icon, icon); x += icon + gapIcon; }
      ctx.font = g.font;
      ctx.fillStyle = g.icon ? "rgb(30,30,30)" : "#000";
      ctx.fillText(g.text, x, y0 + h / 2 + 1);
      x += ctx.measureText(g.text).width + gapSection;
    }
  }

  function centeredText(text, y, font, color = "#fff") {
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.strokeText(text, WIDTH / 2, y);
    ctx.fillStyle = color;
    ctx.fillText(text, WIDTH / 2, y);
    ctx.textAlign = "left";
  }

  const isTouch = () => !state.pointer.isMouse;

  function render() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawBackground();
    drawTrees();
    const p = state.pointer;

    if (state.screen === "menu") {
      drawDog(DOG.y);
      drawTitle();
      for (const b of BUTTONS) drawButton(b, p.isMouse && p.inside && inRect(p.x, p.y, b.rect));
      centeredText(t("howTo"), 172, `bold 22px ${FONT}`);
      drawLangButton();
      drawSoundButton();
      canvas.style.cursor = "pointer";
      return;
    }

    const r = round;
    drawDog(r.dog.drawY());
    if (!r.dog.jumpStarted) {
      centeredText(isTouch() ? t("startTouch") : t("startMouse"),
        HEIGHT / 2, `bold 30px ${FONT}`);
    }
    if (r.released) {
      for (const m of r.magpies) if (!m.flyingAway) drawMagpie(Math.round(m.x), Math.round(m.y));
      drawStatusPanel(r);
    }
    if (r.gameOver) {
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(0, HEIGHT / 2 - 90, WIDTH, 170);
      centeredText(r.win ? t("win") : t("lose"), HEIGHT / 2 - 40, `bold 52px ${FONT}`);
      centeredText(isTouch() ? t("backTouch") : t("backMouse"),
        HEIGHT / 2 + 30, `bold 26px ${FONT}`);
    }
    drawLangButton();
    drawSoundButton();
    if (p.isMouse && p.inside) drawCrosshair(p.x, p.y);
    if (state.tapMark) drawCrosshair(state.tapMark.x, state.tapMark.y);
    canvas.style.cursor = p.isMouse ? "none" : "auto";
  }

  // ---------- Input (mouse + touch through Pointer Events) ----------
  function toGame(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * WIDTH, y: ((e.clientY - rect.top) / rect.height) * HEIGHT };
  }

  canvas.addEventListener("pointermove", (e) => {
    const g = toGame(e);
    Object.assign(state.pointer, g, { isMouse: e.pointerType === "mouse", inside: true });
  });
  canvas.addEventListener("pointerleave", () => { state.pointer.inside = false; });

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    ensureAudio();
    const { x, y } = toGame(e);
    Object.assign(state.pointer, { x, y, isMouse: e.pointerType === "mouse", inside: true });
    if (!state.pointer.isMouse) state.tapMark = { x, y, until: performance.now() + 250 };

    if (inRect(x, y, LANG_BTN)) {
      toggleLanguage();
      return;
    }

    if (inRect(x, y, SOUND_BTN)) {
      audio.muted = !audio.muted;
      if (audio.muted) { if (audio.music) audio.music.pause(); }
      else if (state.screen === "round" && round.dog.jumpStarted && !round.gameOver) play(audio.music);
      return;
    }

    if (state.screen === "menu") {
      const b = BUTTONS.find((btn) => inRect(x, y, btn.rect));
      if (b) startRound(b.label);
      return;
    }

    const r = round;
    if (!r.dog.jumpStarted) {
      if (r.dog.isClicked(x, y, isTouch() ? 20 : 0)) {
        play(audio.bark);
        play(audio.music);
        r.dog.startJump();
      }
      return;
    }
    if (r.gameOver) {
      stopMusic();
      state.screen = "menu";
      return;
    }
    if (r.released && r.ammo > 0) {
      const radius = isTouch() ? MAGPIE_BODY_RADIUS + 12 : MAGPIE_BODY_RADIUS;   // fingers are less precise
      for (const m of r.magpies) {
        if (m.checkHit(x, y, radius)) { r.score += 1; break; }
      }
      r.ammo = Math.max(0, r.ammo - 1);
    }
  });

  // ---------- Main loop ----------
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    acc += Math.min(now - last, 250);     // avoid a burst after the tab was hidden
    last = now;
    while (acc >= STEP_MS) { update(); acc -= STEP_MS; }
    render();
    requestAnimationFrame(frame);
  }

  // Exposed for automated tests only
  window.__chasse = { state, get round() { return round; }, get lang() { return lang; }, WIDTH, HEIGHT, DOG, BUTTONS, LANG_BTN };

  applyPageLanguage();
  loadImages().then(() => {
    resize();
    document.getElementById("loading").remove();
    requestAnimationFrame((t) => { last = t; frame(t); });
  });
})();
