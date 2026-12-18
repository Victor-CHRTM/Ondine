/* DÉCORS : un parasol planté sur le sable (Plage) et une bouée qui flotte (Piscine), vus du ciel.
   main.js appelle Decor.update(sim, dt) à chaque image ; chaque décor ne s'affiche que dans son lieu.
   - Le parasol reste hors d'atteinte des vagues et oscille un peu au vent (davantage quand la météo se dégrade).
   - La bouée dérive lentement, tourne sur elle-même, laisse de petites ondes dans l'eau,
     et s'éloigne quand on clique ou qu'un objet tombe près d'elle. */
var Decor = (function () {
  var NS = "http://www.w3.org/2000/svg";
  var PARASOL_SIZE = 0.3;   /* diamètre du parasol (part du plus petit côté de l'écran) */
  var BOUEE_SIZE = 0.2;     /* diamètre de la bouée (part du plus petit côté de l'écran) */

  var root = null, parasolEl = null, boueeEl = null, par = null, bou = null, simRef = null, spins = [];
  var pcv = null, pctx = null, marks = [], ladderEl = null, ladderKey = "";

  /* ---------- Dessins ---------- */
  /* parasol vu d'en haut : 8 pans de toile en alternance, coutures, bord festonné, pointe au centre.
     La lumière vient du haut à gauche ; l'ombre tombe vers le bas à droite sur le sable. */
  function parasolSVG() {
    var s = '<svg viewBox="0 0 240 240" width="100%" height="100%" xmlns="' + NS + '" style="overflow:visible">' +
      '<defs>' +
      '<radialGradient id="pLight" cx=".36" cy=".32" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient>' +
      '<filter id="pBlur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>' +
      '</defs>';
    /* ombre portée sur le sable */
    s += '<circle cx="150" cy="152" r="104" fill="rgba(70,45,15,.38)" filter="url(#pBlur)"/>';
    /* pans de toile */
    var cols = ["#f4f1e8", "#e8453c"], n = 8, R = 104, cx = 120, cy = 120;
    for (var i = 0; i < n; i++) {
      var a0 = (i / n) * 6.2832 - 1.5708, a1 = ((i + 1) / n) * 6.2832 - 1.5708, am = (a0 + a1) / 2;
      var x0 = cx + Math.cos(a0) * R, y0 = cy + Math.sin(a0) * R, x1 = cx + Math.cos(a1) * R, y1 = cy + Math.sin(a1) * R;
      var bx = cx + Math.cos(am) * R * 0.9, by = cy + Math.sin(am) * R * 0.9;      /* le bord se creuse entre deux baleines */
      s += '<path d="M' + cx + ' ' + cy + ' L' + x0.toFixed(1) + ' ' + y0.toFixed(1) + ' Q' + bx.toFixed(1) + ' ' + by.toFixed(1) + ' ' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' Z" fill="' + cols[i % 2] + '"/>';
      /* léger pli de la toile au milieu de chaque pan */
      s += '<path d="M' + cx + ' ' + cy + ' L' + (cx + Math.cos(am) * R * 0.88).toFixed(1) + ' ' + (cy + Math.sin(am) * R * 0.88).toFixed(1) + '" stroke="rgba(0,0,0,.06)" stroke-width="7"/>';
    }
    /* coutures (baleines) */
    for (var k = 0; k < n; k++) {
      var a = (k / n) * 6.2832 - 1.5708;
      s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + Math.cos(a) * R).toFixed(1) + '" y2="' + (cy + Math.sin(a) * R).toFixed(1) + '" stroke="rgba(90,40,30,.35)" stroke-width="1.6"/>';
      s += '<circle cx="' + (cx + Math.cos(a) * R).toFixed(1) + '" cy="' + (cy + Math.sin(a) * R).toFixed(1) + '" r="2.6" fill="#7a5a3a"/>';
    }
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="url(#pLight)"/>';
    /* petit chapeau et pointe au centre */
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="15" fill="#e8453c" stroke="rgba(90,30,20,.35)" stroke-width="1.2"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="15" fill="url(#pLight)"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="5" fill="#8b6a45"/><circle cx="' + (cx - 1.5) + '" cy="' + (cy - 1.5) + '" r="1.8" fill="#d9bf98"/>';
    return s + '</svg>';
  }

  /* bouée vue d'en haut : anneau à bandes rouges et blanches, reflet de lumière, corde, ombre au fond de la piscine */
  function boueeSVG() {
    var s = '<svg viewBox="0 0 200 200" width="100%" height="100%" xmlns="' + NS + '" style="overflow:visible">' +
      '<defs>' +
      /* volume du boudin : sombre vers l'intérieur et l'extérieur, clair au milieu, plus clair en haut à gauche */
      '<radialGradient id="bTube" cx="100" cy="100" r="80" gradientUnits="userSpaceOnUse"><stop offset=".55" stop-color="#000" stop-opacity=".32"/><stop offset=".64" stop-color="#000" stop-opacity="0"/><stop offset=".78" stop-color="#fff" stop-opacity=".18"/><stop offset=".9" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>' +
      '<linearGradient id="bSun" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#002" stop-opacity=".22"/></linearGradient>' +
      '<filter id="bBlur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>' +
      '<mask id="bHole"><rect width="200" height="200" fill="#fff"/><circle cx="100" cy="100" r="44" fill="#000"/></mask>' +
      '</defs>';
    /* ombre sur le fond de la piscine (décalée : le fond est loin sous l'eau) */
    s += '<circle cx="128" cy="134" r="80" fill="none" stroke="rgba(0,40,90,.32)" stroke-width="36" filter="url(#bBlur)"/>';
    /* les bandes et la corde tournent avec la bouée ; le volume et le reflet restent éclairés du même côté */
    s += '<g mask="url(#bHole)"><g class="spin">';
    var n = 8, R = 80;
    for (var i = 0; i < n; i++) {
      var a0 = (i / n) * 6.2832, a1 = ((i + 1) / n) * 6.2832;
      s += '<path d="M100 100 L' + (100 + Math.cos(a0) * R).toFixed(1) + ' ' + (100 + Math.sin(a0) * R).toFixed(1) +
        ' A' + R + ' ' + R + ' 0 0 1 ' + (100 + Math.cos(a1) * R).toFixed(1) + ' ' + (100 + Math.sin(a1) * R).toFixed(1) + ' Z" fill="' + (i % 2 ? "#f6f4ef" : "#e23a33") + '"/>';
    }
    s += '</g><circle cx="100" cy="100" r="80" fill="url(#bTube)"/><circle cx="100" cy="100" r="80" fill="url(#bSun)"/></g>';
    /* corde tout autour, tenue par 4 attaches */
    s += '<g class="spin"><circle cx="100" cy="100" r="85" fill="none" stroke="#e9e2cf" stroke-width="2.4" stroke-dasharray="7 3" opacity=".9"/>';
    for (var k = 0; k < 4; k++) {
      var a = k * 1.5708 + 0.785;
      s += '<rect x="' + (100 + Math.cos(a) * 80 - 4) + '" y="' + (100 + Math.sin(a) * 80 - 7) + '" width="8" height="14" rx="2" fill="#d8d1bd" transform="rotate(' + (a * 57.3) + ' ' + (100 + Math.cos(a) * 80) + ' ' + (100 + Math.sin(a) * 80) + ')"/>';
    }
    s += '</g>';
    /* reflet de lumière sur le boudin */
    s += '<path d="M48 78 A58 58 0 0 1 86 40" stroke="#fff" stroke-opacity=".75" stroke-width="7" stroke-linecap="round" fill="none"/>' +
      '<path d="M40 104 A62 62 0 0 1 43 90" stroke="#fff" stroke-opacity=".5" stroke-width="4" stroke-linecap="round" fill="none"/>';
    return s + '</svg>';
  }

  /* ---------- Mise en place ---------- */
  function build(sim) {
    simRef = sim;
    root = document.createElement("div");
    root.id = "decor";
    root.setAttribute("aria-hidden", "true");
    parasolEl = document.createElement("div"); parasolEl.className = "parasol"; parasolEl.innerHTML = parasolSVG();
    /* calque où l'on dessine les gouttes qui tombent sur la toile */
    pcv = document.createElement("canvas"); parasolEl.appendChild(pcv); pctx = pcv.getContext("2d");
    boueeEl = document.createElement("div"); boueeEl.className = "bouee"; boueeEl.innerHTML = boueeSVG();
    ladderEl = document.createElement("div"); ladderEl.className = "ladder";
    root.appendChild(ladderEl); root.appendChild(boueeEl); root.appendChild(parasolEl);
    spins = [].slice.call(boueeEl.querySelectorAll(".spin"));
    sim.cv.parentNode.appendChild(root);
    par = { fit: false, ph: Math.random() * 6, water: 0, sway: 0 };
    bou = { x: innerWidth * (0.3 + Math.random() * 0.4), y: innerHeight * (0.3 + Math.random() * 0.4),
      vx: (Math.random() - 0.5) * 16, vy: (Math.random() - 0.5) * 12, a: Math.random() * 360, va: (Math.random() - 0.5) * 8, ph: 0, wake: 0 };
    addEventListener("resize", function () { par.fit = false; });
    /* un clic près de la bouée la repousse */
    sim.cv.addEventListener("pointerdown", function (e) { push(e.clientX, e.clientY, 1); });
  }
  /* pousse la bouée loin d'un point d'impact (clic, objet qui tombe) */
  function push(px, py, force) {
    if (!bou || simRef.id !== "piscine") return;
    var dx = bou.x - px, dy = bou.y - py, d = Math.hypot(dx, dy) || 1, reach = bou.r * 2.6 + 60;
    if (d > reach) return;
    var k = (1 - d / reach) * 150 * force;
    bou.vx += dx / d * k; bou.vy += dy / d * k; bou.va += (Math.random() - 0.5) * 60 * (1 - d / reach);
  }

  /* ÉCHELLE de la piscine : la partie hors de l'eau (les deux mains courantes en inox qui passent par-dessus le bord).
     La partie sous l'eau (montants et marches) est dessinée dans le fond par background.js, pour onduler avec l'eau. */
  function drawLadder() {
    var L = window.Background && Background.ladder;
    if (!L) return;
    var sx = innerWidth / L.W, sy = innerHeight / L.H, key = [L.x0, L.x1, L.bw, innerWidth, innerHeight].join();
    if (key === ladderKey) return;
    ladderKey = key;
    var x0 = L.x0 * sx, x1 = L.x1 * sx, yw = L.bw * sy * 0.55, tw = Math.max(4.5, 1.25 * sx * 2), w = x1 - x0 + tw * 4;
    var s = '<svg width="' + w + '" height="' + (yw + 30) + '" viewBox="0 0 ' + w + ' ' + (yw + 30) + '" xmlns="' + NS + '" style="overflow:visible">' +
      '<defs><linearGradient id="lChrome" x1="0" x2="1"><stop offset="0" stop-color="#8d979c"/><stop offset=".35" stop-color="#f4f8f9"/><stop offset=".55" stop-color="#c9d2d6"/><stop offset="1" stop-color="#6f7a80"/></linearGradient>' +
      '<filter id="lBlur"><feGaussianBlur stdDeviation="2.5"/></filter></defs>';
    [x0 - x0 + tw * 2, x1 - x0 + tw * 2].forEach(function (cx) {
      /* ombre sur l'eau, puis le tube qui sort du bord et plonge dans l'eau */
      s += '<rect x="' + (cx - tw / 2 + 3) + '" y="-20" width="' + tw + '" height="' + (yw + 26) + '" rx="' + tw / 2 + '" fill="rgba(0,40,60,.35)" filter="url(#lBlur)"/>';
      s += '<rect x="' + (cx - tw / 2) + '" y="-20" width="' + tw + '" height="' + (yw + 20) + '" rx="' + tw / 2 + '" fill="url(#lChrome)"/>';
      s += '<ellipse class="lring" cx="' + cx + '" cy="' + yw + '" rx="' + tw * 1.1 + '" ry="' + tw * 0.45 + '" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.2"/>';
    });
    s += '</svg>';
    ladderEl.innerHTML = s;
    ladderEl.style.left = (x0 - tw * 2) + "px";
    ladderEl.style.top = "0px";
  }

  /* le parasol se place sur le haut de la plage, là où les plus grosses vagues n'arrivent jamais */
  function placeParasol(info) {
    var sz = Math.max(130, Math.min(280, Math.min(innerWidth, innerHeight) * PARASOL_SIZE));
    var reach = 0;
    for (var i = 0; i < info.base.length; i++) reach = Math.max(reach, info.base[i]);
    reach = (reach + info.run * 1.7) * info.cell;
    var room = innerHeight - 10 - reach;
    if (room < sz * 0.8) sz = Math.max(100, room / 0.8);
    par.sz = sz;
    par.x = innerWidth * 0.2;
    par.y = Math.max(reach + sz * 0.42, innerHeight - sz * 0.5);
    parasolEl.style.width = parasolEl.style.height = sz + "px";
    parasolEl.style.left = par.x - sz / 2 + "px";
    parasolEl.style.top = par.y - sz / 2 + "px";
    par.rc = sz * 104 / 240;                                  /* rayon de la toile */
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    pcv.width = pcv.height = Math.round(sz * dpr); pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    par.fit = true;
  }

  /* ---------- Animation ---------- */
  function update(sim, dt) {
    if (!root) build(sim);
    var onP = sim.run && sim.id === "plage" && sim.w.beach && sim.w.beach();
    var onB = sim.run && sim.id === "piscine";
    root.classList.toggle("on", !!(onP || onB));
    parasolEl.style.display = onP ? "" : "none";
    boueeEl.style.display = onB ? "" : "none";
    ladderEl.style.display = onB ? "" : "none";
    if (onB) drawLadder();

    if (onP) {
      var info = sim.w.beach();
      if (!par.fit) placeParasol(info);
      /* le parasol ne rebondit pas : il tourne doucement sur son mât et penche un peu sous les rafales
         (plus de vent quand la météo se dégrade) */
      par.ph += dt;
      var I = sim.I, wind = 0.25 + 0.75 * I * I;
      var gust = 0.6 * Math.sin(par.ph * 0.31) + 0.3 * Math.sin(par.ph * 0.73 + 1.3) + 0.1 * Math.sin(par.ph * 1.7 + 0.4);
      var rotT = 3 * Math.sin(par.ph * 0.11) + 9 * wind * gust;              /* rotation lente (degrés) */
      par.rot = (par.rot || 0) + (rotT - (par.rot || 0)) * Math.min(1, dt * 1.5);
      var leanT = (2 + 9 * wind) * (0.5 + 0.5 * gust);                       /* penché dans le sens du vent (pixels) */
      par.lean = (par.lean || 0) + (leanT - (par.lean || 0)) * Math.min(1, dt * 1.2);
      par.sway = par.rot;
      rainOnParasol(sim, dt);
      parasolEl.style.transform = "translate(" + (par.lean * 0.8).toFixed(2) + "px," + (par.lean * 0.35).toFixed(2) + "px) rotate(" + par.rot.toFixed(2) + "deg)";
      parasolEl.style.filter = "brightness(" + (1 - 0.18 * sim.I).toFixed(3) + ") saturate(" + (1 + 0.2 * sim.I).toFixed(3) + ")";
    }

    if (onB) {
      var sz = Math.max(110, Math.min(220, Math.min(innerWidth, innerHeight) * BOUEE_SIZE));
      bou.r = sz / 2;
      /* dérive douce : un léger courant qui change lentement, frottement de l'eau, rebond sur les bords */
      bou.ph += dt;
      var cur = 6 + 10 * sim.I;
      bou.vx += (Math.cos(bou.ph * 0.13) * cur - bou.vx) * 0.25 * dt;
      bou.vy += (Math.sin(bou.ph * 0.17 + 1) * cur * 0.7 - bou.vy) * 0.25 * dt;
      bou.va += (Math.sin(bou.ph * 0.09) * 4 - bou.va) * 0.3 * dt;
      bou.x += bou.vx * dt; bou.y += bou.vy * dt; bou.a += bou.va * dt;
      var m = bou.r * 0.9;
      if (bou.x < m) { bou.x = m; bou.vx = Math.abs(bou.vx) * 0.6; }
      if (bou.x > innerWidth - m) { bou.x = innerWidth - m; bou.vx = -Math.abs(bou.vx) * 0.6; }
      if (bou.y < m) { bou.y = m; bou.vy = Math.abs(bou.vy) * 0.6; }
      if (bou.y > innerHeight - m) { bou.y = innerHeight - m; bou.vy = -Math.abs(bou.vy) * 0.6; }
      /* elle laisse de petites ondes dans l'eau en bougeant (plus elle va vite, plus il y en a) */
      var sp = Math.hypot(bou.vx, bou.vy), z = sim.w.size(), cw = z.w / innerWidth;
      bou.wake -= dt;
      if (bou.wake <= 0) {
        bou.wake = sp > 30 ? 0.08 : 0.45;
        var an = Math.random() * 6.283;
        sim.w.drop((bou.x + Math.cos(an) * bou.r * 0.95) * cw, (bou.y + Math.sin(an) * bou.r * 0.95) * cw, 2, 3 + Math.min(10, sp * 0.12), true);
      }
      /* elle se balance sur l'eau */
      var bob = 1 + Math.sin(bou.ph * 2.1) * 0.012 + Math.sin(bou.ph * 3.7) * 0.006 * (1 + 2 * sim.I);
      boueeEl.style.width = boueeEl.style.height = sz + "px";
      boueeEl.style.transform = "translate(" + (bou.x - sz / 2).toFixed(1) + "px," + (bou.y - sz / 2).toFixed(1) + "px) scale(" + bob.toFixed(4) + ")";
      for (var q = 0; q < spins.length; q++) spins[q].setAttribute("transform", "rotate(" + bou.a.toFixed(1) + " 100 100)");
    }
  }

  /* une goutte de pluie tombe sur la toile : main.js nous la confie au lieu de la faire tomber sur le sable */
  function rain(s, px, py, size) {
    if (!par || !par.fit || s.id !== "plage" || !s.run) return false;
    var dx = px - par.x, dy = py - par.y;
    if (dx * dx + dy * dy > par.rc * par.rc) return false;
    if (marks.length < 500) marks.push({ x: dx + par.sz / 2, y: dy + par.sz / 2, a: 0, r: 1.2 + size * 2.4, an: Math.random() * 6.28 });
    par.water += 0.3 + size * 0.7;                            /* l'eau s'accumule sur la toile… */
    if (window.AversAudio && AversAudio.tap) AversAudio.tap(px / innerWidth, 0.6 + size);
    return true;
  }
  /* dessin des impacts sur la toile + l'eau qui s'égoutte au bout des baleines */
  function rainOnParasol(sim, dt) {
    var sz = par.sz, g = pctx;
    g.clearRect(0, 0, sz, sz);
    for (var i = marks.length - 1; i >= 0; i--) {
      var m = marks[i]; m.a += dt;
      if (m.a > 6) { marks.splice(i, 1); continue; }
      /* tache mouillée qui sèche lentement */
      var wa = 0.2 * (1 - m.a / 6);
      g.fillStyle = "rgba(45,12,10," + wa.toFixed(3) + ")";
      g.beginPath(); g.arc(m.x, m.y, m.r * 1.7, 0, 6.283); g.fill();
      if (m.a < 0.25) {
        var k = m.a / 0.25;
        /* éclaboussure : un anneau qui s'ouvre et quelques gouttelettes projetées */
        g.strokeStyle = "rgba(255,255,255," + (0.75 * (1 - k)).toFixed(3) + ")"; g.lineWidth = 1.2;
        g.beginPath(); g.arc(m.x, m.y, m.r + k * m.r * 5, 0, 6.283); g.stroke();
        g.fillStyle = "rgba(255,255,255," + (0.8 * (1 - k)).toFixed(3) + ")";
        for (var j = 0; j < 4; j++) {
          var an = m.an + j * 1.571, d = m.r + k * m.r * 7;
          g.beginPath(); g.arc(m.x + Math.cos(an) * d, m.y + Math.sin(an) * d, 0.9, 0, 6.283); g.fill();
        }
        if (m.a < 0.06) { g.beginPath(); g.arc(m.x, m.y, m.r * 0.8, 0, 6.283); g.fill(); }
      }
    }
    /* …et retombe en gouttes au bout des baleines, sur le sable (on y voit apparaître des petits cratères) */
    par.water *= Math.exp(-dt * 0.05);
    var n = 0, z = sim.w.size(), cw = z.w / innerWidth;
    while (par.water >= 1 && n < 3) {
      var k2 = (Math.random() * 8) | 0, a2 = k2 / 8 * 6.2832 - 1.5708 + par.sway * 0.01745, rr = par.rc * (1.02 + Math.random() * 0.05);
      sim.w.drop((par.x + Math.cos(a2) * rr) * cw, (par.y + Math.sin(a2) * rr) * cw, 1.4 + Math.random(), 7 + Math.random() * 5);
      par.water -= 1; n++;
    }
  }

  return { update: update, push: push, rain: rain };
})();
