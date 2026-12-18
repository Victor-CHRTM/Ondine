/* LIEUX : chaque lieu a sa physique et son ambiance. Tous les réglages sont ici.
   cell    : taille d'une cellule de simulation en pixels (petit = ondes fines, plus de calcul)
   damp    : durée de vie des ondes (0.97 = s'éteignent vite, 0.995 = persistent et rebondent)
   ref     : force de la réfraction du fond
   shade   : force des reflets
   steps   : vitesse des ondes (1 = lent, 2 = plus vif)
   rain    : gouttes par seconde (base) + ajout à pleine intensité (max)
   drop    : taille (rMin, rMax) et force (ampMin, ampMax) des gouttes de pluie
   click   : grosse goutte au clic ; wake : sillage quand on glisse
   objScale: taille des vagues faites par les objets (1 = normal)
   ocean   : houle de la mer, une ligne par train de vagues : [longueur d'onde, direction en degrés, pente] */
var ENVS = {
  home: {
    label: "Accueil",
    cell: 2,
    damp: 0.988,
    ref: 0.5,
    shade: 3.5,
    steps: 1,
    rain: { base: 3, max: 500 },
    drop: { rMin: 1.8, rMax: 4, ampMin: 4, ampMax: 14 },
    click: { r: 2, amp: 25 },
    wake: { r: 1, amp: 2.5 },
    objScale: 1,
    bg: Background.home,
  },
  /* PLAGE (vue du ciel) : la mer en haut, le sable en bas, des vagues qui montent sur le sable et redescendent.
     beach.shore   : hauteur du bord de l'eau à marée basse (0 = haut de l'écran, 1 = bas)
     beach.run     : jusqu'où les vagues montent sur le sable (part de la hauteur de l'écran)
     beach.period  : durée d'un va-et-vient en secondes (plus court quand la météo se dégrade,
                     et beaucoup plus court au paroxysme de l'averse : la mer devient vraiment agitée)
     beach.sets    : nombre de vagues visibles en même temps qui arrivent l'une après l'autre
     beach.spacing : écart entre deux vagues (part de la hauteur de l'écran)
     beach.surge   : va-et-vient des vagues au large (0 = elles avancent sans reculer)
     beach.shallow / deep : couleur de l'eau peu profonde / profonde ; depth : vitesse du passage de l'une à l'autre
     beach.foam    : quantité d'écume
     beach.foamReach : jusqu'où l'écume flotte vers le large (1 = jusqu'en haut de l'écran)
     beach.splash  : petites gerbes blanches à l'impact des gouttes sur l'eau
     beach.mist    : voile de pluie sur la mer quand l'averse est forte
     beach.dry / dryRain : vitesse de séchage du sable après une vague / après une goutte (proche de 1 = sèche lentement) */
  plage: {
    label: "Plage",
    cell: 2,
    damp: 0.98,      /* sur la mer, les petits anneaux de pluie s'effacent vite */
    ref: 0.9,
    shade: 4,
    steps: 2,
    rain: { base: 3, max: 380 },
    /* pluie fine sur la mer : beaucoup de petits impacts plutôt que de grands anneaux.
       storm = à quel point les gouttes grossissent en tempête (0 = pas du tout, 1 = comme les autres lieux) */
    drop: { rMin: 1.2, rMax: 2.7, ampMin: 4.5, ampMax: 11, storm: 0.15 },
    click: { r: 3, amp: 30 },
    wake: { r: 1.5, amp: 3 },
    objScale: 1,
    beach: {
      shore: 0.46,
      run: 0.17,
      period: 7,
      sets: 8,
      surge: 0.24,
      spacing: 0.085,
      foamReach: 1,
      shallow: [70, 182, 184],
      deep: [12, 74, 108],
      depth: 34,
      foam: 1.15,
      splash: 1,
      mist: 0.18,
      dry: 0.9993,
      dryRain: 0.9995,
    },
    /* houle qui arrive vers la plage (direction 90° = vers le bas de l'écran) */
    ocean: {
      light: 1.4,
      oref: 1,
      time: 1,
      waves: [
        [120, 92, 0.1, 0],
        [76, 80, 0.09, 0],
        [48, 104, 0.08, 0.2],
        [28, 86, 0.06, 0.7],
        [16, 112, 0.05, 1],
      ],
    },
    bg: Background.sand,
  },

  piscine: {
    label: "Piscine",
    cell: 2,
    damp: 0.992,
    ref: 1.2,
    shade: 3,
    steps: 1,
    rain: { base: 1, max: 170 },
    drop: { rMin: 2, rMax: 4.5, ampMin: 5, ampMax: 14 },
    click: { r: 3, amp: 30 },
    wake: { r: 2, amp: 3 },
    objScale: 1,
    /* image HD par la carte graphique, avec des reflets de lumière vivants au fond
       pool.caustics : force des reflets de lumière ; pool.warp : à quel point le carrelage ondule */
    poolGL: true,
    pool: { caustics: 0.65, warp: 1.4 },
    /* houle douce qui fait onduler les reflets du fond (oref = force de l'ondulation, time = vitesse) */
    ocean: {
      oref: 9,
      light: 0,
      time: 0.5,
      waves: [
        [130, 12, 0.07, 0],
        [84, -18, 0.06, 0],
        [52, 32, 0.05, 0],
        [34, -46, 0.04, 0],
      ],
    },
    bg: Background.pool,
  },
  flaque: {
    label: "Flaque d’eau",
    cell: 2,
    damp: 0.988,      /* les ronds de pluie s'étalent longtemps, comme sur la photo */
    ref: 1.1,
    shade: 6,
    steps: 2,
    rain: { base: 3, max: 240 },
    drop: { rMin: 0.9, rMax: 1.8, ampMin: 7, ampMax: 16 },
    click: { r: 2, amp: 20 },
    wake: { r: 1, amp: 2 },
    objScale: 0.55,
    /* la nuit, une longue flaque au pied d'un trottoir : reflets des enseignes au néon
       (dessinée en HD par la carte graphique, voir water.js) */
    puddle: true,
    bg: Background.puddle,
  },
};
var PLACES = ["plage", "piscine", "flaque"];
