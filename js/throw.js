/* OBJETS QU'ON JETTE : on les voit tomber, toucher l'eau ou le sable, puis vivre leur vie.
   - ce qui coule (galet, pièce, coquillage, rocher) s'enfonce et reste visible au fond de la piscine ;
     dans la mer, ça disparaît dans l'eau trouble ; sur le sable, ça reste posé
   - dans la flaque (la nuit), tout reste visible au fond peu profond ; la feuille et le bateau en papier flottent ;
     la botte tape dans l'eau puis repart
   - ce qui flotte (ballon, bouée, canard) dérive, se balance, laisse de petites ondes,
     s'éloigne quand on clique à côté ; à la plage, les vagues l'emportent vers le sable puis le reprennent
   main.js appelle Lancer.throw(...) au clic et Lancer.update(sim, dt) à chaque image. */
var Lancer = (function () {
  var NS = "http://www.w3.org/2000/svg";
  var FALL = 0.3;          /* durée de la chute (secondes) */
  var MAX_REST = 14;       /* nombre maximum d'objets posés au fond ou sur le sable */
  var MAX_FLOAT = 8;       /* nombre maximum d'objets qui flottent */

  /* ---------- Dessins (vus du ciel, lumière en haut à gauche) ---------- */
  var DEFS = '<defs>' +
    '<radialGradient id="tSh" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>' +
    '<radialGradient id="tGold" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff3b0"/><stop offset=".45" stop-color="#e2b53c"/><stop offset="1" stop-color="#94681a"/></radialGradient>' +
    '<radialGradient id="tStone" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#c9c4bb"/><stop offset=".6" stop-color="#8f8a82"/><stop offset="1" stop-color="#5d5952"/></radialGradient>' +
    '<radialGradient id="tDuck" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff59a"/><stop offset=".6" stop-color="#f7cf1d"/><stop offset="1" stop-color="#c99a0a"/></radialGradient>' +
    '<radialGradient id="tShell" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#fff4ea"/><stop offset=".6" stop-color="#f1c8b3"/><stop offset="1" stop-color="#c98f78"/></radialGradient>' +
    '</defs>';
  function svg(inner) { return '<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="' + NS + '">' + DEFS + inner + '</svg>'; }
  var uid = 0;
  /* COQUILLAGE (comme ta photo) : palourde bleu pâle et blanc nacré, stries de croissance concentriques,
     traînées bleues qui partent de la charnière. Forme, couleur et taille différentes à chaque lancer. */
  function clam() {
    var id = "cl" + (uid++), r = Math.random;
    var w = 34 + r() * 8, h = 28 + r() * 10, sk = (r() - 0.5) * 10, ux = 50 + sk * 0.6, uy = 50 - h + 4;
    /* contour : charnière en haut, bord arrondi en bas */
    var d = "M" + ux + " " + uy + " C" + (ux + w * 0.55) + " " + (uy - 2) + " " + (50 + w + sk * 0.3) + " " + (50 - h * 0.1) + " " + (50 + w * 0.92) + " " + (50 + h * 0.35) +
      " C" + (50 + w * 0.8) + " " + (50 + h * 0.95) + " " + (50 - w * 0.8) + " " + (50 + h * 0.95) + " " + (50 - w * 0.92) + " " + (50 + h * 0.35) +
      " C" + (50 - w + sk * 0.3) + " " + (50 - h * 0.1) + " " + (ux - w * 0.55) + " " + (uy - 2) + " " + ux + " " + uy + " Z";
    var blue = ["#9fd2de", "#8cc7d6", "#b4dde6", "#7fbfcf"][(r() * 4) | 0];
    var g = '<radialGradient id="' + id + 'g" cx="' + (ux / 100) + '" cy="' + (uy / 100) + '" r=".95"><stop offset="0" stop-color="' + blue + '"/><stop offset=".55" stop-color="#e3f1f4"/><stop offset="1" stop-color="#f7fbfb"/></radialGradient>';
    var out = '<defs>' + g + '<clipPath id="' + id + 'c"><path d="' + d + '"/></clipPath></defs>';
    out += '<path d="' + d + '" fill="url(#' + id + 'g)"/>';
    out += '<g clip-path="url(#' + id + 'c)">';
    /* traînées bleues depuis la charnière */
    for (var i = 0; i < 5; i++) {
      var an = 0.6 + i * 0.48 + r() * 0.2, L = 90;
      out += '<path d="M' + ux + ' ' + uy + ' L' + (ux + Math.cos(an) * L - 6) + ' ' + (uy + Math.sin(an) * L) + ' L' + (ux + Math.cos(an) * L + 6) + ' ' + (uy + Math.sin(an) * L) + ' Z" fill="' + blue + '" opacity="' + (0.25 + r() * 0.3).toFixed(2) + '"/>';
    }
    /* stries de croissance : le contour répété en plus petit autour de la charnière */
    for (var k = 0.25; k < 1; k += 0.07 + r() * 0.05) {
      out += '<path d="' + d + '" fill="none" stroke="' + (k > 0.7 ? "#ffffff" : "#6fb2c4") + '" stroke-opacity="' + (k > 0.7 ? 0.7 : 0.35) + '" stroke-width="' + (0.8 + r() * 0.8).toFixed(1) + '" transform="translate(' + ux + ' ' + uy + ') scale(' + k.toFixed(2) + ') translate(' + (-ux) + ' ' + (-uy) + ')"/>';
    }
    out += '</g><path d="' + d + '" fill="none" stroke="#5f9fb2" stroke-opacity=".45" stroke-width="1.2"/>';
    out += '<path d="M' + (ux - w * 0.35) + ' ' + (uy + h * 0.5) + ' Q' + (ux - w * 0.1) + ' ' + (uy + h * 0.25) + ' ' + (ux + w * 0.2) + ' ' + (uy + h * 0.35) + '" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".6"/>';
    return svg(out);
  }
  /* GALET (comme ta photo) : verre de mer, galet de verre dépoli et translucide (turquoise, vert d'eau, blanc givré),
     avec un reflet de lumière. Forme toujours différente. */
  function seaGlass() {
    var id = "sg" + (uid++), r = Math.random, n = 9, pts = [], rx = 30 + r() * 10, ry = 22 + r() * 12;
    for (var i = 0; i < n; i++) { var an = i / n * 6.283, k = 0.82 + r() * 0.26; pts.push([50 + Math.cos(an) * rx * k, 50 + Math.sin(an) * ry * k]); }
    var d = "";
    for (var j = 0; j < n; j++) {                       /* contour adouci (courbes entre les milieux) */
      var p0 = pts[j], p1 = pts[(j + 1) % n], m0 = [(pts[(j + n - 1) % n][0] + p0[0]) / 2, (pts[(j + n - 1) % n][1] + p0[1]) / 2], m1 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      d += (j ? " " : "M" + m0[0].toFixed(1) + " " + m0[1].toFixed(1)) + " Q" + p0[0].toFixed(1) + " " + p0[1].toFixed(1) + " " + m1[0].toFixed(1) + " " + m1[1].toFixed(1);
    }
    d += " Z";
    var pal = [["#2aa6ad", "#7fd6d8"], ["#4cc3c6", "#b6ecec"], ["#1b8f98", "#5cc6c9"], ["#cfeeee", "#f6fcfc"], ["#e6f4f2", "#ffffff"], ["#7fd3c4", "#cdf2ea"]];
    var c = pal[(r() * pal.length) | 0], rot = (r() * 360) | 0;
    var out = '<defs><radialGradient id="' + id + 'g" cx=".42" cy=".4" r=".75"><stop offset="0" stop-color="' + c[1] + '"/><stop offset=".75" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[0] + '" stop-opacity=".9"/></radialGradient>' +
      '<filter id="' + id + 'f" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="' + ((r() * 50) | 0) + '"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .22 0"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>';
    out += '<g transform="rotate(' + rot + ' 50 50)">';
    out += '<path d="' + d + '" fill="url(#' + id + 'g)" fill-opacity=".88"/>';
    out += '<path d="' + d + '" fill="#fff" filter="url(#' + id + 'f)"/>';                       /* aspect dépoli, givré */
    out += '<path d="' + d + '" fill="none" stroke="' + c[0] + '" stroke-opacity=".7" stroke-width="2.2"/>';
    out += '</g>';
    /* reflet de lumière (forme irrégulière, comme sur le verre mouillé) */
    var hx = 38 + r() * 10, hy = 36 + r() * 8;
    out += '<path d="M' + hx + ' ' + hy + ' q6 -5 13 -2 q-3 3 -7 4 q4 1 6 4 q-8 1 -12 -6 z" fill="#fff" opacity=".85"/>';
    out += '<ellipse cx="' + (hx + 18) + '" cy="' + (hy + 20) + '" rx="3" ry="1.6" fill="#fff" opacity=".5"/>';
    return svg(out);
  }
  /* ROCHER : bloc de roche dessiné à chaque lancer (jamais deux pareils).
     Contour bosselé, faces taillées éclairées depuis le haut à gauche (le dessus plus plat et plus clair,
     les flancs plus sombres), grain de la pierre, fissures, et parfois quelques bernacles. */
  function rock() {
    var id = "rk" + (uid++), r = Math.random, n = 13, R = 40;
    var pal = [[150, 145, 136], [146, 124, 100], [108, 108, 114], [176, 156, 124], [128, 132, 120]];
    var base = pal[(r() * pal.length) | 0], ph1 = r() * 6.28, ph2 = r() * 6.28;
    function col(k) { return "rgb(" + base.map(function (v) { return Math.max(0, Math.min(255, Math.round(v * k))); }).join(",") + ")"; }
    var P = [47 + r() * 6, 45 + r() * 6], out = [], inn = [];
    for (var i = 0; i < n; i++) {
      var an = (i + (r() - 0.5) * 0.5) / n * 6.283;
      var rad = R * (0.78 + 0.13 * Math.sin(an * 2 + ph1) + 0.08 * Math.sin(an * 3 + ph2) + (r() - 0.5) * 0.12);
      var pt = [50 + Math.cos(an) * rad, 50 + Math.sin(an) * rad * (0.8 + 0.15 * r())];
      out.push(pt);
      var k = 0.5 + r() * 0.15;
      inn.push([P[0] + (pt[0] - P[0]) * k + (r() - 0.5) * 3, P[1] + (pt[1] - P[1]) * k + (r() - 0.5) * 3]);
    }
    function pth(a) { return "M" + a.map(function (q) { return q[0].toFixed(1) + " " + q[1].toFixed(1); }).join(" L") + " Z"; }
    var outline = pth(out), L = [-0.7, -0.72], svgs = "";
    svgs += '<defs><clipPath id="' + id + 'c"><path d="' + outline + '"/></clipPath>' +
      '<filter id="' + id + 'g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="' + (0.9 + r() * 0.6).toFixed(2) + '" numOctaves="3" seed="' + ((r() * 90) | 0) + '"/>' +
      '<feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 .9"/></filter>' +
      '<filter id="' + id + 's" x="0" y="0" width="100%" height="100%"><feTurbulence type="turbulence" baseFrequency=".18" numOctaves="2" seed="' + ((r() * 90) | 0) + '"/>' +
      '<feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -2.2 1.05"/></filter></defs>';
    svgs += '<g clip-path="url(#' + id + 'c)">';
    /* flancs : plus ou moins éclairés selon leur orientation */
    for (var j = 0; j < n; j++) {
      var a0 = out[j], a1 = out[(j + 1) % n], b0 = inn[j], b1 = inn[(j + 1) % n];
      var mx = (a0[0] + a1[0]) / 2 - P[0], my = (a0[1] + a1[1]) / 2 - P[1], ml = Math.hypot(mx, my) || 1;
      var lit = (mx / ml) * L[0] + (my / ml) * L[1];
      svgs += '<path d="' + pth([b0, a0, a1, b1]) + '" fill="' + col(0.7 + 0.42 * lit + (r() - 0.5) * 0.1) + '" stroke="' + col(0.55) + '" stroke-width=".5" stroke-opacity=".5"/>';
    }
    /* dessus : plus plat, plus clair */
    for (var q = 0; q < n; q++) {
      var c0 = inn[q], c1 = inn[(q + 1) % n];
      var nx = (c0[0] + c1[0]) / 2 - P[0], ny = (c0[1] + c1[1]) / 2 - P[1], nl = Math.hypot(nx, ny) || 1;
      var lit2 = (nx / nl) * L[0] + (ny / nl) * L[1];
      var tc = col(1.1 + 0.14 * lit2 + (r() - 0.5) * 0.08);
      svgs += '<path d="' + pth([P, c0, c1]) + '" fill="' + tc + '" stroke="' + tc + '" stroke-width=".8" stroke-linejoin="round"/>';   /* sans fente entre les faces */
    }
    /* arêtes éclairées : le bord du dessus côté lumière */
    for (var e2 = 0; e2 < n; e2++) {
      var u0 = inn[e2], u1 = inn[(e2 + 1) % n], ex = (u0[0] + u1[0]) / 2 - P[0], ey = (u0[1] + u1[1]) / 2 - P[1], el = Math.hypot(ex, ey) || 1;
      if ((ex / el) * L[0] + (ey / el) * L[1] > 0.2)
        svgs += '<path d="M' + u0[0].toFixed(1) + ' ' + u0[1].toFixed(1) + ' L' + u1[0].toFixed(1) + ' ' + u1[1].toFixed(1) + '" stroke="#fff" stroke-opacity=".35" stroke-width="1.3"/>';
    }
    /* grain et taches de la pierre */
    svgs += '<rect width="100" height="100" filter="url(#' + id + 'g)" opacity=".16"/>';
    svgs += '<rect width="100" height="100" filter="url(#' + id + 's)" opacity=".22"/>';
    /* fissures */
    for (var f = 0; f < 1 + ((r() * 2) | 0); f++) {
      var sx = P[0] + (r() - 0.5) * 14, sy = P[1] + (r() - 0.5) * 14, ang = r() * 6.28, dd = "M" + sx.toFixed(1) + " " + sy.toFixed(1);
      for (var st = 0; st < 4; st++) { ang += (r() - 0.5) * 0.9; sx += Math.cos(ang) * 9; sy += Math.sin(ang) * 9; dd += " L" + sx.toFixed(1) + " " + sy.toFixed(1); }
      svgs += '<path d="' + dd + '" stroke="' + col(1.25) + '" stroke-width="1.4" fill="none" opacity=".5" transform="translate(.8 .8)"/>';
      svgs += '<path d="' + dd + '" stroke="' + col(0.35) + '" stroke-width="1.1" fill="none" opacity=".8"/>';
    }
    /* parfois des bernacles (petits coquillages collés), du côté exposé à la mer */
    if (r() < 0.55) {
      var bx = 50 + (r() - 0.5) * 30, by = 58 + r() * 14;
      for (var b = 0; b < 4 + ((r() * 6) | 0); b++) {
        var x = bx + (r() - 0.5) * 22, y = by + (r() - 0.5) * 12, rr = 1.2 + r() * 1.8;
        svgs += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + rr.toFixed(1) + '" fill="#d9d4c8" stroke="#8a857a" stroke-width=".6"/><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (rr * 0.4).toFixed(1) + '" fill="#6d685f"/>';
      }
    }
    /* ombre douce au pied des flancs (bas droite) et reflet sur les arêtes hautes */
    svgs += '<path d="' + outline + '" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="5" transform="translate(1.6 1.8)"/>';
    svgs += '</g>';
    svgs += '<path d="' + outline + '" fill="none" stroke="' + col(0.45) + '" stroke-width="1" stroke-opacity=".8"/>';
    return svg(svgs);
  }
  var ART = {
    galet: seaGlass,
    rocher: rock,
    caillou: rock,   /* un petit caillou = un rocher en miniature */
    piece: svg('<circle cx="50" cy="50" r="38" fill="url(#tGold)"/><circle cx="50" cy="50" r="31" fill="none" stroke="#a87a22" stroke-width="2.5"/>' +
      '<text x="50" y="62" text-anchor="middle" font-family="Georgia,serif" font-size="34" font-weight="bold" fill="#a0741c">1</text>' +
      '<path d="M30 30 A28 28 0 0 1 56 22" stroke="#fff" stroke-opacity=".7" stroke-width="4" stroke-linecap="round" fill="none"/>'),
    coquillage: clam,
    ballon: svg((function () {
      var cols = ["#e8413a", "#f7f3ea", "#f6c62a", "#f7f3ea", "#2f7fd6", "#f7f3ea"], s = "";
      for (var i = 0; i < 6; i++) {
        var a0 = i / 6 * 6.283, a1 = (i + 1) / 6 * 6.283;
        s += '<path d="M50 50 L' + (50 + 40 * Math.cos(a0)).toFixed(1) + ' ' + (50 + 40 * Math.sin(a0)).toFixed(1) + ' A40 40 0 0 1 ' + (50 + 40 * Math.cos(a1)).toFixed(1) + ' ' + (50 + 40 * Math.sin(a1)).toFixed(1) + ' Z" fill="' + cols[i] + '"/>';
      }
      return '<g class="spin">' + s + '</g><circle cx="50" cy="50" r="40" fill="url(#tSh)"/><circle cx="50" cy="50" r="7" fill="#f7f3ea" stroke="#ddd" stroke-width="1"/>' +
        '<ellipse cx="36" cy="32" rx="9" ry="5" fill="#fff" opacity=".55" transform="rotate(-35 36 32)"/>';
    })()),
    bouee: svg('<circle cx="50" cy="50" r="38" fill="none" stroke="#e23a33" stroke-width="20"/>' +
      '<g class="spin"><path d="M50 12 A38 38 0 0 1 88 50" fill="none" stroke="#f6f4ef" stroke-width="20"/><path d="M50 88 A38 38 0 0 1 12 50" fill="none" stroke="#f6f4ef" stroke-width="20"/></g>' +
      '<circle cx="50" cy="50" r="38" fill="none" stroke="url(#tSh)" stroke-width="20"/>'),
    canard: svg('<g class="spin"><ellipse cx="50" cy="56" rx="30" ry="24" fill="url(#tDuck)"/>' +
      '<path d="M72 58 Q86 52 82 66 Q76 70 70 66 Z" fill="#e8b40f"/>' +
      '<circle cx="40" cy="36" r="17" fill="url(#tDuck)"/><path d="M26 34 Q14 32 16 40 Q22 44 28 40 Z" fill="#f08a1c"/>' +
      '<circle cx="36" cy="30" r="2.6" fill="#222"/><circle cx="35.2" cy="29.2" r=".9" fill="#fff"/>' +
      '<path d="M44 52 Q56 46 64 56" stroke="#d9a40d" stroke-width="2" fill="none"/></g>'),
    /* BILLE : verre bleu avec une volute */
    bille: svg(
      '<defs><radialGradient id="hb" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#d9f4ff"/><stop offset=".5" stop-color="#3a9ad9"/><stop offset="1" stop-color="#14467a"/></radialGradient></defs>' +
      '<circle cx="50" cy="50" r="42" fill="url(#hb)"/>' +
      '<path d="M22 58 C36 40 52 72 76 44" stroke="#f6c62a" stroke-width="7" stroke-linecap="round" fill="none" opacity=".9"/>' +
      '<ellipse cx="36" cy="30" rx="11" ry="6" fill="#fff" opacity=".75" transform="rotate(-35 36 30)"/>'),
    /* FEUILLE : feuille d'automne avec ses nervures */
    feuille: svg(
      '<defs><linearGradient id="hf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2b34a"/><stop offset=".6" stop-color="#d9702a"/><stop offset="1" stop-color="#9c3f1c"/></linearGradient></defs>' +
      '<path d="M50 6 C80 22 88 58 52 90 C14 60 18 24 50 6 Z" fill="url(#hf)"/>' +
      '<path d="M50 10 L51 96" stroke="#7a3418" stroke-width="2.5" stroke-linecap="round"/>' +
      '<path d="M50 34 L32 26 M50 34 L68 24 M50 52 L28 44 M50 52 L72 42 M51 68 L34 62 M51 68 L66 60" stroke="#8a3c1a" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>'),
    /* BOTTE : botte en caoutchouc jaune */
    botte: svg(
      '<path d="M34 8 H62 V60 C62 60 86 62 90 76 C92 84 88 90 80 90 H30 C26 90 24 86 24 82 L28 60 Z" fill="#f2c22a" stroke="#b88a10" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M24 82 H90" stroke="#3a3a3a" stroke-width="7" stroke-linecap="round"/>' +
      '<path d="M32 8 H64 V18 H32 Z" fill="#e0ad14"/>' +
      '<path d="M40 24 V54" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round"/>'),
    /* BATEAU EN PAPIER (Flaque) : plié dans une page de journal, vu de dessus */
    bateau: svg('<path d="M14 50 L30 30 H70 L86 50 L70 70 H30 Z" fill="#ece6d6" stroke="#b9b09a" stroke-width="1.5" stroke-linejoin="round"/>' +
      '<path d="M30 30 L50 50 L30 70 M70 30 L50 50 L70 70" stroke="#c9c0a8" stroke-width="1.5" fill="none"/>' +
      '<path d="M38 50 L50 22 L62 50 L50 78 Z" fill="#f7f3e8" stroke="#b9b09a" stroke-width="1.5" stroke-linejoin="round"/>' +
      '<path d="M50 22 V78" stroke="#c9c0a8" stroke-width="1.2"/>' +
      '<path d="M20 47 H34 M20 53 H32 M66 47 H80 M68 53 H80" stroke="#8a8270" stroke-width="1.4" opacity=".6"/>'),
    /* CAPSULE (Flaque) : capsule de bouteille rouge, bord cranté */
    capsule: svg((function () {
      var p = "";
      for (var i = 0; i < 42; i++) { var a = i / 42 * 6.283, r = i % 2 ? 40 : 44; p += (i ? "L" : "M") + (50 + r * Math.cos(a)).toFixed(1) + " " + (50 + r * Math.sin(a)).toFixed(1) + " "; }
      return '<path d="' + p + 'Z" fill="#b8231c"/><circle cx="50" cy="50" r="33" fill="#d9332a"/>' +
        '<circle cx="50" cy="50" r="24" fill="none" stroke="#f3e6c8" stroke-width="3"/>' +
        '<path d="M40 50 H60" stroke="#f3e6c8" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M28 34 A26 26 0 0 1 52 22" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round" fill="none"/>';
    })())
  };
  /* comportement de chaque objet : taille (part du plus petit côté de l'écran), coule ou flotte */
  var KIND = {
    galet: { size: 0.05, mode: "sink" },
    rocher: { size: 0.13, mode: "sink" },
    piece: { size: 0.045, mode: "coin" },
    coquillage: { size: 0.06, mode: "sink" },
    ballon: { size: 0.085, mode: "float" },
    bouee: { size: 0.1, mode: "float" },
    canard: { size: 0.075, mode: "float" },
    /* Flaque */
    bille: { size: 0.028, mode: "sink" },
    caillou: { size: 0.045, mode: "sink" },
    capsule: { size: 0.035, mode: "coin" },
    feuille: { size: 0.06, mode: "float" },
    bateau: { size: 0.09, mode: "float" },
    botte: { size: 0.13, mode: "stomp" },   /* on marche dans la flaque : la botte tape puis repart */
  };

  var root = null, items = [], simRef = null, envId = null, wnoise = null, tclock = 0, fsvg = null, fid = 0;
  /* petites bulles qui remontent quand un objet coule, et nuage de sable quand il touche le fond */
  function fx(cls, x, y, size, life) {
    var e = document.createElement("div");
    e.className = cls; e.style.left = (x - size / 2) + "px"; e.style.top = (y - size / 2) + "px";
    e.style.width = e.style.height = size + "px"; e.style.animationDuration = life + "s";
    root.appendChild(e);
    setTimeout(function () { e.remove(); }, life * 1000 + 50);
  }
  function bubbles(o, n) {
    for (var i = 0; i < n; i++) (function (k) {
      setTimeout(function () {
        if (!root) return;
        var an = Math.random() * 6.283, d = o.sz * (0.2 + Math.random() * 0.6);
        fx("bub", o.x + Math.cos(an) * d, o.y + Math.sin(an) * d, 3 + Math.random() * 6, 0.6 + Math.random() * 0.6);
      }, k * (80 + Math.random() * 160));
    })(i);
  }
  /* profondeur de l'eau à un endroit de la plage (0 au bord, 1 = trop profond pour voir le fond) */
  function beachDepth(sim, px, py) {
    var info = sim.w.beach && sim.w.beach();
    if (!info) return 1;
    var c = cellsOf(sim, px, py), xi = Math.max(0, Math.min(info.sh.length - 1, c[0] | 0)), d = info.sh[xi] - c[1];
    return Math.max(0, Math.min(1, d / 34));
  }

  function build(sim) {
    simRef = sim;
    root = document.createElement("div");
    root.id = "lancer";
    root.setAttribute("aria-hidden", "true");
    sim.cv.parentNode.appendChild(root);

    /* un clic près d'un objet qui flotte le repousse */
    sim.cv.addEventListener("pointerdown", function (e) { push(e.clientX, e.clientY, 0.8); });
  }
  function clearAll() { items.forEach(function (o) { o.el.remove(); }); items = []; }
  function kill(i) { items[i].el.remove(); items.splice(i, 1); }
  /* SOUS L'EAU : un calque de la couleur de l'eau, découpé exactement à la forme de l'objet, se pose dessus
     de plus en plus fort avec la profondeur (pas de filtre SVG animé : ils faisaient clignoter l'objet). */
  var WATER = { plage: "rgb(26,96,108)", piscine: "rgb(40,140,150)", flaque: "rgb(28,22,44)" };
  var NIGHT = "brightness(.62) saturate(.8)";   /* Flaque : il fait nuit, les objets sont moins éclairés */

  function cellsOf(sim, px, py) { var z = sim.w.size(); return [px * z.w / innerWidth, py * z.h / innerHeight]; }
  function onSand(sim, px, py) { if (!sim.w.onSand) return false; var c = cellsOf(sim, px, py); return sim.w.onSand(c[0], c[1]); }

  /* lance un objet : renvoie false si cet objet n'a pas de dessin (l'impact se fait alors tout de suite) */
  /* dessin d'un objet (sert aussi à l'objet qu'on a en main, voir hand.js) */
  function artOf(id) {
    var art = ART[id];
    if (typeof art === "function") art = art();               /* galet et coquillage : dessinés à chaque lancer, jamais deux pareils */
    else if (Array.isArray(art)) art = art[(Math.random() * art.length) | 0];
    return art || null;
  }
  /* pre : dessin déjà prêt (l'objet qu'on avait en main), pour lancer exactement celui-là */
  function throwObj(sim, px, py, id, impact, pre) {
    if (!root) build(sim);
    var K = KIND[id];
    if (!K || !ART[id]) return false;
    var el = document.createElement("div");
    el.className = "obj";
    var art = pre || artOf(id), tint = "";
    /* le dessin devient une image, une seule fois : ensuite on ne fait que la déplacer et l'agrandir
       (redessiner le dessin et ses effets à chaque image le faisait clignoter) */
    var url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(art);
    el.innerHTML = '<div class="osh"></div><img class="oart" alt="" draggable="false"><div class="otint"></div>';
    el.children[1].src = url;
    var tl = el.lastChild;
    tl.style.webkitMaskImage = tl.style.maskImage = 'url("' + url + '")';
    root.appendChild(el);
    var sz = Math.max(18, Math.min(innerWidth, innerHeight) * K.size) * (id === "coquillage" || id === "galet" || id === "caillou" ? 0.75 + Math.random() * 0.5 : id === "rocher" ? 0.85 + Math.random() * 0.5 : 1);
    var o = { id: id, K: K, el: el, art: el.children[1], tl: el.children[2], shd: el.firstChild, spins: [],
      tint: tint, sz0: 0,
      x: px, y: py, sz: sz, st: "fall", t: 0, vx: 0, vy: 0, a: Math.random() * 360, va: (Math.random() - 0.5) * 30, ph: Math.random() * 6, depth: 0, wake: 0, impact: impact };
    items.push(o);
    return true;
  }

  function push(px, py, f) {
    for (var i = 0; i < items.length; i++) {
      var o = items[i];
      if (o.st !== "float" && o.st !== "beached") continue;
      var dx = o.x - px, dy = o.y - py, d = Math.hypot(dx, dy) || 1, reach = o.sz * 2 + 70;
      if (d > reach) continue;
      var k = (1 - d / reach) * 170 * f;
      o.vx += dx / d * k; o.vy += dy / d * k; o.va += (Math.random() - 0.5) * 120 * (1 - d / reach);
      if (o.st === "beached" && !onSand(simRef, o.x, o.y)) o.st = "float";
    }
  }

  function limit(states, max) {
    var list = items.filter(function (o) { return states.indexOf(o.st) >= 0; });
    while (list.length > max) { var o = list.shift(); o.dead = true; }
  }

  function update(sim, dt) {
    if (!root) build(sim);
    if (envId !== sim.id) { clearAll(); envId = sim.id; }
    root.style.display = sim.run ? "" : "none";
    if (!sim.run) return;
    var pool = sim.id === "piscine", beach = sim.id === "plage", puddle = sim.id === "flaque", W = innerWidth, H = innerHeight;
    var z = sim.w.size(), cw = z.w / W;
    tclock += dt;

    limit(["rest", "sunk", "beached"], MAX_REST);
    limit(["float"], MAX_FLOAT);

    for (var i = items.length - 1; i >= 0; i--) {
      var o = items[i];
      o.t += dt; o.ph += dt;
      if (o.dead) { o.fade = (o.fade || 1) - dt * 2; if (o.fade <= 0) { kill(i); continue; } }
      var scale = 1, op = o.fade != null ? Math.max(0, o.fade) : 1, filt = "", shOff = 0.12, shOp = 0.35, shBlur = 0.12;

      if (o.st === "fall") {
        /* l'objet arrive d'en haut : il paraît plus gros, et son ombre le rejoint */
        var k = Math.min(1, o.t / FALL), e = k * k;
        scale = 2.1 - 1.1 * e; shOff = 0.9 * (1 - e) + 0.12; shOp = 0.1 + 0.25 * e; shBlur = 0.35 - 0.2 * e;
        op = Math.min(1, o.t / 0.08);
        if (k >= 1) {
          o.impact();                                          /* les ondes (ou le cratère dans le sable) */
          var sand = onSand(sim, o.x, o.y);
          if (o.K.mode === "stomp") { o.st = "stomp"; o.t = 0; if (!sand) fx("splash", o.x, o.y, o.sz * 1.8, 0.45); }
          else if (sand) { o.st = o.K.mode === "float" ? "beached" : "rest"; }
          else if (o.K.mode === "float") { o.st = "float"; o.vx = (Math.random() - 0.5) * 20; o.vy = (Math.random() - 0.5) * 20; }
          else if (o.skip) { o.st = "hop"; o.t = 0; o.vx = o.skip.vx; o.vy = o.skip.vy; o.hops = o.skip.n; o.hopDur = o.skip.d; o.va = 400; fx("splash", o.x, o.y, o.sz * 1.4, 0.35); }
          else { o.st = "sink"; o.t = 0; o.vx = 0; o.vy = 0; fx("splash", o.x, o.y, o.sz * 1.6, 0.4); }
        }
      }
      else if (o.st === "sink") {
        /* il passe sous la surface, puis descend lentement en tournoyant un peu ;
           à la plage, près du bord on voit encore le fond (l'objet y reste), plus loin il disparaît dans l'eau trouble */
        var coin = o.K.mode === "coin", dur = coin ? 2.4 : 1.8, s2 = Math.min(1, o.t / dur), ease = 1 - Math.pow(1 - s2, 2);
        if (o.t === dt || o.bub == null) { o.bub = 1; bubbles(o, coin ? 3 : 5 + (o.sz > 50 ? 3 : 0)); }
        if (o.dTarget == null) o.dTarget = pool ? 1 : puddle ? 0.32 : beachDepth(sim, o.x, o.y);   /* la flaque est peu profonde : on voit le fond */
        o.depth = 0.15 + (pool || o.dTarget < 0.85 ? o.dTarget * 0.85 : 1) * ease;
        o.x += o.vx * dt; o.y += o.vy * dt; o.vx *= Math.exp(-dt * 1.5); o.vy *= Math.exp(-dt * 1.5);
        if (coin) { o.x += Math.sin(o.t * 7) * 30 * dt * (1 - s2); o.a += 240 * dt * (1 - s2); }
        else { o.x += Math.sin(o.t * 2.2 + o.ph) * 8 * dt * (1 - s2); o.a += o.va * dt * (1 - s2); }
        if (s2 >= 1) {
          if (pool || puddle) o.st = "sunk";
          else if (o.dTarget < 0.85) { o.st = "sunk"; fx("puff", o.x, o.y, o.sz * 1.8, 1.4); }   /* il se pose sur le fond, un petit nuage de sable */
          else o.st = "gone";
        }
      }
      else if (o.st === "hop") {
        /* ricochet : le galet rebondit sur l'eau, chaque saut plus court que le précédent */
        var hk = Math.min(1, o.t / o.hopDur);
        o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
        o.height = Math.sin(Math.PI * hk) * Math.min(1, o.hopDur * 2.2);
        if (o.x < -50 || o.x > W + 50 || o.y < -50 || o.y > H + 50) { kill(i); continue; }
        if (hk >= 1) {
          o.height = 0; o.t = 0;
          if (onSand(sim, o.x, o.y)) { o.st = "rest"; o.impactAt(o.x, o.y, 0.6); }
          else {
            o.impactAt(o.x, o.y, 0.25 + 0.4 * Math.min(1, Math.hypot(o.vx, o.vy) / 900));
            fx("splash", o.x, o.y, o.sz * 1.4, 0.35);
            o.hops--; o.vx *= 0.74; o.vy *= 0.74; o.hopDur *= 0.8;
            if (o.hops <= 0 || Math.hypot(o.vx, o.vy) < 140) { o.st = "sink"; o.vx *= 0.5; o.vy *= 0.5; o.bub = null; }
          }
        }
      }
      else if (o.st === "stomp") {
        /* botte : elle reste un instant dans la flaque, puis se relève et s'en va */
        if (o.t > 0.45) { var up = Math.min(1, (o.t - 0.45) / 0.4); scale = 1 + 0.7 * up; op *= 1 - up; shOff = 0.12 + 0.5 * up; shOp = 0.35 * (1 - up); if (up >= 1) { kill(i); continue; } }
      }
      else if (o.st === "gone") { kill(i); continue; }   /* déjà invisible au fond : on l'enlève tout de suite (sinon il réapparaissait le temps de s'effacer) */
      else if (o.st === "float" || o.st === "beached") {
        if (o.st === "float") {
          /* dérive : léger courant ; à la plage, les vagues l'amènent vers le sable et le reprennent */
          var cur = pool ? 6 + 8 * sim.I : 4;
          o.vx += (Math.cos(o.ph * 0.13 + o.a * 0.01) * cur - o.vx) * 0.3 * dt;
          o.vy += (Math.sin(o.ph * 0.17 + 1) * cur * 0.7 - o.vy) * 0.3 * dt;
          if (beach) o.vy += (14 + 10 * sim.I) * dt * (0.6 + 0.8 * Math.sin(o.ph * 0.9));
          o.va += (Math.sin(o.ph * 0.2) * 10 - o.va) * 0.4 * dt;
          o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
          var m = o.sz * 0.6;
          if (o.x < m) { o.x = m; o.vx = Math.abs(o.vx) * 0.6; }
          if (o.x > W - m) { o.x = W - m; o.vx = -Math.abs(o.vx) * 0.6; }
          if (o.y < m) { o.y = m; o.vy = Math.abs(o.vy) * 0.6; }
          if (o.y > H - m) { o.y = H - m; o.vy = -Math.abs(o.vy) * 0.6; }
          if (beach && onSand(sim, o.x, o.y)) { o.st = "beached"; o.vx *= 0.3; o.vy *= 0.3; }
          if (puddle && onSand(sim, o.x, o.y)) {             /* flaque : le bord le renvoie vers l'eau */
            o.x -= o.vx * dt * 2; o.y -= o.vy * dt * 2; o.vx = -o.vx * 0.6; o.vy = -o.vy * 0.6;
          }
          /* petites ondes autour */
          o.wake -= dt;
          if (o.wake <= 0) {
            var sp = Math.hypot(o.vx, o.vy); o.wake = sp > 30 ? 0.1 : 0.5;
            var an = Math.random() * 6.283;
            sim.w.drop((o.x + Math.cos(an) * o.sz * 0.5) * cw, (o.y + Math.sin(an) * o.sz * 0.5) * cw, 1.5, 2.5 + Math.min(8, sp * 0.1), true);
          }
          scale = 1 + Math.sin(o.ph * 2.3) * 0.02;
        } else {
          /* échoué sur le sable : il roule un peu puis s'arrête ; si une vague le recouvre, il repart */
          o.vx *= Math.exp(-dt * 2); o.vy *= Math.exp(-dt * 2); o.va *= Math.exp(-dt * 2);
          o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
          if (beach && !onSand(sim, o.x, o.y)) { o.st = "float"; o.vy -= 25; }
        }
      }
      if (o.st === "sunk" && beach) {                                          /* le ressac découvre l'objet : il est maintenant sur le sable */
        if (onSand(sim, o.x, o.y)) { o.st = "rest"; o.under = 1; }
        else o.depth = 0.15 + 0.85 * beachDepth(sim, o.x, o.y) * 0.85;
      }
      if (o.st === "rest" && beach && !onSand(sim, o.x, o.y)) o.under = 1;      /* une vague passe sur le galet */
      else if (o.st === "rest") o.under = Math.max(0, (o.under || 0) - dt * 0.5);

      /* sous l'eau : l'objet ondule, se teinte de la couleur de l'eau, s'assombrit et rapetisse avec la profondeur */
      var d = (o.st === "sunk" || o.st === "sink") ? o.depth : 0, tint = 0, wob = "";
      if (d > 0) {
        var vis = beach ? 1 - d : 1 - 0.3 * d;                       /* la mer est plus trouble que la piscine */
        scale *= 1 - 0.18 * d; op *= Math.max(0, vis); shOp *= Math.max(0, 1 - 1.4 * d);
        tint = Math.min(0.85, d * (pool ? 0.5 : puddle ? 0.55 : 0.9));
        filt = "blur(" + (0.7 * d).toFixed(2) + "px) brightness(" + (1 - 0.25 * d).toFixed(2) + ")";
        if (pool && o.st === "sunk") op *= 0.85 + 0.15 * Math.sin(o.ph * 1.7);   /* il miroite au fond */
      } else if (o.under > 0) { tint = 0.35; filt = "brightness(.9)"; shOp *= 0.4; }
      if (tint > 0) {                                                 /* l'objet ondule, comme vu à travers l'eau */
        wob = " skewX(" + (Math.sin(o.ph * 3.1) * 2.5).toFixed(2) + "deg) scaleY(" + (1 + Math.sin(o.ph * 2.3) * 0.03).toFixed(3) + ")";
      }
      if (o.st === "hop") { scale *= 1 + 0.35 * (o.height || 0); shOff = 0.12 + 0.6 * (o.height || 0); shBlur = 0.12 + 0.15 * (o.height || 0); }
      if (o.tint) filt = (filt ? filt + " " : "") + o.tint;
      if (puddle) { filt = (filt ? filt + " " : "") + NIGHT; shOp *= 0.6; }
      var s = o.sz;
      o.el.style.width = o.el.style.height = s + "px";
      o.el.style.opacity = op.toFixed(3);
      o.el.style.transform = "translate(" + (o.x - s / 2).toFixed(1) + "px," + (o.y - s / 2).toFixed(1) + "px)";
      var tf = "scale(" + scale.toFixed(3) + ")" + wob + (o.spins.length ? "" : " rotate(" + o.a.toFixed(1) + "deg)");
      o.art.style.transform = tf; o.tl.style.transform = tf;
      o.tl.style.background = WATER[sim.id] || WATER.plage;
      o.tl.style.opacity = tint.toFixed(3);
      for (var q = 0; q < o.spins.length; q++) o.spins[q].setAttribute("transform", "rotate(" + o.a.toFixed(1) + " 50 50)");
      o.art.style.filter = filt;
      o.shd.style.transform = "translate(" + (s * shOff).toFixed(1) + "px," + (s * shOff * 1.1).toFixed(1) + "px) scale(" + (0.9 + 0.3 * (scale - 1)).toFixed(3) + ")";
      o.shd.style.opacity = shOp.toFixed(3);
      o.shd.style.filter = "blur(" + (s * shBlur).toFixed(1) + "px)";
    }
  }

  /* ricochet : on glisse vite avec le galet ; il part dans la direction du geste.
     Plus le geste est rapide, plus il fait de rebonds. impactAt(x, y, force) fait les ondes et le son de chaque rebond. */
  function skip(sim, px, py, vx, vy, impact, impactAt, pre) {
    if (!throwObj(sim, px, py, "galet", impact, pre)) return false;
    var o = items[items.length - 1], sp = Math.hypot(vx, vy);
    o.skip = { vx: vx, vy: vy, n: Math.max(2, Math.min(7, Math.round(sp / 170))), d: Math.min(0.3, 0.12 + sp / 9000) };
    o.impactAt = impactAt;
    return true;
  }

  return { throw: throwObj, update: update, push: push, skip: skip, art: artOf };
})();
