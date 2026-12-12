/*
 * Surface du cœur : (x² + 9/4 y² + z² − 1)³ − x² z³ − 9/80 y² z³ = 0
 * Extraction de la surface par « marching tetrahedra » (sans table, compact).
 * Intérieur : F < 0.
 */
(function (root) {
  'use strict';

  var K = 9 / 80;

  function F(x, y, z) {
    var s = x * x + 2.25 * y * y + z * z - 1;
    var z3 = z * z * z;
    return s * s * s - x * x * z3 - K * y * y * z3;
  }

  function grad(x, y, z, out) {
    var s = x * x + 2.25 * y * y + z * z - 1;
    var s2 = 3 * s * s;
    var z2 = z * z, z3 = z2 * z;
    out[0] = s2 * 2 * x - 2 * x * z3;
    out[1] = s2 * 4.5 * y - 2 * K * y * z3;
    out[2] = s2 * 2 * z - 3 * x * x * z2 - 3 * K * y * y * z2;
    return out;
  }

  // Sommets d'un cube et décomposition en 6 tétraèdres (diagonale 0-6)
  var CORNER = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
  var TETS = [[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]];

  /**
   * @param {number} step pas de la grille
   * @returns {{positions:Float32Array, normals:Float32Array, count:number}}
   */
  function build(step) {
    var x0 = -1.3, x1 = 1.3, y0 = -0.75, y1 = 0.75, z0 = -1.15, z1 = 1.45;
    var nx = Math.ceil((x1 - x0) / step) + 1;
    var ny = Math.ceil((y1 - y0) / step) + 1;
    var nz = Math.ceil((z1 - z0) / step) + 1;
    var field = new Float32Array(nx * ny * nz);
    var i, j, k;
    for (k = 0; k < nz; k++) for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      field[i + nx * (j + ny * k)] = F(x0 + i * step, y0 + j * step, z0 + k * step);
    }

    var pos = [];
    var cv = new Float64Array(8);
    var cp = new Float64Array(24);
    var g = [0, 0, 0];

    function edge(a, b, va, vb) {
      var t = va / (va - vb);
      return [
        cp[a*3]   + t * (cp[b*3]   - cp[a*3]),
        cp[a*3+1] + t * (cp[b*3+1] - cp[a*3+1]),
        cp[a*3+2] + t * (cp[b*3+2] - cp[a*3+2])
      ];
    }

    function tri(p, q, r) {
      // orientation : la normale géométrique doit suivre le gradient (vers l'extérieur)
      var mx = (p[0] + q[0] + r[0]) / 3, my = (p[1] + q[1] + r[1]) / 3, mz = (p[2] + q[2] + r[2]) / 3;
      grad(mx, my, mz, g);
      var ux = q[0]-p[0], uy = q[1]-p[1], uz = q[2]-p[2];
      var vx = r[0]-p[0], vy = r[1]-p[1], vz = r[2]-p[2];
      var nx_ = uy*vz - uz*vy, ny_ = uz*vx - ux*vz, nz_ = ux*vy - uy*vx;
      var d = nx_ * g[0] + ny_ * g[1] + nz_ * g[2];
      if (d < 0) { var t = q; q = r; r = t; }
      pos.push(p[0],p[1],p[2], q[0],q[1],q[2], r[0],r[1],r[2]);
    }

    for (k = 0; k < nz - 1; k++) for (j = 0; j < ny - 1; j++) for (i = 0; i < nx - 1; i++) {
      var neg = 0, c;
      for (c = 0; c < 8; c++) {
        var o = CORNER[c];
        var v = field[(i + o[0]) + nx * ((j + o[1]) + ny * (k + o[2]))];
        cv[c] = v;
        cp[c*3] = x0 + (i + o[0]) * step;
        cp[c*3+1] = y0 + (j + o[1]) * step;
        cp[c*3+2] = z0 + (k + o[2]) * step;
        if (v < 0) neg++;
      }
      if (neg === 0 || neg === 8) continue;

      for (var t = 0; t < 6; t++) {
        var T = TETS[t], ins = [], out = [];
        for (var m = 0; m < 4; m++) (cv[T[m]] < 0 ? ins : out).push(T[m]);
        var ni = ins.length;
        if (ni === 0 || ni === 4) continue;
        if (ni === 1) {
          tri(edge(ins[0], out[0], cv[ins[0]], cv[out[0]]),
              edge(ins[0], out[1], cv[ins[0]], cv[out[1]]),
              edge(ins[0], out[2], cv[ins[0]], cv[out[2]]));
        } else if (ni === 3) {
          tri(edge(out[0], ins[0], cv[out[0]], cv[ins[0]]),
              edge(out[0], ins[1], cv[out[0]], cv[ins[1]]),
              edge(out[0], ins[2], cv[out[0]], cv[ins[2]]));
        } else {
          var a = edge(ins[0], out[0], cv[ins[0]], cv[out[0]]);
          var b = edge(ins[0], out[1], cv[ins[0]], cv[out[1]]);
          var cc = edge(ins[1], out[1], cv[ins[1]], cv[out[1]]);
          var d = edge(ins[1], out[0], cv[ins[1]], cv[out[0]]);
          tri(a, b, cc);
          tri(a, cc, d);
        }
      }
    }

    var positions = new Float32Array(pos);
    var normals = new Float32Array(positions.length);
    var n = [0, 0, 0];
    for (var p = 0; p < positions.length; p += 3) {
      grad(positions[p], positions[p+1], positions[p+2], n);
      var len = Math.sqrt(n[0]*n[0] + n[1]*n[1] + n[2]*n[2]);
      if (len < 1e-7) { n[0] = positions[p]; n[1] = positions[p+1]; n[2] = positions[p+2]; len = Math.sqrt(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]) || 1; }
      normals[p] = n[0] / len; normals[p+1] = n[1] / len; normals[p+2] = n[2] / len;
    }
    return { positions: positions, normals: normals, count: positions.length / 3 };
  }

  var api = { F: F, grad: grad, build: build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Heart = api;
})(typeof window !== 'undefined' ? window : globalThis);
