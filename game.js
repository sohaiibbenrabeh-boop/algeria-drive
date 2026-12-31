import * as THREE from 'https://unpkg.com';

// 1. إعداد المشهد والكاميرا
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 150, 800);

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 1500);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const light = new THREE.DirectionalLight(0xffffff, 1.5);
light.position.set(100, 200, 100);
scene.add(light, new THREE.AmbientLight(0xffffff, 0.6));

// أرضية خضراء
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(10000, 10000),
  new THREE.MeshStandardMaterial({ color: 0x3b5e2b })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.05;
scene.add(ground);

// 2. بناء مجسم السيارة + المقود الداخلي + أضواء الكلينوطون
const car = new THREE.Group();

const body = new THREE.Mesh(
  new THREE.BoxGeometry(2, 0.75, 4.3),
  new THREE.MeshStandardMaterial({ color: 0xd90429 })
);
body.position.y = 0.55;

// مقصورة زجاجية شبه شفافة للرؤية من الداخل
const cabin = new THREE.Mesh(
  new THREE.BoxGeometry(1.75, 0.65, 2.2),
  new THREE.MeshStandardMaterial({ color: 0x111111, transparent: true, opacity: 0.35 })
);
cabin.position.set(0, 1.2, -0.15);

// طبلون ومقود (فولون) يظهر في الكاميرا الداخلية
const dashboard = new THREE.Mesh(
  new THREE.BoxGeometry(1.6, 0.3, 0.5),
  new THREE.MeshStandardMaterial({ color: 0x1a1a1a })
);
dashboard.position.set(0, 0.95, -0.95);

const steeringWheel = new THREE.Mesh(
  new THREE.TorusGeometry(0.22, 0.035, 8, 20),
  new THREE.MeshStandardMaterial({ color: 0x050505 })
);
steeringWheel.position.set(-0.42, 1.12, -0.68);
steeringWheel.rotation.x = -0.35;

// أضواء الكلينوطون (أمامية وخلفية يمين ويسار)
const blinkerOffMat = new THREE.MeshBasicMaterial({ color: 0x553300 });
const blinkerOnMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });

function createBlinker(x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.12), blinkerOffMat);
  mesh.position.set(x, y, z);
  car.add(mesh);
  return mesh;
}

const leftBlinkers = [
  createBlinker(-0.82, 0.65, -2.16), // أمامي يسار
  createBlinker(-0.82, 0.65, 2.16)   // خلفي يسار
];
const rightBlinkers = [
  createBlinker(0.82, 0.65, -2.16),  // أمامي يمين
  createBlinker(0.82, 0.65, 2.16)    // خلفي يمين
];

car.add(body, cabin, dashboard, steeringWheel);
scene.add(car);

// 3. إحداثيات الجزائر العاصمة (الصابلات / الطريق السريع)
const ORIGIN_LAT = 36.7465;
const ORIGIN_LON = 3.0885;
const METERS_PER_LAT = 111320;
const METERS_PER_LON = 111320 * Math.cos(ORIGIN_LAT * Math.PI / 180);

function latLonToXZ(lat, lon) {
  return new THREE.Vector3(
    (lon - ORIGIN_LON) * METERS_PER_LON,
    0,
    -(lat - ORIGIN_LAT) * METERS_PER_LAT
  );
}

