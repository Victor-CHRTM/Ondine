/* OBJET EN MAIN : à la souris, le curseur devient l'objet choisi dans le menu (goutte, galet, bouée…).
   Au clic, on le lâche (petite animation) et un nouveau revient en main.
   Le galet et le coquillage sont différents à chaque fois : celui qu'on voit en main est exactement celui qui est lancé.
   main.js appelle Hand.attach(canvas, …), Hand.set(id) quand on choisit un objet, et Hand.take() au lancer.
   Sur écran tactile, rien ne change (pas de curseur). */
var Hand = (function () {
  var NS = "http://www.w3.org/2000/svg";

  /* TAILLE de l'objet en main, en pixels (DEFAUT pour ceux qui ne sont pas dans la liste) */
  var DEFAUT = 40;
  var TAILLE = { goutte: 30, bille: 24, piece: 30, capsule: 26, feuille: 38, caillou: 34, galet: 34, coquillage: 36, rocher: 56, bouee: 52, ballon: 46, canard: 44, bateau: 46, botte: 44, plongeon: 48, bombe: 44 };

  function svg(inner) { return '<svg viewBox="0 0 100 100" width="100" height="100" xmlns="' + NS + '">' + inner + "</svg>"; }

  /* Dessins des objets qu'on ne voit qu'en main (les autres viennent de throw.js) */
  var ICONES = {
    /* GOUTTE : translucide, couleur Aqua Splash, avec un reflet ; sa pointe arrondie du bas marque l'endroit où elle tombe */
    goutte: svg(
      '<defs><radialGradient id="hg" cx=".38" cy=".62" r=".7"><stop offset="0" stop-color="#e6fbfb" stop-opacity=".95"/>' +
      '<stop offset=".55" stop-color="#85d0d1" stop-opacity=".85"/><stop offset="1" stop-color="#3f9497" stop-opacity=".9"/></radialGradient></defs>' +
      '<path d="M50 5 C50 5 21 45 21 65 A29 29 0 0 0 79 65 C79 45 50 5 50 5 Z" fill="url(#hg)" stroke="#f2fdfd" stroke-opacity=".85" stroke-width="2.5"/>' +
      '<path d="M37 56 Q36 70 45 80" stroke="#fff" stroke-opacity=".85" stroke-width="5" stroke-linecap="round" fill="none"/>' +
      '<circle cx="63" cy="74" r="3.5" fill="#fff" opacity=".6"/>'),
    /* PLONGEON : un nageur vu de dessus, les bras tendus devant lui */
    plongeon: svg(
      '<path d="M44 6 L50 30 L56 6" stroke="#e9b48f" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
      '<circle cx="50" cy="34" r="9" fill="#3d2a1e"/>' +
      '<ellipse cx="50" cy="58" rx="12" ry="17" fill="#e9b48f"/>' +
      '<path d="M38 60 H62 L60 72 H40 Z" fill="#e23a33"/>' +
      '<path d="M45 72 L41 96 M55 72 L59 96" stroke="#e9b48f" stroke-width="8" stroke-linecap="round"/>'),
    /* BOMBE : la « bombe » qu'on fait en sautant dans la piscine */
    bombe: svg(
      '<defs><radialGradient id="hm" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#6b7480"/><stop offset=".5" stop-color="#262b31"/><stop offset="1" stop-color="#0c0e11"/></radialGradient></defs>' +
      '<circle cx="46" cy="56" r="36" fill="url(#hm)"/>' +
      '<rect x="56" y="16" width="16" height="12" rx="3" fill="#3a3f46" transform="rotate(40 64 22)"/>' +
      '<path d="M70 18 Q78 8 88 12" stroke="#c9a46a" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<circle cx="89" cy="11" r="6" fill="#ffd54a"/><circle cx="89" cy="11" r="3" fill="#fff6c8"/>' +
      '<ellipse cx="32" cy="40" rx="9" ry="5" fill="#fff" opacity=".35" transform="rotate(-35 32 40)"/>'),
  };

  var el = null, img = null, id = "goutte", art = null, shown = false, x = -999, y = -999;

  function build() {
    el = document.createElement("div");
    el.id = "hand";
    el.setAttribute("aria-hidden", "true");
    img = document.createElement("img");
    img.alt = "";
    img.draggable = false;
    el.appendChild(img);
    document.body.appendChild(el);
  }
  function make(k) {
    var a = null;
    if (k === "caillou" && window.Lancer && Lancer.art) a = Lancer.art("rocher");   /* un petit caillou = un rocher en miniature */
    else if (window.Lancer && Lancer.art) a = Lancer.art(k);
    return a || ICONES[k] || ICONES.goutte;
  }
  function show(a) {
    art = a;
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(a);
    var s = TAILLE[id] || DEFAUT;
    el.style.width = el.style.height = s + "px";
    el.style.marginLeft = -s / 2 + "px";
    el.style.marginTop = id === "goutte" ? -s + "px" : -s / 2 + "px";   /* goutte : le bas de la goutte est sur le point du clic */
  }
  function place() { el.style.transform = "translate(" + x + "px," + y + "px)"; }

  /* choisit l'objet en main */
  function set(k) {
    if (!el) build();
    if (k === id && art) return;
    id = k;
    show(make(k));
  }
  /* on lâche l'objet : renvoie son dessin (pour lancer exactement celui-là) et en reprend un nouveau */
  function take() {
    if (!el) return null;
    var a = art;
    el.classList.add("toss");
    setTimeout(function () { show(make(id)); el.classList.remove("toss"); }, 220);
    return a;
  }
  /* idOf : fonction qui dit quel objet on a en main sur ce canvas */
  function attach(cv, idOf) {
    if (!el) build();
    function mouse(e) { return e.pointerType === "mouse"; }
    cv.classList.add("handcur");
    cv.addEventListener("pointermove", function (e) {
      if (!mouse(e)) return;
      var k = idOf();
      if (k !== id || !art) set(k);
      x = e.clientX; y = e.clientY; place();
      if (!shown) { shown = true; el.classList.add("on"); }
    });
    cv.addEventListener("pointerleave", function () { shown = false; el.classList.remove("on"); });
  }

  return { attach: attach, set: set, take: take };
})();
