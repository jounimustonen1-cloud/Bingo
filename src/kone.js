/* ============================================================
   ARPAKONE: 3D-kuula, pallojen fysiikka ja arvonnan näytös
   ============================================================ */
const BR = .124;                       // pallon säde, kun lasikuulan säde on 1
const T_STOP = 2600, T_PICK = 2700, T_TUBE = 3260, T_OUT = 4180;   // vaiheet ennen paljastusta (REVEAL)
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const ramp = (x, a, b) => clamp((x - a) / (b - a));
const smooth = t => t * t * (3 - 2 * t);
const outBack = t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const outCubic = t => 1 - (1 - t) ** 3;
const mix = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- pallojen fysiikka ---------- */
class Drum {
  constructor() {
    this.p = new Float32Array(225); this.v = new Float32Array(225); this.w = new Float32Array(225);
    this.q = new Float32Array(300); this.on = new Uint8Array(75); this.shade = new Float32Array(75).fill(1);
    this.queue = []; this.wait = 0; this.hits = [];     // hits: törmäysten voima ja paikka ääniä varten
    this.face = new Float32Array(300);
    for (let i = 0; i < 75; i++) {     // levossa numerot kääntyvät suunnilleen katsojaan päin
      const e = new THREE.Euler((Math.random() - .5) * .9, (Math.random() - .5) * .9, (Math.random() - .5) * 1.5);
      const q = new THREE.Quaternion().setFromEuler(e); this.face.set([q.x, q.y, q.z, q.w], i * 4);
      this.q.set([q.x, q.y, q.z, q.w], i * 4);
    }
  }
  want(list) {                         // mitkä pallot kuuluvat kuulaan
    const set = new Set(list); let add = [];
    for (let i = 0; i < 75; i++) {
      if (!set.has(i + 1)) this.on[i] = 0;
      else if (!this.on[i]) add.push(i);
    }
    this.queue = add.sort(() => Math.random() - .5);
  }
  spawn() {
    const i = this.queue.pop(), a = i * 3; if (this.on[i]) return;
    this.on[i] = 1;
    this.p[a] = (Math.random() - .5) * .5; this.p[a + 1] = .66; this.p[a + 2] = (Math.random() - .5) * .5;
    this.v[a] = (Math.random() - .5) * 1.5; this.v[a + 1] = -2; this.v[a + 2] = (Math.random() - .5) * 1.5;
    this.w[a] = Math.random() * 8 - 4; this.w[a + 1] = Math.random() * 8 - 4;
  }
  step(dt, om, stir) {
    if (this.queue.length && (this.wait -= dt) <= 0) { this.spawn(); this.wait = .022; }
    const { p, v, w, on, q, shade } = this, live = [], lim = 1 - BR, d2 = 4 * BR * BR;
    for (let i = 0; i < 75; i++) if (on[i]) live.push(i * 3);
    for (const a of live) {
      v[a + 1] -= 15 * dt;
      if (stir > .01) {
        const x = p[a], y = p[a + 1], z = p[a + 2], k = stir * (y * y + z * z) * 3.2 * dt, j = stir * 34 * dt;
        v[a + 1] += (-om * z - v[a + 1]) * k; v[a + 2] += (om * y - v[a + 2]) * k;
        // ilmasuihku pohjalta nostaa pallot lentoon
        const jet = Math.exp(-(x * x + z * z) * 5) * (y < .1 ? 1 : .25);
        v[a + 1] += stir * 46 * jet * dt * (.6 + Math.random() * .8);
        v[a] += (Math.random() - .5) * j; v[a + 1] += (Math.random() - .5) * j; v[a + 2] += (Math.random() - .5) * j;
      }
      const f = 1 - .5 * dt; v[a] *= f; v[a + 1] *= f; v[a + 2] *= f;
      p[a] += v[a] * dt; p[a + 1] += v[a + 1] * dt; p[a + 2] += v[a + 2] * dt;
    }
    const shadow = this.sh || (this.sh = new Float32Array(75)); shadow.fill(0);
    for (let s = 0; s < 2; s++) for (let i = 0; i < live.length; i++) for (let j = i + 1, a = live[i]; j < live.length; j++) {
      const b = live[j], dx = p[b] - p[a], dy = p[b + 1] - p[a + 1];
      if (dx > 2 * BR || dx < -2 * BR || dy > 2 * BR || dy < -2 * BR) continue;
      const dz = p[b + 2] - p[a + 2], r2 = dx * dx + dy * dy + dz * dz;
      if (r2 >= d2 || r2 < 1e-9) continue;
      const r = Math.sqrt(r2), nx = dx / r, ny = dy / r, nz = dz / r, push = (2 * BR - r) * .48;
      p[a] -= nx * push; p[a + 1] -= ny * push; p[a + 2] -= nz * push;
      p[b] += nx * push; p[b + 1] += ny * push; p[b + 2] += nz * push;
      if (ny > 0) shadow[a / 3] += ny; else shadow[b / 3] -= ny;
      const vx = v[b] - v[a], vy = v[b + 1] - v[a + 1], vz = v[b + 2] - v[a + 2], vn = vx * nx + vy * ny + vz * nz;
      if (vn < 0) {
        const e = vn < -.7 ? .72 : 0, m = -(1 + e) * vn * .5;
        v[a] -= nx * m; v[a + 1] -= ny * m; v[a + 2] -= nz * m; v[b] += nx * m; v[b + 1] += ny * m; v[b + 2] += nz * m;
        // liukukitka pyörittää palloja
        const tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz, c = .06;
        v[a] += tx * c; v[a + 1] += ty * c; v[a + 2] += tz * c; v[b] -= tx * c; v[b + 1] -= ty * c; v[b + 2] -= tz * c;
        const s1 = .12 / BR, wx = (ny * tz - nz * ty) * s1, wy = (nz * tx - nx * tz) * s1, wz = (nx * ty - ny * tx) * s1;
        w[a] += wx; w[a + 1] += wy; w[a + 2] += wz; w[b] += wx; w[b + 1] += wy; w[b + 2] += wz;
        if (vn < -1.5 && this.hits.length < 60) this.hits.push([-vn, p[a], 0]);
      }
    }
    for (const a of live) {
      const r = Math.hypot(p[a], p[a + 1], p[a + 2]);
      if (r > lim) {
        const nx = p[a] / r, ny = p[a + 1] / r, nz = p[a + 2] / r;
        p[a] = nx * lim; p[a + 1] = ny * lim; p[a + 2] = nz * lim;
        const vn = v[a] * nx + v[a + 1] * ny + v[a + 2] * nz;
        if (vn > 0) { const m = (vn > .8 ? 1.62 : 1) * vn; v[a] -= nx * m; v[a + 1] -= ny * m; v[a + 2] -= nz * m; if (vn > 1.6 && this.hits.length < 60) this.hits.push([vn, p[a], 1]); }
        const sx = v[a], sy = v[a + 1] + om * nz, sz = v[a + 2] - om * ny, c = 2.2 * dt;   // liuku seinää vasten
        v[a] -= sx * c; v[a + 1] -= sy * c; v[a + 2] -= sz * c;
        const g = Math.min(1, 14 * dt);
        w[a] += ((ny * sz - nz * sy) / BR - w[a]) * g; w[a + 1] += ((nz * sx - nx * sz) / BR - w[a + 1]) * g; w[a + 2] += ((nx * sy - ny * sx) / BR - w[a + 2]) * g;
      }
      const i = a / 3, o = i * 4, speed = Math.hypot(v[a], v[a + 1], v[a + 2]);
      let x = q[o], y = q[o + 1], z = q[o + 2], W = q[o + 3]; const h = dt * .5, ax = w[a], ay = w[a + 1], az = w[a + 2];
      const nx = x + h * (ax * W + ay * z - az * y), ny = y + h * (ay * W + az * x - ax * z), nz = z + h * (az * W + ax * y - ay * x), nw = W - h * (ax * x + ay * y + az * z);
      x = nx; y = ny; z = nz; W = nw;
      if (speed < .5) {
        const F = this.face, s = x * F[o] + y * F[o + 1] + z * F[o + 2] + W * F[o + 3] < 0 ? -1 : 1, t = (.5 - speed) * 3.4 * dt;
        x += (F[o] * s - x) * t; y += (F[o + 1] * s - y) * t; z += (F[o + 2] * s - z) * t; W += (F[o + 3] * s - W) * t;
        w[a] *= 1 - 5 * dt; w[a + 1] *= 1 - 5 * dt; w[a + 2] *= 1 - 5 * dt;
      }
      const l = 1 / Math.hypot(x, y, z, W); q[o] = x * l; q[o + 1] = y * l; q[o + 2] = z * l; q[o + 3] = W * l;
      shade[i] += (1 / (1 + .34 * shadow[i]) - shade[i]) * Math.min(1, 9 * dt);
    }
  }
}