// 4. جلب الطرق الحقيقية من OpenStreetMap
async function loadRealAlgerianRoads() {
  const statusEl = document.getElementById('status');
  const query = `
    [out:json][timeout:25];
    (
      way["highway"~"motorway|trunk|primary|secondary|tertiary|residential"](around:1200,${ORIGIN_LAT},${ORIGIN_LON});
    );
    out body;
    >;
    out skel qt;
  `;

  try {
    const res = await fetch('https://overpass-api.de', {
      method: 'POST',
      body: query
    });
    const data = await res.json();

    const nodes = {};
    data.elements.forEach(el => {
      if (el.type === 'node') nodes[el.id] = { lat: el.lat, lon: el.lon };
    });

    const roadMaterial = new THREE.MeshStandardMaterial({ color: 0x2b2d42 });
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0xffffff });
    let roadCount = 0;

    data.elements.forEach(el => {
      if (el.type === 'way' && el.nodes) {
        const points = el.nodes.map(id => nodes[id]).filter(Boolean).map(n => latLonToXZ(n.lat, n.lon));
        if (points.length < 2) return;

        roadCount++;
        const width = (el.tags?.highway === 'motorway' || el.tags?.highway === 'trunk') ? 12 : 7;

        for (let i = 0; i < points.length - 1; i++) {
          const p1 = points[i];
          const p2 = points[i + 1];
          const dist = p1.distanceTo(p2);
          if (dist === 0) continue;

          const segment = new THREE.Mesh(new THREE.PlaneGeometry(width, dist), roadMaterial);
          segment.rotation.x = -Math.PI / 2;
          segment.position.copy(p1).add(p2).multiplyScalar(0.5);
          segment.position.y = 0.01;
          segment.lookAt(p2.x, 0.01, p2.z);
          segment.rotateX(-Math.PI / 2);
          scene.add(segment);
        }

        const lineGeo = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(p.x, 0.03, p.z)));
        scene.add(new THREE.Line(lineGeo, lineMaterial));
      }
    });

    statusEl.innerText = `تم تحميل ${roadCount} طريق حقيقي من الجزائر!`;
  } catch (err) {
    statusEl.innerText = 'تعذر تحميل الخريطة، تأكد من الإنترنت وأعد المحاولة.';
  }
}

loadRealAlgerianRoads();

// 5. نظام الكاميرا والكلينوطون
let cameraMode = 0; // 0: خارجية، 1: داخلية (قمرة القيادة)
let blinkerState = 'none'; // 'none' | 'left' | 'right' | 'hazard'

function toggleCamera() {
  cameraMode = (cameraMode + 1) % 2;
  document.getElementById('cam-mode').innerText =
    cameraMode === 0 ? 'الكاميرا: خارجية (C)' : 'الكاميرا: داخل السيارة (C)';
}

function setBlinker(mode) {
  blinkerState = (blinkerState === mode) ? 'none' : mode;
  document.getElementById('btn-blinker-left').classList.toggle('active-blinker', blinkerState === 'left' || blinkerState === 'hazard');
  document.getElementById('btn-blinker-right').classList.toggle('active-blinker', blinkerState === 'right' || blinkerState === 'hazard');
  document.getElementById('btn-hazard').classList.toggle('active-blinker', blinkerState === 'hazard');
}

document.getElementById('btn-cam').addEventListener('click', toggleCamera);
document.getElementById('btn-blinker-left').addEventListener('click', () => setBlinker('left'));
document.getElementById('btn-blinker-right').addEventListener('click', () => setBlinker('right'));
document.getElementById('btn-hazard').addEventListener('click', () => setBlinker('hazard'));

// 6. التحكم بالكيبورد واللمس والكونترولر
const keys = { up: false, down: false, left: false, right: false, brake: false };
const input = { up: false, down: false, steer: 0, brake: false };

window.addEventListener('keydown', e => {
  if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = true;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = true;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
  if (e.code === 'Space') keys.brake = true;

  if (e.code === 'KeyC') toggleCamera();
  if (e.code === 'KeyQ') setBlinker('left');
  if (e.code === 'KeyE') setBlinker('right');
  if (e.code === 'KeyH') setBlinker('hazard');
});

window.addEventListener('keyup', e => {
  if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = false;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  if (e.code === 'Space') keys.brake = false;
});

function bindTouch(id, key) {
  const btn = document.getElementById(id);
  btn.addEventListener('touchstart', e => { e.preventDefault(); keys[key] = true; });
  btn.addEventListener('touchend', e => { e.preventDefault(); keys[key] = false; });
  btn.addEventListener('mousedown', () => keys[key] = true);
  btn.addEventListener('mouseup', () => keys[key] = false);
}

