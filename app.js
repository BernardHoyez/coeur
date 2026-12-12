(function () {
  'use strict';

  var canvas = document.getElementById('scene');
  var loader = document.getElementById('chargement');
  var consigne = document.getElementById('consigne');
  var bMode = document.getElementById('b-mode');
  var bBeat = document.getElementById('b-battement');
  var bReplay = document.getElementById('b-rejouer');

  /* ---------- Neige discrète en arrière-plan ---------- */
  (function neige() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var c = document.getElementById('snow');
    var ctx = c.getContext('2d');
    var flakes = [], W = 0, H = 0;
    function size() {
      W = c.width = window.innerWidth;
      H = c.height = window.innerHeight;
      var n = Math.round(Math.min(90, W * H / 12000));
      flakes = [];
      for (var i = 0; i < n; i++) {
        flakes.push({ x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() * 2, v: 8 + Math.random() * 22, d: Math.random() * 6.28 });
      }
    }
    var last = performance.now();
    function tick(now) {
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.v * dt;
        f.d += dt;
        f.x += Math.sin(f.d) * 10 * dt;
        if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, 6.2832);
        ctx.fill();
      }
      requestAnimationFrame(tick);
    }
    size();
    window.addEventListener('resize', size);
    requestAnimationFrame(tick);
  })();

  /* ---------- Scène three.js ---------- */
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  } catch (e) {
    loader.textContent = 'WebGL n’est pas disponible sur cet appareil.';
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.localClippingEnabled = true;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);

  scene.add(new THREE.AmbientLight(0xffffff, 0.4));
  var key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(2, 3, 4);
  scene.add(key);
  var rim = new THREE.DirectionalLight(0xff8fa3, 0.7);
  rim.position.set(-3, -1, -2);
  scene.add(rim);

  // Groupe orienté par le doigt ; le holder redresse l'axe z de l'équation vers le haut
  var group = new THREE.Group();
  var holder = new THREE.Group();
  holder.rotation.x = -Math.PI / 2;
  group.add(holder);
  scene.add(group);

  var plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), -1.5);

  var mesh = null, points = null;

  function construire() {
    var data = Heart.build(0.025);

    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    var mat = new THREE.MeshPhongMaterial({
      color: 0xd4122f,
      specular: 0xffb3c0,
      shininess: 90,
      side: THREE.DoubleSide,
      clippingPlanes: [plane]
    });
    mesh = new THREE.Mesh(geo, mat);
    holder.add(mesh);

    // Nuage de points : un point sur deux au centre des triangles
    var nTri = data.count / 3, pts = [];
    for (var t = 0; t < nTri; t += 2) {
      var o = t * 9;
      pts.push(
        (data.positions[o] + data.positions[o + 3] + data.positions[o + 6]) / 3,
        (data.positions[o + 1] + data.positions[o + 4] + data.positions[o + 7]) / 3,
        (data.positions[o + 2] + data.positions[o + 5] + data.positions[o + 8]) / 3
      );
    }
    var pgeo = new THREE.BufferGeometry();
    pgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    var pmat = new THREE.PointsMaterial({
      color: 0xff5577,
      size: 0.017,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.85,
      clippingPlanes: [plane]
    });
    points = new THREE.Points(pgeo, pmat);
    points.visible = false;
    holder.add(points);
  }

  /* ---------- Caméra / taille ---------- */
  var zoom = 1;
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    placeCamera();
  }
  function placeCamera() {
    var tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    var d = Math.max(1.5 / tanH, 1.45 / (tanH * camera.aspect)) * 1.3 / zoom;
    camera.position.set(0, 0.05, d);
    camera.lookAt(0, 0.05, 0);
  }
  window.addEventListener('resize', resize);

  /* ---------- Orientation initiale ---------- */
  var Q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.28, 0.55, 0));
  group.quaternion.copy(Q0);

  /* ---------- Rotation au doigt ---------- */
  var AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
  var qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  var pointers = new Map();
  var vx = 0, vy = 0;           // vitesses angulaires (rad/s)
  var lastInteraction = -1e9;
  var pinchDist = 0;

  function tourner(dx, dy) {
    qa.setFromAxisAngle(AY, dx);
    qb.setFromAxisAngle(AX, dy);
    group.quaternion.premultiply(qa).premultiply(qb).normalize();
  }

  function touche() {
    lastInteraction = performance.now();
    consigne.classList.add('cache');
  }

  canvas.addEventListener('pointerdown', function (e) {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    vx = vy = 0;
    if (pointers.size === 2) pinchDist = distPointeurs();
    touche();
  });

  canvas.addEventListener('pointermove', function (e) {
    var p = pointers.get(e.pointerId);
    if (!p) return;
    var now = performance.now();
    var dx = e.clientX - p.x, dy = e.clientY - p.y;
    var dt = Math.max(1, now - p.t) / 1000;
    p.x = e.clientX; p.y = e.clientY; p.t = now;

    if (pointers.size === 1) {
      var k = 0.0085;
      tourner(dx * k, dy * k);
      // lissage de la vitesse pour l'inertie
      vx = vx * 0.6 + (dx * k / dt) * 0.4;
      vy = vy * 0.6 + (dy * k / dt) * 0.4;
    } else if (pointers.size === 2) {
      var d = distPointeurs();
      if (pinchDist > 0) {
        zoom = Math.min(2.6, Math.max(0.6, zoom * d / pinchDist));
        placeCamera();
      }
      pinchDist = d;
    }
    touche();
  });

  function fin(e) {
    pointers.delete(e.pointerId);
    pinchDist = 0;
    if (pointers.size === 0) {
      // un doigt posé sans bouger ne doit pas lancer d'inertie
      if (performance.now() - lastInteraction > 80) vx = vy = 0;
    }
    touche();
  }
  canvas.addEventListener('pointerup', fin);
  canvas.addEventListener('pointercancel', fin);

  function distPointeurs() {
    var a = Array.from(pointers.values());
    return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
  }

  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    zoom = Math.min(2.6, Math.max(0.6, zoom * Math.exp(-e.deltaY * 0.0012)));
    placeCamera();
    touche();
  }, { passive: false });

  canvas.addEventListener('dblclick', function () {
    group.quaternion.copy(Q0);
    zoom = 1;
    vx = vy = 0;
    placeCamera();
  });

  /* ---------- Boutons ---------- */
  var modePoints = false;
  bMode.addEventListener('click', function () {
    modePoints = !modePoints;
    mesh.visible = !modePoints;
    points.visible = modePoints;
    bMode.textContent = modePoints ? 'Surface' : 'Nuage de points';
  });

  var battement = true;
  bBeat.addEventListener('click', function () {
    battement = !battement;
    bBeat.setAttribute('aria-pressed', String(battement));
  });

  var introStart = 0;
  function lancerIntro() { introStart = performance.now(); }
  bReplay.addEventListener('click', lancerIntro);

  /* ---------- Boucle d'animation ---------- */
  var INTRO_MS = 3400, C0 = -1.35, C1 = 1.6;
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  var last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    // construction progressive (balayage de bas en haut)
    var u = Math.min(1, (now - introStart) / INTRO_MS);
    plane.constant = C0 + (C1 - C0) * ease(u);

    // inertie puis rotation douce quand plus personne ne touche
    if (pointers.size === 0) {
      if (Math.abs(vx) > 0.02 || Math.abs(vy) > 0.02) {
        tourner(vx * dt, vy * dt);
        var f = Math.pow(0.04, dt); // amortissement
        vx *= f; vy *= f;
      } else if (now - lastInteraction > 2500) {
        tourner(0.28 * dt, 0);
      }
    }

    // battement de cœur (double pulsation)
    var s = 1;
    if (battement) {
      var ph = (now / 1000 % 1.3) / 1.3;
      var p1 = Math.exp(-Math.pow((ph - 0.08) / 0.05, 2));
      var p2 = 0.6 * Math.exp(-Math.pow((ph - 0.26) / 0.06, 2));
      s = 1 + 0.055 * (p1 + p2);
    }
    holder.scale.setScalar(s);

    renderer.render(scene, camera);
  }

  /* ---------- Démarrage ---------- */
  resize();
  setTimeout(function () {
    construire();
    loader.classList.add('fini');
    lancerIntro();
    requestAnimationFrame(frame);
  }, 60);

  /* ---------- Service worker ---------- */
  if ('serviceWorker' in navigator) {
    var recharge = false;
    var avaitControleur = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      // première installation : rien à recharger ; mise à jour : on affiche la nouvelle version
      if (!avaitControleur || recharge) return;
      recharge = true;
      location.reload();
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        reg.update();
      }).catch(function () {});
    });
  }
})();