/* ---------- pallon pinta: pyöreä valkoinen täplä ja numero ---------- */
function paintBall(g, x, y, w, h, n, big) {
  const c = COLORS[col(n)], deg = w / 360, cy = y + h / 2;
  const spot = (cx, rho) => {
    g.beginPath();
    for (let i = 0; i <= 48; i++) {
      const t = i / 48 * Math.PI * 2, r = rho * Math.PI / 180;
      const lat = Math.asin(Math.sin(r) * Math.sin(t)), lon = Math.atan2(Math.sin(r) * Math.cos(t), Math.cos(r));
      g.lineTo(cx + lon * 180 / Math.PI * deg, cy - lat * 180 / Math.PI * deg);
    }
  };
  g.fillStyle = c; g.fillRect(x, y, w, h);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const u of [.25, .75]) {
    const cx = x + w * u;
    spot(cx, big ? 53 : 41); g.fillStyle = 'rgba(0,0,0,.2)'; g.fill();
    spot(cx, big ? 51.5 : 39); g.fillStyle = '#fffdf6'; g.fill();
    if (big) {
      spot(cx, 47.5); g.lineWidth = deg * 1.5; g.strokeStyle = c; g.stroke();
      g.fillStyle = '#12143d';
      g.font = `900 ${deg * 23}px Rubik, system-ui, sans-serif`; g.fillText(letter(n), cx, cy - deg * 27);
      g.font = `900 ${deg * 50}px Rubik, system-ui, sans-serif`; g.fillText(n, cx, cy + deg * 9);
    } else {
      g.fillStyle = '#12143d'; g.font = `900 ${deg * 45}px Rubik, system-ui, sans-serif`; g.fillText(n, cx, cy + deg * 2.5);
    }
  }
}

/* ---------- varjostimet ---------- */
const VS_VIEW = `varying vec3 vN, vP; varying vec2 vUv;
void main(){ vec4 p = modelViewMatrix*vec4(position,1.); vP = p.xyz; vUv = uv; vN = normalize(normalMatrix*normal); gl_Position = projectionMatrix*p; }`;

const FS_BACK = `precision highp float;
uniform vec2 uRes, uC, uH; uniform float uS, uT, uSpin, uHit, uHold, uTense, uWin;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec2 px = gl_FragCoord.xy, uv = px/uRes, p = (px-uC)/uS, h = (px-uH)/uS;
  vec3 c = mix(mix(vec3(.045,.040,.190),vec3(.085,.050,.245),smoothstep(0.,.35,uv.y)), vec3(.170,.075,.345), smoothstep(-3.4,-1.3,p.y));
  c = mix(c, vec3(.055,.062,.235), smoothstep(-1.3,1.7,p.y));
  float d = length(p*vec2(.86,1.));
  c += vec3(.09,.25,.66)*exp(-d*d*.62)*(.62+.55*uSpin);
  c += vec3(.36,.10,.52)*exp(-dot(p-vec2(0.,-1.75),p-vec2(0.,-1.75))*.42)*.42;
  float a = atan(p.y,p.x), r1 = pow(.5+.5*sin(a*8.+uT*.22),3.)*pow(.5+.5*sin(a*5.-uT*.15+1.3),2.);
  c += vec3(.22,.42,.95)*r1*exp(-d*.62)*(.24+.55*uSpin);
  float ah = atan(h.y,h.x)+uT*.13, r2 = pow(.5+.5*sin(ah*11.),2.5)*(.65+.35*sin(ah*4.-uT*.3));
  c += vec3(1.,.66,.20)*(r2*exp(-length(h)*.72)*.62+exp(-dot(h,h)*1.1)*.34)*uHold;
  c += vec3(1.,.80,.46)*exp(-length(h)*.8)*uHit;
  c += vec3(.62,.05,.20)*uTense*(.10+.07*sin(uT*5.2))*smoothstep(.2,1.,length(uv-.5)*1.5);
  c += vec3(.55,.34,.06)*uWin*(.20+.05*sin(uT*2.))*smoothstep(1.,.1,uv.y);
  vec2 g = floor(px/uS*2.6+vec2(0.,-uT*.05)), f = fract(px/uS*2.6+vec2(0.,-uT*.05))-.5; float s = hash(g);
  c += vec3(.55,.70,1.)*step(.86,s)*exp(-dot(f-(vec2(hash(g+3.),hash(g+7.))-.5)*.7,f-(vec2(hash(g+3.),hash(g+7.))-.5)*.7)*520.)*(.35+.35*sin(uT*(1.+s*2.)+s*40.));
  c += (hash(px)-.5)/180.;
  gl_FragColor = vec4(c,1.);
}`;

