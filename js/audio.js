/* SON : moteur audio basé sur tes vrais fichiers MP3 (compatible main.js & objects.js).
   Place tous tes fichiers dans le dossier sons/ et ajuste les noms dans FILES ci-dessous. */
var AversAudio = (function () {
  var AC = null,
    master = null,
    comp = null;
  var envFilter = null,
    envLow = null,
    dry = null,
    wet = null,
    conv = null;
  var muted = false,
    currentEnv = "home",
    isStorm = false;
  var lastThunderIdx = -1;

  /* 1. CHEMINS DE TES FICHIERS AUDIO (remplace les 5 noms de splash/plop par les tiens) */
  var FILES = {
    rainHome: "sons/welcoming-rain.mp3",
    rainStorm: "sons/rain.mp3",
    // Vagues de la Plage : la première quand le temps est clément, la seconde quand ça se gâte
    seaCalm: "sons/vagues-calme.mp3",
    seaRough: "sons/vagues-agitees.mp3",
    // Flaque : bruit de fond de la ville la nuit (tourne en boucle sans coupure)
    city: "sons/ville-nuit.mp3",

    thunders: [
      "sons/normal_thunder-strike.mp3",
      "sons/thunder-peals.mp3",
      "sons/big_thunder-strike.mp3",
    ],

    // Petits plops (goutte au clic, bille, pièce, galet, caillou, feuille)
    plops: ["sons/mini-rock-splash.mp3", "sons/mini-water-splash.mp3"],

    // Splashs moyens (botte, bouée, ballon)
    splashesMid: [
      "sons/big-rock-splash.mp3",
      "sons/universfield-water-splash-199583.mp3",
    ],

    // Gros splash lourd (plongeon, rocher, bombe)
    splashBig: "sons/diving-water-splash.mp3",
  };

  /* 1ter. VOLUME DES BRUITS D'AMBIANCE (les sons qui tournent en continu)
     1 = volume d'origine, 0.5 = moitié moins fort, 0 = coupé.
     Les plops, éclaboussures et tonnerres ne sont pas concernés (ils se règlent dans GAIN ci-dessous). */
  var AMBIANCE = {
    general: 0.6, // tous les bruits d'ambiance
    pluie: 1, // pluie
    vagues: 0.2, // vagues de la Plage
    ville: 0.2, // ville
  };

  /* 1bis. NIVEAUX : égalise tes MP3 (mesurés : certains étaient 15 dB plus forts que d'autres).
     1 = inchangé. Si un son est trop fort ou trop faible, change juste son chiffre ici. */
  var GAIN = {
    "sons/welcoming-rain.mp3": 1.95,
    "sons/rain.mp3": 0.8,
    "sons/normal_thunder-strike.mp3": 0.54,
    "sons/big_thunder-strike.mp3": 0.87,
    "sons/thunder-peals.mp3": 3.2,
    "sons/mini-rock-splash.mp3": 0.75,
    "sons/mini-water-splash.mp3": 0.8,
    "sons/big-rock-splash.mp3": 0.35,
    "sons/universfield-water-splash-199583.mp3": 0.68,
    "sons/diving-water-splash.mp3": 1.5,
  };

  /* Caractère acoustique léger de chaque lieu */
  var ENV_TONE = {
    home: { lp: 10000, low: 0, wet: 0.08 },
    plage: { lp: 4200, low: 3, wet: 0.03 },
    piscine: { lp: 9500, low: 0, wet: 0.28 },
    flaque: { lp: 12000, low: -4, wet: 0.03 },
  };

  var buffers = {
    rainHome: null,
    rainStorm: null,
    thunders: [],
    plops: [],
    splashesMid: [],
    splashBig: null,
  };

  var loops = {
    home: { gain: null, started: false },
    storm: { gain: null, started: false },
  };

  function ok() {
    return !!AC && AC.state === "running" && !muted;
  }

  function pick(arr) {
    if (!arr || !arr.length) return null;
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function loadBuffer(url) {
    return fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.arrayBuffer();
      })
      .then(function (ab) {
        return AC.decodeAudioData(ab);
      })
      .then(function (buf) {
        if (buf) buf._g = GAIN[url] || 1;
        return buf;
      })
      .catch(function (e) {
        console.warn("[AversAudio] Son introuvable ou illisible :", url, e);
        return null;
      });
  }

  /* Petite réverbération discrète (pour la piscine et la profondeur) */
  function mkIR(sec) {
    var sr = AC.sampleRate,
      n = (sr * sec) | 0;
    var ir = AC.createBuffer(2, n, sr);
    for (var c = 0; c < 2; c++) {
      var d = ir.getChannelData(c),
        lp = 0;
      for (var i = 0; i < n; i++) {
        var t = i / n;
        lp += (Math.random() * 2 - 1 - lp) * 0.45;
        d[i] =
          lp *
          Math.pow(1 - t, 3.0) *
          (i < sr * 0.015 ? i / (sr * 0.015) : 1) *
          1.6;
      }
    }
    return ir;
  }

  function startLoop(name, buf, dest) {
    if (!buf || !AC || loops[name].started) return;
    var src = AC.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    // Petit décalage aux bords pour éviter les éventuels micro-silences d'encodage MP3
    if (buf.duration > 0.3) {
      src.loopStart = 0.05;
      src.loopEnd = buf.duration - 0.05;
    }

    var g = AC.createGain();
    g.gain.value = 0;
    src.connect(g);
    g.connect(dest);
    src.start(0);

    loops[name].gain = g;
    loops[name].started = true;
  }

  function applyEnv() {
    if (!AC || !envFilter) return;
    var p = ENV_TONE[currentEnv] || ENV_TONE.home;
    var t = AC.currentTime;
    envFilter.frequency.setTargetAtTime(p.lp, t, 0.3);
    envLow.gain.setTargetAtTime(p.low, t, 0.3);
    wet.gain.setTargetAtTime(p.wet, t, 0.25);
  }

  /* Lecture générique d'un effet (plop / splash) avec panoramique, hauteur et filtre */
  function playOneShot(buf, gainVal, rate, panVal, lpFreq, delaySec, useWet) {
    if (!buf || !AC) return;
    var t = AC.currentTime + (delaySec || 0);
    var src = AC.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate || 1;

    var fl = AC.createBiquadFilter();
    fl.type = "lowpass";
    fl.frequency.value = lpFreq || 16000;

    var g = AC.createGain();
    g.gain.value = Math.max(0.01, Math.min(2.5, gainVal * (buf._g || 1)));

    var p = AC.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, panVal || 0));

    src.connect(fl);
    fl.connect(g);
    g.connect(p);
    p.connect(dry);
    if (useWet !== false) p.connect(wet);
    src.start(t);
  }

  /* Petit tintement métallique conservé uniquement pour bille et pièce */
  function ring(f, amp, pn) {
    var t = AC.currentTime + 0.01;
    var p = AC.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pn || 0));
    p.connect(dry);
    p.connect(wet);

    [
      [1, 1],
      [2.76, 0.45],
      [5.4, 0.2],
    ].forEach(function (h) {
      var o = AC.createOscillator();
      var g = AC.createGain();
      o.frequency.value = f * h[0];
      g.gain.setValueAtTime(amp * h[1], t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55 / h[0] + 0.12);
      o.connect(g);
      g.connect(p);
      o.start(t);
      o.stop(t + 0.75);
    });
  }

  function init() {
    if (AC) {
      if (AC.state === "suspended") AC.resume();
      return;
    }
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    AC = new C();

    master = AC.createGain();
    master.gain.value = muted ? 0 : 0.85;

    // Compresseur léger pour éviter toute saturation lors d'un éclair + gros splash
    comp = AC.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    master.connect(comp);
    comp.connect(AC.destination);

    // Bus principal sec / réverbéré
    dry = AC.createGain();
    dry.connect(master);

    conv = AC.createConvolver();
    conv.buffer = mkIR(0.9);
    wet = AC.createGain();
    wet.gain.value = 0.08;
    wet.connect(conv);
    conv.connect(master);

    // Bus d'ambiance filtré selon le lieu (accueil, plage, piscine, flaque)
    envLow = AC.createBiquadFilter();
    envLow.type = "lowshelf";
    envLow.frequency.value = 220;
    envLow.gain.value = 0;

    envFilter = AC.createBiquadFilter();
    envFilter.type = "lowpass";
    envFilter.frequency.value = 10000;

    envLow.connect(envFilter);
    envFilter.connect(dry);

    applyEnv();

    // Chargement des boucles d'ambiance
    loadBuffer(FILES.rainHome).then(function (buf) {
      buffers.rainHome = buf;
      startLoop("home", buf, envFilter ? envLow : dry);
    });
    loadBuffer(FILES.rainStorm).then(function (buf) {
      buffers.rainStorm = buf;
      startLoop("storm", buf, envFilter ? envLow : dry);
    });
    // Vagues de la plage et ville la nuit (boucles sans coupure)
    [
      ["seaCalm", FILES.seaCalm],
      ["seaRough", FILES.seaRough],
      ["city", FILES.city],
    ].forEach(function (f) {
      if (!f[1]) return;
      loadBuffer(f[1]).then(function (buf) {
        if (buf) startSeamless(f[0], seamless(buf, 4));
      });
    });
    // Chargement des tonnerres
    FILES.thunders.forEach(function (url) {
      loadBuffer(url).then(function (buf) {
        if (buf) buffers.thunders.push(buf);
      });
    });

    // Chargement des effets d'eau (plops, splashs moyens, gros splash)
    FILES.plops.forEach(function (url) {
      loadBuffer(url).then(function (buf) {
        if (buf) buffers.plops.push(buf);
      });
    });
    FILES.splashesMid.forEach(function (url) {
      loadBuffer(url).then(function (buf) {
        if (buf) buffers.splashesMid.push(buf);
      });
    });
    loadBuffer(FILES.splashBig).then(function (buf) {
      buffers.splashBig = buf;
    });

    if (AC.state === "suspended") AC.resume();
  }

  /* Bruit blanc (sert aux petits tapotements de la pluie sur le parasol) */
  var noiseBuf = null;
  function noise() {
    if (noiseBuf) return noiseBuf;
    var n = AC.sampleRate * 4,
      b = AC.createBuffer(2, n, AC.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = b.getChannelData(c),
        last = 0;
      for (var i = 0; i < n; i++) {
        var w = Math.random() * 2 - 1;
        last = (last + 0.04 * w) / 1.04;
        d[i] = w * 0.6 + last * 3;
      }
    }
    return (noiseBuf = b);
  }
  /* BOUCLE PARFAITE : on enlève les petits silences ajoutés par l'encodage MP3 au début et à la fin,
     puis on fond la fin du son dans son début (fondu enchaîné de xf secondes, à puissance constante).
     Le son peut alors tourner en boucle sans coupure ni « trou ». */
  function seamless(buf, xf) {
    var sr = buf.sampleRate,
      nc = buf.numberOfChannels,
      n = buf.length,
      a = 0,
      b = n - 1,
      c,
      d;
    var thr = 0.0008,
      ch0 = buf.getChannelData(0);
    while (a < n && Math.abs(ch0[a]) < thr) a++;
    while (b > a && Math.abs(ch0[b]) < thr) b--;
    var len = b - a + 1,
      X = Math.min((xf * sr) | 0, (len / 3) | 0),
      outLen = len - X;
    var out = AC.createBuffer(nc, outLen, sr);
    for (c = 0; c < nc; c++) {
      var src = buf.getChannelData(c),
        dst = out.getChannelData(c);
      for (d = 0; d < outLen; d++) dst[d] = src[a + d];
      for (d = 0; d < X; d++) {
        /* début = début qui monte + fin qui s'éteint */
        var t = d / X,
          fin = Math.sin((t * Math.PI) / 2),
          fout = Math.cos((t * Math.PI) / 2);
        dst[d] = src[a + d] * fin + src[a + outLen + d] * fout;
      }
    }
    out._g = buf._g;
    return out;
  }
  function startSeamless(name, buf) {
    if (!buf || !AC) return;
    var src = AC.createBufferSource();
    src.buffer = buf;
    src.loop = true; /* boucle sur tout le son (pas de loopStart/loopEnd) */
    var g = AC.createGain();
    g.gain.value = 0;
    src.connect(g);
    g.connect(dry);
    src.start(0, Math.random() * buf.duration);
    loops[name] = { gain: g, started: true };
  }

  function surfUpdate(st) {
    if (!AC) return;
    var t = AC.currentTime;
    if (!st || currentEnv !== "plage") {
      if (loops.seaCalm) loops.seaCalm.gain.gain.setTargetAtTime(0, t, 0.6);
      if (loops.seaRough) loops.seaRough.gain.gain.setTargetAtTime(0, t, 0.6);
      return;
    }
    if (!loops.seaCalm && !loops.seaRough) return;
    /* passage en douceur d'un enregistrement à l'autre (fondu à puissance constante),
       qui suit la météo déjà lissée de la mer (elle se gâte en quelques secondes, se calme lentement) */
    var k = (st.wea - 0.3) / 0.55;
    k = k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k);
    k = Math.min(1, k + 0.3 * st.st);
    if (!loops.seaRough) k = 0;
    if (!loops.seaCalm) k = 1;
    var av = AMBIANCE.general * AMBIANCE.vagues;
    var vc = Math.cos((k * Math.PI) / 2) * 0.95 * av,
      vr = Math.sin((k * Math.PI) / 2) * (0.8 + 0.25 * st.st) * av;
    if (loops.seaCalm) loops.seaCalm.gain.gain.setTargetAtTime(vc, t, 1.2);
    if (loops.seaRough) loops.seaRough.gain.gain.setTargetAtTime(vr, t, 1.2);
  }

  /* petite goutte qui tape sur la toile du parasol */
  var lastTap = 0;
  function tap(x01, k) {
    if (!ok()) return;
    var t = AC.currentTime;
    if (t - lastTap < 0.012)
      return; /* pas plus de ~80 tapotements par seconde */
    lastTap = t;
    var src = AC.createBufferSource();
    src.buffer = noise();
    var flt = AC.createBiquadFilter();
    flt.type = "bandpass";
    flt.frequency.value = 1800 + Math.random() * 1800;
    flt.Q.value = 1.4;
    var g = AC.createGain(),
      v = (0.05 + 0.07 * Math.random()) * (k || 1);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(
      0.0005,
      t + 0.05 + Math.random() * 0.03,
    );
    var pn = AC.createStereoPanner ? AC.createStereoPanner() : null;
    src.connect(flt);
    flt.connect(g);
    if (pn) {
      pn.pan.value = (x01 * 2 - 1) * 0.8;
      g.connect(pn);
      pn.connect(dry);
    } else g.connect(dry);
    src.start(t, Math.random() * 3);
    src.stop(t + 0.1);
  }

  function setEnv(id) {
    currentEnv = id || "home";
    applyEnv();
  }

  function setMuted(m) {
    muted = !!m;
    if (master && AC) {
      master.gain.setTargetAtTime(muted ? 0 : 0.85, AC.currentTime, 0.05);
    }
  }

  /* Mise à jour continue appelée à chaque image par main.js */
  function update(level, storm) {
    isStorm = !!storm;
    if (!AC || AC.state !== "running") return;

    var t = AC.currentTime;
    var lv = Math.max(0, Math.min(1, level || 0));

    // Accueil : pluie douce toujours bien présente (main.js garde l'intensité fixe à 0.3)
    var homeVol, stormVol;
    if (currentEnv === "home") {
      homeVol = 0.65;
      stormVol = 0;
    } else if (isStorm) {
      homeVol = 0.12;
      stormVol = 0.55 + 0.45 * lv;
    } else {
      homeVol = 0.12 + 0.8 * lv;
      stormVol = 0;
    }

    var amb = AMBIANCE.general * AMBIANCE.pluie;
    homeVol *= amb;
    stormVol *= amb;
    if (buffers.rainHome) homeVol *= buffers.rainHome._g || 1;
    if (buffers.rainStorm) stormVol *= buffers.rainStorm._g || 1;
    if (loops.home.gain) loops.home.gain.gain.setTargetAtTime(homeVol, t, 0.45);
    if (loops.storm.gain)
      loops.storm.gain.gain.setTargetAtTime(stormVol, t, 0.5);
    if (loops.city)
      loops.city.gain.gain.setTargetAtTime(
        currentEnv === "flaque" ? 0.85 * AMBIANCE.general * AMBIANCE.ville : 0,
        t,
        0.8,
      ); /* ville : fondu doux en entrant / sortant */
  }

  /* Goutte de pluie : on ignore la pluie auto (déjà dans les MP3) et on joue un plop au clic (size === 1) */
  function drop(x01, size, y01, isClick) {
    if (!ok() || !isClick) return;

    var buf = pick(buffers.plops);
    if (!buf) return;
    var pn = ((x01 == null ? 0.5 : x01) * 2 - 1) * 0.85;
    var near = 0.55 + 0.45 * (y01 == null ? 0.5 : y01);
    playOneShot(
      buf,
      0.32 * near,
      1.15 + Math.random() * 0.25,
      pn,
      9500,
      0,
      true,
    );
  }

  /* Impacts des objets de objects.js (détectés proprement via snd.m, snd.ring et k) */
  function impact(sn, x01, y01, k) {
    if (!ok() || !sn) return;
    var kk = k == null ? 1 : k;
    var m = sn.m || 0.3;
    var pn = ((x01 == null ? 0.5 : x01) * 2 - 1) * 0.8;
    var near = 0.6 + 0.4 * (y01 == null ? 0.5 : y01);
    var volScale = kk * near;

    // Feuille : quasi silencieuse, tout petit tapotement sourd
    if (m <= 0.05) {
      playOneShot(
        pick(buffers.plops),
        0.1 * volScale,
        0.85,
        pn,
        1100,
        0,
        false,
      );
      return;
    }

    // Bille & Pièce : petit plop aigu + léger tintement métallique
    if (m <= 0.2) {
      playOneShot(
        pick(buffers.plops),
        0.35 * volScale,
        1.25 + Math.random() * 0.2,
        pn,
        12000,
        0,
        true,
      );
      if (sn.ring) ring(sn.ring, 0.08 * volScale, pn);
      return;
    }

    // Galet & Caillou : plop net à hauteur moyenne
    if (m <= 0.4) {
      var rate = (m < 0.32 ? 1.05 : 0.9) + Math.random() * 0.15;
      playOneShot(
        pick(buffers.plops),
        (0.55 + m * 0.5) * volScale,
        rate,
        pn,
        12000,
        0,
        true,
      );
      return;
    }

    // Botte, Bouée, Ballon : splashs moyens (avec baisse de volume et hauteur légère aux rebonds)
    if (m <= 0.65) {
      var midBuf =
        pick(buffers.splashesMid) || buffers.splashBig || pick(buffers.plops);
      var midRate =
        (sn.hard > 0.4 ? 1.0 : 1.1) + Math.random() * 0.12 - (1 - kk) * 0.1;
      playOneShot(
        midBuf,
        (0.65 + (sn.crash || 0.5) * 0.25) * volScale,
        midRate,
        pn,
        13000,
        0,
        true,
      );
      return;
    }

    // Plongeon, Rocher, Bombe : gros splash lourd
    var bigBuf = buffers.splashBig || pick(buffers.splashesMid);
    var bigRate = m >= 0.95 ? 0.74 : m >= 0.8 ? 0.86 : 0.98;
    bigRate += Math.random() * 0.08;
    playOneShot(
      bigBuf,
      Math.min(1.15, (0.75 + m * 0.35) * volScale),
      bigRate,
      pn,
      14000,
      0,
      true,
    );

    // Bombe : ajoute une seconde couche de splash moyen légèrement décalée pour l'ampleur
    if (m >= 0.95 && buffers.splashesMid.length) {
      playOneShot(
        pick(buffers.splashesMid),
        0.7 * volScale,
        0.82,
        pn,
        9000,
        0.04,
        true,
      );
    }
  }

  /* Tonnerre aléatoire sans répétition immédiate, actif uniquement pendant la tempête */
  function thunder(p) {
    if (!ok() || !isStorm || buffers.thunders.length === 0) return;

    var idx = Math.floor(Math.random() * buffers.thunders.length);
    if (buffers.thunders.length > 1 && idx === lastThunderIdx) {
      idx =
        (idx + 1 + Math.floor(Math.random() * (buffers.thunders.length - 1))) %
        buffers.thunders.length;
    }
    lastThunderIdx = idx;

    var power = Math.max(0.15, Math.min(1, p == null ? 0.8 : p));
    var buf = buffers.thunders[idx];
    var src = AC.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.92 + Math.random() * 0.16;

    // Plus l'éclair est lointain, plus on coupe les aigus
    var filter = AC.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420 + power * 9000;

    var gain = AC.createGain();
    gain.gain.value = (0.25 + power * 0.75) * (buf._g || 1);

    var pan = AC.createStereoPanner();
    pan.pan.value = (Math.random() * 2 - 1) * 0.35;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(pan);
    pan.connect(dry);
    src.start(0);
  }

  return {
    init: init,
    setEnv: setEnv,
    drop: drop,
    impact: impact,
    surf: surfUpdate,
    tap: tap,
    update: update,
    thunder: thunder,
    setMuted: setMuted,
    running: function () {
      return !!AC && AC.state === "running";
    },
  };
})();
