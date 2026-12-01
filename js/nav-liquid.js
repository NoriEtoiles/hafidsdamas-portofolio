// Penanda navbar cair (desktop): pil aktif dan tetesan hover digerakkan pegas per tepi, sehingga melar saat berpindah
// lalu kembali ke ukuran tautan. Teks di bawah pil dibalik warnanya lewat lapisan salinan yang dipotong mengikuti pil,
// jadi tetap terbaca di setiap bingkai. Tautan asli tidak diubah selain teksnya dibungkus <span>.
// Lingkar rAF berhenti begitu semua nilai diam. Dengan "kurangi gerak" semuanya melompat langsung tanpa pembesaran.

const LEAD = { k: 520, c: 34 }; // tepi depan: cepat, sedikit melampaui
const TRAIL = { k: 190, c: 23 }; // tepi belakang: tertinggal, sehingga pil melar
const SOFT = { k: 420, c: 32 }; // pembesaran, pudar, dan tekan
const MAGNIFY = 0.14; // tambahan skala teks tepat di bawah kursor
const REACH = 70; // jangkauan pembesaran (px)
const MAX_SQUASH = 5; // pipih maksimum saat melar (px per sisi)
const ROOM = 2; // batas lewat tautan paling tepi sebelum pil tertahan dinding kapsul (px)

const spring = (x = 0) => ({ x, v: 0, to: x, p: SOFT });

function step(s, dt) {
  s.v += (s.p.k * (s.to - s.x) - s.p.c * s.v) * dt;
  s.x += s.v * dt;
  if (Math.abs(s.to - s.x) < 0.002 && Math.abs(s.v) < 0.02) {
    s.x = s.to;
    s.v = 0;
    return false;
  }
  return true;
}

function snap(s, value = s.to) {
  s.x = s.to = value;
  s.v = 0;
}