const FS_GLASS = `precision highp float; varying vec3 vN, vP; uniform float uT, uSpin, uSide;
float box(float v, float a, float b, float s){ return smoothstep(a-s,a+s,v)*(1.-smoothstep(b-s,b+s,v)); }
void main(){
  vec3 V = normalize(-vP), N = normalize(vN)*uSide; float f = 1.-clamp(dot(N,V),0.,1.);
  float rim = pow(f,2.7), a = atan(N.y,N.x), r = length(N.xy);
  vec3 tint = mix(vec3(.25,.80,1.), vec3(.66,.42,1.), smoothstep(-.7,.8,N.x-.4*N.y));
  vec3 c = tint*rim*(.80+.55*uSpin+.10*sin(uT*9.+a*3.)*uSpin); float k = rim*.20;
  if(uSide>0.){
    float w = box(r,.66,.84,.025)*box(a,1.85,2.72,.05); w *= .55+.45*smoothstep(.62,.86,r);
    float w2 = box(r,.88,.93,.02)*box(a,-1.05,-.42,.08);
    float top = box(r,.50,.57,.02)*box(a,1.95,2.35,.05);
    c += vec3(.86,.95,1.)*(w*.62+w2*.40+top*.35); k += w*.25;
  } else { c *= .5; k *= .5; }
  gl_FragColor = vec4(c,k);
}`;

const FS_TUBE = `precision highp float; varying vec3 vN, vP; varying vec2 vUv; uniform float uT, uHead, uOn;
void main(){
  vec3 V = normalize(-vP), N = normalize(vN); float f = 1.-abs(dot(N,V)), rim = pow(f,2.1);
  float hl = smoothstep(.55,.72,N.y)*(1.-smoothstep(.86,.95,N.y));
  float x = vUv.x-uHead, head = exp(-x*x*60.), tail = step(x,0.)*exp(x*3.2);
  float flow = .7+.3*sin(vUv.x*46.-uT*16.);
  vec3 c = vec3(.62,.80,1.)*(rim*.75+hl*.45);
  c += (vec3(1.,.86,.52)*head*1.25+vec3(1.,.62,.16)*tail*.85*flow)*uOn*(.45+.75*rim+.4*(1.-f));
  c += vec3(1.,.66,.22)*(.10+.16*rim);
  gl_FragColor = vec4(c, rim*.28+.05+uOn*(head*.35+tail*.18));
}`;

const FS_SHELL = `precision highp float; varying vec3 vN, vP; uniform float uT, uA;
void main(){
  vec3 V = normalize(-vP), N = normalize(vN); float f = 1.-clamp(dot(N,V),0.,1.), rim = pow(f,2.4);
  vec3 rain = .55+.45*cos(6.2832*(f*1.15+N.y*.35-N.x*.2+uT*.10+vec3(0.,.33,.67)));
  float r = length(N.xy), a = atan(N.y,N.x);
  float w = smoothstep(.70,.74,r)*(1.-smoothstep(.84,.88,r))*smoothstep(1.7,1.85,a)*(1.-smoothstep(2.6,2.8,a));
  vec3 c = rain*rim*1.15+vec3(1.)*w*.7;
  gl_FragColor = vec4(c*uA,(rim*.25+w*.3)*uA);
}`;

const FS_RING = `precision highp float; varying vec2 vUv; uniform float uA, uW; uniform vec3 uCol;
void main(){ float r = length(vUv-.5)*2., x = (r-.86)/uW; float a = exp(-x*x)*uA*smoothstep(1.,.93,r); gl_FragColor = vec4(uCol*a,0.); }`;

const FS_BOLT = `precision highp float; varying vec2 vUv; uniform float uA; uniform vec3 uCol;
void main(){ float v = abs(vUv.y-.5)*2., g = pow(1.-v,2.6), k = smoothstep(.80,.97,1.-v), e = smoothstep(0.,.06,vUv.x)*smoothstep(1.,.7,vUv.x);
  gl_FragColor = vec4((uCol*g*1.05+vec3(1.)*k)*uA*e,0.); }`;

