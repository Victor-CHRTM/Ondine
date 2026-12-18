/* VISUELS : les fonds que l'eau déforme par réfraction.
   Chaque fonction reçoit (W, H) et renvoie un tableau RGBA (Uint8ClampedArray) de W*H pixels. */
var Background = (function () {
  var HOME_TITLE = "Ondine"; /* texte de l'accueil */

  function mk(W, H) {
    var o = document.createElement("canvas");
    o.width = W;
    o.height = H;
    return o.getContext("2d");
  }
  function grain(c, W, H, col, alpha, div) {
    for (var n = 0; n < (W * H) / div; n++) {
      c.fillStyle =
        "rgba(" + col + "," + (Math.random() * alpha).toFixed(3) + ")";
      c.fillRect(
        (Math.random() * W) | 0,
        (Math.random() * H) | 0,
        1 + ((Math.random() * 3) | 0),
        1,
      );
    }
  }
  function blob(c, x, y, r, col) {
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /* ACCUEIL : couleur Pantone de l'année 2027, « Aqua Splash » (#85D0D1), déclinée en nuances.
     Change ces couleurs pour régler le fond de l'accueil (du coin en haut à gauche vers le bas). */
  var HOME_COLORS = {
    haut: "#3f9497",     /* Aqua Splash assombri */
    milieu: "#1f5d60",   /* plus profond */
    bas: "#0b2a2c",      /* presque noir, teinté aqua */
    grain: "133,208,209",            /* petit grain de texture : Aqua Splash pur */
    titre: "rgba(214,244,244,.38)",  /* titre : Aqua Splash très clair */
  };
  function home(W, H) {
    var c = mk(W, H),
      g = c.createLinearGradient(0, 0, W * 0.4, H);
    g.addColorStop(0, HOME_COLORS.haut);
    g.addColorStop(0.55, HOME_COLORS.milieu);
    g.addColorStop(1, HOME_COLORS.bas);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    grain(c, W, H, HOME_COLORS.grain, 0.09, 5);
    c.font =
      "italic " + (Math.min(H * 0.15, W * 0.06) | 0) + "px Typeau,Georgia,serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = HOME_COLORS.titre;
    c.fillText(HOME_TITLE, W / 2, H / 2);
    return c.getImageData(0, 0, W, H).data;
  }

  /* Réseau de lignes brillantes (cellules de Voronoï) : l'allure des reflets de lumière au fond d'une piscine.
     Renvoie, pour chaque pixel, la distance au bord d'une cellule (petit = on est sur une ligne). */
  function voronoi(W, H, cs) {
    var gw = Math.ceil(W / cs) + 3,
      gh = Math.ceil(H / cs) + 3,
      px = new Float32Array(gw * gh),
      py = new Float32Array(gw * gh);
    for (var j = 0; j < gh; j++)
      for (var i = 0; i < gw; i++) {
        var k = j * gw + i;
        px[k] = (i - 1 + Math.random()) * cs;
        py[k] = (j - 1 + Math.random()) * cs;
      }
    var out = new Float32Array(W * H);
    for (var y = 0; y < H; y++) {
      var cj = ((y / cs) | 0) + 1;
      for (var x = 0; x < W; x++) {
        var ci = ((x / cs) | 0) + 1,
          f1 = 1e9,
          f2 = 1e9;
        for (var dj = -1; dj <= 1; dj++)
          for (var di = -1; di <= 1; di++) {
            var kk = (cj + dj) * gw + ci + di,
              ddx = px[kk] - x,
              ddy = py[kk] - y,
              q = ddx * ddx + ddy * ddy;
            if (q < f1) {
              f2 = f1;
              f1 = q;
            } else if (q < f2) f2 = q;
          }
        out[y * W + x] = Math.sqrt(f2) - Math.sqrt(f1);
      }
    }
    return out;
  }

  /* PISCINE : le réseau de reflets lumineux d'une eau claire et bleue, comme sur une photo de dessus */
  /* PISCINE : fond en faïence (mosaïque de carreaux bleus, joints clairs), vue du dessus, avec de la profondeur :
     - petit bain à gauche, pente, grand bain à droite : plus c'est profond, plus l'eau assombrit et bleuit le carrelage
     - une ligne de nage en carreaux bleu marine (avec ses barres en T)
     - bassin rectangulaire : les murs carrelés apparaissent sur les bords, avec leur ombre au fond
     - une échelle en inox contre le mur du haut, côté grand bain
     - par-dessus, les reflets de lumière (caustiques) qui faiblissent avec la profondeur */
  function pool(W, H, live) {
    /* live : les reflets de lumière seront dessinés en direct par la carte graphique (water.js) */
    var d = new Uint8ClampedArray(W * H * 4),
      e1 = live ? null : voronoi(W, H, W * 0.07),
      e2 = live ? null : voronoi(W, H, W * 0.038);
    var lw1 = 1.2,
      lw2 = 0.95,
      ts,
      seed = Math.random() * 1000;
    function hsh(a, b) {
      var v = Math.sin(a * 127.1 + b * 311.7 + seed) * 43758.5453;
      return v - Math.floor(v);
    }
    ts = Math.max(
      8,
      Math.round(W / 42),
    ); /* carreaux de verre un peu plus grands */
    /* PISCINE : mosaïque de verre irisé (vert d'eau, turquoise, bleu, quelques reflets dorés), joints blancs fins */
    var pal = [
      [30, 164, 142],
      [44, 182, 160],
      [24, 142, 124],
      [50, 166, 196],
      [36, 148, 182],
      [64, 186, 174],
      [176, 186, 84],
      [146, 170, 74],
      [20, 120, 108],
    ];
    var wts = [0.17, 0.15, 0.12, 0.13, 0.1, 0.1, 0.08, 0.07, 0.08];
    function pick(h) {
      for (var i = 0, a = 0; i < wts.length; i++) {
        a += wts[i];
        if (h < a) return pal[i];
      }
      return pal[0];
    }
    function depthAt(u) {
      var t = (u - 0.33) / 0.37;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      return 0.15 + 0.85 * t * t * (3 - 2 * t);
    }
    /* couleur d'un point du carrelage (tx, ty en carreaux) */
    function tile(tx, ty, lane) {
      var ix = Math.floor(tx),
        iy = Math.floor(ty),
        fx = tx - ix,
        fy = ty - iy,
        h = hsh(ix, iy),
        h2 = hsh(iy + 7, ix - 3),
        h3 = hsh(ix * 3 + 1, iy * 5 + 2);
      var g = 0.055,
        rc = 0.15;
      /* joint blanc, coins arrondis */
      var cx = fx < rc ? rc - fx : fx > 1 - rc ? fx - (1 - rc) : 0,
        cy = fy < rc ? rc - fy : fy > 1 - rc ? fy - (1 - rc) : 0;
      var j = Math.min(fx, fy, 1 - fx, 1 - fy),
        corner = Math.hypot(cx, cy) > rc - g;
      if (j < g || corner) return [236, 240, 232];
      var c1 = lane ? [12, 46, 64] : pick(h),
        c2 = lane ? [20, 60, 84] : pick(h2);
      /* irisation : la couleur glisse d'une teinte à l'autre à travers le carreau */
      var t =
          0.5 +
          0.5 * Math.sin(fx * (2 + 3 * h3) + fy * (3 - 2 * h2) + h * 6.28),
        r = c1[0] + (c2[0] - c1[0]) * t * 0.6,
        gg = c1[1] + (c2[1] - c1[1]) * t * 0.6,
        b = c1[2] + (c2[2] - c1[2]) * t * 0.6;
      /* cercles et marbrures dans le verre */
      var ox = 0.3 + 0.4 * h2,
        oy = 0.3 + 0.4 * h3,
        rr = Math.hypot(fx - ox, fy - oy),
        ring = Math.cos(rr * (16 + 10 * h) + h3 * 6.28) * 0.08;
      var sw =
        Math.sin((fx + fy * 0.6) * 9 + Math.sin(fy * 7 + h * 6) * 1.4) * 0.05;
      var v = 0.92 + 0.16 * h3 + ring + sw;
      /* bord du carreau un peu plus sombre, reflet brillant en diagonale sur certains carreaux */
      var rim = Math.min(fx, fy, 1 - fx, 1 - fy) - g;
      v *= rim < 0.06 ? 0.82 + rim * 3 : 1;
      var hl =
        Math.exp(-Math.pow((fx + fy - 0.55 - 0.5 * h2) / 0.1, 2)) *
          (h3 > 0.45 ? 0.55 : 0.15) +
        Math.exp(-Math.pow(Math.hypot(fx - 0.28, fy - 0.26) / 0.07, 2)) *
          (h > 0.6 ? 0.7 : 0);
      r = r * v + (250 - r * v) * hl * 0.8;
      gg = gg * v + (252 - gg * v) * hl * 0.8;
      b = b * v + (240 - b * v) * hl * 0.8;
      return [r, gg, b];
    }
    var deep = [8, 70, 80];
    var BW = Math.round(ts * 2.2);
    /* ÉCHELLE en inox contre le mur du haut, côté grand bain (la partie hors de l'eau est dessinée par decor.js) */
    var LW = Math.round(ts * 2.4),
      LX0 = Math.round(W * 0.8 - LW / 2),
      LX1 = LX0 + LW,
      RW = 1.25,
      LEND = BW + ts * 1.3,
      RUNGS = [BW * 0.45, BW * 0.95, BW + ts * 0.75],
      RH = 1.2;
    Background.ladder = { x0: LX0, x1: LX1, bw: BW, W: W, H: H };
    var onL = 0;
    function ladder(x, y, c) {
      onL = 0;
      if (x < LX0 - 5 || x > LX1 + 5 || y > LEND + 4) return c;
      var dl = x - LX0,
        dr = x - LX1;
      /* ombre de l'échelle portée sur le mur (vers la droite et le bas) */
      var sh = 0;
      if (
        (Math.abs(dl - 1.8) < RW || Math.abs(dr - 1.8) < RW) &&
        y < LEND + 1.2
      )
        sh = 0.35;
      for (var i = 0; i < RUNGS.length; i++) {
        var ry = RUNGS[i];
        if (x > LX0 && x < LX1 + 1.8 && y > ry + RH && y < ry + RH + 1.8)
          sh = 0.32;
      }
      if (sh) c = [c[0] * (1 - sh), c[1] * (1 - sh), c[2] * (1 - sh)];
      /* marches (plus sombres et plus bleues en descendant) */
      for (var j = 0; j < RUNGS.length; j++) {
        var ry2 = RUNGS[j];
        if (x > LX0 && x < LX1 && Math.abs(y - ry2) < RH) {
          var lt = 1 - 0.2 * j,
            grip = (x | 0) % 3 === 0 ? 0.88 : 1,
            k2 = 1 - Math.pow((y - ry2) / RH, 2) * 0.35;
          c = [
            215 * lt * grip * k2,
            222 * lt * grip * k2,
            224 * lt * grip * k2,
          ];
          onL = 1 - 0.15 * j;
        }
      }
      /* montants : tubes ronds, reflet au centre */
      var dd = Math.abs(dl) < RW ? dl : Math.abs(dr) < RW ? dr : null;
      if (dd !== null && y < LEND) {
        var q = dd / RW,
          v = 1 - q * q * 0.55,
          dep2 = 1 - 0.3 * Math.min(1, y / LEND);
        c = [
          (150 + 80 * (1 - Math.abs(q + 0.3))) * v * dep2,
          (160 + 80 * (1 - Math.abs(q + 0.3))) * v * dep2,
          (168 + 78 * (1 - Math.abs(q + 0.3))) * v * dep2,
        ];
        onL = 1;
      }
      return c;
    } /* l'eau profonde assombrit vers le vert-bleu */
    for (var y = 0; y < H; y++)
      for (var x = 0; x < W; x++) {
        var k = y * W + x,
          o = k * 4,
          u = x / W,
          v = y / H,
          D = depthAt(u);
        /* les murs : plus le bassin est profond, plus on voit de mur sur les bords */
        var bw = BW,
          el = x,
          er = W - 1 - x,
          et = y,
          eb = H - 1 - y,
          em = Math.min(el, er, et, eb),
          c,
          wall = 0; /* bassin rectangulaire : murs de même largeur partout */
        if (em < bw) {
          wall = 1;
          var t = em / bw,
            along; /* t : 0 en haut du mur, 1 au fond */
          if (em === el || em === er) along = y / ts;
          else along = x / ts;
          c = tile(along, t * 3.2, false);
          var sh = 0.62 + 0.3 * t;
          c = [c[0] * sh, c[1] * sh, c[2] * sh]; /* le mur est dans l'ombre */
          if (em < 0.9) {
            c = [
              c[0] + (235 - c[0]) * 0.6,
              c[1] + (242 - c[1]) * 0.6,
              c[2] + (244 - c[2]) * 0.6,
            ];
          } /* arête claire en haut du mur */
          if (bw - em < 1.2) {
            c = [c[0] * 0.7, c[1] * 0.75, c[2] * 0.8];
          } /* angle entre mur et fond */
        } else {
          var lane = false,
            ly = (Math.abs(v - 0.5) * H) / ts; /* ligne de nage au milieu */
          if (ly < 1 && u > 0.12 && u < 0.88) lane = true;
          if (
            ((Math.abs(u - 0.12) * W) / ts < 1 ||
              (Math.abs(u - 0.88) * W) / ts < 1) &&
            ly < 4
          )
            lane = true; /* barres en T aux extrémités */
          c = tile(x / ts, y / ts, lane);
          var ao =
            Math.exp(-(em - bw) / (ts * 2.5)) *
            0.42; /* ombre au pied des murs */
          c = [c[0] * (1 - ao), c[1] * (1 - ao), c[2] * (1 - ao)];
        }
        c = ladder(x, y, c);
        /* l'eau absorbe la lumière : le fond paraît plus sombre et plus bleu là où c'est profond */
        var ab =
          (0.02 + 0.58 * D) *
          (onL
            ? 1 - 0.65 * onL
            : 1); /* l'échelle est près de la surface : moins assombrie */
        var r = c[0] + (deep[0] - c[0]) * ab,
          g = c[1] + (deep[1] - c[1]) * ab,
          b = c[2] + (deep[2] - c[2]) * ab;
        /* caustiques : lignes de lumière qui dansent au fond, plus faibles au grand bain et sur les murs */
        if (live) {
          d[o] = r;
          d[o + 1] = g;
          d[o + 2] = b;
          d[o + 3] = 255;
          continue;
        }
        var mod =
          0.5 +
          0.5 *
            (0.5 +
              0.5 *
                Math.sin(x * 0.045 + y * 0.03) *
                Math.sin(x * 0.021 - y * 0.05 + 1));
        var a1 = Math.exp((-e1[k] * e1[k]) / (lw1 * lw1)),
          a2 = Math.exp((-e2[k] * e2[k]) / (lw2 * lw2)) * 0.55;
        var L =
          Math.min(1, (a1 * 0.8 + a2 * 0.6) * mod) *
          (1 - 0.7 * D) *
          (wall ? 0.4 : 1) *
          0.6;
        d[o] = r + (255 - r) * L;
        d[o + 1] = g + (255 - g) * L;
        d[o + 2] = b + (255 - b) * L;
        d[o + 3] = 255;
      }
    return d;
  }

  /* FLAQUE : bitume mouillé, reflets de lumières de ville */
  function puddle(W, H) {
    var c = mk(W, H),
      g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#3b4655");
    g.addColorStop(0.45, "#1a1f27");
    g.addColorStop(1, "#0e1115");
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    grain(c, W, H, "170,180,190", 0.16, 2.5);
    blob(c, W * 0.28, H * 0.38, H * 0.35, "rgba(255,170,80,.55)");
    blob(c, W * 0.7, H * 0.5, H * 0.28, "rgba(90,150,255,.35)");
    blob(c, W * 0.52, H * 0.7, H * 0.22, "rgba(255,90,90,.25)");
    c.fillStyle = "rgba(0,0,0,.35)";
    for (var i = 0; i < 5; i++)
      c.fillRect(
        W * (0.1 + i * 0.19),
        0,
        W * 0.07,
        H * (0.15 + Math.random() * 0.2),
      );
    return c.getImageData(0, 0, W, H).data;
  }

  /* PLAGE : sable doré avec de petites rides laissées par le vent et l'eau, grain fin et quelques coquillages.
     Le même sable sert de fond sous l'eau (water.js le teinte selon la profondeur). */
  function sand(W, H, S) {
    S =
      S ||
      1; /* S : finesse (2 = image deux fois plus détaillée, mêmes motifs) */
    var d = new Uint8ClampedArray(W * H * 4),
      p1 = Math.random() * 6.28,
      p2 = Math.random() * 6.28;
    for (var y = 0; y < H; y++)
      for (var x = 0; x < W; x++) {
        var k = y * W + x,
          o = k * 4,
          u = x / W,
          v = y / H,
          xs = x / S,
          ys = y / S;
        var big =
          0.5 +
          0.3 * Math.sin(u * 4.1 + v * 2.7 + p1) +
          0.2 *
            Math.sin(
              u * 9.3 - v * 5.2 + p2,
            ); /* zones plus claires / plus foncées */
        var rip =
          Math.sin(
            ys * 0.55 +
              Math.sin(xs * 0.045 + p1) * 5 +
              Math.sin(xs * 0.013 + p2) * 9,
          ) *
            0.5 +
          0.5; /* rides parallèles au rivage */
        rip = Math.pow(rip, 3) * (0.6 + 0.4 * Math.sin(xs * 0.02 + ys * 0.01));
        var gr =
          (Math.random() - 0.5) * 22 +
          (Math.random() < 0.01 ? -38 : 0) +
          (Math.random() < 0.007
            ? 32
            : 0); /* grains, grains sombres, grains brillants */
        var L = 0.86 + 0.14 * big + 0.07 * rip;
        d[o] = 214 * L + gr;
        d[o + 1] = 186 * L + gr * 0.92;
        d[o + 2] = 140 * L + gr * 0.8;
        d[o + 3] = 255;
      }
    /* quelques coquillages et cailloux clairs */
    for (var s = 0; s < (W * H) / (7000 * S * S); s++) {
      var cx = (Math.random() * W) | 0,
        cy = (Math.random() * H) | 0,
        r = (1 + Math.random() * 1.6) * S,
        col = Math.random() < 0.5 ? [238, 226, 206] : [168, 148, 122],
        m = Math.ceil(r);
      for (var yy = -m; yy <= m; yy++)
        for (var xx = -m; xx <= m; xx++) {
          var X = cx + xx,
            Y = cy + yy;
          if (X < 0 || Y < 0 || X >= W || Y >= H || xx * xx + yy * yy > r * r)
            continue;
          var q = (Y * W + X) * 4,
            e = 1 - (0.18 * (xx + yy)) / (m * 2);
          d[q] = col[0] * e;
          d[q + 1] = col[1] * e;
          d[q + 2] = col[2] * e;
        }
    }
    return d;
  }

  return {
    sand: sand,
    home: home,
    pool: pool,
    puddle: puddle,
  };
})();
