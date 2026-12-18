/* ONDES : simulation physique de la surface (équation d'onde) + rendu avec réfraction et reflets.
   Water.create(canvas) fabrique une surface d'eau indépendante.
   Option "ocean" (plage, piscine) : une houle faite de plusieurs trains de vagues croisés qui s'ajoute aux ondes des gouttes.
   Elle réagit à la météo (calme → agitée) : voir render(t, str, wea). */
var Water = (function () {
  function create(cv) {
    var ctx = cv.getContext("2d"),
      W = 1, H = 1, a, b, img, bg, cfg = null;
    var ow = null, rc = null, rs = null, wm = null;
    var bc = null;   /* PLAGE : état du sable et du rivage (voir setupBeach) */
    var pg = null;   /* PISCINE en HD par la carte graphique (voir setupPool) */
    var pd = null;   /* FLAQUE : flaque au milieu d'un passage piéton, la nuit (voir setupPuddle) */

    function setupOcean() {
      ow = null;
      if (!cfg.ocean) return;
      var oc = cfg.ocean, L = oc.waves, n = L.length;
      ow = {
        n: n,
        sx: new Float32Array(n * W), cx: new Float32Array(n * W),
        kx: new Float32Array(n), ky: new Float32Array(n), om: new Float32Array(n), ph: new Float32Array(n),
        dx: new Float32Array(n), dy: new Float32Array(n), A: new Float32Array(n), wt: new Float32Array(n),
        gl: new Float32Array(n),   /* poids de chaque vague dans la hauteur de la houle (houle longue seulement) */
        oref: oc.oref != null ? oc.oref : cfg.ref,   /* force de la réfraction due à la houle */
        light: oc.light != null ? oc.light : 1         /* la houle éclaire-t-elle l'eau ? (0 pour la piscine) */
      };
      var totL = 0;
      for (var j = 0; j < n; j++) {
        var lam = L[j][0], ang = (L[j][1] * Math.PI) / 180, s = L[j][2], k = (2 * Math.PI) / lam, kx = k * Math.cos(ang);
        ow.ky[j] = k * Math.sin(ang); ow.kx[j] = kx;
        ow.om[j] = 1.4 * Math.sqrt(lam) * k;
        ow.ph[j] = Math.random() * 6.28;
        ow.dx[j] = 2 * s * Math.cos(ang);
        ow.dy[j] = 2 * s * Math.sin(ang);
        ow.A[j] = s / k;
        ow.wt[j] = L[j][3] || 0;     /* 0 = vague de fond toujours là, 1 = vague de « clapot » qui n'apparaît que par mauvais temps */
        if (ow.wt[j] < 0.5) totL += s / k;
        for (var x = 0; x < W; x++) {
          ow.sx[j * W + x] = Math.sin(kx * x);
          ow.cx[j * W + x] = Math.cos(kx * x);
        }
      }
      for (var j3 = 0; j3 < n; j3++) {
        ow.gl[j3] = ow.wt[j3] >= 0.5 ? 0 : 1 / (totL || 1);
      }
      rc = new Float32Array(n); rs = new Float32Array(n); wm = new Float32Array(n);
    }
    /* ---------- PLAGE ----------
       La mer est en haut, le sable en bas. Le bord de l'eau monte sur le sable puis redescend (va-et-vient).
       sh[x]  : position du bord de l'eau dans chaque colonne (en cellules)
       wet    : sable mouillé (1 = l'eau vient de passer, sèche lentement)
       hg     : relief du sable (petits cratères laissés par les gouttes, effacés par les vagues)
       dk     : taches de sable mouillé laissées par la pluie (sèchent lentement) */
    /* bruit doux pour l'écume de la plage (sans grain pixel par pixel, pour des bords d'écume nets mais pas pixellisés) */
    function smoothNoise(g, NW, NH, tileY) {
      var W = NW, H = NH;
      var gh0 = Math.max(1, Math.round(H / g)), gy = tileY ? H / gh0 : g;   /* tileY : se raccorde parfaitement de haut en bas */
      var gw = Math.ceil(W / g) + 2, gh = tileY ? gh0 : Math.ceil(H / g) + 2, c = new Float32Array(gw * gh), o = new Float32Array(W * H);
      for (var i = 0; i < c.length; i++) c[i] = Math.random();
      for (var y = 0; y < H; y++) {
        var fy = y / gy, jj = fy | 0, ty = fy - jj; ty = ty * ty * (3 - 2 * ty);
        var j0 = tileY ? jj % gh : jj, j1 = tileY ? (jj + 1) % gh : jj + 1;
        for (var x = 0; x < W; x++) {
          var fx = x / g, ii = fx | 0, tx = fx - ii; tx = tx * tx * (3 - 2 * tx);
          var v00 = c[j0 * gw + ii], v10 = c[j0 * gw + ii + 1], v01 = c[j1 * gw + ii], v11 = c[j1 * gw + ii + 1];
          o[y * W + x] = v00 + (v10 - v00) * tx + (v01 - v00) * ty + (v00 - v10 - v01 + v11) * tx * ty;
        }
      }
      return o;
    }
    /* ---------- Rendu HD par la carte graphique ----------
       Le processeur ne fait plus que la simulation des ondes de pluie et l'état du sable.
       La houle, les vagues qui arrivent, l'écume et toute l'image sont calculées pixel par pixel par la carte graphique. */
    var GLV = "#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
    var GLF = "#version 300 es\nprecision highp float;\n" +
      "uniform sampler2D tH,tB,tBg,tN,tCol,tCr;uniform vec2 cells,res;\n" +
      "uniform float R,dep,foamK,splK,mist,foR,t,rf,oref,shd,olt,wea,st,Dsp,Hfo;uniform int nw,nc;\n" +
      "uniform vec4 wv[8],wd[8];uniform vec3 shal,deep;out vec4 o;\n" +
      "void main(){\n" +
      " float X=gl_FragCoord.x, Yt=res.y-gl_FragCoord.y;\n" +
      " float fx=clamp(X/R-.5,0.,cells.x-1.001), fy=Yt/R-.5;\n" +
      " int x0=int(fx); float tx=fx-float(x0);\n" +
      " vec4 col=mix(texelFetch(tCol,ivec2(x0,0),0),texelFetch(tCol,ivec2(x0+1,0),0),tx);\n" +
      " float d=col.x-fy, aw=clamp(d*R+.5,0.,1.);\n" +
      " vec2 uv=vec2((fx+.5)/cells.x,(clamp(fy,0.,cells.y-1.)+.5)/cells.y);\n" +
      " vec4 Bv=texture(tB,uv);\n" +
      " vec3 sand=texture(tBg,vec2(X,Yt)/res).rgb*255.;\n" +
      " float wv0=Bv.x, dk=Bv.y, mw=.34*wv0+.55*dk*(1.-.5*wv0), sl=1.+(Bv.z-.5)*160./140., gl=wv0>.86?(wv0-.86)*7.:0.;\n" +
      " vec3 cs=sand*vec3(1.-mw*.85,1.-mw*.97,1.-mw*1.15)*sl+vec3(16.,22.,28.)*gl;\n" +
      " vec3 cw=cs;\n" +
      " if(aw>0.){\n" +
      "  float dd=max(d,.01), sw=min(dd/6.,1.);\n" +
      "  float F=0., rid=0., push=0., dhy=0., face=0., lip=0.;\n" +
      "  for(int m=0;m<12;m++){ if(m>=nc) break;\n" +
      "   vec3 cr=mix(texelFetch(tCr,ivec2(x0,m),0).xyz,texelFetch(tCr,ivec2(x0+1,m),0).xyz,tx);\n" +
      "   float g2=cr.y; if(g2<=0.) continue; float cwd=2.5+5.*g2, e=(fy-cr.x)/cwd; if(e<-12.||e>3.5) continue;\n" +
      "   float am=cr.z*g2, ex=exp(-e*e);\n" +
      "   rid+=ex*am-exp(-(e+2.2)*(e+2.2)/2.)*am*.45;\n" +
      // la vague soulève et pousse l'eau : la surface, le fond et les ondes de pluie bougent avec elle
      "   push+=ex*am; dhy+=-2.*e*ex*am/cwd;\n" +
      // rouleau : la vague se creuse (face sombre et transparente devant la crête, liseré clair en haut), puis s'écrase
      "   float form=smoothstep(.5,.8,g2), crash=smoothstep(.8,.97,g2);\n" +
      "   face+=exp(-(e-1.)*(e-1.)/.45)*cr.z*form*(1.-.8*crash);\n" +
      "   lip+=exp(-e*e/.1)*cr.z*form*(1.-crash);\n" +
      "   F+=crash*cr.z*1.4*exp(-(e-1.1)*(e-1.1)/1.4);\n" +
      "   F+=(e>0.?exp(-e*e*1.5):exp(e/(.9+1.4*g2)))*(.22+.78*g2*g2+.2*st)*cr.z*1.2*(1.-.5*form*(1.-crash)); }\n" +
      "  vec2 uvp=uv-vec2(0.,push*2.4/cells.y);\n" +
      "  vec2 e1=vec2(1./cells.x,0.), e2=vec2(0.,1./cells.y);\n" +
      "  float hx=texture(tH,uvp+e1).r-texture(tH,uvp-e1).r, hy=texture(tH,uvp+e2).r-texture(tH,uvp-e2).r;\n" +
      "  float gx=0., gy=0.;\n" +
      "  for(int k=0;k<8;k++){ if(k>=nw) break; float sn=sin(wv[k].x*fx+wv[k].y*(fy-push*2.4)-wv[k].z*t+wv[k].w)*wd[k].z*sw; gx-=wd[k].x*sn; gy-=wd[k].y*sn; }\n" +
      "  gy+=dhy*3.;\n" +
      "  vec2 off=vec2(hx*rf+gx*oref, hy*rf+gy*oref-push*2.4);\n" +
      "  float l=(-(hx+hy)*shd-(gx+gy)*shd*olt)*(.4+.6*sw); l=l/(1.+abs(l)/34.);\n" +
      "  F+=lip*.9;\n" +
      "  float we=3.+6.*col.y; F+=exp(-dd/we)*(.62+.45*col.y)*col.z;\n" +
      "  F+=(.2+.25*exp(-dd/(Dsp*.8)))*(.6+.4*wea)*(1.+.45*st)*(dd<Hfo?1.:max(0.,1.-(dd-Hfo)/Dsp));\n" +
      "  float L=l+rid*20.;\n" +
      "  vec3 bgw=texture(tBg,(vec2(X,Yt)+off*R)/res).rgb*255.;\n" +
      "  float dw=max(d,0.), tw=1.-exp(-dw/dep), al=.22+.74*tw; if(dw<1.5) al*=dw/1.5;\n" +
      "  cw=bgw*.74*(1.-al)+mix(shal,deep,tw)*al;\n" +
      "  float sp=L>9.?(L-9.)*1.6:0.; cw+=vec3(L*.7+sp,L*.9+sp,L*1.1+sp*1.1);\n" +
      "  float fc=min(face,1.); cw=mix(cw,cw*vec3(.55,.78,.76)+vec3(8.,46.,44.),fc*.6);\n" +
      "  if(F>.75) F=.75+(F-.75)*.2;\n" +
      "  if(F>.02){ float nz=texture(tN,vec2(X,Yt-foR-push*2.4*R)/res).r; float f=clamp((F*1.2-(1.-nz)*1.15)/.38,0.,1.);\n" +
      "   f=min(f*f*(3.-2.*f)*(.74+.26*nz)*foamK*min(dw/2.,1.),1.); cw=mix(cw,vec3(238.,243.,245.),f);}\n" +
      "  cw=mix(cw,vec3(230.,238.,242.),min(Bv.w,1.)*splK);\n" +
      "  cw=mix(cw,vec3(150.,172.,184.),mist);\n" +
      " }\n" +
      " o=vec4(clamp(mix(cs,cw,aw)/255.,0.,1.),1.);\n" +
      "}";
    function setupGL(R, NC) {
      try {
        var WR = W * R, HR = H * R, gc = document.createElement("canvas");
        gc.width = WR; gc.height = HR;
        gc.style.pointerEvents = "none";                      /* affiché directement par-dessus le canvas de la scène */
        var gl = gc.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: false });
        if (!gl) return null;
        function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s); return s; }
        var pr = gl.createProgram();
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, GLV)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, GLF)); gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw gl.getProgramInfoLog(pr);
        gl.useProgram(pr);
        var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        var lp = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        function tex(unit, name, filt, ifmt, w, h, fmt, type, data, wrap) {
          var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE);
          gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
          gl.uniform1i(gl.getUniformLocation(pr, name), unit); return t;
        }
        tex(0, "tH", gl.LINEAR, gl.R16F, W, H, gl.RED, gl.FLOAT, null);                     /* ondes de pluie */
        tex(1, "tB", gl.LINEAR, gl.RGBA8, W, H, gl.RGBA, gl.UNSIGNED_BYTE, null);           /* état du sable + gerbes */
        tex(2, "tBg", gl.LINEAR, gl.RGBA8, WR, HR, gl.RGBA, gl.UNSIGNED_BYTE, Background.sand(WR, HR, R));   /* sable HD (fixe) */
        var n1 = smoothNoise(10 * R, WR, HR, true), n2 = smoothNoise(2.2 * R, WR, HR, true), n3 = smoothNoise(0.9 * R, WR, HR, true), nz = new Uint8Array(WR * HR);   /* sans couture quand elle défile */
        for (var q = 0; q < WR * HR; q++) nz[q] = (n1[q] * 0.55 + n2[q] * 0.3 + n3[q] * 0.15) * 255;
        tex(3, "tN", gl.LINEAR, gl.R8, WR, HR, gl.RED, gl.UNSIGNED_BYTE, nz, gl.REPEAT);  /* texture d'écume HD (fixe) */
        tex(4, "tCol", gl.NEAREST, gl.RGBA32F, W, 1, gl.RGBA, gl.FLOAT, null);              /* bord de l'eau par colonne */
        tex(5, "tCr", gl.NEAREST, gl.RGBA32F, W, NC, gl.RGBA, gl.FLOAT, null);              /* vagues qui arrivent */
        var U = {};
        ["cells", "res", "R", "dep", "foamK", "splK", "mist", "foR", "t", "rf", "oref", "shd", "olt", "wea", "st", "Dsp", "Hfo", "nw", "nc", "wv", "wd", "shal", "deep"]
          .forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
        gl.uniform2f(U.cells, W, H); gl.uniform2f(U.res, WR, HR); gl.uniform1f(U.R, R);
        gl.viewport(0, 0, WR, HR);
        cv.parentNode.insertBefore(gc, cv.nextSibling);
        return { gl: gl, c: gc, U: U, WR: WR, HR: HR, NC: NC,
          col: new Float32Array(W * 4), cr: new Float32Array(W * NC * 4), hb: new Uint8Array(W * H * 4),
          wv: new Float32Array(32), wd: new Float32Array(32) };
      } catch (e) { if (window.console) console.warn("Plage HD indisponible :", e); return null; }
    }
    /* version légère de la passe « cellules » : seulement l'état du sable, puis l'image par la carte graphique */
    function drawGL(B, t, wea, rise, amp, cy, cg, ca, NC, Dsp) {
      var G = bc.gl, gl = G.gl, U = G.U, x, y, i, k;
      var wet = bc.wet, hg = bc.hg, dk = bc.dk, spl = bc.spl, hb = G.hb, dry = B.dry, dryR = B.dryRain;
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        i = y * W + x; var d = bc.sh[x] - y, lh = 0, i4 = i * 4;
        if (d > 0) { wet[i] = 1; if (hg[i] !== 0) { hg[i] *= 0.8; dk[i] *= 0.8; } }
        else {
          var wv0 = wet[i] * dry, wb0 = (d + 1.5) / 1.5;
          wet[i] = wb0 > wv0 ? wb0 : wv0; dk[i] *= dryR;
          if (x > 0 && x < W - 1 && y > 0 && y < H - 1) lh = (hg[i + 1] - hg[i - 1] + hg[i + W] - hg[i - W]) * 40;
        }
        var sv = spl[i]; spl[i] = sv > 0.01 ? sv * 0.72 : 0;
        hb[i4] = wet[i] * 255; hb[i4 + 1] = dk[i] * 255; hb[i4 + 2] = (lh / 160 + 0.5) * 255; hb[i4 + 3] = (sv > 1 ? 1 : sv) * 255;
      }
      for (x = 0; x < W; x++) { G.col[x * 4] = bc.sh[x]; G.col[x * 4 + 1] = rise[x]; G.col[x * 4 + 2] = amp[x]; }
      for (k = 0; k < W * NC; k++) { G.cr[k * 4] = cy[k]; G.cr[k * 4 + 1] = cg[k]; G.cr[k * 4 + 2] = ca[k]; }
      var nw = ow ? Math.min(8, ow.n) : 0;
      for (k = 0; k < nw; k++) {
        var mw = ((0.85 + 0.65 * wea) * (1 - ow.wt[k]) + ow.wt[k] * (0.35 + 1.35 * wea * wea)) * (1 + 0.7 * bc.st);   /* même calme, la mer bouge */
        G.wv[k * 4] = ow.kx[k]; G.wv[k * 4 + 1] = ow.ky[k]; G.wv[k * 4 + 2] = ow.om[k]; G.wv[k * 4 + 3] = ow.ph[k];
        G.wd[k * 4] = ow.dx[k]; G.wd[k * 4 + 1] = ow.dy[k]; G.wd[k * 4 + 2] = mw;
      }
      gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RED, gl.FLOAT, a);
      gl.activeTexture(gl.TEXTURE1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, hb);
      gl.activeTexture(gl.TEXTURE4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, 1, gl.RGBA, gl.FLOAT, G.col);
      gl.activeTexture(gl.TEXTURE5); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, NC, gl.RGBA, gl.FLOAT, G.cr);
      gl.uniform4fv(U.wv, G.wv); gl.uniform4fv(U.wd, G.wd); gl.uniform1i(U.nw, nw); gl.uniform1i(U.nc, NC);
      gl.uniform1f(U.t, t); gl.uniform1f(U.rf, cfg.ref); gl.uniform1f(U.oref, ow ? ow.oref : 0); gl.uniform1f(U.shd, cfg.shade);
      gl.uniform1f(U.olt, ow ? ow.light : 0); gl.uniform1f(U.wea, wea); gl.uniform1f(U.st, bc.st); gl.uniform1f(U.Dsp, Dsp); gl.uniform1f(U.Hfo, H * B.foamReach);
      gl.uniform1f(U.dep, B.depth); gl.uniform1f(U.foamK, B.foam); gl.uniform1f(U.splK, B.splash || 0);
      gl.uniform1f(U.mist, (B.mist || 0) * wea * wea); gl.uniform1f(U.foR, (bc.fyS * bc.R) % G.HR);   /* la texture d'écume avance avec les vagues (elle ne clignote plus sur place) */
      gl.uniform3f(U.shal, B.shallow[0], B.shallow[1], B.shallow[2]); gl.uniform3f(U.deep, B.deep[0], B.deep[1], B.deep[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (G.c.style.opacity !== cv.style.opacity) G.c.style.opacity = cv.style.opacity;   /* suit les fondus entre lieux */
    }
    function dropGL() {
      if (bc && bc.gl) {
        var ext = bc.gl.gl.getExtension("WEBGL_lose_context"); if (ext) ext.loseContext();
        if (bc.gl.c.parentNode) bc.gl.c.parentNode.removeChild(bc.gl.c);
      }
    }
    function setupBeach() {
      dropGL();
      bc = null;
      if (!cfg.beach) return;
      var B = cfg.beach, n = W * H, p1 = Math.random() * 6.28, p2 = Math.random() * 6.28;
      bc = {
        base: new Float32Array(W), sh: new Float32Array(W), ph: new Float32Array(W),
        wet: new Float32Array(n), hg: new Float32Array(n), dk: new Float32Array(n), spl: new Float32Array(n),
        fz: null, rcb: null
      };
      for (var x = 0; x < W; x++) {
        var u = x / W;
        bc.base[x] = H * (B.shore + 0.035 * Math.sin(6.283 * u * 1.1 + p1) + 0.014 * Math.sin(6.283 * u * 3.7 + p2));
        bc.ph[x] = 0.045 * Math.sin(6.283 * u * 1.6 + p2) + 0.02 * Math.sin(6.283 * u * 4.3 + p1);  /* le bord n'arrive pas partout en même temps */
        bc.sh[x] = bc.base[x];
      }
      /* IMAGE HD : la simulation reste à la taille des cellules ; l'image finale est calculée pixel par pixel
         par la carte graphique (WebGL). Sans WebGL (ou si l'ordinateur rame), image normale calculée à la taille des cellules. */
      bc.TA = new Float32Array(n * 4);   /* par cellule : écume, lumière, réfraction x, réfraction y */
      bc.TB = new Float32Array(n * 4);   /* par cellule : sable mouillé, taches de pluie, relief, gerbes */
      bc.R = 1; bc.gl = null;
      if (cfg.hd !== false) bc.gl = setupGL(cfg.cell, B.sets + 1);
      if (bc.gl) bc.R = cfg.cell;
      else {
        bc.WR = W; bc.HR = H; bc.img = ctx.createImageData(W, H); bc.bgh = bg;
        var n1 = smoothNoise(10, W, H, true), n2 = smoothNoise(2.2, W, H, true);
        bc.fz = new Float32Array(n);
        for (var q = 0; q < n; q++) bc.fz[q] = n1[q] * 0.65 + n2[q] * 0.35;
      }
      /* au départ, le haut de plage est sec et le bas déjà mouillé par les vagues précédentes */
      for (var y = 0; y < H; y++) for (var x2 = 0; x2 < W; x2++) {
        var d = y - bc.base[x2], lim = H * B.run;
        bc.wet[y * W + x2] = d < 0 ? 1 : 0.85 * Math.exp(-d / (lim * 0.45));
      }
    }
    function hash(n) { var v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
    /* montée rapide de la vague sur le sable, puis lent retrait */
    function runUp(p) {
      if (p < 0.3) { var r = 1 - p / 0.3; return 1 - r * r; }
      var u = (p - 0.3) / 0.7; return 1 - u * u * (3 - 2 * u);
    }
    function onSand(x, y) {
      if (pd) { var qx = x | 0, qy = y | 0; if (qx < 0 || qy < 0 || qx >= W || qy >= H) return true; return pd.mask[qy * W + qx] < 0.5; }   /* flaque : hors de l'eau = bitume */
      if (!bc) return false;
      var xi = x | 0; if (xi < 0) xi = 0; else if (xi >= W) xi = W - 1;
      return y > bc.sh[xi] + 0.5;
    }
    /* une goutte (ou un objet, ou le doigt) tombe sur le sable : petit cratère de sable mouillé */
    function sandHit(x, y, r, amp) {
      if (amp <= 0) return;                                  /* les rebonds d'objets n'ont pas d'effet sur le sable */
      var rs = Math.max(1.1, r * 0.8), a = Math.min(1, 0.25 + amp / 40), R = rs * 1.7;
      var x0 = Math.max(1, Math.floor(x - R)), x1 = Math.min(W - 2, Math.ceil(x + R));
      var y0 = Math.max(1, Math.floor(y - R)), y1 = Math.min(H - 2, Math.ceil(y + R));
      for (var j = y0; j <= y1; j++)
        for (var i = x0; i <= x1; i++) {
          var d = Math.hypot(i - x, j - y) / rs, k = j * W + i, h = 0;
          if (d < 1) h -= (1 - d * d) * a;                                                   /* le creux */
          var e = (d - 1.1) / 0.28; h += Math.exp(-e * e) * a * (0.35 + 0.4 * Math.random()); /* le bourrelet de sable projeté */
          bc.hg[k] += h;
          if (d < 1.15) bc.dk[k] = Math.min(1, bc.dk[k] + (0.35 + 0.5 * (1 - d / 1.15)) * a); /* sable mouillé */
        }
      /* quelques grains projetés autour */
      var ng = 2 + (r * 1.5 | 0);
      for (var g = 0; g < ng; g++) {
        var an = Math.random() * 6.283, dd = rs * (1.3 + Math.random() * 1.2), gx = (x + Math.cos(an) * dd) | 0, gy = (y + Math.sin(an) * dd) | 0;
        if (gx > 0 && gx < W - 1 && gy > 0 && gy < H - 1) { var kg = gy * W + gx; bc.dk[kg] = Math.min(1, bc.dk[kg] + 0.4 * a); bc.hg[kg] += 0.25 * a; }
      }
    }

    /* ---------- PISCINE HD : fond carrelé net, eau qui ondule, reflets de lumière vivants ----------
       Comme au fond d'une vraie piscine au soleil : le carrelage ondule sous la houle,
       des réseaux de lumière (caustiques) dansent au fond avec de petites franges arc-en-ciel,
       et chaque goutte fait un anneau de lumière. Tout est calculé par la carte graphique. */
    /* ANNEAUX DE GOUTTES (piscine et flaque) : chaque goutte envoie plusieurs anneaux qui s'élargissent.
       Les crêtes concentrent la lumière (fins anneaux très clairs), les creux sont plus sombres,
       et au point d'impact il y a une petite couronne d'éclaboussure avec des bulles. */
    var RING = "uniform vec4 drops[48];uniform int nd;\n" +
      "float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\n" +
      "void rings(vec2 c,out vec2 g,out float crest,out float bub){g=vec2(0.);crest=0.;bub=0.;\n" +
      " for(int i=0;i<48;i++){if(i>=nd)break;vec4 dr=drops[i];vec2 v=c-dr.xy;float d=length(v)+.001;\n" +
      // chaque goutte est un peu différente : vitesse, écart entre anneaux, contour pas tout à fait rond
      "  float r1=hsh(dr.xy*.37),r2=hsh(dr.xy*1.31+7.),lam=5.6*(.75+.5*r1),sp=23.*(.85+.3*r2);\n" +
      "  if(dr.z<.45&&dr.w>6.){float k=1.-dr.z/.45;bub+=exp(-d*d/(2.+dr.w*.15))*k*.45;\n" +
      "   for(int j=0;j<3;j++){float fj=float(j),a=hsh(dr.xy+fj)*6.283,rr=(1.5+hsh(dr.xy*1.7+fj)*3.)*(1.+dr.z*2.);\n" +
      "    vec2 bc=dr.xy+vec2(cos(a),sin(a))*rr;float br=.5+hsh(dr.xy+fj*3.1)*.9;bub+=(1.-smoothstep(0.,.35,abs(length(c-bc)-br)))*k*.4;}}\n" +
      "  float front=dr.z*sp,an=atan(v.y,v.x);\n" +
      "  float s=d-front+(sin(an*3.+r1*6.28)*.16+sin(an*5.+r2*9.)*.08)*(.3+front*.015);\n" +
      "  if(s>lam||s<-lam*4.5)continue;\n" +
      "  float env=exp(-(s+lam*1.4)*(s+lam*1.4)/(2.*lam*lam*1.5))*smoothstep(lam,0.,s);\n" +
      "  float A=dr.w*.07*exp(-dr.z*(.6+.5*r2))/(1.+front*.035);\n" +
      // les anneaux de tête sont plus espacés que ceux qui suivent (comme dans l'eau)
      "  float ll=lam*(1.+.09*s/lam),ph=6.2832*s/ll;\n" +
      "  g+=v/d*A*env*cos(ph)*6.2832/ll;crest+=A*env*sin(ph);}}\n";
    var PFS = "#version 300 es\nprecision highp float;\n" +
      "uniform sampler2D tH,tBg;uniform vec2 cells,res;uniform float R,t,rf,oref,shd,olt,cs,caus,warp,wea;uniform int nw;uniform vec4 wv[8],wd[8];out vec4 o;\n" +
      RING +
      "vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}\n" +
      // distance au bord d'une cellule (réseau de lignes), cellules qui bougent lentement
      "float edge(vec2 p,float tt){vec2 ip=floor(p),fp=fract(p);float f1=8.,f2=8.;\n" +
      " for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j)),q=h2(ip+g);q=.5+.42*sin(tt*(.5+.7*q)+6.2831*q);\n" +
      "  float d=length(g+q-fp);if(d<f1){f2=f1;f1=d;}else if(d<f2)f2=d;}\n" +
      " return f2-f1;}\n" +
      // lignes de lumière courbes et d'épaisseur variable (comme le soleil concentré par les vaguelettes)
      "float caustic(vec2 p,float tt){\n" +
      " p+=.32*vec2(sin(p.y*2.3+tt*.9)+.5*sin(p.y*4.7-tt*1.3),cos(p.x*1.9-tt*.7)+.5*cos(p.x*5.1+tt*1.1));\n" +
      " float a=edge(p,tt),b=edge(p*1.6+vec2(4.1,9.3),tt*1.2);\n" +
      " float w=.035+.07*(.5+.5*sin(p.x*1.3+p.y*.9+tt*.6));\n" +
      " float la=1.-smoothstep(0.,w,a), lb=1.-smoothstep(0.,w*.7,b);\n" +
      " return la*.9+lb*.28+exp(-a*6.)*.25;}\n" +
      "void main(){\n" +
      " float X=gl_FragCoord.x, Yt=res.y-gl_FragCoord.y;\n" +
      " vec2 c=vec2(X,Yt)/R-.5; vec2 uv=(c+.5)/cells;\n" +
      " vec2 e1=vec2(1./cells.x,0.), e2=vec2(0.,1./cells.y);\n" +
      " float h0=texture(tH,uv).r,hl=texture(tH,uv-e1).r,hr=texture(tH,uv+e1).r,hu=texture(tH,uv-e2).r,hd=texture(tH,uv+e2).r;\n" +
      " float hx=hr-hl, hy=hd-hu, lap=hl+hr+hu+hd-4.*h0;\n" +
      " vec2 rg; float rcr,rbb; rings(c,rg,rcr,rbb); hx+=rg.x*3.; hy+=rg.y*3.;\n" +
      // houle : de grandes ondulations douces qui déforment le carrelage
      " float gx=0.,gy=0.;\n" +
      " for(int k=0;k<8;k++){if(k>=nw)break;float sn=sin(wv[k].x*c.x+wv[k].y*c.y-wv[k].z*t+wv[k].w)*wd[k].z;gx-=wd[k].x*sn;gy-=wd[k].y*sn;}\n" +
      " vec2 off=vec2(hx*rf+gx*oref, hy*rf+gy*oref)*warp;\n" +
      // le fond vu à travers l'eau (léger décalage des couleurs, comme dans ta photo)
      " vec2 pp=vec2(X,Yt)+off*R;\n" +
      " vec3 fl=vec3(texture(tBg,pp/res).r,texture(tBg,(pp+off*R*.03)/res).g,texture(tBg,(pp+off*R*.06)/res).b)*255.;\n" +
      // profondeur (petit bain à gauche, grand bain à droite) : moins de lumière au fond du grand bain
      " float u=X/res.x, D=.15+.85*smoothstep(.33,.7,u);\n" +
      // reflets de lumière : déformés par la même houle, avec des franges arc-en-ciel (rouge, vert, bleu un peu décalés)
      " vec2 q=c*cs+off*cs*1.6; float tt=t*.55; vec2 dq=vec2(.014,.009);\n" +
      " vec3 L=vec3(caustic(q-dq,tt),caustic(q,tt),caustic(q+dq,tt));\n" +
      " L+=max(0.,-lap)*.12;\n" +                                     /* chaque goutte fait un anneau de lumière */
      " float k=caus*(1.-.62*D);\n" +
      " vec3 col=fl*(.86+.1*L.g*k)+vec3(215.,245.,255.)*L*k*.85;\n" +
      " float l=(-(hx+hy)*shd-(gx+gy)*shd*olt); l=l/(1.+abs(l)/30.); col+=vec3(l*.7,l*.9,l*1.1);\n" +
      " float hi=smoothstep(.05,.45,rcr); col=col*(1.+hi*.45)+vec3(230.,250.,255.)*hi*.22; col*=1.-smoothstep(.05,.45,-rcr)*.35; col+=vec3(235.,250.,255.)*rbb*.4;\n" +
      " o=vec4(clamp(col/255.,0.,1.),1.);\n" +
      "}";
    function setupPool() {
      if (pg) { var ex = pg.gl.getExtension("WEBGL_lose_context"); if (ex) ex.loseContext(); if (pg.c.parentNode) pg.c.parentNode.removeChild(pg.c); }
      pg = null;
      if (!cfg.poolGL || cfg.hd === false) return;
      try {
        var R = cfg.cell, WR = W * R, HR = H * R, gc = document.createElement("canvas");
        gc.width = WR; gc.height = HR; gc.style.pointerEvents = "none";
        var gl = gc.getContext("webgl2", { antialias: false, alpha: false });
        if (!gl) return;
        function sh(type, src) { var x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(x); return x; }
        var pr = gl.createProgram();
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, GLV)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, PFS)); gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw gl.getProgramInfoLog(pr);
        gl.useProgram(pr);
        var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        var lp = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        function tex(unit, name, ifmt, w, h, fmt, type, data) {
          var tx = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tx);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
          gl.uniform1i(gl.getUniformLocation(pr, name), unit);
        }
        tex(0, "tH", gl.R16F, W, H, gl.RED, gl.FLOAT, null);                                  /* ondes des gouttes */
        tex(1, "tBg", gl.RGBA8, WR, HR, gl.RGBA, gl.UNSIGNED_BYTE, Background.pool(WR, HR, true));   /* carrelage HD (fixe) */
        var U = {};
        ["cells", "res", "R", "t", "rf", "oref", "shd", "olt", "cs", "caus", "warp", "wea", "nw", "wv", "wd", "drops", "nd"].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
        gl.uniform2f(U.cells, W, H); gl.uniform2f(U.res, WR, HR); gl.uniform1f(U.R, R);
        /* taille des cellules de lumière : environ 3 à 4 carreaux */
        gl.uniform1f(U.cs, 1 / (Math.max(8, Math.round(W / 42)) * 3.6));
        gl.viewport(0, 0, WR, HR);
        cv.parentNode.insertBefore(gc, cv.nextSibling);
        pg = { gl: gl, c: gc, U: U, wv: new Float32Array(32), wd: new Float32Array(32), drops: [], du: new Float32Array(48 * 4) };
      } catch (e) { if (window.console) console.warn("Piscine HD indisponible :", e); pg = null; }
    }
    function renderPool(t, str, wea) {
      var gl = pg.gl, U = pg.U, P = cfg.pool || {}, nw = ow ? Math.min(8, ow.n) : 0;
      for (var k = 0; k < nw; k++) {
        var m = ((0.55 + 0.9 * wea) * (1 - ow.wt[k]) + ow.wt[k] * 1.7 * wea * wea) * str;
        pg.wv[k * 4] = ow.kx[k]; pg.wv[k * 4 + 1] = ow.ky[k]; pg.wv[k * 4 + 2] = ow.om[k]; pg.wv[k * 4 + 3] = ow.ph[k];
        pg.wd[k * 4] = ow.dx[k]; pg.wd[k * 4 + 1] = ow.dy[k]; pg.wd[k * 4 + 2] = m;
      }
      gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RED, gl.FLOAT, a);
      gl.uniform4fv(U.wv, pg.wv); gl.uniform4fv(U.wd, pg.wd); gl.uniform1i(U.nw, nw);
      var now = performance.now() / 1000, nd = 0;
      while (pg.drops.length && now - pg.drops[0][2] > 3.2) pg.drops.shift();
      for (var di = 0; di < pg.drops.length; di++) { var D = pg.drops[di]; pg.du[nd * 4] = D[0]; pg.du[nd * 4 + 1] = D[1]; pg.du[nd * 4 + 2] = now - D[2]; pg.du[nd * 4 + 3] = D[3]; nd++; }
      gl.uniform4fv(U.drops, pg.du); gl.uniform1i(U.nd, nd);
      gl.uniform1f(U.t, t); gl.uniform1f(U.rf, cfg.ref); gl.uniform1f(U.oref, ow ? ow.oref : 0);
      gl.uniform1f(U.shd, cfg.shade); gl.uniform1f(U.olt, ow ? ow.light : 0); gl.uniform1f(U.wea, wea);
      gl.uniform1f(U.caus, P.caustics != null ? P.caustics : 1); gl.uniform1f(U.warp, P.warp != null ? P.warp : 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (pg.c.style.opacity !== cv.style.opacity) pg.c.style.opacity = cv.style.opacity;   /* suit les fondus entre lieux */
    }

    /* ---------- FLAQUE (la nuit, le long d'un trottoir) ----------
       Vue plongeante : à gauche le trottoir et sa bordure en béton, au pied de la bordure une longue flaque,
       à droite le bitume rugueux. Dans la flaque se reflètent les enseignes au néon de la rue
       (rose, magenta, bleu, jaune-vert) qui clignotent parfois, et les silhouettes sombres des poteaux.
       Les néons teintent aussi le bitume mouillé autour. La pluie fait des ronds dans la flaque
       et de petites gerbes sur le bitume. Tout est calculé par la carte graphique. */
    var DFS = "#version 300 es\nprecision highp float;\n" +
      "uniform sampler2D tH,tAlb,tM,tS;uniform vec2 cells,res;uniform float R,t,rf,shd,md,wea;uniform vec4 fl;out vec4 o;\n" +
      RING +
      "float blob(vec2 q,vec2 c,vec2 r){vec2 d=(q-c)/r;return exp(-dot(d,d));}\n" +
      // ce que reflète la flaque : le ciel de la rue, les néons, les poteaux (q = position de 0 à 1 sur l'écran)
      "vec3 neon(vec2 q){\n" +
      " vec3 c=mix(vec3(.03,.02,.08),vec3(.1,.05,.18),q.y);\n" +
      " float s=t*.25; q+=vec2(sin(q.y*9.+s)*.004,0.);\n" +
      " c+=vec3(1.,.22,.78)*1.3*fl.x*(blob(q,vec2(.40,.6+.01*sin(s)),vec2(.1,.26))+.6*blob(q,vec2(.36,.86),vec2(.07,.12)));\n" +   // grande enseigne rose
      " c+=vec3(.85,.3,1.)*1.1*fl.y*blob(q,vec2(.45,.33),vec2(.06,.14));\n" +                                                    // néon magenta
      " c+=vec3(.25,.45,1.)*1.4*fl.z*(blob(q,vec2(.47,.18),vec2(.08,.06))+.7*blob(q,vec2(.34,.74),vec2(.04,.05)));\n" +            // néons bleus
      " c+=vec3(.85,.95,.25)*1.1*blob(q,vec2(.35,.44),vec2(.04,.09));\n" +                                                         // vert-jaune
      " c+=vec3(.75,.85,1.)*2.2*fl.w*blob(q,vec2(.5,.24),vec2(.018,.025));\n" +                                                      // lampe blanche
      " c+=vec3(.6,.35,1.)*.35*blob(q,vec2(.43,.5),vec2(.2,.6));\n" +                                                              // halo général
      // silhouettes des poteaux et des câbles
      " float p1=abs(q.x-(.405+.06*q.y))-.005, p2=abs(q.x-(.53-.03*q.y))-.003;\n" +
      " c*=.5+.5*smoothstep(0.,.004,p1); c*=.6+.4*smoothstep(0.,.003,p2);\n" +
      " return c;}\n" +
      "void main(){\n" +
      " float X=gl_FragCoord.x, Yt=res.y-gl_FragCoord.y; vec2 c=vec2(X,Yt)/R-.5, uv=(c+.5)/cells, q=vec2(X,Yt)/res;\n" +
      " vec4 al=texture(tAlb,q); vec3 alb=al.rgb; float gloss=al.a;\n" +
      " float f=texture(tM,uv).r, m=smoothstep(.47,.53,f), wetRing=smoothstep(.2,.5,f)*(1.-m);\n" +
      // lumière ambiante violette de la rue + couleur des néons qui se répand autour de la flaque
      " vec3 spill=neon(vec2(clamp(q.x,.3,.6),q.y))*.4*exp(-max(0.,q.x-.55)*2.5)*exp(-max(0.,.3-q.x)*4.);\n" +
      " vec3 amb=vec3(.55,.36,.7);\n" +
      " vec3 dry=alb*(amb+spill*(.8+wetRing))+(spill+vec3(.25,.12,.3))*gloss*(.3+.6*wetRing+.2*wea)*.55;\n" +
      " float sp=texture(tS,uv).r; dry+=vec3(.9,.75,1.)*sp*.7;\n" +
      " vec3 col=dry;\n" +
      " if(m>0.){\n" +
      // anneaux de pluie : chaque goutte envoie une série d'anneaux concentriques qui s'élargissent et s'effacent
      "  vec2 g; float rcr,rbb; rings(c,g,rcr,rbb);\n" +
      "  float hx=g.x, hy=g.y;\n" +
      "  vec2 off=vec2(hx,hy)*rf*6.;\n" +
      "  vec3 rfl=neon(q+off/cells);\n" +
      // les ronds de pluie attrapent la lumière : un liseré clair d'un côté, sombre de l'autre
      "  float l=-(hx+hy)*shd; l=l/(1.+abs(l)/14.);\n" +
      "  float ring=clamp(l*.06,-.25,.35);\n" +
      "  vec3 wat=rfl*(.92+ring)+alb*amb*.1+vec3(.95,.85,1.)*max(0.,l-1.5)*.03;\n" +
      "  float hi=smoothstep(.08,.5,rcr); wat=wat*(1.+hi*.8)+vec3(1.,.95,1.)*hi*.08; wat*=1.-smoothstep(.06,.5,-rcr)*.35; wat+=vec3(.95,.9,1.)*rbb*.35;\n" +
      "  col=mix(dry,wat,m);\n" +
      " }\n" +
      " col=col/(1.+col*.3);\n" +
      " o=vec4(clamp(col*1.1,0.,1.),1.);\n" +
      "}";
    /* bordure du trottoir : position x (en cellules ou en pixels) selon la hauteur, légèrement en biais */
    function curbAt(v, w) { return w * (0.27 + 0.07 * v); }
    /* trottoir + bordure + bitume rugueux (fixe, en HD) ; canal alpha = brillance */
    function streetTex(WR, HR, S) {
      var d = new Uint8ClampedArray(WR * HR * 4), cwid = WR * 0.055, face = WR * 0.018, slab = Math.max(20, WR * 0.11);
      var n1 = smoothNoise(25 * S, WR, HR), n2 = smoothNoise(2.2 * S, WR, HR);
      for (var y = 0; y < HR; y++) {
        var v = y / HR, cx = curbAt(v, WR);
        for (var x = 0; x < WR; x++) {
          var k = y * WR + x, o = k * 4, g = (Math.random() - 0.5), r, gg, b, gl;
          if (x < cx - cwid - face) {
            /* trottoir : dalles de béton avec leurs joints */
            var sx = (x - cx) / slab, sy = (y + (x - cx) * 0.25) / slab, jx = Math.abs(sx - Math.round(sx)), jy = Math.abs(sy - Math.round(sy));
            var base = 70 + 18 * n1[k] + g * 22;
            if (Math.min(jx, jy) * slab < 1 * S) base *= 0.7;
            r = base; gg = base * 0.95; b = base * 1.05; gl = 0.35;
          } else if (x < cx - face) {
            /* dessus de la bordure en béton, plus clair, arête brillante côté rue */
            var tpos = (x - (cx - cwid - face)) / cwid, base2 = 120 + 18 * n1[k] + g * 18;
            if (tpos > 0.88) base2 += 50 * (tpos - 0.88) / 0.12;
            r = base2; gg = base2 * 0.96; b = base2 * 1.06; gl = 0.5 + 0.5 * Math.max(0, tpos - 0.85) * 6;
          } else if (x < cx) {
            /* face verticale de la bordure, dans l'ombre */
            var base3 = 52 + 10 * n1[k] + g * 10;
            r = base3; gg = base3 * 0.95; b = base3 * 1.08; gl = 0.6;
          } else {
            /* bitume rugueux : gros grain, gravillons clairs qui accrochent la lumière */
            var gr = n2[k], st = Math.random();
            var base4 = 44 + 12 * gr + g * 36 + (st < 0.08 ? 60 + 50 * Math.random() : st < 0.13 ? -16 : 0) + 10 * n1[k];   /* gravillons clairs sur fond sombre */
            if (x - cx < 6 * S) base4 *= 0.7;                    /* caniveau plus sombre au pied de la bordure */
            r = base4; gg = base4 * 0.94; b = base4 * 1.04; gl = st < 0.07 ? 1 : 0.45;
          }
          d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = gl * 255;
        }
      }
      return d;
    }
    function setupPuddle() {
      if (pd) { if (pd.gl) { var ex = pd.gl.getExtension("WEBGL_lose_context"); if (ex) ex.loseContext(); } if (pd.c && pd.c.parentNode) pd.c.parentNode.removeChild(pd.c); }
      pd = null;
      if (!cfg.puddle) return;
      /* forme de la flaque : collée au pied de la bordure, sur toute la hauteur, bord droit irrégulier (0.5 = bord) */
      var n = W * H, mask = new Float32Array(n), a1 = Math.random() * 6.28, a2 = Math.random() * 6.28, jag = smoothNoise(7, W, H), jag2 = smoothNoise(2.5, W, H);
      for (var y = 0; y < H; y++) {
        var v = y / H, cx = curbAt(v, W);
        var xr = cx + W * (0.19 + 0.05 * Math.sin(v * 6.5 + a1) + 0.03 * Math.sin(v * 15 + a2) - 0.04 * Math.max(0, v - 0.85) * 6);
        for (var x = 0; x < W; x++) {
          var i = y * W + x, jg = (jag[i] - 0.5) * W * 0.05 + (jag2[i] - 0.5) * W * 0.008;   /* bord droit découpé par le bitume rugueux */
          mask[i] = x < cx ? 0 : 0.5 + (xr + jg - x) / 4;
        }
      }
      pd = { mask: mask, spl: new Float32Array(n), gl: null, fl: [1, 1, 1, 1], drops: [], du: new Float32Array(48 * 4) };
      if (cfg.hd === false) return;
      try {
        var R = cfg.cell, WR = W * R, HR = H * R, gc = document.createElement("canvas");
        gc.width = WR; gc.height = HR; gc.style.pointerEvents = "none";
        var gl = gc.getContext("webgl2", { antialias: false, alpha: false });
        if (!gl) return;
        function sh(type, src) { var x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(x); return x; }
        var pr = gl.createProgram();
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, GLV)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, DFS)); gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw gl.getProgramInfoLog(pr);
        gl.useProgram(pr);
        var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        var lp = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        function tex(unit, name, ifmt, w, h, fmt, type, data) {
          var tx = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tx);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
          gl.uniform1i(gl.getUniformLocation(pr, name), unit);
        }
        tex(0, "tH", gl.R16F, W, H, gl.RED, gl.FLOAT, null);                                   /* ronds de pluie dans la flaque */
        tex(1, "tAlb", gl.RGBA8, WR, HR, gl.RGBA, gl.UNSIGNED_BYTE, streetTex(WR, HR, R));      /* trottoir, bordure, bitume */
        tex(2, "tM", gl.R16F, W, H, gl.RED, gl.FLOAT, mask);                                   /* forme de la flaque */
        tex(3, "tS", gl.R8, W, H, gl.RED, gl.UNSIGNED_BYTE, null);                             /* petites gerbes sur le bitume */
        var U = {};
        ["cells", "res", "R", "t", "rf", "shd", "md", "wea", "fl", "drops", "nd"].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
        gl.uniform2f(U.cells, W, H); gl.uniform2f(U.res, WR, HR); gl.uniform1f(U.R, R); gl.uniform1f(U.md, Math.min(W, H));
        gl.viewport(0, 0, WR, HR);
        cv.parentNode.insertBefore(gc, cv.nextSibling);
        pd.gl = gl; pd.c = gc; pd.U = U; pd.sb = new Uint8Array(n);
      } catch (e) { if (window.console) console.warn("Flaque HD indisponible :", e); pd.gl = null; }
    }
    /* les néons clignotent de temps en temps (un tube fatigué qui grésille) */
    function neonFlicker() {
      for (var i = 0; i < 4; i++) {
        var f = pd.fl[i];
        if (f >= 0.99 && Math.random() < 0.004) pd.fl[i] = 0.25;              /* coupure brève */
        else if (f < 0.99) pd.fl[i] = Math.random() < 0.3 ? 1 : Math.min(1, f + 0.15 + Math.random() * 0.3);
      }
    }
    function renderPuddle(t, str, wea) {
      if (!pd.gl) {                                          /* sans carte graphique : rendu simple d'avant */
        var keep = pd; pd = null; render(t, str, wea); pd = keep; return;
      }
      neonFlicker();
      var gl = pd.gl, U = pd.U, n = W * H;
      for (var q = 0; q < n; q++) { var v = pd.spl[q]; pd.sb[q] = v > 1 ? 255 : v * 255; pd.spl[q] = v > 0.02 ? v * 0.7 : 0; }
      gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RED, gl.FLOAT, a);
      gl.activeTexture(gl.TEXTURE3); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RED, gl.UNSIGNED_BYTE, pd.sb);
      gl.uniform4f(U.fl, pd.fl[0], pd.fl[1], pd.fl[2], pd.fl[3]);
      var now = performance.now() / 1000, nd = 0;
      while (pd.drops.length && now - pd.drops[0][2] > 3.2) pd.drops.shift();   /* les anneaux ont fini de s'étaler */
      for (var k = 0; k < pd.drops.length; k++) { var D = pd.drops[k]; pd.du[nd * 4] = D[0]; pd.du[nd * 4 + 1] = D[1]; pd.du[nd * 4 + 2] = now - D[2]; pd.du[nd * 4 + 3] = D[3]; nd++; }
      gl.uniform4fv(U.drops, pd.du); gl.uniform1i(U.nd, nd);
      gl.uniform1f(U.t, t); gl.uniform1f(U.rf, cfg.ref); gl.uniform1f(U.shd, cfg.shade); gl.uniform1f(U.wea, wea);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (pd.c.style.opacity !== cv.style.opacity) pd.c.style.opacity = cv.style.opacity;
    }

    /* ---------- LIEUX GARDÉS EN MÉMOIRE ----------
       Préparer un lieu (fond, sable, carte graphique…) prend une demi-seconde environ.
       On ne le fait donc qu'une fois par lieu : chaque lieu préparé est rangé dans « cache »,
       et y revenir plus tard est instantané. preload() prépare un lieu à l'avance, sans l'afficher. */
    var cache = [], cur = null;   /* cur : le lieu affiché en ce moment */
    function snapshot() { return { W: W, H: H, a: a, b: b, img: img, bg: bg, ow: ow, rc: rc, rs: rs, wm: wm, bc: bc, pg: pg, pd: pd }; }
    function restore(st) { W = st.W; H = st.H; a = st.a; b = st.b; img = st.img; bg = st.bg; ow = st.ow; rc = st.rc; rs = st.rs; wm = st.wm; bc = st.bc; pg = st.pg; pd = st.pd; }
    function glCanvas(st) { return (st.bc && st.bc.gl && st.bc.gl.c) || (st.pg && st.pg.c) || (st.pd && st.pd.c) || null; }
    function showGL(st, on) { var c = glCanvas(st); if (c) c.style.display = on ? "" : "none"; }
    function destroy(st) {                                   /* libère la carte graphique d'un lieu */
      [st.bc && st.bc.gl && st.bc.gl.gl, st.pg && st.pg.gl, st.pd && st.pd.gl].forEach(function (gl) {
        var ex = gl && gl.getExtension("WEBGL_lose_context"); if (ex) ex.loseContext();
      });
      var c = glCanvas(st); if (c && c.parentNode) c.parentNode.removeChild(c);
    }
    function find(env) { for (var i = 0; i < cache.length; i++) if (cache[i].cfg === env) return cache[i]; return null; }
    function fits(e) { return e.st.W === Math.ceil(innerWidth / e.cfg.cell) && e.st.H === Math.ceil(innerHeight / e.cfg.cell); }
    function forget(e) { destroy(e.st); cache.splice(cache.indexOf(e), 1); }
    function build(env) {                                    /* prépare un lieu de zéro et le range dans le cache */
      cfg = env; ow = bc = pg = pd = null;
      W = Math.ceil(innerWidth / cfg.cell);
      H = Math.ceil(innerHeight / cfg.cell);
      a = new Float32Array(W * H); b = new Float32Array(W * H);
      img = ctx.createImageData(W, H);
      bg = cfg.bg(W, H);
      setupOcean();
      setupBeach();
      setupPool();
      setupPuddle();
      var e = { cfg: env, st: snapshot() };
      cache.push(e);
      return e;
    }
    /* force : tout refaire (par ex. quand la typo du titre vient d'arriver) */
    function setEnv(env, force) {
      if (cur) { cur.st = snapshot(); showGL(cur.st, false); }
      var e = find(env);
      if (e && (force || !fits(e))) { forget(e); e = null; }
      if (e) { cfg = env; restore(e.st); } else e = build(env);
      cur = e;
      cv.width = W; cv.height = H;
      showGL(e.st, true);
    }
    function preload(env) {
      var e = find(env);
      if ((e && fits(e)) || !cur) return;
      if (e) forget(e);
      cur.st = snapshot();
      var keep = cfg;
      showGL(build(env).st, false);
      cfg = keep; restore(cur.st);
    }
    /* fenêtre redimensionnée : on attend qu'elle ne bouge plus, puis on refait seulement le lieu affiché */
    var resizeT = null;
    addEventListener("resize", function () {
      clearTimeout(resizeT);
      resizeT = setTimeout(function () {
        if (!cur) return;
        var others = [];
        cache.slice().forEach(function (e) { if (e !== cur) { others.push(e.cfg); forget(e); } });
        setEnv(cur.cfg);
        (function next() {                                   /* puis on refait les autres, un par un, en douceur */
          if (others.length) { preload(others.shift()); setTimeout(next, 700); }
        })();
      }, 250);
    });
    function size() { return { w: W, h: H }; }

    function drop(x, y, r, amp, wake) {   /* wake : sillage (doigt, objet qui flotte) = ondes douces, sans anneaux ni bulles */
      if (bc && onSand(x, y)) { sandHit(x, y, r, amp); return; }
      if (wake && (pd || pg)) { if (pd) return; }             /* flaque : pas de traînée ; piscine : simple ondulation de l'eau */
      else if (pd && !onSand(x, y) && amp > 0) {                 /* goutte dans la flaque : elle dessine ses anneaux (voir RING) */
        pd.drops.push([x, y, performance.now() / 1000, Math.min(30, amp) * (0.6 + r * 0.25)]);
        if (pd.drops.length > 48) pd.drops.shift();
        return;
      }
      if (pg && amp > 0 && !wake) {                          /* piscine : pareil ; seuls les gros objets agitent aussi toute l'eau */
        pg.drops.push([x, y, performance.now() / 1000, Math.min(30, amp) * (0.9 + r * 0.25)]);
        if (pg.drops.length > 48) pg.drops.shift();
        if (r < 5) return;
      }
      if (pd && onSand(x, y)) {                              /* goutte sur le bitume : petite gerbe, pas d'onde */
        var px = x | 0, py = y | 0;
        if (px > 0 && px < W - 1 && py > 0 && py < H - 1 && amp > 0) { var pi = py * W + px; pd.spl[pi] = Math.min(1, pd.spl[pi] + 0.5 + amp / 30); if (r > 2) { pd.spl[pi + 1] += 0.3; pd.spl[pi - W] += 0.3; } }
        return;
      }
      if (bc && amp > 0) {                                   /* petite gerbe blanche à l'impact sur l'eau */
        var cxi = x | 0, cyi = y | 0, sv = Math.min(1, amp / 7);
        if (cxi > 0 && cxi < W - 1 && cyi > 0 && cyi < H - 1) {
          var ci = cyi * W + cxi; bc.spl[ci] = Math.min(1, bc.spl[ci] + sv);
          if (r > 1.6) { bc.spl[ci - 1] += sv * 0.45; bc.spl[ci + 1] += sv * 0.45; bc.spl[ci - W] += sv * 0.45; bc.spl[ci + W] += sv * 0.45; }
        }
      }
      var x0 = Math.max(1, Math.floor(x - r)), x1 = Math.min(W - 2, Math.ceil(x + r));
      var y0 = Math.max(1, Math.floor(y - r)), y1 = Math.min(H - 2, Math.ceil(y + r));
      for (var j = y0; j <= y1; j++)
        for (var i = x0; i <= x1; i++) {
          var d = Math.hypot(i - x, j - y);
          if (d < r) a[j * W + i] -= (amp * (Math.cos((Math.PI * d) / r) + 1)) / 2;
        }
    }
    function clear() { a.fill(0); b.fill(0); if (bc) { bc.hg.fill(0); bc.dk.fill(0); } }
    function step() {
      var damp = cfg.damp;
      for (var y = 1; y < H - 1; y++) {
        var row = y * W;
        for (var x = 1; x < W - 1; x++) {
          var i = row + x;
          b[i] = ((a[i - 1] + a[i + 1] + a[i - W] + a[i + W]) * 0.5 - b[i]) * damp;
        }
      }
      if (pd) { for (var pq = 0; pq < W * H; pq++) if (pd.mask[pq] < 0.5) b[pq] = 0; }   /* les ondes restent dans la flaque */
      if (bc) {                                              /* pas d'ondes sur le sable */
        for (var xs = 0; xs < W; xs++)
          for (var ys = Math.max(0, Math.ceil(bc.sh[xs] + 1)); ys < H; ys++) b[ys * W + xs] = 0;
      }
      var t = a; a = b; b = t;
    }

    /* t = temps de la houle, str = 0 (pas de houle) ou 1, wea = météo de 0 (calme plat) à 1 (tempête) */
    function render(t, str, wea) {
      if (wea == null) wea = 0.3;
      if (bc) return renderBeach(t, wea);
      if (pg) return renderPool(t, str, wea);
      if (pd) return renderPuddle(t, str, wea);
      var out = img.data, ref = cfg.ref, sh = cfg.shade,
        oc = !!ow && str > 0, nw = oc ? ow.n : 0, oref = 0, olt = 0;
      if (oc) {
        for (var j = 0; j < nw; j++)
          wm[j] = ((0.55 + 0.9 * wea) * (1 - ow.wt[j]) + ow.wt[j] * 1.7 * wea * wea) * str;
        oref = ow.oref; olt = ow.light;
      }
      for (var y = 0; y < H; y++) {
        for (var j2 = 0; j2 < nw; j2++) {
          var q = ow.ky[j2] * y - ow.om[j2] * t + ow.ph[j2];
          rc[j2] = Math.cos(q); rs[j2] = Math.sin(q);
        }
        for (var x = 0; x < W; x++) {
          var i = y * W + x, dx = 0, dy = 0, gx = 0, gy = 0, h = 0;
          if (x > 0 && x < W - 1 && y > 0 && y < H - 1) {
            dx = a[i + 1] - a[i - 1];
            dy = a[i + W] - a[i - W];
          }
          if (oc) {
            var hh = 0;
            for (var k = 0; k < nw; k++) {
              var qi = k * W + x, sx0 = ow.sx[qi], cx0 = ow.cx[qi], m = wm[k];
              var sn = sx0 * rc[k] + cx0 * rs[k];
              gx -= ow.dx[k] * sn * m;
              gy -= ow.dy[k] * sn * m;
              var ha = ow.A[k] * (cx0 * rc[k] - sx0 * rs[k]) * m;
              hh += ha * ow.gl[k];
            }
            h = hh;
          }
          var sx = (x + dx * ref + gx * oref) | 0, sy = (y + dy * ref + gy * oref) | 0;
          if (sx < 0) sx = 0; else if (sx >= W) sx = W - 1;
          if (sy < 0) sy = 0; else if (sy >= H) sy = H - 1;
          var bi = (sy * W + sx) * 4,
            l = -(dx + dy) * sh - (gx + gy) * sh * olt,
            sp = l > 5 ? (l - 5) * l * 0.12 : 0, o = i * 4;
          out[o] = bg[bi] + l * 0.7 + sp + h * 6;
          out[o + 1] = bg[bi + 1] + l * 0.9 + sp + h * 13;
          out[o + 2] = bg[bi + 2] + l * 1.15 + sp * 1.1 + h * 18;
          out[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }
    /* force d'une vague (chaque vague est différente, et de temps en temps arrive une grosse vague « de série ») */
    function waveA(j) { return (0.5 + 0.5 * hash(j)) * (hash(j * 7.31 + 2) > 0.82 ? 1.35 : 1); }
    function renderBeach(t, wea) {
      var B = cfg.beach, ref = cfg.ref, shd = cfg.shade, x, y, j, k;
      /* la mer réagit à la météo avec du retard : elle se creuse en quelques secondes et se calme lentement */
      if (bc.lt == null || t < bc.lt) bc.lt = t;
      var dtc = t - bc.lt;
      if (bc.weaS == null) bc.weaS = wea;
      bc.weaS += (wea - bc.weaS) * (1 - Math.exp(-dtc / (wea > bc.weaS ? 3 : 5)));
      wea = bc.weaS;
      /* paroxysme de l'averse (curseur presque au maximum) : la mer devient vraiment agitée */
      var st = wea > 0.7 ? (wea - 0.7) / 0.3 : 0; st = st > 1 ? 1 : st * st * (3 - 2 * st); bc.st = st;
      var per = B.period / (1.05 + 0.45 * wea + 1.1 * st), runMax = H * B.run * (0.9 + 0.4 * wea + 0.35 * st);
      /* le rythme des vagues change en douceur : on avance la phase au lieu de la recalculer */
      bc.cyc = (bc.cyc || 0) + dtc / per; bc.lt = t;
      var sc = B.shallow, dc = B.deep, dep = B.depth, dry = B.dry, dryR = B.dryRain;
      var NS = B.sets, Dsp = H * B.spacing * (1 - 0.35 * st),
        fyStep = bc.fyS = (bc.fyS || 0) + (dtc / per) * H * B.spacing * (1 - 0.35 * st), rise = new Float32Array(W), amp = new Float32Array(W);
      var NC = NS + 1, cy = new Float32Array(W * NC), cg = new Float32Array(W * NC), ca = new Float32Array(W * NC);
      var sCr = 0, sRi = 0, sBa = 0;                           /* pour le son des vagues (audio.js) */
      /* 1. position du bord de l'eau, colonne par colonne */
      for (x = 0; x < W; x++) {
        var u = 6.283 * x / W, ct = bc.cyc + bc.ph[x], n = Math.floor(ct), p = ct - n;
        /* chaque vague monte plus ou moins haut selon l'endroit */
        var A = waveA(n) * (0.8 + 0.2 * Math.sin(u * (1 + 1.5 * hash(n + 21)) + 6.28 * hash(n + 23)));
        bc.sh[x] = bc.base[x] + runMax * A * runUp(p);
        sCr += A * (p > 0.86 ? (p - 0.86) / 0.14 : p < 0.12 ? 1 - p / 0.12 : 0);   /* la vague s'écrase juste avant d'arriver */
        sRi += A * (p < 0.3 ? 1 - p / 0.3 : 0);                                   /* l'eau monte sur le sable */
        sBa += A * (p > 0.3 && p < 0.97 ? 1 - (p - 0.3) / 0.67 : 0);              /* l'eau redescend */
        /* la vague monte : le front est plein d'écume (fondu juste avant l'arrivée, pour que le bord reste continu) */
        rise[x] = p < 0.3 ? 1 - p / 0.3 : p > 0.9 ? (p - 0.9) / 0.1 : 0;
        amp[x] = p > 0.9 ? A + (waveA(n + 1) - A) * (p - 0.9) / 0.1 : A;
        /* les vagues suivantes arrivent du large l'une après l'autre
           (m = 0 : la prochaine à toucher le sable ; m = -1 : celle qui vient d'arriver et se fond dans le va-et-vient) */
        for (var m = -1; m < NS; m++) {
          var nm = n + 1 + m, km = (((nm % NC) + NC) % NC) * W + x;   /* chaque vague garde sa place d'une colonne à l'autre */
          /* forme de la crête : ondulations, légère inclinaison et petite avance ou retard, différents pour chaque vague */
          cy[km] = bc.base[x] - Dsp * (m + 1 - p) + Dsp * (
            0.2 * Math.sin(u * (1.2 + 0.35 * hash(nm)) + nm * 2.3) +
            0.12 * Math.sin(u * (2.5 + 2 * hash(nm + 5)) + 6.28 * hash(nm + 9)) +
            0.3 * (hash(nm + 3) - 0.5) * (2 * x / W - 1) +
            0.12 * (hash(nm + 17) - 0.5) +
            /* va-et-vient : comme au bord, chaque vague pousse vers la plage puis recule un peu, au rythme du ressac */
            B.surge * Math.sin(6.283 * (p + 0.08 * (m + 1 - p))));
          var gr = 1 - (m + 1 - p) / NS; cg[km] = gr < 0 ? 0 : gr > 1 ? 1 : gr;   /* 0 au large → 1 en arrivant au bord */
          /* la vague ne déferle pas partout en même temps : des tronçons cassent, d'autres restent lisses */
          var brk = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(u * (1 + 2 * hash(nm + 11)) + 6.28 * hash(nm + 13))) * (0.65 + 0.35 * Math.sin(u * (3 + 3 * hash(nm + 15)) + 6.28 * hash(nm + 19)));
          ca[km] = waveA(nm) * (brk + st * (1 - brk) * 0.3) * (m < 0 ? Math.max(0, 1 - p / 0.3) : 1);
        }
      }
      bc.snd = { crash: sCr / W, rise: sRi / W, back: sBa / W, wea: wea, st: st };
      /* 2. houle douce au large */
      var nw = ow ? ow.n : 0, olt = ow ? ow.light : 0, oref = ow ? ow.oref : 0;
      if (ow) for (j = 0; j < nw; j++) wm[j] = ((0.85 + 0.65 * wea) * (1 - ow.wt[j]) + ow.wt[j] * (0.35 + 1.35 * wea * wea)) * (1 + 0.7 * st);
      if (bc.gl) { drawGL(B, t, wea, rise, amp, cy, cg, ca, NC, Dsp); return; }
      var wet = bc.wet, hg = bc.hg, dk = bc.dk, spl = bc.spl, TA = bc.TA, TB = bc.TB;
      var Hfo = H * B.foamReach;                               /* l'écume s'étend jusqu'au haut de l'écran */

      /* 3. passe « cellules » : ondes, houle, vagues, écume (intensité), sable mouillé */
      for (y = 0; y < H; y++) {
        for (j = 0; j < nw; j++) { var q2 = ow.ky[j] * y - ow.om[j] * t + ow.ph[j]; rc[j] = Math.cos(q2); rs[j] = Math.sin(q2); }
        for (x = 0; x < W; x++) {
          var i = y * W + x, i4 = i * 4, d = bc.sh[x] - y;
          if (d > -2) {
            var dd = d > 0.01 ? d : 0.01;
            var dx = 0, dy = 0, gx = 0, gy = 0;
            if (x > 0 && x < W - 1 && y > 0 && y < H - 1) { dx = a[i + 1] - a[i - 1]; dy = a[i + W] - a[i - W]; }
            var sw = dd < 6 ? dd / 6 : 1;                       /* lame d'eau très fine au bord : moins de houle */
            for (k = 0; k < nw; k++) {
              var qi = k * W + x, sn = ow.sx[qi] * rc[k] + ow.cx[qi] * rs[k], mm = wm[k] * sw;
              gx -= ow.dx[k] * sn * mm; gy -= ow.dy[k] * sn * mm;
            }
            var l = (-(dx + dy) * shd - (gx + gy) * shd * olt) * (0.4 + 0.6 * sw);
            l = l / (1 + Math.abs(l) / 34);                      /* lumière adoucie : pas d'aspect de plastique froissé */
            /* vagues qui arrivent : la crête s'éclaire, le creux derrière elle s'assombrit ;
               au large, quelques moutons d'écume ; en approchant du bord, la vague déferle */
            var F = 0, rid = 0;
            for (var m2 = 0; m2 < NC; m2++) {
              var km2 = m2 * W + x, g2 = cg[km2];
              if (g2 <= 0) continue;
              var cw = 2.5 + 5 * g2, e = (y - cy[km2]) / cw;
              if (e < -12 || e > 3) continue;   /* assez loin pour que la traînée d'écume s'efface sans bord net */
              var am = ca[km2] * g2;
              rid += Math.exp(-e * e) * am - Math.exp(-(e + 2.2) * (e + 2.2) / 2) * am * 0.45;
              var br = 0.22 + 0.78 * g2 * g2 + 0.2 * bc.st;
              F += (e > 0 ? Math.exp(-e * e * 1.5) : Math.exp(e / (0.9 + 1.4 * g2))) * br * ca[km2] * 1.2;
            }
            /* front de la vague qui monte sur le sable + bande d'écume au bord + mousse qui flotte sur toute la mer */
            var we = 3 + 6 * rise[x];
            F += Math.exp(-dd / we) * (0.62 + 0.45 * rise[x]) * amp[x];
            F += (0.2 + 0.25 * Math.exp(-dd / (Dsp * 0.8))) * (0.6 + 0.4 * wea) * (1 + 0.45 * bc.st) * (dd < Hfo ? 1 : Math.max(0, 1 - (dd - Hfo) / Dsp));
            TA[i4] = F; TA[i4 + 1] = l + rid * 20; TA[i4 + 2] = dx * ref + gx * oref; TA[i4 + 3] = dy * ref + gy * oref;
          } else { TA[i4] = 0; TA[i4 + 1] = 0; TA[i4 + 2] = 0; TA[i4 + 3] = 0; }
          var lh = 0;
          if (d > 0) { wet[i] = 1; hg[i] *= 0.8; dk[i] *= 0.8; }   /* la vague mouille et lisse le sable */
          else {
            var wv0 = wet[i] * dry, wb0 = (d + 1.5) / 1.5;    /* bord de la zone mouillée adouci (pas d'escalier) */
            wet[i] = wb0 > wv0 ? wb0 : wv0; dk[i] *= dryR;
            if (x > 0 && x < W - 1 && y > 0 && y < H - 1) lh = (hg[i + 1] - hg[i - 1] + hg[i + W] - hg[i - W]) * 40;
          }
          TB[i4] = wet[i]; TB[i4 + 1] = dk[i]; TB[i4 + 2] = lh; TB[i4 + 3] = spl[i];
          var v = spl[i]; spl[i] = v > 0.01 ? v * 0.72 : 0;     /* les gerbes disparaissent en un instant */
        }
      }

      /* 4. l'image : par la carte graphique en HD, sinon ici à la taille des cellules */
      var out = bc.img.data, bgh = bc.bgh, fzz = bc.fz, foR = (bc.fyS | 0) % H, foamK = B.foam, splK = B.splash || 0, mist = (B.mist || 0) * wea * wea;
      for (y = 0; y < H; y++) {
        var nzRow = (((y - foR) % H + H) % H) * W;
        for (x = 0; x < W; x++) {
          var i = y * W + x, i4 = i * 4, d = bc.sh[x] - y, o = i4, Rc, Gc, Bc;
          if (d > 0) {
            var sxp = (x + TA[i4 + 2]) | 0, syp = (y + TA[i4 + 3]) | 0;
            if (sxp < 0) sxp = 0; else if (sxp >= W) sxp = W - 1;
            if (syp < 0) syp = 0; else if (syp >= H) syp = H - 1;
            var bi = (syp * W + sxp) * 4, tw = 1 - Math.exp(-d / dep), al = 0.22 + 0.74 * tw;
            if (d < 1.5) al *= d / 1.5;
            Rc = bgh[bi] * 0.74 * (1 - al) + (sc[0] + (dc[0] - sc[0]) * tw) * al;
            Gc = bgh[bi + 1] * 0.74 * (1 - al) + (sc[1] + (dc[1] - sc[1]) * tw) * al;
            Bc = bgh[bi + 2] * 0.74 * (1 - al) + (sc[2] + (dc[2] - sc[2]) * tw) * al;
            var L = TA[i4 + 1], sp = L > 9 ? (L - 9) * 1.6 : 0;
            Rc += L * 0.7 + sp; Gc += L * 0.9 + sp; Bc += L * 1.1 + sp * 1.1;
            var Fv = TA[i4]; if (Fv > 0.75) Fv = 0.75 + (Fv - 0.75) * 0.2;   /* l'écume garde des trous même quand elle est épaisse */
            if (Fv > 0.02) {
              var nz = fzz[nzRow + x], f = (Fv * 1.2 - (1 - nz) * 1.15) / 0.38;
              if (f > 0) { if (f > 1) f = 1; f = f * f * (3 - 2 * f) * (0.74 + 0.26 * nz) * foamK * (d < 2 ? d / 2 : 1); if (f > 1) f = 1;
                Rc += (238 - Rc) * f; Gc += (243 - Gc) * f; Bc += (245 - Bc) * f; }
            }
            var spv = TB[i4 + 3];
            if (spv > 0.01) { var sf = (spv > 1 ? 1 : spv) * splK; Rc += (230 - Rc) * sf; Gc += (238 - Gc) * sf; Bc += (242 - Bc) * sf; }
            if (mist > 0) { Rc += (150 - Rc) * mist; Gc += (172 - Gc) * mist; Bc += (184 - Bc) * mist; }
          } else {
            var wv = TB[i4], dkv = TB[i4 + 1], mw = 0.34 * wv + 0.55 * dkv * (1 - 0.5 * wv), sl = 1 + TB[i4 + 2] / 140, gl = wv > 0.86 ? (wv - 0.86) * 7 : 0;
            Rc = bgh[o] * (1 - mw * 0.85) * sl + gl * 16; Gc = bgh[o + 1] * (1 - mw * 0.97) * sl + gl * 22; Bc = bgh[o + 2] * (1 - mw * 1.15) * sl + gl * 28;
          }
          out[o] = Rc; out[o + 1] = Gc; out[o + 2] = Bc; out[o + 3] = 255;
        }
      }
      ctx.putImageData(bc.img, 0, 0);
    }
    return { setEnv: setEnv, preload: preload, drop: drop, clear: clear, step: step, render: render, size: size, onSand: onSand,
      /* pour le crabe : bord de l'eau actuel et limite haute des vagues dans une colonne (en cellules) */
      surf: function () { return bc ? bc.snd : null; },
      beach: function () { return bc ? { sh: bc.sh, base: bc.base, run: H * cfg.beach.run, cell: cfg.cell } : null; } };
  }
  return { create: create };
})();
