/* SCÈNES, PLUIE, CASCADE, MENU, ORAGE. Les réglages des lieux sont dans environments.js. */
(function () {
  var $ = function (id) {
    return document.getElementById(id);
  };
  var body = document.body,
    homeEl = $("home"),
    hint = $("hint"),
    hint2 = $("hint2");

  /* ---------- Scènes ---------- */
  function Scene(cv, envId, I, hintEl) {
    var s = {
      cv: cv,
      w: Water.create(cv),
      I: I,
      acc: 0,
      burst: 0,
      ot: 0,
      sm: 0,
      run: false,
      id: null,
      env: null,
      hint: hintEl,
    };
    s.set = function (id) {
      s.id = id;
      s.env = ENVS[id];
      s.w.setEnv(s.env);
      AversAudio.setEnv(id);
    };
    s.set(envId);
    return s;
  }
  var home = Scene($("cv"), "home", 0.3, hint),
    sim = Scene($("cv2"), "plage", 0.3, hint2);
  AversAudio.setEnv("home");
  home.run = true;
  /* la typo (assets/typeau.ttf) se charge après le premier dessin : on redessine le titre de l'accueil une fois prête */
  if (document.fonts && document.fonts.load)
    document.fonts.load('italic 40px "Typeau"').then(function () {
      if (home.id === "home") home.w.setEnv(home.env, true);
    });
  /* PRÉCHARGEMENT : pendant qu'on regarde l'accueil, on prépare les autres lieux un par un.
     Ensuite, changer de lieu dans le menu est instantané (sinon ça bloque une demi-seconde à chaque fois). */
  var toLoad = PLACES.filter(function (id) { return id !== sim.id; });
  function preloadNext() {
    if (!toLoad.length) return;
    sim.w.preload(ENVS[toLoad.shift()]);
    setTimeout(preloadNext, 700);                 /* un lieu à la fois, pour ne pas figer l'accueil trop longtemps */
  }
  setTimeout(preloadNext, 2500);                  /* après l'apparition du titre */
  var cur = home,
    storm = false,
    strikeT = 6,
    curObj = "goutte";
  function stormOn() {
    return sim.I >= 0.85;
  } /* tempête = curseur tout en haut : orage, éclairs, tonnerre */

  function level(s, t) {
    var gst =
      0.72 +
      0.28 * Math.sin(t * 0.21) +
      0.14 * Math.sin(t * 0.53 + 2); /* accalmies et rafales */
    return (
      s.I *
      Math.max(0.3, Math.min(1.25, gst)) *
      (s === sim && stormOn() ? 1.25 : 1)
    );
  }
  function spawn(s) {
    var sz = s.w.size(),
      e = s.env,
      size = Math.pow(Math.random(), 2.2 - 1.2 * s.sm),
      d = e.drop; /* en tempête : toutes les tailles de gouttes */
    var x = 2 + Math.random() * (sz.w - 4),
      y = 2 + Math.random() * (sz.h - 4);
    if (s.burst > 30 && Math.random() < 0.8)
      y = 2 + Math.random() * sz.h * 0.35; /* la cascade retombe en haut */
    if (Math.random() < 0.06 * s.sm)
      size =
        0.8 +
        Math.random() * 0.2; /* de temps en temps, une très grosse goutte */
    if (window.Decor && Decor.rain(s, (x / sz.w) * innerWidth, (y / sz.h) * innerHeight, size)) return; /* la goutte tombe sur le parasol */
    var grow = s.sm * (d.storm != null ? d.storm : 1); /* en tempête, les gouttes grossissent (sauf si le lieu le règle autrement) */
    s.w.drop(
      x,
      y,
      d.rMin + size * (d.rMax - d.rMin) * (1 + 0.5 * grow),
      (d.ampMin + size * (d.ampMax - d.ampMin)) * (1 + 0.8 * grow),
    );
    AversAudio.drop(x / sz.w, size, y / sz.h);
  }
  function tickScene(s, now, dt) {
    var e = s.env,
      lv = level(s, now / 1000);
    s.burst *= Math.exp(-dt * 1.6);
    s.sm +=
      ((s === sim && stormOn() ? 1 : 0) - s.sm) *
      Math.min(1, dt * 1.5); /* fondu vers la tempête */
    s.acc +=
      (e.rain.base + e.rain.max * lv * lv + s.burst) *
      (1 + 2.2 * s.sm) *
      dt; /* en tempête : plus de 3 fois plus d'impacts */
    var n = 0;
    while (s.acc >= 1 && n++ < 140) {
      s.acc--;
      spawn(s);
    }
    if (n >= 140) s.acc = 0;
    for (var k = 0; k < e.steps; k++) s.w.step();
    /* temps de la houle : un peu plus vif quand la météo se dégrade */
    s.ot += dt * ((e.ocean && e.ocean.time) || 1) * (0.6 + 0.8 * s.I);
    s.w.render(s.ot, e.ocean ? 1 : 0, s.I); /* s.I = météo : 0 calme plat, 1 tempête */
    return lv;
  }

  /* ---------- Orage ---------- */
  function lightning() {
    var f = $("flash");
    f.style.transition = "none";
    f.style.opacity = 0.5 + Math.random() * 0.3;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        f.style.transition =
          "opacity " + (0.25 + Math.random() * 0.3) + "s ease-out";
        f.style.opacity = 0;
      });
    });
  }
  function strike() {
    lightning();
    if (Math.random() < 0.6) setTimeout(lightning, 90 + Math.random() * 120);
    var far = Math.random(); /* 0 = tout près, 1 = très loin */
    setTimeout(
      function () {
        AversAudio.thunder(1 - far * 0.8);
      },
      400 + far * 5000,
    ); /* le tonnerre arrive après l'éclair */
  }

  /* ---------- Boucle ---------- */
  var last = performance.now();
  var slow = 0;
  function autoQuality(raw) {
    /* si l'ordinateur n'arrive pas à tenir ~30 images/s, on passe à une grille plus grosse (une seule fois) */
    if (!sim.run || cur !== sim || document.hidden) return;
    slow = raw > 0.03 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 90 && sim.env.cell < 3) {
      sim.env.cell = 3;
      sim.w.setEnv(sim.env);
      slow = 0;
    }
  }
  function frame(now) {
    var raw = (now - last) / 1000,
      dt = Math.min(0.05, raw);
    last = now;
    autoQuality(raw);
    var lv = 0;
    if (home.run) lv = tickScene(home, now, dt);
    if (sim.run) {
      lv = tickScene(sim, now, dt);
      if (stormOn()) {
        strikeT -= dt;
        if (strikeT <= 0) {
          strike();
          strikeT = (3 + Math.random() * 9) * (1.5 - sim.I);
        }
      }
    }
    if (window.BeachLife) BeachLife.update(sim, dt); /* crabe (Plage) */
    if (window.Decor) Decor.update(sim, dt); /* parasol (Plage) et bouée (Piscine) */
    if (window.Lancer) Lancer.update(sim, dt); /* objets jetés (galet, pièce, ballon…) */
    AversAudio.update(lv, stormOn() && cur === sim);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(function (t) {
    last = t;
    frame(t);
  });

  /* ---------- Entrée (une seule direction : accueil → simulateur) ---------- */
  var fall = $("fall"),
    moving = false;
  for (var i = 0; i < 36; i++) {
    var st = document.createElement("i");
    st.style.cssText =
      "left:" +
      Math.random() * 100 +
      "%;height:" +
      (80 + Math.random() * 160) +
      "px;--d:" +
      (0.6 + Math.random() * 0.4) +
      "s;--w:" +
      Math.random() * 0.6 +
      "s";
    fall.appendChild(st);
  }
  function enter() {
    if (moving || cur === sim) return;
    moving = true;
    AversAudio.init();
    AversAudio.setEnv(sim.id);
    sim.w.clear();
    sim.run = true;
    sim.burst = 420; /* l'eau retombe dans le simulateur */
    fall.classList.add("on");
    homeEl.classList.add("gone");
    setTimeout(function () {
      home.run = false;
      homeEl.style.visibility = "hidden";
      fall.classList.remove("on");
      cur = sim;
      body.classList.add("insim");
      moving = false;
      if (!AversAudio.running()) {
        /* la molette ne suffit pas à débloquer le son */
        hint2.style.opacity = 0.7;
        setTimeout(function () {
          hint2.style.opacity = 0;
        }, 7000);
      }
    }, 1800);
  }
  $("down").addEventListener("click", enter);
  addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown") enter();
  });

  /* ---------- Souris / doigt ---------- */
  function bind(s) {
    var cv = s.cv,
      lp = null,
      pend = null, /* galet en attente : simple clic ou ricochet ? */
      start = null;
    function pos(e) {
      var r = cv.getBoundingClientRect(),
        z = s.w.size();
      return [
        ((e.clientX - r.left) / r.width) * z.w,
        ((e.clientY - r.top) / r.height) * z.h,
      ];
    }
    cv.addEventListener("pointerdown", function (e) {
      AversAudio.init();
      var p = pos(e),
        z = s.w.size(),
        c = s.env.click;
      if (s === sim && curObj === "galet" && window.Lancer) {
        /* galet : on attend de savoir si c'est un simple clic (il coule) ou un geste rapide (ricochet) */
        pend = { x: e.clientX, y: e.clientY, t: performance.now(), p: p };
      } else if (s === sim && curObj !== "goutte") {
        /* l'objet choisi dans le menu : on le voit tomber, puis il fait son impact */
        var id = curObj, pp = p;
        if (!(window.Lancer && Lancer.throw(s, e.clientX, e.clientY, id, function () { Objects.impact(s, pp[0], pp[1], id); }, held())))
          Objects.impact(s, p[0], p[1], id);
      }
      else {
        held(); /* la goutte quitte la main */
        var sand = s.w.onSand && s.w.onSand(p[0], p[1]);   /* plage : pas de « plouf » sur le sable */
        s.w.drop(p[0], p[1], c.r, c.amp);
        if (!sand) AversAudio.drop(p[0] / z.w, 1, p[1] / z.h, true);
      }
      lp = p;
      start = { x: e.clientX, y: e.clientY };
      s.hint.style.opacity = 0;
    });
    cv.addEventListener("pointermove", function (e) {
      var p = pos(e),
        wk = s.env.wake;
      if (lp && !pend) {
        var n = Math.max(
          1,
          Math.ceil(Math.hypot(p[0] - lp[0], p[1] - lp[1]) / 2),
        );
        for (var k = 1; k <= n; k++) {
          var qx = lp[0] + ((p[0] - lp[0]) * k) / n,
            qy = lp[1] + ((p[1] - lp[1]) * k) / n;
          if (s.w.onSand && s.w.onSand(qx, qy)) continue; /* plage : glisser ne laisse pas de trace sur le sable (seul le clic en laisse) */
          s.w.drop(qx, qy, wk.r, wk.amp, true); /* sillage du doigt : ondes douces seulement, pas d'anneaux ni de bulles */
        }
        /* glisser vers le bas sur l'accueil = entrer */
        if (
          s === home &&
          start &&
          e.clientY - start.y > 140 &&
          e.clientY - start.y > 1.5 * Math.abs(e.clientX - start.x)
        ) {
          start = null;
          enter();
        }
      }
      lp = p;
    });
    cv.addEventListener("pointerup", function (e) {
      lp = null;
      start = null;
      if (pend) {
        var q = pend, dx = e.clientX - q.x, dy = e.clientY - q.y, dtm = Math.max(40, performance.now() - q.t), dist = Math.hypot(dx, dy);
        pend = null;
        var z = s.w.size(), gs = Objects.get("galet");
        var hit = function () { Objects.impact(s, q.p[0], q.p[1], "galet"); }, mine = held();
        if (dist > 40 && dtm < 900) {
          /* ricochet : le galet entre dans l'eau là où le geste commence et part dans sa direction */
          var v = 1000 / dtm, vx = dx * v, vy = dy * v, sp = Math.hypot(vx, vy), cap = Math.min(1100, Math.max(300, sp)) / (sp || 1);
          Lancer.skip(s, q.x, q.y, vx * cap, vy * cap,
            function () { s.w.drop(q.p[0], q.p[1], 2.5, 14); AversAudio.impact(gs.snd, q.p[0] / z.w, q.p[1] / z.h, 0.45); },
            function (x, y, k) {
              var cx = (x / innerWidth) * z.w, cy = (y / innerHeight) * z.h;
              s.w.drop(cx, cy, 2.2, 22 * k);
              AversAudio.impact(gs.snd, cx / z.w, cy / z.h, k);
            }, mine);
        } else if (!Lancer.throw(s, q.x, q.y, "galet", hit, mine)) hit();
      }
    });
    cv.addEventListener("pointerleave", function () {
      lp = null;
      pend = null;
    });
    cv.addEventListener(
      "wheel",
      function (e) {
        e.preventDefault();
        if (s === home) {
          if (e.deltaY > 8) enter();
        } /* accueil : défiler vers le bas = entrer */ else
          setIntensity(
            sim.I - e.deltaY * 0.0008,
          ); /* simulateur : la molette règle l'intensité */
      },
      { passive: false },
    );
  }
  bind(home);
  /* objet en main (hand.js) : sur l'accueil on tient toujours une goutte, dans le simulateur l'objet choisi */
  function held() { return window.Hand ? Hand.take() : null; }
  if (window.Hand) {
    Hand.attach(home.cv, function () { return "goutte"; });
    Hand.attach(sim.cv, function () { return curObj; });
  }
  bind(sim);

  /* ---------- Intensité (simulateur uniquement ; l'accueil reste fixe) ---------- */
  var wx = $("wx");
  function setIntensity(v) {
    sim.I = Math.max(0, Math.min(1, v));
    wx.value = Math.round(sim.I * 100);
    wx.style.setProperty("--p", wx.value + "%"); /* remplit la barre jusqu'au curseur */
  }
  setIntensity(0.3);
  wx.addEventListener("input", function () {
    sim.I = wx.value / 100;
    wx.style.setProperty("--p", wx.value + "%");
    AversAudio.init();
  });
  setTimeout(function () {
    hint.style.opacity = 0;
  }, 9000);

  /* ---------- Menu ---------- */
  var tab = $("menuTab"),
    menu = $("menu");
  function openMenu(o) {
    body.classList.toggle("menu-open", o);
    tab.setAttribute("aria-expanded", o);
    menu.setAttribute("aria-hidden", !o);
    tab.setAttribute("aria-label", o ? "Fermer le menu" : "Ouvrir le menu");
  }
  tab.addEventListener("click", function () {
    openMenu(!body.classList.contains("menu-open"));
  });

  var box = $("places");
  PLACES.forEach(function (id) {
    var b = document.createElement("button");
    b.textContent = ENVS[id].label;
    b.dataset.id = id;
    b.addEventListener("click", function () {
      if (sim.id === id) return;
      sim.cv.style.opacity = 0; /* fondu entre deux lieux */
      setTimeout(function () {
        sim.set(id);
        sim.w.clear();
        sim.cv.style.opacity = 1;
        buildObjects();
      }, 350);
      mark(id);
    });
    box.appendChild(b);
  });
  function mark(id) {
    [].forEach.call(box.children, function (b) {
      b.classList.toggle("on", b.dataset.id === id);
    });
  }
  mark(sim.id);

  /* ---------- Objets (la liste change selon le lieu) ---------- */
  var ob = $("objs");
  function buildObjects() {
    var list = Objects.forEnv(sim.id);
    ob.innerHTML = "";
    list.forEach(function (o) {
      var b = document.createElement("button");
      b.textContent = o.label;
      b.dataset.id = o.id;
      b.addEventListener("click", function () {
        selectObj(o.id);
      });
      ob.appendChild(b);
    });
    if (
      !list.some(function (o) {
        return o.id === curObj;
      })
    )
      curObj = "goutte";
    selectObj(curObj);
  }
  function selectObj(id) {
    curObj = id;
    [].forEach.call(ob.children, function (b) {
      b.classList.toggle("on", b.dataset.id === id);
    });
  }
  addEventListener("keydown", function (e) {
    /* touches 1 à 9 : choisir un objet du menu */
    var n = parseInt(e.key, 10),
      list = Objects.forEnv(sim.id);
    if (cur === sim && n >= 1 && n <= list.length) selectObj(list[n - 1].id);
  });
  buildObjects();

  $("mute").addEventListener("change", function (e) {
    AversAudio.setMuted(e.target.checked);
  });
})();
