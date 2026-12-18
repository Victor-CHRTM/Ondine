/* OBJETS : ce que le visiteur peut jeter dans l'eau. Chaque lieu a sa propre liste (voir byEnv en bas).
   Visuel : r = rayon de l'impact, amp = force, reb = oscillations qui suivent l'impact (0 à 1),
            splash = éclaboussures autour, bounces = rebonds
   Son (snd) : m = masse (0 à 1), hard = dureté (brillance du choc), crash = bruit d'éclaboussure (0 à 1),
               nb = bulles, nd = gouttelettes qui retombent, surge = remous d'eau déplacée, ring = tintement métallique (Hz) */
var Objects=(function(){
  var all={
    goutte:  {id:'goutte',label:'Goutte'},
    bille:   {id:'bille',label:'Bille',r:2,amp:20,reb:.25,splash:0,snd:{m:.1,hard:1,crash:.15,nb:2,nd:2,surge:0,ring:5200}},
    caillou: {id:'caillou',label:'Caillou',r:3.5,amp:55,reb:.4,splash:5,snd:{m:.35,hard:.8,crash:.4,nb:6,nd:6,surge:.25}},
    feuille: {id:'feuille',label:'Feuille',r:3,amp:7,reb:0,splash:0,snd:{m:.04,hard:.05,crash:0,nb:0,nd:0,surge:0}},
    botte:   {id:'botte',label:'Botte',r:4,amp:55,reb:.5,splash:12,snd:{m:.5,hard:.5,crash:.9,nb:4,nd:12,surge:.6}},
    galet:   {id:'galet',label:'Galet',r:3,amp:45,reb:.3,splash:3,snd:{m:.3,hard:.7,crash:.35,nb:5,nd:5,surge:.15}},
    bouee:   {id:'bouee',label:'Bouée',r:8,amp:40,reb:.5,splash:0,bounces:1,snd:{m:.5,hard:.25,crash:.55,nb:3,nd:5,surge:.5}},
    rocher:  {id:'rocher',label:'Rocher',r:12,amp:230,reb:.6,splash:16,snd:{m:.9,hard:.6,crash:.95,nb:12,nd:16,surge:.8}},
    piece:   {id:'piece',label:'Pièce',r:2,amp:15,reb:.2,splash:0,snd:{m:.1,hard:1,crash:.1,nb:2,nd:1,surge:0,ring:3800}},
    ballon:  {id:'ballon',label:'Ballon',r:8,amp:36,reb:.6,splash:0,bounces:2,snd:{m:.5,hard:.3,crash:.6,nb:3,nd:4,surge:.4}},
    plongeon:{id:'plongeon',label:'Plongeon',r:11,amp:120,reb:.9,splash:10,snd:{m:.75,hard:.15,crash:.45,nb:18,nd:12,surge:.9}},
    canard:  {id:'canard',label:'Canard',r:6,amp:26,reb:.5,splash:0,bounces:1,snd:{m:.35,hard:.2,crash:.45,nb:3,nd:3,surge:.3}},
    coquillage:{id:'coquillage',label:'Coquillage',r:3,amp:22,reb:.3,splash:0,snd:{m:.15,hard:.8,crash:.2,nb:2,nd:2,surge:0}},
    bateau:  {id:'bateau',label:'Bateau en papier',r:5,amp:14,reb:.3,splash:0,bounces:0,snd:{m:.06,hard:.05,crash:.1,nb:1,nd:1,surge:.1}},
    capsule: {id:'capsule',label:'Capsule',r:2,amp:16,reb:.2,splash:0,snd:{m:.1,hard:1,crash:.1,nb:2,nd:1,surge:0,ring:2900}},
    bombe:   {id:'bombe',label:'Bombe',r:22,amp:380,reb:.7,splash:34,snd:{m:1,hard:.1,crash:1,nb:16,nd:24,surge:1}}
  };
  var byEnv={
    home:   ['goutte'],
    plage:  ['goutte','galet','coquillage','ballon','bouee','rocher'],
    piscine:['goutte','piece','galet','ballon','canard','plongeon','bombe'],
    flaque: ['goutte','bille','capsule','caillou','feuille','bateau','botte']
  };
  function forEnv(id){return (byEnv[id]||byEnv.home).map(function(k){return all[k];});}
  function get(id){return all[id]||all.goutte;}

  function impact(s,x,y,id){
    var o=get(id),sc=s.env.objScale||1,z=s.w.size(),r=o.r*sc,amp=o.amp*sc,m=o.snd?o.snd.m:0;
    s.w.drop(x,y,r,amp);                                                        /* le creux de l'impact */
    /* puis l'eau oscille : jaillissement, retombée, jaillissement… (des vagues qui partent en anneaux) */
    [[110,-.7],[240,.45],[390,-.3],[560,.2]].forEach(function(p,i){
      setTimeout(function(){s.w.drop(x,y,r*(.55+.1*i),amp*o.reb*p[1]);},p[0]);
    });
    if(m>=.7)for(var c=0;c<12;c++)(function(an){                                /* couronne d'eau autour des gros impacts */
      setTimeout(function(){s.w.drop(x+Math.cos(an)*r*1.1,y+Math.sin(an)*r*1.1,r*.35,-amp*.25);},70);
    })(c/12*6.283);
    for(var b=1;b<=(o.bounces||0);b++)(function(k){
      setTimeout(function(){s.w.drop(x,y,r*.9,amp*Math.pow(.5,k));AversAudio.impact(o.snd,x/z.w,y/z.h,Math.pow(.5,k));},k*520);
    })(b);
    for(var i=0;i<o.splash;i++)setTimeout(function(){                           /* remous : ça continue à bouger */
      var an=Math.random()*6.283,d=r*(1.2+Math.random()*2.5);
      s.w.drop(x+Math.cos(an)*d,y+Math.sin(an)*d,1.5+Math.random()*2,(6+Math.random()*12)*sc);
    },150+Math.random()*(550+m*1100));
    AversAudio.impact(o.snd,x/z.w,y/z.h,1);
    if(window.Lancer)Lancer.push(x/z.w*innerWidth,y/z.h*innerHeight,.6+m);          /* il repousse aussi ce qui flotte */
    if(window.Decor)Decor.push(x/z.w*innerWidth,y/z.h*innerHeight,1+m);           /* l'impact repousse la bouée */
  }
  return {forEnv:forEnv,get:get,impact:impact};
})();