/* ---------- itse kone ---------- */
class Machine {
  constructor(canvas) {
    const T = THREE, r = this.gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
    r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
    this.dpr = Math.min(devicePixelRatio || 1, 2); this.t = 0; this.slow = 0;
    const s = this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(26, 1, .1, 60);
    this.D = 9.4; this.spin = 0; this.angle = 0; this.shake = 0; this.hit = 0; this.hold = 0; this.tense = 0; this.win = 0;
    this.view = null; this.drum = new Drum(); this.acc = 0; this.key = null; this.pick = null; this.events = [];

    s.environment = this.studio();
    const key = new T.DirectionalLight(0xfff0da, 2.1); key.position.set(-2.5, 5, 6); s.add(key);
    s.add(new T.HemisphereLight(0x8fb4ff, 0x4a1f7a, .75));
    const cyan = this.cyan = new T.PointLight(0x35c8ff, 14, 9, 1.6); cyan.position.set(-2.4, .8, -1.2); s.add(cyan);
    const mag = new T.PointLight(0xb14bff, 12, 9, 1.6); mag.position.set(2.5, -.2, -1.2); s.add(mag);
    const gold = this.gold = new T.PointLight(0xffb545, 0, 7, 1.5); s.add(gold);

    this.back(); this.metal(); this.balls(); this.glass(); this.bolts(); this.star(); this.sparks();
    this.resize();
  }
  studio() {                            // valohuone, joka heijastuu messingistä ja palloista
    const T = THREE, s = new T.Scene(); s.background = new T.Color(0x070822);
    const lamp = (w, h, x, y, z, c, i) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    lamp(7, 3.2, -1, 7, 3, 0xffeccb, 7); lamp(2.2, 7, -7, 1, 1, 0x9adfff, 3.4); lamp(2.2, 7, 7, .5, 0, 0xd6a4ff, 3);
    lamp(1.5, 5, -3.6, 2, 7, 0xffffff, 3.2); lamp(9, 2, 0, -6, 2, 0x5b2fd6, 1.6); lamp(3, 1.2, 4, 3.4, 6, 0xffd9a0, 3);
    lamp(12, 2.6, 0, 3.2, -7, 0xffc27a, 2.2); lamp(5, 1.4, 1.5, -1.5, 8, 0xffb46b, 1.1);
    const pm = new T.PMREMGenerator(this.gl), rt = pm.fromScene(s, .025); pm.dispose(); return rt.texture;
  }
  back() {
    const T = THREE, u = this.bu = { uRes: { value: new T.Vector2() }, uC: { value: new T.Vector2() }, uH: { value: new T.Vector2() } };
    for (const k of ['uS', 'uT', 'uSpin', 'uHit', 'uHold', 'uTense', 'uWin']) u[k] = { value: 0 };
    const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'void main(){ gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: FS_BACK }));
    m.frustumCulled = false; m.renderOrder = -10; this.scene.add(m);
  }
  metal() {
    const T = THREE, s = this.scene;
    const brass = new T.MeshStandardMaterial({ color: 0xe6a748, metalness: 1, roughness: .22, envMapIntensity: 1.25 });
    const bronze = new T.MeshStandardMaterial({ color: 0xa9693a, metalness: .92, roughness: .36, envMapIntensity: 1.25 });
    const wood = new T.MeshStandardMaterial({ color: 0x7a3b1d, metalness: .1, roughness: .35 });
    const add = (g, m, to = s) => { const o = new T.Mesh(g, m); to.add(o); return o; };
    const cage = this.cage = new T.Group(); s.add(cage);
    const R = 1.075;
    for (let i = 0; i < 4; i++) { const o = add(new T.TorusGeometry(R, .021, 10, 110), brass, cage); o.rotation.x = i * Math.PI / 4; }
    for (const x of [-.56, 0, .56]) { const o = add(new T.TorusGeometry(Math.sqrt(R * R - x * x), x ? .015 : .021, 10, 96), brass, cage); o.rotation.y = Math.PI / 2; o.position.x = x; }
    const nut = new T.InstancedMesh(new T.SphereGeometry(.042, 14, 10), brass, 24), M = new T.Matrix4(); let n = 0;
    for (const x of [-.56, 0, .56]) for (let i = 0; i < 8; i++) { const q = Math.sqrt(R * R - x * x), a = i * Math.PI / 4; nut.setMatrixAt(n++, M.makeTranslation(x, Math.cos(a) * q, Math.sin(a) * q)); }
    cage.add(nut);
    const turn = (pts, m, to) => { const o = add(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 48), m, to); o.rotation.z = -Math.PI / 2; return o; };
    // navat: vasen on auki putkeen, oikealla kampi
    turn([[.20, -1.28], [.30, -1.26], [.31, -1.16], [.38, -1.12], [.38, -1.05], [.30, -1.0], [.20, -.99], [.20, -1.28]], brass, s);
    turn([[0, 1.0], [.36, 1.0], [.37, 1.08], [.27, 1.13], [.25, 1.22], [.17, 1.25], [.15, 1.42], [0, 1.43]], brass, cage);
    const arm = add(new T.CapsuleGeometry(.052, .52, 6, 14), brass, cage); arm.position.set(1.4, -.27, 0);
    add(new T.SphereGeometry(.09, 18, 14), brass, cage).position.set(1.4, 0, 0);
    add(new T.SphereGeometry(.08, 18, 14), brass, cage).position.set(1.4, -.55, 0);
    const grip = add(new T.CapsuleGeometry(.078, .24, 8, 18), wood, cage); grip.rotation.z = Math.PI / 2; grip.position.set(1.66, -.55, 0);
    // jalusta
    const cradle = add(new T.TorusGeometry(1.3, .062, 14, 80, Math.PI), bronze); cradle.rotation.z = Math.PI;
    add(new T.TorusGeometry(1.3, .024, 10, 80, Math.PI), brass).rotation.z = Math.PI; s.children[s.children.length - 1].position.z = .055;
    for (const x of [-1.3, 1.3]) add(new T.SphereGeometry(.1, 18, 14), brass).position.set(x, -.02, 0);
    const base = [[0, -1.26], [.13, -1.27], [.16, -1.33], [.11, -1.40], [.15, -1.47], [.34, -1.52], [.62, -1.56], [.88, -1.60], [.96, -1.66], [.96, -1.74], [1.04, -1.76], [1.04, -1.82], [0, -1.82]];
    // sorvattu pronssi: kiilto kulkee sektoreina jalustan ympäri, varjo kuulan alla
    const bc = document.createElement('canvas'); bc.width = 1024; bc.height = 128; const bg = bc.getContext('2d'), sheen = bg.createLinearGradient(0, 0, 1024, 0);
    [[0, .30], [.08, .62], [.15, .28], [.27, .95], [.36, .34], [.5, .22], [.6, .5], [.68, .24], [.8, .78], [.9, .30], [1, .30]].forEach(([p, l]) => sheen.addColorStop(p, `rgb(${255 * l | 0},${176 * l | 0},${112 * l | 0})`));
    bg.fillStyle = sheen; bg.fillRect(0, 0, 1024, 128); const dark = bg.createLinearGradient(0, 0, 0, 128);
    dark.addColorStop(0, 'rgba(14,4,22,.35)'); dark.addColorStop(.42, 'rgba(14,4,22,.18)'); dark.addColorStop(1, 'rgba(14,4,22,.86)'); bg.fillStyle = dark; bg.fillRect(0, 0, 1024, 128);
    for (let i = 0; i < 90; i++) { bg.fillStyle = `rgba(${Math.random() < .5 ? '255,220,170' : '0,0,0'},${Math.random() * .07})`; bg.fillRect(0, Math.random() * 128, 1024, 1); }
    const bt = new T.CanvasTexture(bc); bt.colorSpace = T.SRGBColorSpace; bt.wrapS = T.RepeatWrapping;
    add(new T.LatheGeometry(base.map(p => new T.Vector2(...p)), 72), new T.MeshStandardMaterial({ map: bt, metalness: .55, roughness: .38, envMapIntensity: .8 }));
    for (const [r0, y, w] of [[.955, -1.665, .02], [1.035, -1.765, .018], [.36, -1.525, .016]]) { const o = add(new T.TorusGeometry(r0, w, 8, 90), brass); o.rotation.x = Math.PI / 2; o.position.y = y; }
    // lattia: hehku ja varjo
    const floor = add(new T.CircleGeometry(3.4, 64), new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: VS_VIEW,
      fragmentShader: `varying vec2 vUv; varying vec3 vN, vP; void main(){ float r = length(vUv-.5)*2.; float glow = exp(-r*r*5.)*.55; float sh = smoothstep(.42,.27,r); vec3 c = mix(vec3(.36,.18,.78),vec3(.16,.34,.92),smoothstep(0.,.8,r)); gl_FragColor = vec4(mix(c,vec3(.02,.015,.08),sh), max(glow*(1.-sh),sh*.75)); }` }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -1.825; floor.renderOrder = -5;
    // putki
    const P = (...a) => new T.Vector3(...a);
    this.path = new T.CatmullRomCurve3([P(-1.02, 0, 0), P(-1.3, .02, .02), P(-1.66, -.12, .09), P(-1.86, -.52, .24), P(-1.72, -1.0, .46), P(-1.28, -1.32, .72), P(-.78, -1.42, .95)]);
    const tu = this.tu = { uT: { value: 0 }, uHead: { value: -1 }, uOn: { value: 0 } };
    const tube = add(new T.TubeGeometry(this.path, 90, .182, 24), new T.ShaderMaterial({ uniforms: tu, vertexShader: VS_VIEW, fragmentShader: FS_TUBE, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
    tube.renderOrder = 6; this.rings = [];
    for (const u of [.1, .42, .72, .985]) {
      const m = brass.clone(), o = add(new T.TorusGeometry(.198, u > .9 ? .042 : .032, 12, 40), m); m.emissive = new T.Color(0xff9a1e); m.emissiveIntensity = 0;
      o.position.copy(this.path.getPointAt(u)); o.lookAt(o.position.clone().add(this.path.getTangentAt(u))); this.rings.push([u, m]);
    }
  }
  balls() {
    const T = THREE, W = 3840, H = 640, c = document.createElement('canvas'); c.width = W; c.height = H; this.atlas = c;
    const tex = this.atlasTex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4; this.paint();
    const geo = new T.SphereGeometry(BR, 26, 18), cell = new Float32Array(150);
    for (let i = 0; i < 75; i++) { cell[i * 2] = (i % 15) / 15; cell[i * 2 + 1] = 1 - ((i / 15 | 0) + 1) / 5; }
    geo.setAttribute('aCell', new T.InstancedBufferAttribute(cell, 2));
    this.glow = new T.InstancedBufferAttribute(new Float32Array(75), 1); this.shade = new T.InstancedBufferAttribute(this.drum.shade, 1);
    geo.setAttribute('aGlow', this.glow); geo.setAttribute('aShade', this.shade);
    const m = new T.MeshStandardMaterial({ map: tex, roughness: .16, metalness: 0, envMapIntensity: .95 });
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell; attribute float aGlow, aShade; varying float vGlow, vShade;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv*vec2(1./15.,.2)+aCell; vGlow = aGlow; vShade = aShade;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow, vShade;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vShade;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.,.62,.16)*vGlow;');
    };
    const im = this.im = new T.InstancedMesh(geo, m, 75); im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.frustumCulled = false; this.scene.add(im);
  }
  paint() {
    const g = this.atlas.getContext('2d');
    for (let i = 0; i < 75; i++) paintBall(g, (i % 15) * 256, (i / 15 | 0) * 128, 256, 128, i + 1, false);
    this.atlasTex.needsUpdate = true; this.face = 0;
  }
  glass() {
    const T = THREE, g = new T.SphereGeometry(1.03, 64, 44); this.gu = [];
    for (const [side, order] of [[-1, 2], [1, 5]]) {
      const u = { uT: { value: 0 }, uSpin: { value: 0 }, uSide: { value: side } }; this.gu.push(u);
      const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: u, vertexShader: VS_VIEW, fragmentShader: FS_GLASS, side: side < 0 ? T.BackSide : T.FrontSide, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
      m.renderOrder = order; this.scene.add(m);
    }
  }
  bolts() {
    const T = THREE, SEG = 20; this.arcs = [];
    for (let b = 0; b < 8; b++) {
      const g = new T.BufferGeometry(), uv = [], ix = [];
      for (let i = 0; i <= SEG; i++) { uv.push(i / SEG, 0, i / SEG, 1); if (i < SEG) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
      g.setAttribute('position', new T.BufferAttribute(new Float32Array((SEG + 1) * 6), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
      const u = { uA: { value: 0 }, uCol: { value: new T.Color(b % 4 === 3 ? 0xffa63a : 0x2fb4ff) } };
      const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: u, vertexShader: VS_VIEW.replace('normalize(normalMatrix*normal)', 'vec3(0.)'), fragmentShader: FS_BOLT, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor }));
      m.frustumCulled = false; m.renderOrder = 4; m.visible = false; this.scene.add(m); this.arcs.push({ m, u, SEG, life: 0, next: Math.random() * .3 });
    }
  }
  zap(b, i) {
    // Kaari kulkee lasin pintaa pitkin navasta kohti satunnaista pistettä, kuten plasmapallossa.
    const T = THREE, left = i % 2 ? -1 : 1, R = i < 5 ? 1.05 : 1.13, A = new T.Vector3(left * .97, (Math.random() - .5) * .3, .22).normalize(), B = new T.Vector3();
    const reach = .5 + Math.random() * 1.15, dir = (Math.random() - .5) * 2.3; B.set(left * Math.cos(reach), Math.sin(reach) * Math.sin(dir), Math.sin(reach) * Math.cos(dir)).normalize();
    const p = b.m.geometry.attributes.position, C = this.cam.position, side = new T.Vector3(), P = new T.Vector3(), N = new T.Vector3(), L = new T.Vector3(), V = new T.Vector3();
    const pts = []; let o1 = 0, o2 = 0; const across = new T.Vector3().crossVectors(A, B).normalize();
    for (let k = 0; k <= b.SEG; k++) {
      const t = k / b.SEG, env = Math.sin(Math.PI * Math.min(1, t * 1.15)) + t * .5; o1 = o1 * .66 + (Math.random() - .5) * .19; o2 = o2 * .6 + (Math.random() - .5) * .05;
      pts.push(P.copy(A).lerp(B, t).addScaledVector(across, o1 * env).normalize().multiplyScalar(R + o2 * env).clone());
    }
    const w = i < 5 ? .125 : .085;
    pts.forEach((q, k) => {
      L.copy(pts[Math.min(k + 1, b.SEG)]).sub(pts[Math.max(k - 1, 0)]); side.crossVectors(L, V.copy(C).sub(q)).normalize().multiplyScalar(w * (1 - k / b.SEG * .6));
      p.setXYZ(k * 2, q.x - side.x, q.y - side.y, q.z - side.z); p.setXYZ(k * 2 + 1, q.x + side.x, q.y + side.y, q.z + side.z);
    });
    p.needsUpdate = true; b.life = b.max = .12 + Math.random() * .16; b.m.visible = true;
  }
  star() {                              // iso pallo, joka lentää kohti katsojaa
    const T = THREE, c = document.createElement('canvas'); c.width = 1024; c.height = 512; this.heroCanvas = c;
    const tex = this.heroTex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const h = this.hero = new T.Group(); h.visible = false; this.scene.add(h);
    this.heroBall = new T.Mesh(new T.SphereGeometry(1, 56, 40), new T.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .42, roughness: .34, metalness: 0, envMapIntensity: .42 })); h.add(this.heroBall);
    const gu = this.su = { uT: { value: 0 }, uA: { value: 1 } };
    const shell = this.shell = new T.Mesh(new T.SphereGeometry(1.13, 56, 40), new T.ShaderMaterial({ uniforms: gu, vertexShader: VS_VIEW, fragmentShader: FS_SHELL, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor })); shell.renderOrder = 12; h.add(shell);
    const dot = document.createElement('canvas'); dot.width = dot.height = 128; const g = dot.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.22, 'rgba(255,255,255,.55)'); gr.addColorStop(.55, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const glowTex = new T.CanvasTexture(dot), spr = (c, o) => { const m = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: c, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, toneMapped: false })); m.renderOrder = o; this.scene.add(m); return m; };
    this.halo = spr(0xffb030, 7); this.comet = spr(0xffc860, 8); this.flash = spr(0xfff0cf, 14); this.flash.material.depthTest = false;
    this.waves = [0, 1].map(i => { const u = { uA: { value: 0 }, uW: { value: .05 }, uCol: { value: new T.Color(i ? 0x59d8ff : 0xffcf6a) } };
      const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: u, vertexShader: VS_VIEW, fragmentShader: FS_RING, transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor })); m.renderOrder = 13; m.visible = false; this.scene.add(m); return { m, u, t: 9 }; });
  }
  sparks() {
    const T = THREE, N = 520; const g = new T.BufferGeometry();
    this.sp = { N, i: 0, p: new Float32Array(N * 3), v: new Float32Array(N * 3), c: new Float32Array(N * 4), s: new Float32Array(N), life: new Float32Array(N), max: new Float32Array(N).fill(1), g: new Float32Array(N), k: new Float32Array(N) };
    g.setAttribute('position', new T.BufferAttribute(this.sp.p, 3)); g.setAttribute('aC', new T.BufferAttribute(this.sp.c, 4)); g.setAttribute('aS', new T.BufferAttribute(this.sp.s, 1));
    const u = this.pu = { uK: { value: 100 } };
    const m = new T.Points(g, new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor,
      vertexShader: 'attribute vec4 aC; attribute float aS; varying vec4 vC; uniform float uK; void main(){ vC = aC; vec4 p = modelViewMatrix*vec4(position,1.); gl_PointSize = max(1.,aS*uK/-p.z); gl_Position = projectionMatrix*p; }',
      fragmentShader: 'varying vec4 vC; void main(){ float d = length(gl_PointCoord-.5)*2., a = pow(max(0.,1.-d),2.4); gl_FragColor = vec4((vC.rgb*a+vec3(1.)*pow(a,5.)*.6)*vC.a,0.); }' }));
    m.frustumCulled = false; m.renderOrder = 11; this.scene.add(m); this.points = m;
  }
  spark(p, v, life, size, color, grav = 3, drag = 1.2) {
    const s = this.sp, i = s.i = (s.i + 1) % s.N, a = i * 3; s.p[a] = p.x; s.p[a + 1] = p.y; s.p[a + 2] = p.z; s.v[a] = v[0]; s.v[a + 1] = v[1]; s.v[a + 2] = v[2];
    s.life[i] = s.max[i] = life; s.s[i] = s.k[i] = size; s.g[i] = grav; s.drag = drag; s.c.set(color, i * 4); s.c[i * 4 + 3] = 1;
  }
  resize(w = innerWidth, h = innerHeight) {
    this.w = w; this.h = h; this.gl.setPixelRatio(this.dpr); this.gl.setSize(w, h, false);
  }
  /* Kuvan rajaus: kone piirtyy annettuun kohtaan sivua, mutta valot ja kipinät saavat levitä koko ruudulle. */
  frameTo(rect, dt) {
    const v = this.view || (this.view = { ...rect }), k = this.fresh ? 1 : 1 - Math.exp(-dt * 9); this.fresh = false;
    for (const q of ['x', 'y', 'w', 'h']) v[q] += (rect[q] - v[q]) * k;
    const s = this.px = Math.min(v.w / 4.26, v.h / 3.2), f = s * this.D, cx = this.cx = v.x + v.w / 2 + .12 * s, cy = this.cy = v.y + v.h / 2, n = .1, far = 60, c = this.cam;
    const sway = calm ? 0 : 1, sh = this.shake * .05;
    c.position.set(Math.sin(this.t * .23) * .55 * sway + (Math.random() - .5) * sh, .95 + Math.sin(this.t * .31) * .12 * sway + (Math.random() - .5) * sh, this.D - this.spin * .5);
    c.lookAt(0, -.36, 0); c.updateMatrixWorld();
    c.projectionMatrix.makePerspective(-cx / f * n, (this.w - cx) / f * n, cy / f * n, (cy - this.h) / f * n, n, far);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); this.f = f;
  }
  at(px, py, dist, out) {               // sivun piste -> paikka 3D-tilassa
    return out.set((px - this.cx) / this.f * dist, (this.cy - py) / this.f * dist, -dist).applyMatrix4(this.cam.matrixWorld);
  }
  /* s = moment(...), n = arvottava numero, prev = edellinen, rects = { stage, hero, slot } */
  frame(dt, s, n, prev, rects, tense) {
    const T = THREE, V = this.V || (this.V = Array.from({ length: 8 }, () => new T.Vector3()));
    dt = Math.min(dt, .05); this.t += dt;
    const draw = s.phase === 'draw' || s.phase === 'win', tau = draw ? s.tau : -1, key = s.r * 100 + s.k;
    // pyörimisnopeus arvonnan vaiheen mukaan
    let target = .035;
    if (draw && tau < T_STOP) target = ramp(tau, 0, 650); else if (s.phase === 'lobby' && s.left < 6000) target = .28;
    const old = this.spin; this.spin += (target - this.spin) * Math.min(1, dt * (target > this.spin ? 5 : 3.2)); if (calm) this.spin = Math.min(this.spin, .35);
    const om = 5.4 * this.spin; this.angle += om * dt; this.cage.rotation.x = this.angle;
    // pallot: arvottu poistuu kuulasta, muut jäävät
    const out = s.round ? s.round.balls.slice(0, Math.max(0, s.k)).map(b => b.n) : (s.gone || []); if (tau >= T_PICK) out.push(n);
    const sig = s.r + ':' + out.length + ':' + (s.id || '');
    if (sig !== this.sig) {
      if (tau >= T_PICK && tau < REVEAL && this.key === key && this.drum.on[n - 1]) this.pick = { key, p: new T.Vector3().fromArray(this.drum.p, (n - 1) * 3) };
      this.sig = sig; const o = new Set(out); this.drum.want(range(75, 1).filter(x => !o.has(x)));
    }
    this.key = key;
    this.acc = Math.min(this.acc + dt, .05); const stir = this.spin > .3 ? (this.spin - .3) * 1.43 : 0;
    while (this.acc >= 1 / 120) { this.drum.step(1 / 120, om, stir); this.acc -= 1 / 120; }
    this.frameTo(rects.stage, dt);

    // iso pallo: missä vaiheessa näytöstä ollaan
    const dist = this.D - 2.9, H = rects.hero, end = this.at(H.x + H.w / 2, H.y + H.h / 2, dist, V[0]), rEnd = H.w / 2 / this.f * dist, big = this.at(mix(this.cx, H.x + H.w / 2, .5), mix(this.cy, H.y + H.h / 2, .35), dist, V[1]);
    let show = 0, pos = V[2], rad = 0, turn = 0, holdT = 0, num = n;
    const glow = this.glow.array; glow.fill(0); let ride = null, on = 0, head = -1;
    if (draw && tau < 520 && prev && s.k > 0) {                       // edellinen lähtee viimeisimpien riviin
      const t = smooth(tau / 520), S = rects.slot; num = prev; show = 1;
      if (S) { this.at(S.x + S.w / 2, S.y + S.h / 2, dist, V[3]); pos.copy(end).lerp(V[3], t); pos.y += Math.sin(t * Math.PI) * .12; rad = mix(rEnd, S.w / 2 / this.f * dist, t); }
      else { pos.copy(end); rad = rEnd * (1 - t); }
      turn = -t * 1.2; holdT = 1 - t; if (t > .97) show = 0;
    } else if (tau >= T_PICK && tau < T_OUT) {
      ride = V[4]; const hub = V[5].set(-.9, 0, 0);
      if (tau < T_TUBE) {
        const t = smooth(ramp(tau, T_PICK, T_TUBE)), from = this.pick && this.pick.key === key ? this.pick.p : V[6].set(.1, -.5, .3), m = V[7].set(from.x * .4 - .35, Math.max(from.y, .1) + .35, from.z * .6 + .15);
        ride.copy(from).multiplyScalar((1 - t) ** 2).addScaledVector(m, 2 * t * (1 - t)).addScaledVector(hub, t * t); glow[n - 1] = .25 + t * .9; on = t * .5; head = -.05;
      } else { const t = ramp(tau, T_TUBE, T_OUT), u = t * t * .45 + t * .55; this.path.getPointAt(u, ride); glow[n - 1] = 1.15; on = 1; head = u; turn = u * 14; }
    } else if (tau >= T_OUT) {
      show = 1; const t = ramp(tau, T_OUT, REVEAL), settle = smooth(ramp(tau, REVEAL + 750, REVEAL + 1350)), from = this.path.getPointAt(1, V[4]), e = t * t * (2.2 - 1.2 * t);
      const pop = 1 + .10 * Math.exp(-(tau - REVEAL) / 130) * (tau > REVEAL ? Math.cos((tau - REVEAL) / 45) : 0);
      pos.copy(from).lerp(big, e); pos.y += Math.sin(t * Math.PI) * .55; pos.lerp(end, settle);
      rad = mix(mix(BR, rEnd * 1.62, e), rEnd, settle) * pop; turn = tau < REVEAL ? (1 - t) * -15 : Math.exp((REVEAL - tau) / 170) * Math.sin((tau - REVEAL) / 62) * .55; holdT = tau >= REVEAL ? 1 : t * .3; on = 1 - t; head = 1.05;
      if (tau > REVEAL + 1350) pos.y += Math.sin((tau - REVEAL - 1350) / 700) * .018;
    }
    // esineet paikoilleen
    const M = this.M || (this.M = new T.Matrix4()), Q = this.Q || (this.Q = new T.Quaternion()), one = this.one || (this.one = new T.Vector3(1, 1, 1)), D = this.drum;
    for (let i = 0; i < 75; i++) {
      if (ride && i === n - 1) { Q.setFromAxisAngle(V[6].set(.3, .2, 1).normalize(), turn); M.compose(ride, Q, one); }
      else if (D.on[i]) { Q.fromArray(D.q, i * 4); M.compose(V[6].fromArray(D.p, i * 3), Q, one); }
      else M.makeScale(0, 0, 0);
      this.im.setMatrixAt(i, M);
    }
    this.im.instanceMatrix.needsUpdate = true; this.glow.needsUpdate = true; this.shade.needsUpdate = true;
    this.hero.visible = show > 0;
    if (show) {
      if (this.face !== num) { this.face = num; paintBall(this.heroCanvas.getContext('2d'), 0, 0, 1024, 512, num, true); this.heroTex.needsUpdate = true; }
      this.hero.position.copy(pos); this.hero.scale.setScalar(rad);
      M.lookAt(this.cam.position, pos, V[6].set(0, 1, 0)); this.hero.quaternion.setFromRotationMatrix(M);
      const idle = calm ? 0 : Math.sin(this.t * .9) * .13; this.heroBall.quaternion.setFromEuler(this.E ? this.E.set(turn * .55 + idle * .5, turn + idle, turn * .1) : (this.E = new T.Euler()));
      this.su.uT.value = this.t;
    }
    // hehkut
    const lerpTo = (k, v, sp) => this[k] += (v - this[k]) * Math.min(1, dt * sp);
    lerpTo('hold', holdT, 9); lerpTo('tense', tense ? 1 : 0, 2); lerpTo('win', s.phase === 'win' || s.phase === 'over' ? 1 : 0, 3);
    this.hit *= Math.exp(-dt * 4.2); this.shake *= Math.exp(-dt * 6);
    this.halo.visible = show > 0; this.halo.position.copy(pos).addScaledVector(V[6].copy(pos).sub(this.cam.position).normalize(), rad * 1.4); this.halo.scale.setScalar(rad * 5.4); this.halo.material.opacity = Math.min(1, this.hold * .62 + this.hit * .5);
    this.comet.visible = !!ride; if (ride) { this.comet.position.copy(ride); this.comet.scale.setScalar(.95); this.comet.material.opacity = Math.min(1, glow[n - 1]) * .8; }
    this.flash.visible = this.hit > .02; this.flash.position.copy(pos); this.flash.scale.setScalar(rEnd * (7 + 12 * (1 - this.hit))); this.flash.material.opacity = this.hit ** 1.5 * .8;
    this.gold.position.copy(ride || pos).add(V[6].set(0, .1, .5)); this.gold.intensity = ride ? 9 * on : 16 * this.hold + 40 * this.hit;
    this.cyan.intensity = 14 + 34 * stir * (.6 + Math.random() * .4);
    this.tu.uT.value = this.t; this.tu.uHead.value = head; this.tu.uOn.value += (on - this.tu.uOn.value) * Math.min(1, dt * 14);
    for (const [u, m] of this.rings) m.emissiveIntensity = Math.exp(-((head - u) ** 2) * 90) * on * 2.4 + .02;
    for (const u of this.gu) { u.uT.value = this.t; u.uSpin.value = stir; }
    // salamat
    this.arcs.forEach((b, i) => {
      if (stir > .35 && !calm) { b.next -= dt; if (b.next <= 0) { this.zap(b, i); b.next = b.life + Math.random() * .12; if (Math.random() < .35) this.events.push('zap'); } }
      b.life -= dt; if (b.life <= 0) b.m.visible = false; else b.u.uA.value = (.55 + .45 * Math.random()) * clamp(b.life / b.max * 2.2) * clamp(stir * 1.4);
    });
    this.emit(dt, s, tau, ride, stir, pos, rad);
    // paineaallot
    for (const w of this.waves) { w.t += dt; const t = w.t / .85; w.m.visible = t > 0 && t < 1; if (w.m.visible) { w.m.position.copy(pos); w.m.quaternion.copy(this.cam.quaternion); w.m.scale.setScalar(rEnd * (1.2 + outCubic(t) * 5.5)); w.u.uA.value = (1 - t) ** 1.8 * .9; w.u.uW.value = .03 + .045 * t; } }
    // tausta
    const b = this.bu, d = this.dpr; b.uRes.value.set(this.w * d, this.h * d); b.uC.value.set(this.cx * d, (this.h - this.cy) * d); b.uS.value = this.px * d; b.uT.value = this.t; b.uSpin.value = stir;
    if (show) { V[6].copy(pos).applyMatrix4(this.cam.matrixWorldInverse.copy(this.cam.matrixWorld).invert()); this.hx = this.cx + V[6].x / -V[6].z * this.f; this.hy = this.cy - V[6].y / -V[6].z * this.f; }
    b.uH.value.set((this.hx ?? this.cx) * d, (this.h - (this.hy ?? this.cy)) * d); b.uHit.value = this.hit * .8; b.uHold.value = this.hold; b.uTense.value = this.tense; b.uWin.value = this.win;
    this.pu.uK.value = this.f * d; if (!this.mute) this.gl.render(this.scene, this.cam);
  }
  boom() {                              // numero paljastuu
    const pos = this.hero.position; this.hit = calm ? .3 : 1; this.shake = calm ? 0 : 1;
    this.waves[0].t = 0; this.waves[1].t = -.09;
    const pal = [[1, .78, .32], [1, .56, .18], [1, .93, .7], [.4, .85, 1], [1, .42, .36]];
    for (let i = 0; i < (calm ? 30 : 230); i++) { const a = Math.random() * 6.283, b = Math.acos(Math.random() * 2 - 1), v = 1.6 + Math.random() ** 2 * 5.2; this.spark(pos, [Math.sin(b) * Math.cos(a) * v, Math.sin(b) * Math.sin(a) * v + .8, Math.cos(b) * v * .7], .6 + Math.random() * 1.1, .05 + Math.random() * .11, pal[Math.random() * 5 | 0], 3.6, 1.7); }
  }
  emit(dt, s, tau, ride, stir, pos, rad) {
    const T = THREE, P = this.P || (this.P = new T.Vector3()), rnd = (a = 1) => (Math.random() - .5) * a, sp = this.sp;
    if (ride && !calm) for (let i = 0; i < 4; i++) this.spark(P.copy(ride).add(this.V[6].set(rnd(.16), rnd(.16), rnd(.16))), [rnd(.9), rnd(.9) + .3, rnd(.9)], .35 + Math.random() * .5, .05 + Math.random() * .07, Math.random() < .3 ? [1, .95, .75] : [1, .66, .2], .8, 1.5);
    if (tau >= T_OUT && tau < REVEAL && !calm) for (let i = 0; i < 5; i++) this.spark(P.copy(pos).add(this.V[6].set(rnd(rad * 1.4), rnd(rad * 1.4), 0)), [rnd(1.4), rnd(1.4) - .6, rnd(.8)], .3 + Math.random() * .5, .06 + Math.random() * .08, [1, .72, .26], 1, 1.5);
    if (stir > .5 && Math.random() < dt * 40 && !calm) { const l = Math.random() < .5 ? -1 : 1; this.spark(P.set(l * 1.08, rnd(.4), .2), [l * (.5 + Math.random() * 1.6), 1 + Math.random() * 1.6, rnd(1.6) + .6], .5 + Math.random() * .6, .04 + Math.random() * .05, [.45, .85, 1], 5, .6); }
    if (tau > REVEAL && Math.random() < dt * 14) this.spark(P.copy(pos).add(this.V[6].set(rnd(rad * 3), -rad * .8 + rnd(rad), rnd(.6))), [rnd(.3), .35 + Math.random() * .6, 0], 1.2 + Math.random(), .03 + Math.random() * .04, [1, .76, .34], -.1, .3);
    for (let i = 0; i < sp.N; i++) {
      if (sp.life[i] <= 0) { sp.s[i] = 0; continue; }
      const a = i * 3, f = Math.exp(-dt * 1.4); sp.life[i] -= dt; sp.v[a] *= f; sp.v[a + 1] = sp.v[a + 1] * f - sp.g[i] * dt; sp.v[a + 2] *= f;
      sp.p[a] += sp.v[a] * dt; sp.p[a + 1] += sp.v[a + 1] * dt; sp.p[a + 2] += sp.v[a + 2] * dt;
      const l = clamp(sp.life[i] / sp.max[i]); sp.c[i * 4 + 3] = Math.min(1, l * 1.8); sp.s[i] = sp.k[i] * (.4 + .6 * l);
    }
    const g = this.points.geometry.attributes; g.position.needsUpdate = g.aC.needsUpdate = g.aS.needsUpdate = true;
  }
}
