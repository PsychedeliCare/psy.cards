/* Choreography of the carousel videos. Runs in the page Hyperframes captures.
 *
 * Every video starts and ends with the same dim picture, so it repeats without
 * a jump and looks right as a still while someone swipes to it. In between,
 * light runs along the chain, switches the slide on and keeps it moving. */
(() => {
  const DIM = 0.3;
  const WORD = 0.42;

  window.buildScene = ({ id, seconds }) => {
    const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
    const end = seconds - 0.62;
    for (const pane of document.querySelectorAll(".pane")) scene(pane, id, tl, seconds, end);
    loopCssAnimations(seconds);
    tl.to({}, { duration: 0.001 }, seconds - 0.001);
    return tl;
  };

  /** The guide's endless CSS animations, fitted so they repeat with the video. */
  function loopCssAnimations(seconds) {
    const total = seconds * 1000;
    for (const animation of document.getAnimations()) {
      const timing = animation.effect.getTiming();
      const cycle = timing.duration * (timing.direction === "alternate" ? 2 : 1);
      const fitted = total / Math.max(1, Math.round(total / cycle));
      const scale = fitted / cycle;
      // A negative delay is a head start; finite, so no state depends on a clock.
      const ahead = (-Math.min(0, timing.delay) * scale) % fitted;
      animation.effect.updateTiming({ duration: timing.duration * scale, delay: -ahead, iterations: Math.ceil((2 * (total + ahead)) / (timing.duration * scale)) + 2 });
      animation.pause();
      animation.currentTime = 0;
    }
  }

  function scene(pane, id, tl, seconds, end) {
    const light = pane.dataset.pane === "light";
    const all = (selector, root = pane) => [...root.querySelectorAll(selector)];
    const one = (selector, root = pane) => root.querySelector(selector);
    const k = { pane, light, all, one, tl, seconds, end };

    // ---- building blocks ----

    /** Repeats n times back and forth over the whole video. */
    k.sway = (target, vars, n = 1) => tl.to(target, { ...vars, duration: seconds / (2 * n), repeat: 2 * n - 1, yoyo: true, ease: "sine.inOut" }, 0);

    /** Light pane: something flares up and settles at a low glow. */
    k.flare = (target, at, { peak = 1, rest = 0.16, stagger = 0, decay = 1.1 } = {}) => {
      if (!light || !target || target.length === 0) return;
      gsap.set(target, { opacity: 0 });
      tl.to(target, { opacity: peak, duration: 0.14, ease: "power2.in", stagger }, at)
        .to(target, { opacity: rest, duration: decay, ease: "power2.out", stagger }, at + 0.16)
        .to(target, { opacity: 0, duration: 0.4, ease: "power1.in" }, end);
    };
    k.again = (target, at, { peak = 0.9, rest = 0.16, stagger = 0, decay = 0.9 } = {}) => {
      if (!light || !target || target.length === 0 || at > end - 1.2) return;
      tl.to(target, { opacity: peak, duration: 0.18, ease: "power2.in", stagger }, at).to(target, { opacity: rest, duration: decay, stagger }, at + 0.2);
    };

    /** Picture pane: from dim to lit, with its own way of arriving. */
    k.enter = (target, at, from = {}, vars = {}) => {
      if (!target || target.length === 0) return;
      const { stagger = 0, duration = 0.7, ease = "power3.out" } = vars;
      const rest = { x: 0, y: 0, scale: 1, rotation: 0, rotationX: 0, rotationY: 0 };
      const to = Object.fromEntries(Object.keys(from).map((key) => [key, rest[key] ?? from[key]]));
      gsap.set(target, { opacity: light ? 1 : DIM });
      tl.fromTo(target, { ...from }, { ...to, duration, ease, stagger, immediateRender: false }, at);
      if (!light) tl.to(target, { opacity: 1, duration: Math.min(0.45, duration), ease: "power1.out", stagger }, at).to(target, { opacity: DIM, duration: 0.5, ease: "power2.inOut" }, end);
    };

    /** Lines of text, word by word. */
    k.words = (target, at, step = 0.028) => {
      let delay = at;
      for (const el of [target].flat().filter(Boolean)) {
        const words = splitWords(el);
        if (light) continue;
        gsap.set(words, { opacity: WORD });
        tl.fromTo(words, { y: 0 }, { keyframes: { y: [0, 14, 0], opacity: [WORD, 0.7, 1] }, duration: 0.5, stagger: step, ease: "power2.out", immediateRender: false }, delay)
          .to(words, { opacity: WORD, duration: 0.5, ease: "power2.inOut" }, end);
        delay += words.length * step + 0.1;
      }
      return delay;
    };

    /** Bonds draw themselves over a faint copy, sparks in the light pane. */
    k.molecule = (svg, at, { step = 0.07, float = true, turn = 16 } = {}) => {
      if (!svg) return at;
      const bonds = all(".gd-mol__bonds path, .gd-hop__methyl path", svg).filter((path) => !path.closest(".gd-hop__methyl"));
      const atoms = one(".gd-mol__atoms", svg);
      // pathLength 1: a dash of one length is the whole bond.
      gsap.set(bonds, { strokeDasharray: "1 1.2", strokeDashoffset: 0 });
      if (!light) {
        gsap.set([bonds, atoms], { opacity: DIM * 1.4 });
        tl.fromTo(bonds, { strokeDashoffset: 1.05, opacity: 1 }, { strokeDashoffset: 0, duration: 0.42, ease: "power2.inOut", stagger: step, immediateRender: false }, at)
          .to(atoms, { opacity: 1, duration: 0.5 }, at + bonds.length * step * 0.7)
          .to([bonds, atoms], { opacity: DIM * 1.4, duration: 0.5, ease: "power2.inOut" }, end);
        // Dim bonds disappear just before they are drawn.
        tl.to(bonds, { opacity: 0, duration: 0.12, ease: "none" }, Math.max(0, at - 0.14));
      } else {
        gsap.set(bonds, { opacity: 0 });
        tl.fromTo(bonds, { strokeDashoffset: 1.05, opacity: 1 }, { strokeDashoffset: 0, duration: 0.42, ease: "power2.inOut", stagger: step, immediateRender: false }, at)
          .to(bonds, { opacity: 0.1, duration: 0.9, stagger: step }, at + 0.45);
        // Energy keeps running through the finished molecule.
        for (let t = at + bonds.length * step + 2; t < end - bonds.length * 0.05 - 1.1; t += 2.6) {
          tl.to(bonds, { keyframes: { opacity: [0.1, 0.85, 0.1] }, duration: 0.8, ease: "none", stagger: 0.05 }, t);
        }
        tl.to(bonds, { opacity: 0, duration: 0.4 }, end);
      }
      if (float) {
        gsap.set(svg, { transformPerspective: 1100, transformOrigin: "50% 50%" });
        k.turn(svg, turn);
      }
      return at + bonds.length * step + 0.4;
    };
    /** The molecule fills the slide while it is drawn, then makes room for the text. */
    k.hero = (svg, turn = 16) => {
      const art = svg.parentElement;
      const below = all(".gd-panel, .gd-callout");
      const box = art.getBoundingClientRect();
      const bottom = below.at(-1).getBoundingClientRect().bottom;
      const drawing = svg.viewBox.baseVal;
      const shown = Math.min(box.width / drawing.width, (box.height - 12) / drawing.height);
      const scale = Math.min(930 / (drawing.width * shown), 620 / (drawing.height * shown));
      const at = 0.4;
      const bonds = all(".gd-mol__bonds path", svg).length;
      const step = Math.min(0.07, 0.9 / bonds);
      // The waiting text steps aside; everything moves while the bonds are invisible.
      if (!light) tl.to([...below, ...all(".gd-formula")], { opacity: 0, duration: 0.24, ease: "none" }, 0.12);
      const drawn = k.molecule(svg, at, { step, turn });
      tl.fromTo(art, { y: 0, scale: 1 }, { y: (bottom - box.top - box.height) / 2, scale, duration: 0.01, immediateRender: false }, at - 0.03)
        .to(art, { y: 0, scale: 1, duration: 0.95, ease: "expo.inOut" }, drawn + 0.15);
      return drawn + 0.72;
    };
    k.turn = (target, angle) => {
      // Once around a small circle: starts and ends facing the viewer.
      tl.to(target, { keyframes: { rotationY: [0, angle, 0, -angle, 0], rotationX: [0, -angle / 4, 0, angle / 4, 0], easeEach: "sine.inOut" }, duration: seconds, ease: "none" }, 0);
    };

    k.panel = (el, at, side = 1) => {
      if (!el) return at;
      k.enter(el, at, { x: 70 * side }, { duration: 0.75, ease: "expo.out" });
      const heading = one("h3 > svg", el);
      if (heading) tl.fromTo(heading, { rotation: -90 * side, scale: 0.3 }, { rotation: 0, scale: 1, duration: 0.7, ease: "back.out(2.2)", immediateRender: false }, at + 0.1);
      let t = at + 0.35;
      for (const item of all("li", el)) {
        const icon = one(".gd-panel__icon", item);
        tl.fromTo(icon, { scale: 0.4, rotation: -18 * side }, { scale: 1, rotation: 0, duration: 0.6, ease: "back.out(2.6)", immediateRender: false }, t);
        k.words(icon.nextElementSibling, t + 0.04, 0.022);
        t += 0.42;
      }
      return t;
    };

    k.callout = (at) => {
      const el = one(".gd-callout");
      if (!el) return;
      const icon = one("svg", el);
      k.enter(el, at, { y: 46 }, { duration: 0.65, ease: "back.out(1.5)" });
      tl.fromTo(icon, { rotation: 0 }, { keyframes: { rotation: [0, -16, 13, -8, 5, 0] }, duration: 0.8, ease: "none", immediateRender: false }, at + 0.3);
      k.flare(icon, at + 0.3, { rest: 0.12 });
      for (let t = at + 3.2; t < end - 1.4; t += 2.8) k.again(icon, t, { rest: 0.12 });
    };

    // ---- on every slide ----

    const pulse = one(".chain__pulse");
    const runs = Math.max(2, Math.round(seconds / 3.4));
    // pathLength 1000; the dash pattern repeats, so whole runs meet again.
    tl.fromTo(pulse, { strokeDashoffset: 90 }, { strokeDashoffset: 90 - 1000 * runs, duration: seconds, ease: "none" }, 0);
    if (light) all(".chain__atom").forEach((atom) => atom.remove());

    const icon = one(".gd-head__icon svg");
    if (icon) {
      tl.fromTo(icon, { scale: 1, rotation: 0 }, { keyframes: { scale: [1, 0.7, 1.12, 1], rotation: [0, -14, 6, 0] }, duration: 0.8, ease: "power1.inOut" }, 0.12);
      k.flare(icon, 0.3, { rest: 0.1 });
    }

    (scenes[id] ?? scenes.drug)(k);
  }

  function splitWords(el) {
    const words = [];
    // Words in a grid or flex box would each become an item of their own.
    if (/grid|flex/.test(getComputedStyle(el).display)) {
      const line = document.createElement("span");
      line.append(...el.childNodes);
      el.append(line);
    }
    const walk = (node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === 3) {
          const parts = child.data.split(/(\s+)/);
          child.replaceWith(...parts.filter(Boolean).map((part) => {
            if (/^\s+$/.test(part)) return document.createTextNode(" ");
            const span = document.createElement("span");
            span.className = "word";
            span.textContent = part;
            words.push(span);
            return span;
          }));
        } else if (child.nodeType === 1 && child.namespaceURI.endsWith("xhtml")) walk(child);
      }
    };
    walk(el);
    return words;
  }

  /** One light hopping along a list of targets for the rest of the video. */
  const patrol = (k, targets, from, gap = 1) => {
    for (let t = from, i = 0; t < k.end - 1.3; t += gap, i++) k.again(targets[i % targets.length], t);
  };

  const scenes = {
    /** Molecule, effects, risks. */
    drug(k) {
      const settled = k.hero(k.one(".gd-art > .gd-mol"));
      const formula = k.one(".gd-formula");
      if (formula) k.enter(formula, settled - 0.1, { y: 24 });
      const [effects, risks] = k.all(".gd-panel");
      const t = k.panel(effects, settled, 1);
      k.callout(k.panel(risks, t + 0.15, -1) + 0.25);
    },

    cover(k) {
      const { tl, light, seconds } = k;
      const cards = k.all(".gd-fan__card");
      const title = k.one(".gd-holo");
      // Complete from the first frame: it is also the picture in the profile grid.
      cards.forEach((card, i) => {
        const tilt = parseFloat(card.style.getPropertyValue("--tilt"));
        const dy = parseFloat(card.style.getPropertyValue("--dy")) * 34;
        const row = i < 4 ? 0 : 1;
        const column = row ? i - 5 : i - 1.5;
        gsap.set(card, { x: 0, y: dy, rotation: tilt, transformPerspective: 1500 });
        // Gathered into one deck, then dealt again.
        tl.to(card, { x: -column * 230, y: (row ? -150 : 150) + i * -3, rotation: i * 1.6 - 5, duration: 0.75, ease: "power3.inOut" }, 1.5 + i * 0.045)
          .to(card, { rotationY: 180, duration: 0.42, ease: "power2.in" }, 2.45 + i * 0.03)
          .set(card, { zIndex: 10 - i }, 2.4)
          .to(card, { x: 0, y: dy, rotation: tilt, duration: 0.95, ease: "expo.out" }, 3.0 + i * 0.14)
          .to(card, { rotationY: 360, duration: 0.8, ease: "power3.out" }, 3.0 + i * 0.14)
          .to(card, { y: dy - 12, duration: 0.9, ease: "sine.inOut", yoyo: true, repeat: 1 }, 5.4 + i * 0.09);
        if (light) {
          const face = k.one(".gd-fan__face", card);
          gsap.set(face, { opacity: 0 });
          tl.to(face, { keyframes: { opacity: [0, 0.95, 0.05, 0] }, duration: 1.3, ease: "none" }, 3.0 + i * 0.14)
            .to(face, { keyframes: { opacity: [0, 0.5, 0] }, duration: 0.9, ease: "none" }, 5.5 + i * 0.12);
          const bonds = k.all(".gd-mol__bonds path", card);
          gsap.set(bonds, { opacity: 0 });
          tl.to(bonds, { keyframes: { opacity: [0, 1, 0] }, duration: 0.7, ease: "none", stagger: 0.03 }, 3.5 + i * 0.14);
        }
      });
      if (light) {
        gsap.set(title, { "--sweep": "130%" });
        tl.fromTo(title, { "--sweep": "130%" }, { "--sweep": "-30%", duration: 1.7, ease: "power1.inOut" }, 0.25)
          .fromTo(title, { "--sweep": "130%" }, { "--sweep": "-30%", duration: 1.9, ease: "power1.inOut", immediateRender: false }, 4.6);
      }
      tl.to(k.one(".gd-speaker__avatar"), { rotation: 360, duration: 1.4, ease: "power3.inOut" }, 3.1);
      const arrow = k.one(".reel__swipe svg");
      k.sway(arrow, { x: 16 }, Math.round(seconds / 1.14));
      if (light) k.sway(gsap.set(arrow, { opacity: 0.1 }) && arrow, { opacity: 0.8 }, Math.round(seconds / 1.14));
    },

    what(k) {
      const circles = k.all(".gd-venn__circle");
      const labels = k.all(".gd-venn text:not(.gd-venn__core)");
      const core = k.one(".gd-venn__core");
      const away = [[-44, -26], [44, -26], [0, 46]];
      circles.forEach((circle, i) => {
        const [x, y] = away[i];
        // Apart and dim at first, then drawn together.
        gsap.set(circle, { opacity: k.light ? 0 : DIM * 2, x: 0, y: 0 });
        k.tl.fromTo(circle, { x: 0, y: 0 }, { keyframes: { x: [0, x, 0], y: [0, y, 0] }, duration: 1.5, ease: "power2.inOut", immediateRender: false }, 0.2 + i * 0.16);
        if (!k.light) k.tl.to(circle, { opacity: 1, duration: 0.6 }, 0.4 + i * 0.16).to(circle, { opacity: DIM * 2, duration: 0.5 }, k.end);
      });
      k.enter(labels, 0.6, { scale: 0.8 }, { stagger: 0.16, duration: 0.6, ease: "back.out(2)" });
      circles.forEach((circle, i) => k.flare(circle, 0.5 + i * 0.16, { rest: 0.1 }));
      circles.forEach((circle) => k.again(circle, 1.72, { rest: 0.1 }));
      k.enter(core, 1.62, { scale: 0.4 }, { duration: 0.7, ease: "back.out(2.4)" });
      k.flare(core, 1.7, { rest: 0.25 });
      const [meaning, framing] = k.all(".gd-panel");
      k.callout(k.panel(framing, k.panel(meaning, 2.3, 1) + 0.15, -1) + 0.25);
      patrol(k, [circles[0], circles[1], circles[2], core], 5.2, 1.25);
    },

    why(k) {
      const cards = k.all(".gd-motive");
      cards.forEach((card, i) => {
        const at = 0.5 + i * 1.15;
        gsap.set(card, { transformPerspective: 1400, transformOrigin: "0% 50%" });
        k.enter(card, at, { rotationY: 38 }, { duration: 0.95, ease: "expo.out" });
        const icon = k.one(".gd-motive__icon", card);
        k.tl.fromTo(icon, { scale: 0.55, rotation: -20 }, { scale: 1, rotation: 0, duration: 0.9, ease: "elastic.out(1, 0.55)", immediateRender: false }, at + 0.15);
        k.words([k.one("h3", card), ...k.all("li", card)], at + 0.25);
        k.flare(icon, at + 0.2, { rest: 0.14 });
      });
      k.callout(4.2);
      patrol(k, cards.map((card) => k.one(".gd-motive__icon", card)), 5, 1.1);
    },

    survey(k) {
      const { tl, light, end } = k;
      const rows = k.all(".gd-survey__rows li");
      const value = (row, name) => parseFloat(row.style.getPropertyValue(name));
      const zero = (2 / 12) * 100;
      if (!light) k.enter(k.all(".gd-key"), 0.3, { x: -30 }, { stagger: 0.15 });
      rows.forEach((row, i) => {
        const at = 0.5 + i * 0.09;
        const order = Number(row.dataset.row);
        const ranked = Number(row.dataset.desire);
        const [a, b] = [k.one(".gd-survey__dot--intimacy", row), k.one(".gd-survey__dot--desire", row)];
        const span = k.one(".gd-survey__span", row);
        gsap.set(row, { x: 0, y: 0, yPercent: order * 100 });
        gsap.set([a, b], { left: `${zero}%`, opacity: light ? 0 : 0.4 });
        gsap.set(span, { scaleX: 0 });
        tl.to(a, { left: `${value(row, "--a")}%`, duration: 1.1, ease: "expo.out" }, at)
          .to(b, { left: `${value(row, "--b")}%`, duration: 1.3, ease: "expo.out" }, at + 0.12)
          .to(span, { scaleX: 1, duration: 0.8 }, at + 0.5);
        if (!light) {
          tl.to([a, b], { opacity: 1, duration: 0.3 }, at).to([a, b], { opacity: 0.4, duration: 0.4 }, end);
          k.enter(k.all(".gd-survey__name, .gd-survey__value", row), at, {}, { stagger: 0.05 });
        }
        // Sorted by desire halfway through, strongest first.
        const sort = 4.6;
        tl.to(row, { yPercent: ranked * 100, duration: 1.15, ease: "power4.inOut" }, sort + ranked * 0.05)
          .to(row, { yPercent: order * 100, duration: 0.6, ease: "power3.inOut" }, end)
          .to([a, b], { left: `${zero}%`, duration: 0.55, ease: "power3.inOut" }, end)
          .to(span, { scaleX: 0, duration: 0.4, ease: "power2.in" }, end);
        k.flare([a, b], at + 0.1, { rest: 0.12, stagger: 0.1 });
        k.again(b, sort + 1 + ranked * 0.1, { peak: 1, rest: 0.12 });
      });
      const key = k.one(".gd-key--desire");
      if (!light) tl.to(key, { keyframes: { scale: [1, 1.16, 1] }, duration: 0.8, ease: "sine.inOut" }, 4.4);
      k.callout(6.6);
    },

    classes(k) {
      const lanes = k.all(".gd-lane");
      const from = [{ x: -60, y: -40 }, { x: 60, y: -40 }, { x: -60, y: 40 }, { x: 60, y: 40 }];
      lanes.forEach((lane, i) => {
        const at = 0.45 + i * 0.6;
        k.enter(lane, at, from[i], { duration: 0.8, ease: "expo.out" });
        const icon = k.one(".gd-lane__icon", lane);
        k.tl.fromTo(icon, { scale: 0.4 }, { scale: 1, duration: 0.8, ease: "elastic.out(1, 0.5)", immediateRender: false }, at + 0.15);
        k.flare(icon, at + 0.2, { rest: 0.12 });
        k.enter(k.all(".gd-chip", lane), at + 0.35, { scale: 0.6 }, { stagger: 0.09, duration: 0.55, ease: "back.out(2.4)" });
      });
      const stars = k.all(".gd-chip__classic svg");
      k.enter(k.one(".gd-legend"), 3.4, { y: 20 });
      k.tl.fromTo(stars, { rotation: 0, scale: 1 }, { keyframes: { rotation: [0, 72, 144], scale: [1, 1.9, 1] }, duration: 0.9, stagger: 0.2, ease: "power1.inOut", immediateRender: false }, 3.5);
      k.flare(stars, 3.6, { rest: 0.25, stagger: 0.2 });
      k.callout(4.4);
      for (let t = 6.4; t < k.end - 1.8; t += 2.2) k.again(stars, t, { rest: 0.25, stagger: 0.15 });
      patrol(k, lanes.map((lane) => k.one(".gd-lane__icon", lane)), 5.2, 1.3);
    },

    /** The methyl group moves around the ring: three substances, one skeleton. */
    cathinones(k) {
      const { tl, light, end } = k;
      k.molecule(k.one(".gd-hop .gd-mol"), 0.35, { turn: 9 });
      const groups = k.all(".gd-hop__methyl");
      const buttons = k.all(".gd-segments button");
      gsap.set(groups, { opacity: light ? 0 : 0.12 });
      gsap.set(k.all("circle", pane(groups)), { opacity: 0, scale: 0.2, transformOrigin: "50% 50%" });
      const hop = 1.15;
      let last = -1;
      for (let t = 1.3, i = 0; t < end - 0.7; t += hop, i++) {
        const n = i % 3;
        const circle = k.one("circle", groups[n]);
        if (last >= 0) {
          tl.to(groups[last], { opacity: light ? 0 : 0.12, duration: 0.28 }, t).to(k.one("circle", groups[last]), { opacity: 0, scale: 0.2, duration: 0.25 }, t);
          if (!light) tl.to(buttons[last], { backgroundColor: "rgba(245,245,245,0)", color: "#f5f5f5", duration: 0.25 }, t);
        }
        tl.to(groups[n], { opacity: 1, duration: 0.2 }, t + 0.05).to(circle, { opacity: light ? 1 : 0.6, scale: 1, duration: 0.45, ease: "back.out(3)" }, t + 0.05);
        if (light) tl.to(groups[n], { opacity: 0.3, duration: 0.6 }, t + 0.45);
        else tl.to(buttons[n], { backgroundColor: "rgba(245,245,245,1)", color: "#0b0b0c", duration: 0.25 }, t + 0.05);
        last = n;
      }
      tl.to(groups, { opacity: light ? 0 : 0.12, duration: 0.4 }, end).to(groups.map((g) => k.one("circle", g)), { opacity: 0, duration: 0.3 }, end);
      if (!light) tl.to(buttons, { backgroundColor: "rgba(245,245,245,0)", color: "#f5f5f5", duration: 0.35 }, end);
      const [effects, risks] = k.all(".gd-panel");
      k.panel(risks, k.panel(effects, 1.7, 1) + 0.15, -1);

      function pane() { return k.pane; }
    },

    ghb(k) {
      const { tl, light, end } = k;
      const [gbl, ghb, bdo] = k.all(".gd-tile");
      k.enter(gbl, 0.35, { x: -60 }, { ease: "expo.out" });
      k.enter(bdo, 0.5, { x: 60 }, { ease: "expo.out" });
      k.molecule(k.one(".gd-mol", gbl), 0.5, { turn: 14 });
      k.molecule(k.one(".gd-mol", bdo), 0.65, { turn: -14 });
      const arrows = k.all(".gd-arrow");
      k.enter(arrows, 1.1, {}, { duration: 0.5 });
      k.enter(ghb, 1.5, { scale: 0.8 }, { duration: 0.8, ease: "elastic.out(1, 0.6)" });
      k.molecule(k.one(".gd-mol", ghb), 1.6, { turn: 18 });
      if (light) {
        gsap.set(arrows, { opacity: 0 });
        tl.to(arrows, { opacity: 0.75, duration: 0.4 }, 1.1).to(arrows, { opacity: 0, duration: 0.4 }, end);
      } else {
        // Each arrival gives the middle a small push.
        for (let t = 3.2; t < end - 1; t += 1.3) tl.to(ghb, { keyframes: { scale: [1, 1.035, 1] }, duration: 0.6, ease: "sine.inOut" }, t);
      }
      const [effects, risks] = k.all(".gd-panel");
      k.panel(risks, k.panel(effects, 2.2, 1) + 0.15, -1);
    },

    cocaineMdma(k) {
      k.all(".gd-half").forEach((half, i) => {
        const at = 0.45 + i * 1.5;
        k.enter(half, at, { x: i ? 80 : -80 }, { duration: 0.85, ease: "expo.out" });
        let t = at + 0.5;
        for (const item of k.all("li", half)) {
          k.tl.fromTo(k.one("svg", item), { scale: 0.3 }, { scale: 1, duration: 0.6, ease: "back.out(2.6)", immediateRender: false }, t);
          t = Math.max(t + 0.3, k.words(k.one("span", item), t, 0.022) - 0.35);
        }
        const synapse = k.one(".gd-synapse", half);
        if (k.light) {
          gsap.set(synapse, { opacity: 0 });
          k.tl.to(synapse, { opacity: 0.85, duration: 0.5 }, at + 0.3).to(synapse, { opacity: 0, duration: 0.4 }, k.end);
        }
      });
    },

    /** The self drifts away from the body. */
    ketamine(k) {
      const [body, ...ghosts] = k.all(".gd-ghosts > .gd-mol");
      const settled = k.hero(body, 10);
      if (!k.light) {
        gsap.set(ghosts, { opacity: 0 });
        k.tl.to(ghosts[0], { opacity: 0.42, duration: 0.8 }, 1.2).to(ghosts[1], { opacity: 0.22, duration: 0.9 }, 1.4).to(ghosts, { opacity: 0, duration: 0.5 }, k.end);
      }
      const formula = k.one(".gd-formula");
      if (formula) k.enter(formula, settled - 0.1, { y: 24 });
      const [effects, risks] = k.all(".gd-panel");
      k.panel(risks, k.panel(effects, settled, 1) + 0.15, -1);
    },

    poppers(k) {
      k.molecule(k.one(".gd-levels__mol .gd-mol"), 0.3, { turn: 20 });
      k.enter(k.one(".gd-levels__title"), 0.6, { y: 16 });
      // From the person outwards.
      const rings = k.all(".gd-levels ellipse").reverse();
      const labels = k.all(".gd-levels > svg text");
      rings.forEach((ring, i) => {
        const at = 0.8 + i * 0.38;
        k.enter(ring, at, { scale: 0.3 }, { duration: 0.85, ease: "back.out(1.5)" });
        k.enter(labels[i], at + 0.15, {}, { duration: 0.5 });
        k.flare(ring, at + 0.1, { rest: 0.08 });
      });
      k.enter(k.one(".gd-levels .gd-note"), 2.4);
      const [effects, risks] = k.all(".gd-panel");
      k.callout(k.panel(risks, k.panel(effects, 2.4, 1) + 0.15, -1) + 0.25);
      for (let t = 4.6; t < k.end - 2; t += 2.4) rings.forEach((ring, i) => k.again(ring, t + i * 0.2, { rest: 0.08, peak: 0.7 }));
    },

    pde5(k) {
      const { tl, end } = k;
      k.enter(k.one(".gd-halflife h3"), 0.3, { y: 16 });
      k.all(".gd-halflife a").forEach((row, i) => {
        const at = 0.5 + i * 0.5;
        k.enter(k.one(".gd-halflife__name", row), at + 0.2, { x: 30 });
        k.molecule(k.one(".gd-mol", row), at, { step: 0.035, turn: 14 });
        const [bar, label] = [k.one("i", row), k.one("strong", row)];
        gsap.set(bar, { scaleX: 0.02, transformOrigin: "0 50%" });
        const length = i ? 2 : 0.6;
        tl.to(bar, { scaleX: 1, duration: length, ease: "power2.inOut" }, at + 0.5).to(bar, { scaleX: 0.02, duration: 0.5, ease: "power2.inOut" }, end);
        k.enter(label, at + 0.5 + length * 0.8, { x: -20 }, { duration: 0.5, ease: "back.out(2)" });
        k.flare(bar, at + 0.5 + length * 0.5, { rest: 0.12 });
      });
      const [effects, risks] = k.all(".gd-panel");
      k.callout(k.panel(risks, k.panel(effects, 2.3, 1) + 0.15, -1) + 0.25);
    },

    stimPde5(k) {
      k.all(".gd-half").forEach((half, i) => {
        const at = 0.45 + i * 1.4;
        k.enter(half, at, { y: i ? 70 : -70 }, { duration: 0.85, ease: "expo.out" });
        const vessel = k.one(".gd-vessel", half);
        if (k.light) {
          gsap.set(vessel, { opacity: 0 });
          k.tl.to(vessel, { opacity: 0.42, duration: 0.6 }, at + 0.3).to(vessel, { opacity: 0, duration: 0.4 }, k.end);
        }
        k.all("li", half).forEach((item, n) => {
          const t = at + 0.5 + n * 0.42;
          k.tl.fromTo(k.one("svg", item), { scale: 0.3, rotation: -30 }, { scale: 1, rotation: 0, duration: 0.6, ease: "back.out(2.6)", immediateRender: false }, t);
          k.words(k.one("span", item), t, 0.03);
        });
      });
      k.enter(k.one(".gd-note"), 3.6);
      k.callout(4);
    },

    /** Two routes into one pathway, and what the pressure does. */
    poppersPde5(k) {
      const { tl, light, end } = k;
      const routes = k.all(".gd-flow__pair > div");
      routes.forEach((route, i) => {
        const [chip, arrow, text] = route.children;
        const side = i ? 1 : -1;
        k.enter(chip, 0.4 + i * 0.25, { x: 60 * side }, { ease: "expo.out" });
        k.enter(arrow, 0.8 + i * 0.25, { y: -24 }, { duration: 0.5 });
        k.enter(text, 1 + i * 0.25, { y: -26 }, { duration: 0.6, ease: "back.out(1.6)" });
      });
      const merge = k.one(".gd-flow__merge");
      k.enter(merge, 1.6);
      if (light) gsap.set(merge, { opacity: 0 }) && tl.to(merge, { opacity: 0.8, duration: 0.3 }, 1.6).to(merge, { opacity: 0, duration: 0.4 }, end);
      const step = k.one(".gd-flow__step");
      k.enter(step, 1.95, { scale: 0.86 }, { duration: 0.7, ease: "elastic.out(1, 0.6)" });
      k.enter(k.one(".gd-flow__down"), 2.4, { y: -20 }, { duration: 0.5 });
      const collapse = k.one(".gd-flow__end");
      k.enter(collapse, 2.65, { scale: 1.25 }, { duration: 0.5, ease: "power4.in" });
      k.flare(collapse, 3.1, { rest: 0.14, decay: 0.8 });
      for (let t = 4.6; t < end - 1; t += 1.5) k.again(collapse, t, { rest: 0.14, peak: 0.85 });
      k.enter(k.all(".gd-bars h3, .gd-bars .gd-note, .gd-bars__legend, .gd-bars h4"), 3.4, {}, { stagger: 0.06 });
      k.all(".gd-bars__row").forEach((row, i) => {
        const [bar, label] = [k.one("i", row), k.one("strong", row)];
        const at = 3.8 + i * 0.22;
        gsap.set(bar, { scaleX: 0.02, transformOrigin: "0 50%" });
        tl.to(bar, { scaleX: 1, duration: 1, ease: "expo.out" }, at).to(bar, { scaleX: 0.02, duration: 0.5, ease: "power2.inOut" }, end);
        k.enter(label, at + 0.35, { x: -24 }, { duration: 0.5 });
        k.flare(bar, at + 0.25, { rest: 0.1 });
      });
      k.enter(k.all(".gd-half").slice(1), 3.3, { y: 40 }, { duration: 0.6 });
      k.callout(5.2);
    },

    interactions(k) {
      const rows = k.all(".gd-row");
      rows.forEach((row, i) => {
        const at = 0.45 + i * 0.72;
        k.enter(row, at, { x: i % 2 ? 90 : -90 }, { duration: 0.8, ease: "expo.out" });
        const icon = k.one(".gd-row__icon svg", row);
        k.tl.fromTo(icon, { scale: 0.3 }, { scale: 1, duration: 0.8, ease: "elastic.out(1, 0.5)", immediateRender: false }, at + 0.2);
        k.flare(icon, at + 0.25, { rest: 0.12 });
        k.enter(k.all(".gd-chip", row), at + 0.4, { scale: 0.6 }, { stagger: 0.08, duration: 0.5, ease: "back.out(2.4)" });
      });
      k.callout(4.5);
      patrol(k, rows.map((row) => k.one(".gd-row__icon svg", row)), 5.6, 0.9);
    },

    harmReduction(k) {
      const [substances, health] = k.all(".gd-panel");
      k.panel(health, k.panel(substances, 0.45, 1) + 0.25, -1);
    },

    /** Breathing and compressions keep their real rhythm: 110 a minute. */
    emergency(k) {
      const { tl, light, end } = k;
      const signs = k.all(".gd-signs li");
      k.enter(signs, 0.35, { y: -46 }, { stagger: 0.2, duration: 0.6, ease: "back.out(1.8)" });
      signs.forEach((sign, i) => k.flare(k.one("svg", sign), 0.45 + i * 0.2, { rest: 0.12 }));
      k.enter(k.one(".gd-phones h3"), 1.5, { x: -40 });
      const numbers = k.all(".gd-phones a");
      k.enter(numbers, 1.6, { scale: 0.6 }, { stagger: 0.18, duration: 0.8, ease: "elastic.out(1, 0.55)" });
      k.flare(k.all(".gd-phones strong"), 1.75, { rest: 0.3, stagger: 0.18 });
      for (let t = 4; t < end - 1.2; t += 1.6) k.again(k.all(".gd-phones strong"), t, { rest: 0.3, peak: 0.95, stagger: 0.12 });
      k.all(".gd-aid").forEach((aid, i) => {
        const at = 2.4 + i * 0.9;
        k.enter(aid, at, { y: 60 }, { duration: 0.7, ease: "expo.out" });
        if (!light) k.all("li", aid).forEach((item, n) => k.words(item, at + 0.35 + n * 0.45, 0.026));
        else {
          const icon = k.one(".gd-aid__icon svg", aid);
          gsap.set(icon, { opacity: 0 });
          tl.to(icon, { opacity: 0.6, duration: 0.5 }, at + 0.2).to(icon, { opacity: 0, duration: 0.4 }, end);
        }
      });
      k.callout(5.2);
    },

    practice(k) {
      const cards = k.all(".gd-takeaway");
      cards.forEach((card, i) => {
        const at = 0.45 + i * 0.95;
        gsap.set(card, { transformPerspective: 1400 });
        k.enter(card, at, { rotationX: -32, y: 40 }, { duration: 0.9, ease: "expo.out" });
        const icon = k.one(".gd-takeaway__icon", card);
        k.tl.fromTo(icon, { scale: 0.4, rotation: -25 }, { scale: 1, rotation: 0, duration: 0.9, ease: "elastic.out(1, 0.55)", immediateRender: false }, at + 0.15);
        k.words([k.one("h3", card), k.one("p", card)], at + 0.25, 0.026);
        k.flare(icon, at + 0.2, { rest: 0.14 });
      });
      patrol(k, cards.map((card) => k.one(".gd-takeaway__icon", card)), 5.4, 1);
    },
  };
})();
