/* VIE DE LA PLAGE : un petit crabe qui se balade sur le sable.
   Ils ne s'affichent que sur la Plage. main.js appelle BeachLife.update(sim, dt) à chaque image.
   Le crabe marche de côté, s'arrête, repart, fuit quand une vague arrive sur lui ou quand on clique près de lui. */
var BeachLife = (function () {
  var NS = "http://www.w3.org/2000/svg";
  var CRAB_SIZE = 58;      /* largeur du crabe en pixels */
  var CRAB_SPEED = 55;     /* vitesse de marche (pixels par seconde) */

  var root = null, crabEl = null, legs = [], crab = null;

  /* ---------- Dessins ---------- */
  var CRAB_SVG =
    '<svg viewBox="0 0 120 96" width="' + CRAB_SIZE + '" height="' + CRAB_SIZE * 0.8 + '" xmlns="' + NS + '">' +
    '<defs><radialGradient id="crabShell" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#ff9a6a"/><stop offset=".55" stop-color="#e2582f"/><stop offset="1" stop-color="#a8361b"/></radialGradient>' +
    '<radialGradient id="crabClaw" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff8f5e"/><stop offset="1" stop-color="#b53c1e"/></radialGradient></defs>' +
    '<ellipse cx="64" cy="62" rx="40" ry="24" fill="rgba(70,45,20,.28)"/>' +                        /* ombre portée */
    '<g class="legs" stroke="#b9411f" stroke-width="4.2" stroke-linecap="round" fill="none">' +
    '<path data-x="36" data-y="50" d="M36 50 L18 44 L8 52"/>' +
    '<path data-x="35" data-y="57" d="M35 57 L15 56 L6 66"/>' +
    '<path data-x="36" data-y="63" d="M36 63 L17 68 L11 80"/>' +
    '<path data-x="40" data-y="68" d="M40 68 L25 78 L22 90"/>' +
    '<path data-x="84" data-y="50" d="M84 50 L102 44 L112 52"/>' +
    '<path data-x="85" data-y="57" d="M85 57 L105 56 L114 66"/>' +
    '<path data-x="84" data-y="63" d="M84 63 L103 68 L109 80"/>' +
    '<path data-x="80" data-y="68" d="M80 68 L95 78 L98 90"/>' +
    '</g>' +
    /* pinces */
    '<g class="clawL"><path d="M42 42 L32 26" stroke="#c4472a" stroke-width="6" stroke-linecap="round"/>' +
    '<path d="M32 27 C20 24 16 12 24 5 C27 13 31 15 36 15 C36 20 35 25 32 27Z" fill="url(#crabClaw)"/>' +
    '<path d="M24 5 C28 4 34 7 37 13" stroke="#8f2c14" stroke-width="1.6" fill="none"/></g>' +
    '<g class="clawR"><path d="M78 42 L88 26" stroke="#c4472a" stroke-width="6" stroke-linecap="round"/>' +
    '<path d="M88 27 C100 24 104 12 96 5 C93 13 89 15 84 15 C84 20 85 25 88 27Z" fill="url(#crabClaw)"/>' +
    '<path d="M96 5 C92 4 86 7 83 13" stroke="#8f2c14" stroke-width="1.6" fill="none"/></g>' +
    /* carapace */
    '<ellipse cx="60" cy="56" rx="27" ry="20" fill="url(#crabShell)"/>' +
    '<path d="M42 50 Q60 42 78 50" stroke="#b9431f" stroke-width="1.4" fill="none" opacity=".7"/>' +
    '<circle cx="52" cy="60" r="2.2" fill="#c44a26" opacity=".7"/><circle cx="66" cy="63" r="1.8" fill="#c44a26" opacity=".7"/><circle cx="60" cy="52" r="1.5" fill="#ffd0b0" opacity=".6"/>' +
    /* yeux sur pédoncules */
    '<path d="M54 40 L52 32 M66 40 L68 32" stroke="#b9431f" stroke-width="3" stroke-linecap="round"/>' +
    '<circle cx="52" cy="31" r="3.6" fill="#1d1410"/><circle cx="68" cy="31" r="3.6" fill="#1d1410"/>' +
    '<circle cx="51" cy="30" r="1.1" fill="#fff"/><circle cx="67" cy="30" r="1.1" fill="#fff"/>' +
    '</svg>';

  /* ---------- Mise en place ---------- */
  function build(sim) {
    root = document.createElement("div");
    root.id = "beachLife";
    root.setAttribute("aria-hidden", "true");
    crabEl = document.createElement("div");
    crabEl.className = "crab";
    crabEl.innerHTML = CRAB_SVG;
    root.appendChild(crabEl);
    sim.cv.parentNode.insertBefore(root, sim.cv.nextSibling);
    legs = [].map.call(crabEl.querySelectorAll(".legs path"), function (p, i) {
      return { el: p, x: +p.dataset.x, y: +p.dataset.y, side: i < 4 ? -1 : 1, k: i % 4 };
    });
    crab = { x: innerWidth * 0.3, y: innerHeight * 0.75, dir: 1, walk: 2, pause: 0, flee: 0, ph: 0, ready: false };
    /* clic près du crabe : il détale */
    sim.cv.addEventListener("pointerdown", function (e) {
      var d = Math.hypot(e.clientX - crab.x, e.clientY - crab.y);
      if (d < 90) { crab.dir = e.clientX < crab.x ? 1 : -1; crab.flee = 1.3; crab.pause = 0; crab.walk = 1.5; }
    });
  }
  /* ---------- Animation ---------- */
  function update(sim, dt) {
    if (!root) build(sim);
    var on = sim.run && sim.id === "plage", info = on && sim.w.beach ? sim.w.beach() : null;
    root.classList.toggle("on", !!info);
    if (window.AversAudio && AversAudio.surf) AversAudio.surf(info && sim.w.surf ? sim.w.surf() : null);   /* bruit des vagues */
    if (!info) { crab.ready = false; return; }
    var cell = info.cell, W = info.sh.length;


    function col(px) { var c = (px / cell) | 0; return c < 0 ? 0 : c >= W ? W - 1 : c; }
    var c = col(crab.x), shore = info.sh[c] * cell;
    var home = (info.base[c] + info.run * (0.75 + 0.5 * sim.I) * 0.95) * cell + 26;   /* le crabe aime le sable mouillé, juste au-dessus des vagues */
    home = Math.min(home, innerHeight - 50);
    if (!crab.ready) { crab.y = home + 20; crab.ready = true; }

    var fast = crab.flee > 0;
    if (shore + 20 > crab.y) { crab.y += 170 * dt; fast = true; }        /* une vague arrive : il recule vite */
    else crab.y += Math.max(-25 * dt, Math.min(25 * dt, home - crab.y));

    var moving = false;
    if (crab.flee > 0) crab.flee -= dt;
    if (crab.pause > 0 && !fast) crab.pause -= dt;
    else {
      moving = true;
      crab.x += crab.dir * CRAB_SPEED * (fast ? 3.2 : 1) * dt;
      crab.walk -= dt;
      if (crab.walk <= 0 && !fast) {                                     /* petite pause, puis il repart (souvent dans l'autre sens) */
        crab.pause = 0.6 + Math.random() * 2.4;
        crab.walk = 1.2 + Math.random() * 4;
        if (Math.random() < 0.45) crab.dir *= -1;
      }
    }
    var m = CRAB_SIZE / 2 + 6;
    if (crab.x < m) { crab.x = m; crab.dir = 1; }
    if (crab.x > innerWidth - m) { crab.x = innerWidth - m; crab.dir = -1; }

    /* pattes : elles s'agitent en alternance quand il marche */
    crab.ph += dt * (moving ? (fast ? 26 : 11) : 0);
    for (var i = 0; i < legs.length; i++) {
      var L = legs[i], a = moving ? Math.sin(crab.ph + L.k * 1.6 + (L.side > 0 ? Math.PI : 0)) * (fast ? 16 : 12) : 0;
      L.el.setAttribute("transform", "rotate(" + a.toFixed(1) + " " + L.x + " " + L.y + ")");
    }
    var bob = moving ? Math.sin(crab.ph * 2) * 1.2 : 0, tilt = moving ? crab.dir * 4 : 0;
    crabEl.style.transform = "translate(" + (crab.x - CRAB_SIZE / 2).toFixed(1) + "px," + (crab.y - CRAB_SIZE * 0.4 + bob).toFixed(1) + "px) rotate(" + tilt + "deg)";
  }

  return { update: update };
})();
