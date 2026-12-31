/*
 * Views — the photos the terminal can be shown in, and the swipe from one to the next.
 * Prototype chrome, not part of the terminal design. The stage menu picks the view.
 *
 * Each photo is 2000 × 2000 with a transparent background: assets/terminal-<model>-<angle>.webp,
 * with its shadow in the same name plus "-shadow". An entry gives, in photo pixels:
 *   crop     x, y, width, height of the terminal inside the photo
 *   corners  the display's top left, top right, bottom right and bottom left, with its rounded
 *            corners extended to sharp points
 * The live 720 × 1600 screen is warped onto those corners, so there is one app for every view.
 * outline: true draws a thin black line around the screen, to cover the photo's grey display
 * edge. Only for a black bezel: on a grey one it would show as a ring.
 * The P3's front view needs only its photo: styles.css lays it out (flat: true).
 */
(function () {
  "use strict";

  var W = 720, H = 1600;     // --screen-w, --screen-h

  // The display's outline in screen units: 64 px corners and the camera notch cut out of the
  // top edge, where the photo's own camera shows through. The same for every photo.
  var SHAPE = "M64 0H316C329 1 331 5 331 15A29 29 0 0 0 388 15C388 5 390 1 403 0H656" +
    "A64 64 0 0 1 720 64V1536A64 64 0 0 1 656 1600H64A64 64 0 0 1 0 1536V64A64 64 0 0 1 64 0Z";

  var VIEWS = {
    p3: {
      left: {
        outline: true,
        crop: [687, 246, 675, 1544],
        corners: [[969.5, 761.2], [1335.3, 584.6], [1320.4, 1550.6], [969.5, 1743.4]]
      },
      front: {
        flat: true,
        photo: "assets/terminal-device.webp"
      },
      right: {
        outline: true,
        crop: [649, 249, 675, 1547],
        corners: [[674.5, 589.8], [1040.9, 766.8], [1040.9, 1749.6], [689.2, 1556.4]]
      }
    },
    // The second Sunmi model; its name isn't on the photos.
    m2: {
      left: {
        crop: [620, 56, 670, 1875],
        corners: [[732.3, 412.4], [1257.4, 174.4], [1243.6, 1544.1], [748.4, 1813.8]]
      },
      front: {
        crop: [622, 164, 756, 1692],
        corners: [[669.3, 249.7], [1329.6, 250.0], [1329.7, 1712.7], [669.2, 1712.7]]
      },
      right: {
        crop: [716, 64, 656, 1838],
        corners: [[746.6, 181.3], [1261.1, 413.7], [1245.8, 1787.1], [761.3, 1523.8]]
      }
    }
  };

  var device = document.getElementById("device");
  var fit = document.getElementById("deviceFit");
  var body = device.querySelector(".device__body");
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  device.querySelector(".device__edge path").setAttribute("d", SHAPE);
  device.style.setProperty("--view-shape", 'path("' + SHAPE + '")');

  // The perspective transform that takes the W × H screen to four corners (Heckbert's
  // square-to-quad solution). g and h are the perspective terms.
  function warp(p) {
    var x0 = p[0][0], x1 = p[1][0], x2 = p[2][0], x3 = p[3][0];
    var y0 = p[0][1], y1 = p[1][1], y2 = p[2][1], y3 = p[3][1];
    var ax = x1 - x2, bx = x3 - x2, sx = x0 - x1 + x2 - x3;
    var ay = y1 - y2, by = y3 - y2, sy = y0 - y1 + y2 - y3;
    var det = ax * by - bx * ay;
    var g = (sx * by - bx * sy) / det;
    var h = (ax * sy - sx * ay) / det;
    return new DOMMatrix([
      (x1 - x0 + g * x1) / W, (y1 - y0 + g * y1) / W, 0, g / W,
      (x3 - x0 + h * x3) / H, (y3 - y0 + h * y3) / H, 0, h / H,
      0, 0, 1, 0,
      x0, y0, 0, 1
    ]);
  }

  function load(src) {
    var img = body.cloneNode();
    img.src = src;
    return img.decode().then(function () { return img; });
  }

  // A view with its photo ready to paint, and its shadow, which styles.css draws from the same URL.
  function loadView(model, angle) {
    var view = VIEWS[model][angle];
    if (view.flat) return load(view.photo).then(function (photo) { return { view: view, photo: photo }; });
    var name = "assets/terminal-" + model + "-" + angle;
    return Promise.all([load(name + ".webp"), load(name + "-shadow.webp")])
      .then(function (images) { return { view: view, photo: images[0], shadow: images[1] }; });
  }

  // Puts the terminal in a view: its photo, the device sized to it and the screen on its display.
  function show(next) {
    var view = next.view;
    if (!view.flat) {
      var x = view.crop[0], y = view.crop[1];
      var vars = {
        "--view-x": x + "px", "--view-y": y + "px",
        "--view-w": view.crop[2] + "px", "--view-h": view.crop[3] + "px",
        "--view-matrix": warp(view.corners.map(function (c) { return [c[0] - x, c[1] - y]; })).toString(),
        "--view-shadow": 'url("' + next.shadow.getAttribute("src") + '")'
      };
      for (var name in vars) device.style.setProperty(name, vars[name]);
    }
    device.classList.toggle("is-warped", !view.flat);
    device.classList.toggle("has-outline", !!view.outline);
    body.replaceWith(next.photo);
    body = next.photo;
    window.dispatchEvent(new Event("resize"));   // app.js re-fits the device to its new size
  }

  /* ---------- The swipe ---------- */
  // The terminal on show moves up and fades out, and the next one follows it up from below into
  // its place. The one leaving is a frozen copy, so the app stays live on the one arriving.
  // The next one turns solid while the other is still fading, so the stage is never empty.
  // travel: how far it moves, as a share of the window's height. scale: its size at the far end.
  var OUT = {
    travel: 0.25, scale: 0.92,
    move: { duration: 250, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "forwards" },
    fade: { duration: 300, easing: "ease", fill: "forwards" }
  };
  var IN = {
    travel: 0.25, scale: 0.92,
    move: { duration: 650, delay: 20, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "backwards" },
    fade: { duration: 250, delay: 20, easing: "linear", fill: "backwards" }
  };

  // Moves an element between two states: { y, scale, opacity }. Resolves once it has arrived.
  function swipe(el, from, to, timing) {
    function transform(at) { return "translateY(" + at.y + "px) scale(" + at.scale + ")"; }
    return Promise.all([
      el.animate({ transform: [transform(from), transform(to)] }, timing.move).finished,
      el.animate({ opacity: [from.opacity, to.opacity] }, timing.fade).finished
    ]);
  }

  function cssAnimations(el) {
    return el.getAnimations({ subtree: true }).filter(function (a) { return a instanceof CSSAnimation; });
  }

  // A copy of the terminal as it looks now, laid exactly over it. It comes after the terminal in
  // the document and has no ids or field names, so app.js never finds it in place of the real one.
  function freeze(left, top) {
    var copy = fit.cloneNode(true);
    var from = fit.querySelectorAll("*"), to = copy.querySelectorAll("*");
    copy.removeAttribute("id");
    copy.classList.add("is-leaving");
    copy.setAttribute("aria-hidden", "true");
    copy.inert = true;
    copy.style.left = left + "px";
    copy.style.top = top + "px";
    to.forEach(function (el) {
      el.removeAttribute("id");
      el.removeAttribute("name");
      if (el.tagName === "IMG") el.decoding = "sync";    // painted at once, with no blank frame
    });
    fit.after(copy);
    // What a clone leaves behind: scroll positions, and how far the CSS animations have run.
    from.forEach(function (el, i) {
      if (el.scrollTop) to[i].scrollTop = el.scrollTop;
      if (el.scrollLeft) to[i].scrollLeft = el.scrollLeft;
    });
    var played = cssAnimations(fit);
    cssAnimations(copy).forEach(function (a, i) { if (played[i]) a.currentTime = played[i].currentTime; });
    return copy;
  }

  // A swipe already under way carries on: the terminal on its way in leaves from where it is.
  function swipeTo(next) {
    var style = getComputedStyle(fit), matrix = new DOMMatrix(style.transform);
    var now = { y: matrix.m42, scale: matrix.m11, opacity: Number(style.opacity) };
    var height = window.innerHeight;
    if (now.opacity > 0) {
      var box = fit.getBoundingClientRect();             // scaled about its centre, and moved by y
      var copy = freeze(box.left + (box.width - parseFloat(style.width)) / 2,
        box.top + (box.height - parseFloat(style.height)) / 2 - now.y);
      swipe(copy, now, { y: -height * OUT.travel, scale: OUT.scale, opacity: 0 }, OUT)
        .then(function () { copy.remove(); });
    }
    fit.getAnimations().forEach(function (a) { a.cancel(); });
    show(next);
    swipe(fit, { y: height * IN.travel, scale: IN.scale, opacity: 0 }, { y: 0, scale: 1, opacity: 1 }, IN)
      .catch(function () { /* cancelled: another view was picked meanwhile */ });
  }

  var request = 0;
  var chosen = { model: "p3", angle: "front" };          // as in index.html

  window.VIEWS = {
    // Waits for the images, then swipes to the view, or swaps to it at once. If another view was
    // asked for meanwhile, this one is dropped; if a photo fails to load, the current view stays.
    set: function (model, angle, animate) {
      var mine = ++request;
      if (model === chosen.model && angle === chosen.angle) return;
      loadView(model, angle)
        .then(function (next) {
          if (mine !== request) return;
          chosen = { model: model, angle: angle };
          if (animate && !reducedMotion.matches) swipeTo(next);
          else show(next);
        })
        .catch(function (err) { console.warn("Terminal view not loaded: " + model + " " + angle, err); });
    }
  };
})();
