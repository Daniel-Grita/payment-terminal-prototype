/*
 * Views — the photos the terminal can be shown in, and the turn from one to the next.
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
 * The P3's front view is laid out by styles.css when at rest (flat: true); its values here only
 * serve the turn.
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
        outline: true,
        photo: "assets/terminal-device.webp", size: [796, 2000],
        crop: [0, 0, 796, 2000],
        corners: [[47, 362], [748, 362], [748, 1915], [47, 1915]]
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

  // Corners moved to a new origin and scaled: photo to device to window, and back.
  function place(corners, x, y, scale) {
    return corners.map(function (c) { return [(c[0] - x) * scale, (c[1] - y) * scale]; });
  }

  function load(src) {
    var img = body.cloneNode();
    img.src = src;
    return img.decode().then(function () { return img; });
  }

  // A view with its photo and shadow, ready to paint.
  function loadView(model, angle) {
    var view = VIEWS[model][angle];
    var name = "assets/terminal-" + model + "-" + angle;
    return Promise.all([load(view.photo || name + ".webp"), load(name + "-shadow.webp")])
      .then(function (images) { return { view: view, photo: images[0], shadow: images[1] }; });
  }

  /* ---------- At rest ---------- */

  // Sizes the device to a view and puts the screen on its display. A flat view gets the same
  // layout while it turns, and styles.css's own once it rests.
  function lay(view, shadowSrc, turning) {
    var vars = {
      "--view-x": view.crop[0] + "px", "--view-y": view.crop[1] + "px",
      "--view-w": view.crop[2] + "px", "--view-h": view.crop[3] + "px",
      "--view-matrix": warp(place(view.corners, view.crop[0], view.crop[1], 1)).toString(),
      "--view-shadow": 'url("' + shadowSrc + '")'
    };
    for (var name in vars) device.style.setProperty(name, vars[name]);
    device.classList.toggle("is-warped", turning || !view.flat);
    device.classList.toggle("has-outline", !!view.outline);
    device.classList.toggle("is-turning", turning);
    window.dispatchEvent(new Event("resize"));   // app.js re-fits the device to its new size
  }

  function rest(stop) {
    turn = null;
    stop.photo.className = "device__body";
    stop.photo.removeAttribute("style");
    body.replaceWith(stop.photo);
    body = stop.photo;
    shadows.textContent = photos.textContent = "";
    lay(stop.view, stop.shadow.getAttribute("src"), false);
  }

  /* ---------- The turn ---------- */
  // The screen's four corners travel from one display to the next, and the app stays live on
  // them. The photos are warped to keep their displays on those same corners while one
  // dissolves into the other, so only the terminal's body changes, never the screen's edge.

  var STEP = 650;            // ms from one angle to the next
  var STEP_THROUGH = 950;    // ms from side to side, passing the front
  var STEP_BACK = 0.13;      // how much smaller it gets halfway, so its body stays in the window

  var turn = null;           // the turn under way: { corners (in the window), layers, frame }
  var shadows = layerGroup("device__shadows");
  var photos = layerGroup("device__photos");

  function layerGroup(className) {
    var group = document.createElement("div");
    group.className = className;
    group.setAttribute("aria-hidden", "true");
    device.insertBefore(group, body);
    return group;
  }

  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2; }

  // How much of the terminal is display. The lower it is, the more body there is to give the
  // photo away when it is warped far from its own angle.
  function displayShare(view) {
    var c = view.corners;
    return (c[1][0] - c[0][0]) * (c[3][1] - c[0][1]) / (view.crop[2] * view.crop[3]);
  }

  // 0 to 1 in the middle of a step, nearer to the end where the bulkier photo belongs.
  function dissolve(p, late) {
    var t = Math.min(Math.max((p - (late ? 0.4 : 0.2)) / 0.4, 0), 1);
    return t * t * (3 - 2 * t);
  }

  function mix(a, b, t) {
    return a.map(function (c, i) { return [c[0] + (b[i][0] - c[0]) * t, c[1] + (b[i][1] - c[1]) * t]; });
  }

  // Where a view's display sits in the window: lays the view out to measure it, unpainted.
  function windowCorners(stop) {
    lay(stop.view, stop.shadow.getAttribute("src"), true);
    var at = origin();
    return place(place(stop.view.corners, stop.view.crop[0], stop.view.crop[1], at.scale), -at.x, -at.y, 1);
  }

  function origin() {
    var box = fit.getBoundingClientRect();
    return { x: box.left, y: box.top, scale: parseFloat(device.style.getPropertyValue("--scale")) };
  }

  function addLayer(stop, opacity) {
    var size = stop.view.size || [2000, 2000];
    stop.photo.className = stop.shadow.className = "";
    stop.photo.style.width = size[0] + "px";
    stop.shadow.style.width = size[0] + 400 + "px";     // baked with 200 px to spare on each side
    shadows.appendChild(stop.shadow);
    photos.appendChild(stop.photo);
    return {
      stop: stop, opacity: opacity, from: opacity,
      toScreen: warp(stop.view.corners).inverse()        // photo pixels to screen units
    };
  }

  // Turns through the stops to the last one. A turn already under way hands over from where it
  // is, so a new choice never waits and never jumps.
  function turnTo(current, stops) {
    var target = stops[stops.length - 1];
    if (turn) cancelAnimationFrame(turn.frame);
    var from = turn ? turn.layers : [addLayer(current, 1)];
    from.forEach(function (layer) { layer.from = layer.opacity; });
    var path = [turn ? turn.corners : windowCorners(current)].concat(stops.map(windowCorners));
    var at = origin();                                   // the target's layout, from here on
    var layers = from.concat(stops.map(function (stop) { return addLayer(stop, 0); }));
    var steps = stops.length;
    var late = [current].concat(stops).map(function (stop, i, all) {
      return i > 0 && displayShare(stop.view) < displayShare(all[i - 1].view);
    });
    var duration = steps > 1 ? STEP_THROUGH : STEP;
    var start = null;
    turn = { corners: path[0], layers: layers, frame: 0 };

    function frame(now) {
      if (start === null) start = now;
      // A frame carries the time it was due, which can be just before the start.
      var t = Math.min(Math.max((now - start) / duration, 0), 1);
      if (t === 1) { rest(target); return; }
      var p = easeInOut(t) * steps;
      var i = Math.min(Math.floor(p), steps - 1);
      var size = 1 - STEP_BACK * Math.sin(Math.PI * p / steps);
      var cx = window.innerWidth / 2, cy = window.innerHeight / 2;
      turn.corners = place(place(mix(path[i], path[i + 1], p - i), cx, cy, size), -cx, -cy, 1);
      var onDevice = warp(place(turn.corners, at.x, at.y, 1 / at.scale));
      device.style.setProperty("--view-matrix", onDevice.toString());
      layers.forEach(function (layer, n) {
        var k = n - from.length + 1;                     // 0 or less: a layer we turn away from
        layer.opacity = k > 0
          ? dissolve(p - k + 1, late[k]) - (k < steps ? dissolve(p - k, late[k + 1]) : 0)
          : layer.from * (1 - dissolve(p, late[1]));
        var onPhoto = onDevice.multiply(layer.toScreen);
        layer.stop.photo.style.transform = onPhoto.toString();
        layer.stop.shadow.style.transform = onPhoto.translate(-200, -170).toString();
        layer.stop.photo.style.opacity = layer.stop.shadow.style.opacity = layer.opacity;
      });
      turn.frame = requestAnimationFrame(frame);
    }
    frame(performance.now());                            // paints the start in this same frame
  }

  var request = 0;
  var chosen = { model: "p3", angle: "front" };          // as in index.html

  window.VIEWS = {
    // Waits for the images, then turns to the view, or swaps to it at once. If another view was
    // asked for meanwhile, this one is dropped; if a photo fails to load, the current view stays.
    set: function (model, angle, animate) {
      var mine = ++request;
      if (model === chosen.model && angle === chosen.angle) return;
      var through = model === chosen.model && angle !== "front" && chosen.angle !== "front";
      Promise.all([loadView(chosen.model, chosen.angle)]
        .concat(through ? loadView(model, "front") : [], loadView(model, angle)))
        .then(function (stops) {
          if (mine !== request) return;
          chosen = { model: model, angle: angle };
          if (animate && !reducedMotion.matches) turnTo(stops[0], stops.slice(1));
          else rest(stops[stops.length - 1]);
        })
        .catch(function (err) { console.warn("Terminal view not loaded: " + model + " " + angle, err); });
    }
  };
})();