export function createNavFlow(group, links) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const el = (cls) => {
    const n = document.createElement("span");
    n.className = cls;
    n.setAttribute("aria-hidden", "true");
    return n;
  };
  const labels = links.map((a) => {
    const span = document.createElement("span");
    span.className = "nav-label";
    span.textContent = a.textContent.trim();
    a.textContent = "";
    a.append(span);
    return span;
  });

  const glint = el("nav-glint");
  const drop = el("nav-drop");
  const pill = el("nav-pill");
  const copies = labels.map((l) => {
    const box = el("nav-pill-item");
    const text = el("nav-label");
    text.textContent = l.textContent;
    box.append(text);
    pill.append(box);
    return box;
  });
  const rim = el("nav-rim");
  group.prepend(glint, drop);
  group.append(pill, rim);
  group.classList.add("is-liquid");

  let boxes = [];
  let bounds = { left: 0, right: 0 };
  let active = -1;
  let hover = -1;
  let pressed = -1;
  let pointerX = null;
  let frame = 0;
  let last = 0;
  let placed = false;

  const mark = { l: spring(), r: spring(), t: spring(), a: spring(0), squish: spring(0) };
  const wet = { l: spring(), r: spring(), t: spring(), a: spring(0) };
  const zoom = links.map(() => spring(1));
  const all = [mark.l, mark.r, mark.t, mark.a, mark.squish, wet.l, wet.r, wet.t, wet.a, ...zoom];

  // Mengarahkan kedua tepi ke satu tautan; tepi di sisi tujuan memimpin
  function aim(shape, box, jump) {
    const right = box.x + box.w > shape.r.x;
    shape.l.p = right ? TRAIL : LEAD;
    shape.r.p = right ? LEAD : TRAIL;
    shape.l.to = box.x;
    shape.r.to = box.x + box.w;
    shape.t.to = box.y; // berubah hanya bila tautan membungkus ke baris lain
    if (jump) {
      snap(shape.l);
      snap(shape.r);
      snap(shape.t);
    }
  }

  function geometry(shape, extra) {
    // Pantulan pegas tidak boleh keluar dari kapsul, kalau tidak ujung pil terpotong rata
    const left = Math.max(shape.l.x, bounds.left - ROOM);
    const width = Math.max(0, Math.min(shape.r.x, bounds.right + ROOM) - left);
    const rest = shape.r.to - shape.l.to;
    const squash = Math.min(MAX_SQUASH, Math.max(0, width - rest) * 0.045) + extra;
    const height = boxes[0].h - squash * 2;
    return { x: left + extra, y: shape.t.x + squash, w: Math.max(height, width - extra * 2), h: height };
  }

  function place(node, g, alpha) {
    node.style.transform = "translate(" + g.x + "px," + g.y + "px)";
    node.style.width = g.w + "px";
    node.style.height = g.h + "px";
    node.style.opacity = String(alpha);
  }

  function paint() {
    if (!boxes.length) return;
    const g = geometry(mark, mark.squish.x * 3);
    const alpha = Math.max(0, Math.min(1, mark.a.x));
    const right = group.clientWidth - g.x - g.w;
    const bottom = group.clientHeight - g.y - g.h;
    pill.style.clipPath = "inset(" + g.y + "px " + right + "px " + bottom + "px " + g.x + "px round 999px)";
    pill.style.opacity = String(alpha);
    place(rim, g, alpha);
    place(drop, geometry(wet, pressed >= 0 && pressed !== active ? 2 : 0), Math.max(0, Math.min(1, wet.a.x)));
    zoom.forEach((z, i) => {
      const t = "scale(" + z.x.toFixed(4) + ")";
      labels[i].style.transform = t;
      copies[i].firstChild.style.transform = t;
    });
  }

  function tick(now) {
    // Cap waktu rAF bisa sedikit lebih awal daripada performance.now(), jadi langkah dijaga selalu positif
    const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
    last = now;
    let moving = false;
    // Dua langkah per bingkai supaya pegas kaku tetap stabil
    for (const s of all) {
      step(s, dt / 2);
      if (step(s, dt / 2)) moving = true;
    }
    paint();
    frame = moving ? requestAnimationFrame(tick) : 0;
  }

  function run() {
    if (reduce.matches) {
      all.forEach((s) => snap(s));
      paint();
      return;
    }
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function updateZoom() {
    // Pil disembunyikan CSS di menu HP; di sana teks tidak boleh membesar maupun mengecil
    const flat = getComputedStyle(pill).display === "none";
    zoom.forEach((z, i) => {
      let s = 1;
      if (!flat && pointerX !== null && !reduce.matches && boxes[i]) {
        const d = (pointerX - (boxes[i].x + boxes[i].w / 2)) / REACH;
        s += MAGNIFY * Math.exp(-d * d);
      }
      if (!flat && i === pressed) s *= 0.9;
      z.to = s;
    });
  }

  function showDrop(i) {
    hover = i;
    if (i < 0 || i === active) {
      // Menyatu dengan pil aktif: tetesan mengalir ke sana sambil memudar
      if (i === active && boxes[i] && wet.a.x > 0.01) aim(wet, boxes[i], false);
      wet.a.to = 0;
    } else {
      aim(wet, boxes[i], wet.a.x < 0.05);
      wet.a.to = 1;
    }
    run();
  }

  function setActive(i) {
    const first = !placed;
    const previous = active;
    active = i;
    if (!boxes.length) return;
    placed = true;
    if (i >= 0) {
      // Muncul kembali (dari Kontak) langsung di tempat, selain itu mengalir dari posisi sebelumnya
      aim(mark, boxes[i], first || previous < 0);
      mark.a.to = 1;
    } else {
      // Menuju tombol Kontak: pil mengalir ke tepi kanan lalu hilang
      const end = boxes[boxes.length - 1];
      aim(mark, { x: end.x + end.w - end.h, y: end.y, w: end.h }, first);
      mark.a.to = 0;
    }
    if (hover >= 0) showDrop(hover);
    if (first) all.forEach((s) => snap(s));
    run();
    if (first) paint();
  }

  // Ukuran tautan dibaca ulang saat font termuat, zoom, atau lebar berubah
  function measure() {
    const next = links.map((a) => ({ x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight }));
    if (JSON.stringify(next) === JSON.stringify(boxes) || !next[0].w) return;
    boxes = next;
    bounds = { left: Math.min(...next.map((b) => b.x)), right: Math.max(...next.map((b) => b.x + b.w)) };
    boxes.forEach((b, i) => {
      Object.assign(copies[i].style, { left: b.x + "px", top: b.y + "px", width: b.w + "px", height: b.h + "px" });
    });
    placed = false;
    updateZoom();
    setActive(active);
  }

  function ripple(i, e) {
    if (reduce.matches || !boxes[i]) return;
    const r = links[i].getBoundingClientRect();
    const dot = el("nav-ripple" + (i === active ? " is-on-pill" : ""));
    Object.assign(dot.style, { left: boxes[i].x + "px", top: boxes[i].y + "px", width: boxes[i].w + "px", height: boxes[i].h + "px" });
    dot.style.setProperty("--rx", e.clientX - r.left + "px");
    dot.style.setProperty("--ry", e.clientY - r.top + "px");
    dot.addEventListener("animationend", () => dot.remove());
    group.append(dot);
  }

  function release() {
    if (pressed < 0) return;
    pressed = -1;
    mark.squish.to = 0;
    updateZoom();
    run();
  }

  group.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const r = group.getBoundingClientRect();
    pointerX = e.clientX - r.left;
    glint.style.setProperty("--mx", pointerX + "px");
    group.classList.add("is-hovered");
    updateZoom();
    run();
  });
  group.addEventListener("pointerleave", () => {
    pointerX = null;
    group.classList.remove("is-hovered");
    release();
    updateZoom();
    showDrop(-1);
  });
  links.forEach((a, i) => {
    a.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "touch") showDrop(i);
    });
    a.addEventListener("focus", () => {
      if (a.matches(":focus-visible")) showDrop(i);
    });
    a.addEventListener("blur", () => showDrop(-1));
    const down = (e) => {
      pressed = i;
      if (i === active) mark.squish.to = 1;
      updateZoom();
      run();
      if (e) ripple(i, e);
    };
    a.addEventListener("pointerdown", (e) => {
      if (e.button === 0) down(e);
    });
    a.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.repeat) down(null);
    });
  });
  // Di window, karena fokus sudah bisa pindah ke section sebelum tombol dilepas
  window.addEventListener("keyup", release);
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  window.addEventListener("blur", release);
  reduce.addEventListener("change", () => {
    updateZoom();
    run();
  });

  return { setActive, measure };
}