bindTouch('btn-gas', 'up');
bindTouch('btn-brake', 'brake');
bindTouch('btn-left', 'left');
bindTouch('btn-right', 'right');

let prevGpButtons = {};
function updateControls() {
  const gp = navigator.getGamepads ? navigator.getGamepads()[0] : null;
  let gpGas = false, gpRev = false, gpBrake = false, gpSteer = 0;

  if (gp) {
    gpGas = gp.buttons[7]?.value > 0.1;
    gpRev = gp.buttons[6]?.value > 0.1;
    gpBrake = gp.buttons[0]?.pressed || gp.buttons[2]?.pressed;

    const stickX = gp.axes[0] || 0;
    if (Math.abs(stickX) > 0.15) gpSteer = -stickX;
    if (gp.buttons[14]?.pressed) gpSteer = 1;
    if (gp.buttons[15]?.pressed) gpSteer = -1;

    const camPressed = gp.buttons[3]?.pressed;   // مثلث / Y
    const l1Pressed = gp.buttons[4]?.pressed;    // L1
    const r1Pressed = gp.buttons[5]?.pressed;    // R1
    const downPressed = gp.buttons[13]?.pressed; // D-Pad Down

    if (camPressed && !prevGpButtons.cam) toggleCamera();
    if (l1Pressed && !prevGpButtons.l1) setBlinker('left');
    if (r1Pressed && !prevGpButtons.r1) setBlinker('right');
    if (downPressed && !prevGpButtons.down) setBlinker('hazard');

    prevGpButtons = { cam: camPressed, l1: l1Pressed, r1: r1Pressed, down: downPressed };
  }

  input.up = keys.up || gpGas;
  input.down = keys.down || gpRev;
  input.brake = keys.brake || gpBrake;

  if (keys.left) input.steer = 1;
  else if (keys.right) input.steer = -1;
  else input.steer = gpSteer;
}

// 7. حلقة الحركة والفيزياء
let speed = 0;
let angle = 0;
const maxSpeed = 1.8;

function animate(time) {
  requestAnimationFrame(animate);
  updateControls();

  // وميض الكلينوطون كل 400 مللي ثانية
  const blinkOn = Math.floor(time / 400) % 2 === 0;
  const leftActive = blinkOn && (blinkerState === 'left' || blinkerState === 'hazard');
  const rightActive = blinkOn && (blinkerState === 'right' || blinkerState === 'hazard');

  leftBlinkers.forEach(b => b.material = leftActive ? blinkerOnMat : blinkerOffMat);
  rightBlinkers.forEach(b => b.material = rightActive ? blinkerOnMat : blinkerOffMat);

  // التسارع والفرملة
if (input.up) speed += 0.03;
if (input.down) speed -= 0.04;
if (input.brake) speed *= 0.92;
speed *= 0.985;
speed = Math.max(-0.6, Math.min(maxSpeed, speed));
// دوران المقود (الفولون) والسيارة
steeringWheel.rotation.z = input.steer * 0.8;
if (Math.abs(speed) > 0.02) {
const turnDir = speed > 0 ? 1 : -1;
angle += input.steer * 0.035 * turnDir;
}
car.rotation.y = angle;
car.position.x -= Math.sin(angle) * speed;
car.position.z -= Math.cos(angle) * speed;
// تحديث وضع الكاميرا (خارجية أو داخلية)
if (cameraMode === 0) {
const camOffset = new THREE.Vector3(0, 5, 11).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
camera.position.lerp(car.position.clone().add(camOffset), 0.12);
camera.lookAt(car.position.x, car.position.y + 1, car.position.z);
} else {
const driverSeat = new THREE.Vector3(-0.42, 1.32, -0.15).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
const lookTarget = new THREE.Vector3(-0.42, 1.25, -15).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
camera.position.copy(car.position).add(driverSeat);
camera.lookAt(car.position.clone().add(lookTarget));
}
document.getElementById('speed').innerText = السرعة: ${Math.round(Math.abs(speed) * 110)} كم/س;
renderer.render(scene, camera);
}
animate(0);
