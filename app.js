/* Payment Terminal · Flow 2 — interactive prototype
 * State machine, timings and motion follow .design/FLOW.md,
 * which records the Figma prototype reactions and Motion keyframes. */
(function () {
  "use strict";

  // English or French (stage menu › Language). Text written here goes through T(); the
  // screens built once are translated in place by i18n.js. See relocalize() at the end.
  var T = window.I18N.t;

  /* ------------------------------------------------------------------ *
   * Config — straight from the Figma prototype                          *
   * ------------------------------------------------------------------ */

  var MAX_DIGITS = 7; // 99 999,99 € (brief D6)

  // Figma easing names → CSS
  var EASE_OUT = "cubic-bezier(0, 0, 0.58, 1)";
  var EASE_IN = "cubic-bezier(0.42, 0, 1, 1)";

  var INSTANT = { duration: 0 };
  var DISSOLVE_300 = { duration: 300, easing: EASE_OUT };
  var CARD_TAPPED = { duration: 800, easing: EASE_OUT };   // Present Card → Card Read

  // Automatic sequence: after `hold` ms on a state, go to `next` with `transition`.
  // Timings from Figma "PayXpress Compose" › Payment Flow (New), 2026-11-11.
  // Present Card has no timer: the participant clicks the screen to "tap" the card.
  var SEQUENCE = {
    "please-wait":   { hold: 2000, next: "present-card",  transition: INSTANT },
    "card-read":     { hold: 1000, next: "please-wait-2", transition: INSTANT },
    "please-wait-2": { hold: 800,  next: "authorization", transition: INSTANT },
    "authorization": { hold: 2000, next: "approved",      transition: INSTANT },
    "approved":      { hold: 2000, next: "receipt",       transition: DISSOLVE_300 },
    "approved-old":  { hold: 2000, next: "receipt",       transition: DISSOLVE_300 }
  };

  // The stage menu's Interface switch sets <html data-ui="old">; then the end of the payment
  // shows the old software's screens instead of the new ones.
  var OLD_UI_SCREENS = { "approved": "approved-old", "receipt": "receipt-old" };
  // Stage menu › Upcoming features › Alipay QR payments swaps Present Card for the version
  // with an Alipay QR option (Figma "Payment Flow QR Code Alipay", 5987:4877). The old
  // software has no Alipay screens, so an Alipay sale always ends on the new ones.
  function resolveScreen(id) {
    if (id === "present-card" && flags["alipay-qr"]) return "present-card-qr";
    if (payMethod === "alipay") return id;
    return document.documentElement.getAttribute("data-ui") === "old" && OLD_UI_SCREENS[id] || id;
  }
  var OLD_ANNOUNCE = {
    "approved-old": "Debit, CB. Contactless payment accepted",
    "receipt-old": "Payment accepted. Merchant receipt?"
  };

  // What each transaction screen shows (Figma frames 5735:43828 … 5987:6264).
  var TXN_SCREENS = {
    "please-wait":   { body: "loading", prompt: "please wait",                    announce: "Please wait" },
    "present-card":  { body: "card",    prompt: "Insert, swipe or tap<br>your card", announce: "Insert, swipe or tap your card", leds: true },
    // Alternative payments (Figma 5991:16356, 6021:9872), in English. Only Alipay is accepted.
    "present-card-qr": { body: "card-qr", prompt: "Insert, swipe or tap<br>your card", announce: "Insert, swipe or tap your card, or pay by QR code with Alipay", leds: true },
    "alipay-qr":     { body: "alipay",                                            announce: "Alipay. The customer scans the QR code to pay", leds: true },
    "card-read":     { body: "loading", prompt: "card read",                      announce: "Card read" },
    "please-wait-2": { body: "loading", prompt: "please wait",                    announce: "Please wait" },
    "authorization": { body: "loading", prompt: "Authorization<br>Please wait",   announce: "Authorization, please wait", scheme: "CB" },
    "approved":      { body: "approved",                                          announce: "Approved. Payment accepted", date: true },
    "receipt":       { body: "receipt",                                           announce: "Approved. Cardholder receipt?", date: true }
  };

  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ------------------------------------------------------------------ *
   * DOM                                                                 *
   * ------------------------------------------------------------------ */

  var screen = document.getElementById("screen");
  var announcer = document.getElementById("announcer");
  var views = {};

  function txnTemplate(id, cfg) {
    var meta =
      '<span class="txn-debit">debit</span>' +
      // Card sales show CB; Alipay sales show Alipay+ (Figma 5987:6201). #screen[data-method] picks one.
      (cfg.scheme ? '<span class="txn-scheme"><span data-method-only="card">' + cfg.scheme + '</span><span data-method-only="alipay">Alipay+</span></span>' : "") +
      (cfg.date ? '<span class="txn-date">05/08/26 at 12:13:44</span>' : "");

    var thirdRow = cfg.leds
      ? '<div class="leds" aria-hidden="true"><span class="led led--on"></span><span class="led"></span><span class="led"></span><span class="led"></span></div>'
      : cfg.date
        ? '<img class="txn-cb" src="assets/cb-small.svg" alt="" data-method-only="card">'
        : "";

    var body = "";
    if (cfg.body === "loading") {
      body =
        '<p class="panel__prompt">' + cfg.prompt + "</p>" +
        // Looping animation from "Payment Animation.mp4"; a still frame when reduced motion is on.
        '<picture class="loader" aria-hidden="true">' +
        '  <source srcset="assets/loader-still.webp" media="(prefers-reduced-motion: reduce)">' +
        '  <img src="assets/loader.webp" alt="">' +
        "</picture>";
    } else if (cfg.body === "card" || cfg.body === "card-qr") {
      body =
        '<p class="panel__prompt panel__prompt--muted">' + cfg.prompt + "</p>" +
        '<img class="schemes" src="assets/card-schemes@2x.webp" alt="CB, Visa, Mastercard, American Express, Diners Club, Discover, UnionPay, JCB">' +
        // Looping tap-to-pay animation (from the designer's GIF); a still frame when reduced motion is on.
        '<picture class="terminal-art" aria-hidden="true">' +
        '  <source srcset="assets/present-card-still.webp" media="(prefers-reduced-motion: reduce)">' +
        '  <img src="assets/present-card.webp" alt="">' +
        "</picture>" +
        // Alternative payments: a QR option below the card art (Figma 5991:16356). Only Alipay
        // is accepted; WeChat Pay is shown as in Figma but tapping it does nothing.
        (cfg.body === "card-qr"
          ? '<div class="receipt-or qr-or" aria-hidden="true"><span></span><span>or</span><span></span></div>' +
            '<p class="qr-label">Pay by QR code</p>' +
            '<button class="qr-method qr-method--alipay" type="button" data-action="pay-alipay"><img src="assets/alipay-logo@2x.png" alt="Pay with Alipay"></button>' +
            '<div class="qr-method qr-method--wechat" aria-hidden="true"><img src="assets/wechat-pay-logo@2x.png" alt=""></div>' +
            '<span class="qr-divider" aria-hidden="true"></span>'
          : "") +
        '<button class="cta" type="button" data-action="cancel-transaction">cancel transaction</button>' +
        // Clicking anywhere on the screen stands in for tapping the card; this is the keyboard route.
        '<button class="sr-only" type="button" data-action="card-tapped" data-autofocus>Tap card</button>';
    } else if (cfg.body === "alipay") {
      // Merchant-presented QR code (Figma 6021:9872). The QR is traced from Figma's reference
      // image so it stays sharp; clicking the screen stands in for the customer scanning it.
      body =
        '<img class="alipay-logo" src="assets/alipay-logo@2x.png" alt="Alipay">' +
        '<img class="alipay-qr" src="assets/alipay-qr.svg" alt="QR code to scan with the Alipay app">' +
        // "Scanner depuis l’acheteur": scan the customer’s code instead. Not wired in Figma.
        '<div class="cta cta--neutral" aria-hidden="true">scan customer’s QR code</div>' +
        '<button class="cta" type="button" data-action="cancel-transaction">cancel transaction</button>' +
        '<button class="sr-only" type="button" data-action="qr-scanned" data-autofocus>Customer scans the QR code</button>';
    } else if (cfg.body === "approved") {
      body =
        // Plays once from "Payment animation 2.mp4" each time Approved appears (see replayBanner).
        '<picture class="banner">' +
        '  <source srcset="assets/approved-banner-still.webp" media="(prefers-reduced-motion: reduce)">' +
        '  <img src="assets/approved-banner.webp" alt="Approved. Payment accepted" data-replay>' +
        "</picture>" + liveBanner() +
        '<img class="cb-logo" src="assets/cb-logo@2x.webp" alt="CB" data-method-only="card">';   // Alipay: no logo (Figma 5987:6218)
    } else if (cfg.body === "receipt") {
      body =
        '<img class="banner" src="assets/approved-banner-still.webp" alt="Approved. Payment accepted">' + liveBanner() +
        '<p class="receipt-title">Cardholder receipt?</p>' +
        '<p class="receipt-label receipt-label--digital">Digital receipt options</p>' +
        // View receipt opens the ticket (Figma wires "Send by email"; changed on request 2026-11-11).
        receiptOption("view", "view receipt", "icon-view.svg", 307, "open-ticket") +
        receiptOption("email", "send by email", "icon-email.svg", 432) +
        receiptOption("qr", "scan qr code", "icon-qr.svg", 557) +
        '<div class="receipt-or" aria-hidden="true"><span></span><span>or</span><span></span></div>' +
        '<p class="receipt-label receipt-label--print">Print your receipt</p>' +
        receiptOption("print", "print", "icon-printer.svg", 823) +
        // Not wired in Figma; ends the sale so the flow has no dead end.
        '<button class="cta cta--dark" type="button" data-action="skip">skip</button>';
    }

    var overlay = cfg.body === "receipt" ? ticketTemplate() : "";

    return (
      '<section class="view view--txn' + (cfg.body === "approved" ? " view--approved" : "") + (cfg.body === "card" || cfg.body === "card-qr" ? " view--card" : "") + (cfg.body === "alipay" ? " view--qr" : "") + '" data-view="' + id + '">' +
      '  <div class="statusbar statusbar--muted">' +
      '    <span class="statusbar__time">16:25</span>' +
      '    <img class="statusbar__icons" src="assets/status-icons-muted.svg" alt="">' +
      "  </div>" +
      '  <div class="txn-row txn-row--name">Originator name</div>' +
      '  <div class="txn-row txn-row--meta">' + meta + "</div>" +
      '  <div class="txn-row txn-row--leds">' + thirdRow + "</div>" +
      '  <div class="amount amount--txn" data-amount>' +
      '    <span class="amount__pad" aria-hidden="true">€</span>' +
      '    <span class="amount__value" data-amount-value>0,00</span>' +
      '    <span class="amount__cur" aria-hidden="true">€</span>' +
      "  </div>" +
      '  <div class="panel">' + body + "</div>" +
      overlay +
      "</section>"
    );
  }

  // The Approved banner drawn in HTML, for languages other than English: the banner images
  // have "APPROVED / PAYMENT ACCEPTED" baked in. Same colours and layout as the image;
  // styles.css shows one or the other by the page language and plays it in on Approved.
  function liveBanner() {
    return (
      '<div class="banner banner--live" role="img" aria-label="Approved. Payment accepted">' +
      '<span class="banner__bar"></span>' +
      '<span class="banner__text"><span class="banner__l1">Approved</span><span class="banner__l2">Payment accepted</span></span>' +
      '<svg class="banner__tick" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32"/><path d="M20 33l8.5 8.5L45 25"/></svg>' +
      "</div>"
    );
  }

  // One row of the receipt options list. Only rows with an action respond; the rest are
  // shown as designed but inert (Figma wires nothing to them).
  function receiptOption(key, label, icon, top, action) {
    var inner =
      '<span class="receipt-option__icon"><img src="assets/' + icon + '" alt=""></span>' +
      '<span class="receipt-option__label">' + label + "</span>";
    var style = ' style="top:' + top + 'px"';
    return action
      ? '<button class="receipt-option receipt-option--' + key + '" type="button" data-action="' + action + '" data-autofocus' + style + ">" + inner + "</button>"
      : '<div class="receipt-option receipt-option--' + key + '"' + style + ">" + inner + "</div>";
  }

  // Figma "P3 / [Ticket] Ticket in Screen" (5987:4788): a 60% black overlay with the paper
  // receipt. Lines are live text so AMOUNT shows the amount actually entered.
  // With `details` it is the duplicate printed from Transaction's details (Figma 5991:12779):
  // same ticket, its amount taken from the chosen transaction, not the amount being entered.
  // `copy` ("customer" by default) picks which receipt it is; the Old UI shows the merchant's.
  function ticketTemplate(details, copy) {
    var line = function (t) { return '<p class="ticket__line">' + t + "</p>"; };
    var space = '<span class="ticket__space"></span>';
    var big = '<span class="ticket__space ticket__space--big"></span>';
    var amountAttr = details ? "data-detail-amount" : "data-amount-value";
    var label = copy === "merchant" ? "Merchant receipt" : "Customer receipt";
    // On the duplicate, which copy it is changes with the button that opened it (open-copy).
    copy = (copy === "merchant" ? "merchant" : "customer") + " receipt";
    if (details) copy = "<span data-ticket-copy>" + copy + "</span>";
    // On a duplicate (transaction details) the buttons under the ticket work: @ emails it, print
    // only gives press feedback for now. The sale's own ticket keeps them as designed (not wired).
    var btn = function (kind, icon, attrs) {
      var img = '<img src="assets/' + icon + '" alt="">';
      return details
        ? '  <button class="ticket__btn ticket__btn--' + kind + '" type="button" ' + attrs + ">" + img + "</button>"
        : '  <div class="ticket__btn ticket__btn--' + kind + '" aria-hidden="true">' + img + "</div>";
    };
    return (
      '<div class="ticket' + (details ? " ticket--details" : "") + '" role="dialog" aria-modal="true" aria-label="' + label + '" hidden>' +
      '  <div class="statusbar statusbar--muted">' +
      '    <span class="statusbar__time">16:25</span>' +
      '    <img class="statusbar__icons" src="assets/status-icons-muted.svg" alt="">' +
      "  </div>" +
      '  <div class="ticket__paper">' +
      '    <img class="ticket__edge" src="assets/ticket-edge-top.svg" alt="">' +
      '    <div class="ticket__body">' +
      '      <p class="ticket__title">bank card</p>' +
      '      <div class="ticket__icon"><img src="assets/icon-contactless.svg" alt=""></div>' +
      big + line("contactless") + line("A0000000041010") + space +
      // Reads ALIPAY+ for an Alipay payment (Figma 5987:4788), on the sale's ticket and on its duplicate.
      line('<span data-method-only="card">debit mastercard</span><span data-method-only="alipay">alipay+</span><span data-method-only="wechat">wechat pay</span>') + line("18/11/25 - 17:12:50") + space +
      line("payxpert france 69") + line("lyon") + big + big +
      line("0001695") + space + line("16808") + line("54003281000041") + space +
      line("XXXXXXXXXXXX4751") + line("D2429E7B493D9005") + space +
      line("200 001 000018 72 C @") + line("authorization: 777122") + big + big +
      line("ref.<br>amount: <span " + amountAttr + ">0,00</span> eur") + big + big +
      line("sale<br>" + copy + "<br>please keep") +
      "    </div>" +
      '    <img class="ticket__edge" src="assets/ticket-edge-bottom.svg" alt="">' +
      "  </div>" +
      btn("email", "icon-email.svg", 'data-action="open-mail" aria-label="Send this receipt by email" aria-haspopup="dialog"') +
      btn("print", "icon-printer.svg", 'aria-label="Print this receipt"') +
      '  <button class="ticket__close" type="button" data-action="close-ticket">close</button>' +
      "</div>"
    );
  }

  Object.keys(TXN_SCREENS).forEach(function (id) {
    screen.insertAdjacentHTML("beforeend", txnTemplate(id, TXN_SCREENS[id]));
  });

  /* ---- Old UI: the previous software's two end-of-payment screens ----
     The old software is French; English is translated from it, like the rest of the prototype.
     Chosen in the stage menu (Interface › Old). Everything up to Authorization is shared;
     "approved" and "receipt" are swapped for these. Built from screenshots of the old
     software (no Figma frames), so positions are measured off the images. */
  function oldHeader() {
    return (
      '<div class="statusbar old-statusbar">' +
      '  <span class="statusbar__time">16:25</span>' +
      '  <img class="statusbar__icons" src="assets/status-icons.svg" alt="">' +
      "</div>" +
      '<div class="old-title">Transaction complete</div>' +
      '<div class="old-band"></div>'
    );
  }
  function oldAmount(cls) {
    return '<p class="old-amount ' + cls + '" data-amount><span data-amount-value>0,00</span> €</p>';
  }
  screen.insertAdjacentHTML("beforeend",
    '<section class="view view--old" data-view="approved-old">' +
      oldHeader() +
      '<p class="old-scheme-label old-debit--top">Debit</p>' +
      '<p class="old-cb">CB</p>' +
      oldAmount("old-amount--approved") +
      '<p class="old-message">Contactless payment<br>was accepted</p>' +
    "</section>" +
    '<section class="view view--old" data-view="receipt-old">' +
      oldHeader() +
      '<div class="old-card">' +
      '  <p class="old-card__head">Payment accepted</p>' +
      '  <p class="old-card__date" data-old-date></p>' +
      '  <img class="old-card__cb" src="assets/cb-logo@2x.webp" alt="CB">' +
      '  <p class="old-scheme-label old-card__debit">Debit</p>' +
         oldAmount("old-amount--card") +
      '  <svg class="old-card__check" viewBox="0 0 50 50" aria-hidden="true"><circle cx="25" cy="25" r="25"/><path d="M14 25.5l7.5 7.5L36.5 18"/></svg>' +
      "</div>" +
      '<p class="old-question">Merchant receipt?</p>' +
      '<button class="old-btn old-btn--view" type="button" data-action="open-ticket" data-autofocus aria-label="View receipt"><img src="assets/icon-view.svg" alt=""></button>' +
      '<div class="old-btn old-btn--email" aria-hidden="true"><img src="assets/icon-email.svg" alt=""></div>' +
      '<div class="old-btn old-btn--print" aria-hidden="true"><img src="assets/icon-printer.svg" alt=""></div>' +
      '<button class="old-btn old-btn--close" type="button" data-action="skip">Close</button>' +
      ticketTemplate(false, "merchant") +
    "</section>"
  );
  screen.querySelectorAll("[data-view]").forEach(function (el) {
    views[el.getAttribute("data-view")] = el;
  });
  views["details"].insertAdjacentHTML("beforeend", ticketTemplate(true));

  /* ------------------------------------------------------------------ *
   * Scale the 720 × 1600 screen to fit the window                       *
   * ------------------------------------------------------------------ */

  var device = document.getElementById("device");
  var fit = document.getElementById("deviceFit");

  function fitDevice() {
    var w = device.offsetWidth;
    var h = device.offsetHeight;
    var margin = 24;
    var s = Math.min((window.innerHeight - margin * 2) / h, (window.innerWidth - margin * 2) / w, 1);
    device.style.setProperty("--scale", s.toFixed(4));
    fit.style.width = w * s + "px";
    fit.style.height = h * s + "px";
  }
  window.addEventListener("resize", fitDevice);
  fitDevice();

  /* ------------------------------------------------------------------ *
   * Amount                                                              *
   * ------------------------------------------------------------------ */

  var digits = "";
  var fmt = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function amountText() {
    return fmt.format((parseInt(digits || "0", 10)) / 100);
  }

  var amountNodes = screen.querySelectorAll("[data-amount-value]");   // every screen's amount + the receipt ticket
  var entryAmount = views["amount-entry"].querySelector("[data-amount]");

  function renderAmount() {
    var text = amountText();
    amountNodes.forEach(function (el) { el.textContent = text; });
  }

  function shakeAmount() {
    if (reducedMotion.matches) return;
    entryAmount.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-14px)" },
        { transform: "translateX(12px)" },
        { transform: "translateX(-8px)" },
        { transform: "translateX(4px)" },
        { transform: "translateX(0)" }
      ],
      { duration: 360, easing: EASE_OUT }
    );
  }

  /* ------------------------------------------------------------------ *
   * Navigation                                                          *
   * ------------------------------------------------------------------ */

  var current = null;
  var holdTimer = null;
  var z = 1;

  // How the sale on show is being paid: "card" or "alipay" (the history also has "wechat"). Each payment screen carries it as
  // data-method, which picks between its [data-method-only] variants (styles.css). Details
  // carries the method of the transaction it shows instead (see openDetails).
  var payMethod = "card";
  var enteredAt = 0;   // when the screen on show appeared
  function setMethod(m) {
    payMethod = m;
    Object.keys(views).forEach(function (id) {
      if (id !== "details") views[id].setAttribute("data-method", m);
    });
  }

  function announce(text) {
    announcer.textContent = "";
    // next frame so repeated text is still announced
    requestAnimationFrame(function () { announcer.textContent = text; });
  }

  function go(id, transition) {
    id = resolveScreen(id);
    var prevId = current;
    var from = current ? views[current] : null;
    var to = views[id];
    transition = transition || INSTANT;

    clearTimeout(holdTimer);
    current = id;
    enteredAt = performance.now();

    to.style.zIndex = String(++z);
    to.classList.add("is-active");

    var duration = reducedMotion.matches ? 0 : transition.duration;
    if (from && from !== to) {
      var fromId = from.getAttribute("data-view");
      // Once the old screen is out of sight it goes, with any dialog or sheet left open on it
      // (unless the user came straight back to it meanwhile).
      var leave = function () {
        if (current === fromId) return;
        from.classList.remove("is-active");
        screenLayers(fromId).forEach(function (layer) { hideLayer(layer, 0); });
      };
      var noop = function () {};
      if (duration > 0 && transition.move === "in") {
        // Figma "Move in" from the right: the new screen slides over the old one.
        to.animate([{ transform: "translateX(100%)" }, { transform: "none" }], { duration: duration, easing: transition.easing })
          .finished.then(leave, noop);
      } else if (duration > 0 && transition.move === "out") {
        // Figma "Move out" to the right: the old screen slides away, uncovering the new one.
        from.style.zIndex = String(++z);
        var out = from.animate([{ transform: "none" }, { transform: "translateX(100%)" }], { duration: duration, easing: transition.easing, fill: "forwards" });
        out.finished.then(function () { leave(); out.cancel(); }, noop);
      } else if (duration > 0) {
        to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duration, easing: transition.easing })
          .finished.then(leave, noop);
      } else {
        leave();
      }
    }

    var cfg = TXN_SCREENS[id];
    announce(T(cfg ? cfg.announce : APP_ANNOUNCE[id] || OLD_ANNOUNCE[id] || "Enter the amount. {amount} euros", { amount: amountText() }));

    // Keyboard focus would otherwise stay on a control of the screen that just left.
    if (!to.contains(document.activeElement)) {
      var target = to.querySelector("[data-autofocus]");
      if (target) target.focus({ preventScroll: true });
      else if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    }

    var step = SEQUENCE[id];
    if (step) holdTimer = setTimeout(function () { go(step.next, step.transition); }, step.hold);

    if (id === "approved") { replayBanner(to); recordSale(); }
    if (id === "approved-old") { recordSale(); stampOldDate(); }
    if (id !== "receipt" && id !== "receipt-old") closeTicket(false);
    if (id === "journal" && journalDirty) renderJournal();
    // Coming back from a transaction's details or its summary keeps the list still; any other arrival cascades it in.
    if (id === "journal" && prevId !== "details" && !(prevId === "summary" && dsJournal)) cascadeJournal(120);
    if (id !== "journal") hideLayer(filtersLayer, 0);
    if (id !== "details") { hideLayer(printLayer, 0); hideLayer(copyTicket, 0); }
    // Daily summary always opens on the last business day that has ended, on Operations.
    // From the history's chart button (dsJournal set) it sums up the transactions listed there.
    if (id === "summary") {
      if (!dsJournal) dsDay = lastCompleteDay(new Date());
      selectTab("ops", false, false); renderSummary(); cascadeRows(activePanel(), 120);
      if (dsJournal) announce(T("Summary of these transactions"));
    } else {
      dsJournal = null;
    }
    if (id === "settings" && prevId !== "summary-settings") cascadeRows(views["settings"], 120, ".set-row");
    if (id === "summary-settings") renderHours();
    else hideLayer(timeLayer, 0);
    if (id === "collections") enterCollections();
    else leaveCollections();
    // Pay by Link: the list is rebuilt and cascades in when opened from the menu, not when
    // coming back to it from its own screens.
    if (id === "paylinks" && sectionOf(prevId) !== "paylinks") { renderPaylinks(); cascadeRows(plList, 120, ".day, .txn, .journal-empty"); }
  }

  var APP_ANNOUNCE = {
    "paylinks": "Pay by Link",
    "paylink-new-1": "New payment link, step 1 of 2: payment details",
    "paylink-new-2": "New payment link, step 2 of 2: the client",
    "paylink-details": "Pay by Link details",
    "journal": "Transaction’s history",
    "details": "Transactions’ details",
    "summary": "Daily summary",
    "settings": "Settings",
    "summary-settings": "Daily summary settings",
    "collections": "File collection’s history"
  };

  /* Ticket overlay on the Receipt screen. Figma: Smart Animate 300 ms ease-in to open,
     "Back" with no transition to close. */
  // The receipt screen on show: the new one, or the Old UI's.
  function receiptView() { return views[current === "receipt-old" ? "receipt-old" : "receipt"]; }
  function ticketEl() { return receiptView().querySelector(".ticket"); }

  function openTicket() {
    var t = ticketEl();
    t.hidden = false;
    if (!reducedMotion.matches) t.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: EASE_IN });
    t.querySelector("[data-action='close-ticket']").focus({ preventScroll: true });
    announce(t.getAttribute("aria-label"));
  }

  function closeTicket(restoreFocus) {
    ["receipt", "receipt-old"].forEach(function (id) {
      var t = views[id].querySelector(".ticket");
      if (t.hidden) return;
      t.hidden = true;
      if (restoreFocus) views[id].querySelector("[data-action='open-ticket']").focus({ preventScroll: true });
    });
  }

  // The Old UI's receipt card shows when the sale was approved: "On 11/11/26 at 14:05:09".
  var oldDate = new Date();
  function stampOldDate(d) {
    oldDate = d || new Date();
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    views["receipt-old"].querySelector("[data-old-date]").textContent = T("On {date} at {time}", {
      date: p(oldDate.getDate()) + "/" + p(oldDate.getMonth() + 1) + "/" + String(oldDate.getFullYear()).slice(2),
      time: p(oldDate.getHours()) + ":" + p(oldDate.getMinutes()) + ":" + p(oldDate.getSeconds())
    });
  }

  // A GIF that plays once only restarts when it gets a new URL, so each visit to Approved
  // gets a fresh object URL for the same (already downloaded) file.
  var bannerBlob = null;
  if (window.fetch && location.protocol !== "file:") {
    fetch("assets/approved-banner.webp").then(function (r) { return r.blob(); })
      .then(function (b) { bannerBlob = b; }).catch(function () {});
  }
  function replayBanner(view) {
    var img = view.querySelector("img[data-replay]");
    if (!img || reducedMotion.matches) return;
    if (img._url) URL.revokeObjectURL(img._url);
    img._url = bannerBlob ? URL.createObjectURL(bannerBlob) : null;
    img.src = img._url || "assets/approved-banner.webp?" + Date.now();
  }

  function newSale() {
    digits = "";
    renderAmount();
    go("amount-entry", DISSOLVE_300);
  }

  /* ------------------------------------------------------------------ *
   * Transaction History flow                                            *
   * Figma "PayXpress Compose" › Transaction History (section 5991:6705) *
   * ------------------------------------------------------------------ */

  var EASE_IN_300 = { duration: 300, easing: EASE_IN };   // Smart Animate 300 ms ease-in
  var drawer = document.getElementById("drawer");
  var menuEl = drawer.querySelector(".menu");
  var scrim = drawer.querySelector(".drawer__scrim");
  var journalList = views["journal"].querySelector("[data-journal-list]");
  var filtersLayer = views["journal"].querySelector("[data-layer='filters']");
  var filterBadge = views["journal"].querySelector("[data-filter-badge]");
  var filterBtn = views["journal"].querySelector("[data-action='open-filters']");
  var filterPills = views["journal"].querySelector("[data-filter-pills]");
  var printLayer = views["details"].querySelector("[data-layer='print']");
  var printBtn = views["details"].querySelector("[data-action='open-print']");
  var copyTicket = views["details"].querySelector(".ticket--details");

  /* ---- The history's sample activity ----
     Generated back from today, so the prototype always has recent payments whatever day it is
     opened: POOL_DAYS days of card activity, 4 to 12 a day (fewer on Sundays), between 08:30
     and 21:30, none later than now. Each day is drawn from a generator seeded with its date, so
     a day reads the same on every reload and yesterday's payments don't change tomorrow.
     Mostly CB debits, with Mastercard, Visa and American Express, a few refunds (credits) and
     cancellations, and about one in eight declined. Everything before today has been collected;
     today's transactions go out in tonight's file collection.
     Only the last weeks, and never last year: early in January the pool is shorter. */
  var POOL_DAYS = 31;   // enough for "30 last days" and "current month"
  var SCHEMES = {
    cb: { name: "CB", logo: "assets/cb-small.svg", w: 36, h: 25 },
    mastercard: { name: "Mastercard", logo: "assets/scheme-mastercard.svg", w: 36, h: 25 },
    visa: { name: "Visa", logo: "assets/scheme-visa.svg", w: 51, h: 25 },
    amex: { name: "American Express", logo: "assets/scheme-amex.svg", w: 37, h: 25 },
    conecs: { name: "Conecs", logo: "assets/scheme-conecs.svg", w: 58, h: 25 }
  };
  // Paid by QR code: the row shows the wallet's logo instead of a card number.
  var WALLETS = {
    alipay: { name: "Alipay+", logo: "assets/alipay-logo@2x.png", w: 86, h: 25 },
    wechat: { name: "WeChat Pay", logo: "assets/wechat-pay-logo@2x.png", w: 85, h: 25 }
  };

  function seededRandom(seed) {   // mulberry32: the same seed gives the same sequence
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      var r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generatePool(now) {
    var today = midnight(now), pool = [];
    for (var d = 0; d < POOL_DAYS; d++) {
      var day = addDays(today, -d);
      if (day.getFullYear() !== today.getFullYear()) break;
      var seed = day.getFullYear() * 10000 + (day.getMonth() + 1) * 100 + day.getDate();
      var rand = seededRandom(seed);
      // A second stream for the tip and the mode, so the amounts and times above stay as they were.
      var extra = seededRandom(seed + 7919);
      var how = seededRandom(seed + 104729);   // and a third for how it was paid
      var n = 4 + Math.floor(rand() * 9);
      if (day.getDay() === 0) n = Math.ceil(n / 2);
      // Past days trade 08:30–21:30. Today's payments all fall before now, so "today" is never
      // empty while the prototype is shown: between opening and now (the last 3 h before 08:30).
      var open = 510, span = 780;
      if (d === 0) {
        var nowMin = now.getHours() * 60 + now.getMinutes();
        open = nowMin > 540 ? 510 : Math.max(0, nowMin - 180);
        span = Math.max(1, Math.min(nowMin, 1290) - open);
        n = Math.max(3, Math.round(n * Math.max(0.5, span / 780)));
      }
      var rows = [];
      for (var i = 0; i < n; i++) {
        var at = new Date(day);
        at.setHours(0, open + Math.floor(rand() * span), Math.floor(rand() * 60), 0);
        var pick = rand();
        var kind = rand();
        var row = {
          date: at,
          // Small baskets are the most common: 2 € to about 160 €, to the 10 cents.
          cents: Math.round((2 + Math.pow(rand(), 2.4) * 158) * 10) * 10,
          scheme: pick < 0.55 ? "cb" : pick < 0.73 ? "mastercard" : pick < 0.89 ? "visa" : "amex",
          last4: String(1000 + Math.floor(rand() * 9000)),
          kind: kind < 0.05 ? "credit" : kind < 0.09 ? "cancellation" : "debit",
          status: rand() < 0.12 ? "declined" : "accepted",
          // Most sales start from the cash machine (ECR); some are keyed in on the terminal.
          mode: extra() < 0.75 ? "ecr" : "quick",
          tip: 0
        };
        // About one debit in five carries a tip of 0,50 € to 3,00 €, inside its amount.
        if (row.kind === "debit" && extra() < 0.2) row.tip = Math.max(0, Math.min(row.cents - 100, (1 + Math.floor(extra() * 6)) * 50));
        // About one in eight is paid by QR code (Alipay+ or WeChat Pay), and one in twelve with a
        // Conecs meal-voucher card, capped at 25 € as meal vouchers are. Every day has at least
        // one of each (its 2nd, 3rd and 4th rows), so any period's summary shows them.
        var m = how();
        var paid = [null, "alipay", "wechat", "conecs"][i] ||
          (m < 0.07 ? "alipay" : m < 0.125 ? "wechat" : m < 0.21 ? "conecs" : "card");
        row.method = WALLETS[paid] ? paid : "card";
        if (WALLETS[paid]) row.scheme = paid;   // a wallet is its own scheme
        if (paid === "conecs") { row.scheme = "conecs"; row.cents = Math.min(row.cents, 2500); row.tip = 0; }
        rows.push(row);
      }
      rows.filter(function (r) { return r.date <= now; })
        .sort(function (a, b) { return b.date - a.date; })
        .forEach(function (r, i) {
          r.id = "p" + d + "-" + i;
          r.collected = d > 0;
          pool.push(r);
        });
    }
    return pool;
  }

  var transactions = generatePool(new Date());   // newest first
  var journalDirty = true;
  var journalView = null;   // the period and rows on show in the history (renderJournal)
  var collapsedDays = {};
  var detailTxn = null;

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function euros(cents) { return fmt.format(cents / 100) + " €"; }
  function clock(d) { return pad(d.getHours()) + ":" + pad(d.getMinutes()); }   // "17:12"
  function longStamp(d) {   // "10/11/2025 at 17:12:04", "10/11/2025 à 17:12:04"
    return T("{date} at {time}", { date: pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear(), time: clock(d) + ":" + pad(d.getSeconds()) });
  }
  // Day headers in the history: "30 November 2026", "30 novembre 2026".
  // French writes the first of the month "1er": "1er novembre 2026", "1er nov. 2026".
  function frFirst(text, d) { return window.I18N.lang() === "fr" && d.getDate() === 1 ? text.replace(/^1(?=\s)/, "1er") : text; }
  function dayLabel(d) { return frFirst(new Intl.DateTimeFormat(window.I18N.locale(), { day: "numeric", month: "long", year: "numeric" }).format(d), d); }

  // Credits (refunds) and cancellations take money back: they show and count as negative.
  function signedCents(t) { return t.kind === "credit" || t.kind === "cancellation" ? -t.cents : t.cents; }

  // A sale approved in the payment flow shows up in the history, under today's date.
  function recordSale() {
    var now = new Date();
    var scheme = WALLETS[payMethod] ? payMethod : "cb";   // a wallet is its own scheme
    transactions.unshift({
      id: "s" + now.getTime(),
      cents: parseInt(digits || "0", 10),
      status: "accepted",
      kind: "debit",
      scheme: scheme,
      last4: "4751",   // the card on the sale's ticket
      method: payMethod,
      mode: "quick",   // keyed in on the terminal
      tip: 0,
      collected: false,
      date: now
    });
    journalDirty = true;
    // …and counts in the daily summary of the business day it falls in.
    summaryTxns.push({ ts: now, kind: "debit", cents: parseInt(digits || "0", 10), tip: 0, scheme: scheme, mode: "quick", status: "accepted" });
  }

  /* ---- Filters: each group holds one value or none ("ALL") ---- */

  var applied = {};
  var draft = {};

  // Period chips above the list. Each runs from midnight on its first day until now.
  var PERIODS = {
    today: function (now) { return midnight(now); },
    "7d": function (now) { return addDays(midnight(now), -6); },
    "30d": function (now) { return addDays(midnight(now), -29); },
    month: function (now) { return new Date(now.getFullYear(), now.getMonth(), 1); }
  };
  var period = "today";

  // One merchant account, so that filter keeps everything. The scheme chips are CB, Mastercard,
  // American Express and Visa; "Search by" isn't wired.
  function matches(t, f, from) {
    if (t.date < from) return false;
    if (f.type && f.type !== (t.kind || "debit")) return false;
    if (f.status && f.status !== t.status) return false;
    if (f.scheme && t.scheme !== f.scheme) return false;
    if (f.collection && (f.collection === "collected") !== !!t.collected) return false;
    return true;
  }

  function pickPeriod(btn) {
    period = btn.getAttribute("data-period");
    views["journal"].querySelectorAll("[data-action='pick-period']").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b === btn));
    });
    btn.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reducedMotion.matches ? "auto" : "smooth" });
    renderJournal();
    journalList.scrollTop = 0;
    cascadeJournal(0);
    announce(btn.textContent.trim() + ". " + T("{n} transactions", { n: journalList.querySelectorAll(".txn").length }));
  }

  var FILTER_GROUPS = ["type", "status", "merchant", "scheme", "collection"];

  function activeFilterCount() {
    return FILTER_GROUPS.filter(function (g) { return applied[g]; }).length;
  }

  function renderBadge() {
    var n = activeFilterCount();
    filterBadge.hidden = n === 0;
    filterBadge.textContent = n;
    filterBtn.setAttribute("aria-label", n ? T("Filters, {n} active", { n: n }) : T("Filters"));
  }

  // The pills under the date range repeat the applied filters, worded as in the sheet
  // (a scheme shows its logo); with nothing applied, a single "all" pill.
  function renderPills() {
    filterPills.innerHTML = "";
    FILTER_GROUPS.forEach(function (g) {
      if (!applied[g]) return;
      var chip = filtersLayer.querySelector('.fchip[data-group="' + g + '"][data-value="' + applied[g] + '"]');
      if (!chip) return;
      var pill = document.createElement("span");
      var logo = chip.querySelector("img");
      if (logo) {
        var img = logo.cloneNode();
        img.alt = chip.getAttribute("aria-label");
        pill.appendChild(img);
      } else {
        pill.textContent = chip.textContent.trim();
      }
      filterPills.appendChild(pill);
    });
    if (!filterPills.children.length) filterPills.innerHTML = "<span>" + T("all") + "</span>";
    filterPills.scrollLeft = 0;
  }

  function syncChips() {
    filtersLayer.querySelectorAll(".fchip").forEach(function (chip) {
      var v = chip.getAttribute("data-value");
      chip.setAttribute("aria-pressed", String(!!v && draft[chip.getAttribute("data-group")] === v));
    });
  }

  function pickChip(chip) {
    var g = chip.getAttribute("data-group");
    var v = chip.getAttribute("data-value");
    draft[g] = v && draft[g] !== v ? v : null;   // ALL, or the picked chip again, clears the group
    syncChips();
  }

  /* ---- History list ---- */

  // `inert`: the same row, shown but not openable (a payment link's attempts).
  // "Debit accepted", "Credit declined", "Cancellation accepted"…
  function statusLabel(t) {
    var kind = t.kind || "debit";
    return T(kind.charAt(0).toUpperCase() + kind.slice(1) + " " + t.status);
  }
  function txnAmount(t) { var c = signedCents(t); return c < 0 ? "-" + euros(-c) : euros(c); }

  // `inert`: the same row, shown but not openable (a payment link's attempts).
  // A row with no card details (a payment link's attempt) shows the sample card ∗∗∗∗ 6666 CB.
  function rowHtml(t, inert) {
    var label = statusLabel(t);
    var wallet = WALLETS[t.scheme];   // Alipay+ or WeChat Pay
    var scheme = SCHEMES[t.scheme] || SCHEMES.cb;
    var last4 = t.last4 || "6666";
    var time = t.time || clock(t.date);
    var tag = inert ? "div" : "button";
    return (
      (inert ? '<div class="txn txn--static">'
        : '<button class="txn" type="button" data-action="open-details" data-id="' + t.id + '"' +
          ' aria-label="' + time + ", " + (wallet ? wallet.name : scheme.name + " " + T("card ending {n}", { n: last4 })) + ", " + label + ", " + txnAmount(t) + '">') +
      '<span class="txn__time"><span>' + time + '</span><img src="assets/icon-history.svg" alt="" width="32" height="32"></span>' +
      '<span class="txn__sep"></span>' +
      '<span class="txn__info">' +
      (wallet
        ? '<span class="txn__pan"><img src="' + wallet.logo + '" alt="" width="' + wallet.w + '" height="' + wallet.h + '"></span>'
        : '<span class="txn__pan">∗∗∗∗ ' + last4 + '<img src="' + scheme.logo + '" alt="" width="' + scheme.w + '" height="' + scheme.h + '"></span>') +
      '<span class="txn__status"><img src="assets/status-' + t.status + '.svg" alt="" width="32" height="32">' + label + "</span>" +
      "</span>" +
      '<span class="txn__amount">' + txnAmount(t) + "</span>" +
      '<img src="assets/icon-next.svg" alt="" width="32" height="32">' +
      "</" + tag + ">"
    );
  }

  // Accepted transactions count in the totals; declined ones are listed but move no money.
  function netTotal(rows) {
    var c = rows.reduce(function (sum, t) { return t.status === "accepted" ? sum + signedCents(t) : sum; }, 0);
    return c < 0 ? "-" + euros(-c) : euros(c);
  }

  function renderJournal() {
    journalDirty = false;
    var now = new Date();
    var from = PERIODS[period](now);
    var shown = transactions.filter(function (t) { return matches(t, applied, from); });
    journalView = { from: from, to: now, rows: shown };   // what the chart button sums up
    views["journal"].querySelector("[data-journal-period]").textContent = stamp(from) + " → " + stamp(now);
    views["journal"].querySelector("[data-journal-total]").textContent = T("Total of transactions:") + " " + netTotal(shown);
    if (!shown.length) {
      journalList.innerHTML = '<p class="journal-empty">' + T("No transactions match these filters.") + "</p>";
      return;
    }
    journalList.innerHTML = groupByDay(shown, function (t) { return dayLabel(t.date); }).map(function (g) {
      var open = !collapsedDays[g.day];
      return (
        '<div class="day-group">' +
        '<button class="day" type="button" data-action="toggle-day" data-day="' + g.day + '" aria-expanded="' + open + '">' +
        '<span class="day__label">' + g.day + "</span><span>" + netTotal(g.rows) + "</span>" +
        '<img src="assets/icon-down.svg" alt=""></button>' +
        '<div class="day-rows"' + (open ? "" : " hidden") + ">" + g.rows.map(function (t) { return rowHtml(t); }).join("") + "</div>" +
        "</div>"
      );
    }).join("");
  }

  // Day headers and rows slide up and fade in one after another, top to bottom.
  // Only what is on screen animates; rows further down are already in place when scrolled to.
  var CASCADE = { step: 40, duration: 320, rise: 24 };
  function cascadeJournal(startDelay) { cascadeVisible(journalList, ".day, .txn, .journal-empty", startDelay, CASCADE.step); }
  function cascadeVisible(list, selector, startDelay, step) {
    if (reducedMotion.matches) return;
    list.getAnimations({ subtree: true }).forEach(function (a) { a.cancel(); });
    // Measure first, then animate. The rows are in top-to-bottom order, so measuring stops at
    // the first one below the list: the rest are never laid out (see .day-group in styles.css).
    var box = list.getBoundingClientRect();
    var rows = list.querySelectorAll(selector);
    var shown = [];
    for (var n = 0; n < rows.length; n++) {
      var r = rows[n].getBoundingClientRect();
      if (r.height === 0 || r.bottom < box.top) continue;
      if (r.top > box.bottom) break;
      shown.push(rows[n]);
    }
    shown.forEach(function (el, i) {
      el.animate(
        [{ opacity: 0, transform: "translateY(" + CASCADE.rise + "px)" }, { opacity: 1, transform: "none" }],
        { duration: CASCADE.duration, delay: startDelay + i * step, easing: EASE_OUT, fill: "backwards" }
      );
    });
  }

  // `collapsed` remembers which days are shut: the history's by default, or another list's.
  function toggleDay(btn, collapsed) {
    collapsed = collapsed || collapsedDays;
    var day = btn.getAttribute("data-day");
    collapsed[day] = !collapsed[day];
    btn.setAttribute("aria-expanded", String(!collapsed[day]));
    btn.nextElementSibling.hidden = !!collapsed[day];
  }

  // Rows in list order → [{ day, rows }], one group per day, in order of first appearance.
  function groupByDay(rows, dayOf) {
    var groups = [], byDay = {};
    rows.forEach(function (r) {
      var day = dayOf(r);
      if (!byDay[day]) { byDay[day] = { day: day, rows: [] }; groups.push(byDay[day]); }
      byDay[day].rows.push(r);
    });
    return groups;
  }

  /* ---- Overlays: fade in/out (Smart Animate between frames reads as a dissolve) ---- */

  // Bottom sheets slide up from the bottom edge while their backdrop fades in, and slide
  // back down to close (prototype motion; Figma dissolves them). The side menu uses the same
  // pair: sliding panels start fast and settle on the way in, and accelerate on the way out.
  var SHEET_IN = { duration: 320, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };
  var SHEET_OUT = { duration: 220, easing: EASE_IN };

  function cancelAll(el) {
    el.getAnimations({ subtree: true }).forEach(function (a) { a.cancel(); });
  }

  function showLayer(el, duration, focusSel) {
    el._token = {};
    cancelAll(el);
    el.hidden = false;
    var sheet = el.querySelector(".bsheet");
    if (duration && !reducedMotion.matches) {
      if (sheet) {
        el.querySelector(".sheet-layer__backdrop").animate([{ opacity: 0 }, { opacity: 1 }], { duration: SHEET_IN.duration, easing: EASE_OUT });
        sheet.animate([{ transform: "translateY(100%)" }, { transform: "none" }], SHEET_IN);
      } else {
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duration, easing: EASE_IN });
      }
    }
    var f = focusSel && el.querySelector(focusSel);
    if (f) f.focus({ preventScroll: true });
  }

  function hideLayer(el, duration, returnFocus) {
    if (el.hidden) return;
    var token = el._token = {};
    var done = function () {
      if (el._token !== token) return;
      cancelAll(el);
      el.hidden = true;
      if (returnFocus) returnFocus.focus({ preventScroll: true });
    };
    var sheet = el.querySelector(".bsheet");
    if (duration && !reducedMotion.matches && sheet) {
      el.querySelector(".sheet-layer__backdrop").animate([{ opacity: 1 }, { opacity: 0 }], { duration: SHEET_OUT.duration, easing: EASE_IN, fill: "forwards" });
      sheet.animate([{ transform: "none" }, { transform: "translateY(100%)" }],
        { duration: SHEET_OUT.duration, easing: SHEET_OUT.easing, fill: "forwards" }).finished.then(done, function () { /* cancelled: reopened meanwhile */ });
    } else if (duration && !reducedMotion.matches) {
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: duration, easing: EASE_IN, fill: "forwards" }).finished.then(done, function () { /* cancelled: reopened meanwhile */ });
    } else {
      done();
    }
  }

  /* ---- H1 · Side menu ----
     The menu slides in from the left as the screen dims, with the sheets' timing. (Figma waits
     0.2 s and then moves it with ease-in over 200 ms, which read as lag and then a jolt.)
     Picking an entry shows it selected, then the screen changes (Smart Animate 300 ms ease-in). */

  var menuOpener = null;
  var menuBusy = false;

  // The menu entry a screen belongs to.
  var SECTIONS = { details: "journal", journal: "journal", summary: "summary", settings: "settings", "summary-settings": "settings", collections: "collections",
    paylinks: "paylinks", "paylink-new-1": "paylinks", "paylink-new-2": "paylinks", "paylink-details": "paylinks" };
  function sectionOf(id) { return SECTIONS[id] || "amount-entry"; }

  function markMenu(target) {
    drawer.querySelectorAll("[data-target]").forEach(function (b) {
      var on = b.getAttribute("data-target") === target;
      b.classList.toggle("is-current", on);
      if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
  }

  function openMenu(opener) {
    if (!drawer.hidden) return;
    menuOpener = opener;
    menuBusy = false;
    markMenu(sectionOf(current));
    drawer.style.zIndex = String(++z);
    drawer.hidden = false;
    cancelAll(drawer);
    if (!reducedMotion.matches) {
      scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SHEET_IN.duration, easing: EASE_OUT });
      menuEl.animate([{ transform: "translateX(-480px)" }, { transform: "none" }], SHEET_IN);
    }
    drawer.querySelector("button.menu__item.is-current").focus({ preventScroll: true });
    announce(T("Menu"));
  }

  function closeMenu(restoreFocus) {
    // Once an entry is picked the screen change is committed; don't close underneath it.
    if (drawer.hidden || menuBusy) return;
    var done = function () {
      cancelAll(drawer);
      drawer.hidden = true;
      if (restoreFocus && menuOpener) menuOpener.focus({ preventScroll: true });
    };
    if (reducedMotion.matches) { done(); return; }
    scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SHEET_OUT.duration, easing: EASE_IN, fill: "forwards" });
    menuEl.animate([{ transform: "none" }, { transform: "translateX(-480px)" }],
      { duration: SHEET_OUT.duration, easing: SHEET_OUT.easing, fill: "forwards" }).finished.then(done, function () { /* cancelled: reopened meanwhile */ });
  }

  function menuGo(btn) {
    if (menuBusy) return;
    var target = btn.getAttribute("data-target");
    if (target === sectionOf(current)) { closeMenu(true); return; }
    menuBusy = true;
    markMenu(target);
    setTimeout(function () {
      go(target, EASE_IN_300);
      // The new screen fades in over the menu; then the menu goes away underneath it.
      setTimeout(function () { closeMenuNow(); }, reducedMotion.matches ? 0 : 300);
    }, 120);
  }

  function closeMenuNow() {
    cancelAll(drawer);
    drawer.hidden = true;
    menuBusy = false;
    var heading = views[current] && views[current].querySelector("[data-action='open-menu']");
    if (heading) heading.focus({ preventScroll: true });
  }

  /* ---- H3 · Details ---- */

  function openDetails(id) {
    var t = transactions.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    detailTxn = t;
    fillDetails(t);
    go("details", EASE_IN_300);
    views["details"].querySelector("[data-action='back-to-journal']").focus({ preventScroll: true });
  }

  function fillDetails(t) {
    var d = views["details"];
    // Card number or not, and the duplicate ticket's card / Alipay+ / WeChat Pay line.
    d.setAttribute("data-method", t.method || "card");
    var amount = fmt.format(t.cents / 100);
    var scheme = SCHEMES[t.scheme] || WALLETS[t.scheme] || SCHEMES.cb;   // the card's or the wallet's logo
    var logo = d.querySelector("[data-detail='scheme']");
    d.querySelector("[data-detail='pan']").textContent = "∗∗∗∗ " + (t.last4 || "6666");
    logo.src = scheme.logo; logo.alt = scheme.name;
    logo.width = Math.round(scheme.w * 36 / 25); logo.height = 36;
    d.querySelector("[data-detail='amount']").textContent = signedCents(t) < 0 ? "-" + amount : amount;
    d.querySelector("[data-detail='date']").textContent = longStamp(t.date);
    // Collected the night after the sale, at 02:00; today's go out in tonight's collection.
    var collAt = t.collected ? addDays(midnight(t.date), 1) : null;
    if (collAt) collAt.setHours(2, 0, 7);
    d.querySelector("[data-detail='coll-date']").textContent = collAt ? longStamp(collAt) : T("Not collected yet");
    d.querySelector("[data-detail='coll-ref']").textContent = collAt ? String(580000 + Math.floor(collAt / 86400000) % 10000) : "-";
    d.querySelector("[data-detail='status']").textContent = statusLabel(t);
    d.querySelector("[data-detail='status-icon']").src = "assets/status-" + t.status + ".svg";
    copyTicket.querySelector("[data-detail-amount]").textContent = amount;
  }

  // Which copy the duplicate is ("customer" or "merchant"): its label, heading and last line.
  function setCopy(which) {
    copyTicket.setAttribute("data-copy", which);
    copyTicket.querySelector("[data-ticket-copy]").textContent = T(which + " receipt");
    copyTicket.setAttribute("aria-label", T(which === "merchant" ? "Merchant receipt" : "Customer receipt"));
  }

  function backToJournal() {
    go("journal", EASE_IN_300);
    var row = detailTxn && journalList.querySelector("[data-id='" + detailTxn.id + "']");
    if (row) row.focus({ preventScroll: true });
  }

  function closeCopy() {   // Figma: Back, no transition
    showLayer(printLayer, 0);
    hideLayer(copyTicket, 0, printLayer.querySelector("[data-copy='" + (copyTicket.getAttribute("data-copy") || "customer") + "']"));
  }

  // Returns true when the click belonged to the Transaction History flow.
  function handleHistoryClick(action, el, e) {
    switch (action) {
      case "open-menu": openMenu(el); return true;
      case "close-menu": closeMenu(true); return true;
      case "menu-go": menuGo(el); return true;
      case "toggle-day": toggleDay(el); return true;
      case "pick-period": pickPeriod(el); return true;
      case "open-details": openDetails(el.getAttribute("data-id")); return true;
      case "open-journal-summary": openJournalSummary(); return true;
      case "open-filters":
        draft = Object.assign({}, applied);
        syncChips();
        showLayer(filtersLayer, 300, ".fchip");
        announce(T("Filters"));
        return true;
      case "cancel-filters": hideLayer(filtersLayer, 300, filterBtn); return true;
      case "reset-filters": draft = {}; syncChips(); return true;
      case "apply-filters":
        applied = Object.assign({}, draft);
        renderBadge();
        renderPills();
        renderJournal();
        journalList.scrollTop = 0;
        hideLayer(filtersLayer, 300, filterBtn);
        cascadeJournal(150);   // the new results cascade in as the sheet fades away
        announce(T("{n} transactions", { n: journalList.querySelectorAll(".txn").length }));
        return true;
      case "back-to-journal": backToJournal(); return true;
      case "open-print": showLayer(printLayer, 150, ".print-option"); announce(T("Editing a duplicate")); return true;
      case "close-print": hideLayer(printLayer, 150, printBtn); return true;
      case "open-copy":
        setCopy(el.getAttribute("data-copy"));
        // Figma 5991:12779 shows the ticket over the details alone; Back returns to the sheet.
        showLayer(copyTicket, 300, ".ticket__close");
        setTimeout(function () { if (!copyTicket.hidden) hideLayer(printLayer, 0); }, reducedMotion.matches ? 0 : 300);
        return true;
      case "close-ticket":
        if (current !== "details") return false;
        closeCopy();
        return true;
    }
    var chip = e.target.closest(".fchip");
    if (chip) { pickChip(chip); return true; }
    return false;
  }

  /* ------------------------------------------------------------------ *
   * Daily summary (menu › Daily summary) and its business-day hours     *
   * (menu › Settings › Daily summary). No Figma frames: built from the  *
   * PayXpress manual's "Total journalier" screens.                      *
   * ------------------------------------------------------------------ */

  var dsView = views["summary"];
  var dsSetView = views["summary-settings"];
  var timeLayer = dsSetView.querySelector("[data-layer='time']");
  var customSwitch = dsSetView.querySelector("[data-ds-custom]");
  var timesBox = dsSetView.querySelector("[data-ds-times]");

  // Business-day hours in minutes after midnight. With the option off a business day is
  // the calendar day, 00:00–23:59. The custom hours are kept while it is off.
  var DEFAULT_HOURS = { start: 0, end: 23 * 60 + 59 };
  var dayHours = { custom: false, start: 17 * 60, end: 2 * 60 + 30 };

  function hoursInUse() { return dayHours.custom ? dayHours : DEFAULT_HOURS; }
  function overnight(h) { return h.end <= h.start; }
  function hhmm(min) { return pad(Math.floor(min / 60)) + ":" + pad(min % 60); }
  function midnight(d) { var m = new Date(d); m.setHours(0, 0, 0, 0); return m; }
  function addDays(d, n) { var m = new Date(d); m.setDate(m.getDate() + n); return m; }
  function at(day, min) { var m = new Date(day); m.setHours(0, min, 0, 0); return m; }

  // The business day that opens on `day`, as [start, end). The end minute counts in full:
  // 00:00–23:59 is the whole day, 17:00–02:30 runs to 02:30:59 the next morning.
  function windowFor(day) {
    var h = hoursInUse();
    var end = h.end === h.start
      ? at(addDays(day, 1), h.start)                                // same time: a full 24 h
      : at(addDays(day, overnight(h) ? 1 : 0), h.end + 1);
    return { start: at(day, h.start), end: end };
  }

  // The last business day that has ended (what the summary opens on, as in the manual).
  function lastCompleteDay(now) {
    var day = midnight(now);
    while (windowFor(day).end > now) day = addDays(day, -1);
    return day;
  }

  // Sample activity for the last five days, spread over day and night so that changing the
  // business-day hours visibly changes what is counted. Times past 24:00 are the next morning.
  // Mode: "ecr" = started from the cash machine, "quick" = keyed in on the terminal alone.
  // [time, kind, cents, tip cents, scheme, mode, status]
  var DAY_PATTERN = [
    ["08:45", "debit", 1250, 0, "cb", "ecr"],
    ["10:05", "debit", 1900, 0, "conecs", "ecr"],
    ["11:20", "debit", 800, 100, "cb", "ecr"],
    ["12:05", "debit", 2340, 0, "mastercard", "ecr"],
    ["12:40", "debit", 950, 0, "conecs", "quick"],
    ["13:10", "credit", 100, 0, "conecs", "ecr"],
    ["14:30", "debit", 1500, 0, "cb", "ecr", "declined"],
    ["15:25", "debit", 4200, 0, "visa", "ecr"],
    ["16:20", "debit", 5600, 0, "amex", "ecr"],
    ["17:40", "debit", 1800, 200, "cb", "quick"],
    ["18:30", "debit", 3000, 0, "alipay", "ecr"],
    ["19:15", "debit", 3200, 0, "cb", "ecr"],
    ["20:10", "debit", 2000, 150, "wechat", "quick"],
    ["21:50", "debit", 1450, 150, "mastercard", "ecr"],
    ["22:35", "cancellation", 1450, 0, "mastercard", "ecr"],
    ["24:40", "debit", 2200, 0, "cb", "ecr"],
    ["25:55", "debit", 900, 100, "cb", "quick"],
    ["27:10", "credit", 500, 0, "cb", "ecr"]
  ];
  var summaryTxns = [];
  (function seedSummary() {
    var now = new Date();
    var today = midnight(now);
    for (var d = -5; d <= 0; d++) {
      DAY_PATTERN.forEach(function (p, i) {
        var hm = p[0].split(":");
        var ts = at(addDays(today, d), Number(hm[0]) * 60 + Number(hm[1]));
        if (ts > now || ts.getFullYear() !== now.getFullYear()) return;   // nothing from last year
        var nudge = p[1] === "debit" ? ((d + 5) * 3 + i) % 5 * 50 : 0;   // so each day's totals differ
        summaryTxns.push({ ts: ts, kind: p[1], cents: p[2] + nudge, tip: p[3], scheme: p[4], mode: p[5], status: p[6] || "accepted" });
      });
    }
  })();

  // Accepted operations among `rows`: by type, by mode and by scheme. Declined ones don't
  // count. Every figure on both tabs comes from here, so the totals always agree.
  // Rows are { kind, cents (without the tip), tip, scheme, mode, status }.
  function totalsFor(rows) {
    function bucket() { return { n: 0, base: 0, tipN: 0, tips: 0 }; }
    var t = { debitN: 0, base: 0, tipN: 0, tips: 0, cancelN: 0, cancel: 0, creditN: 0, credit: 0,
      modes: { ecr: bucket(), quick: bucket() }, schemes: {} };
    rows.forEach(function (x) {
      if (x.status !== "accepted") return;
      var s = t.schemes[x.scheme] || (t.schemes[x.scheme] = { n: 0, debits: 0, cancel: 0, credit: 0 });
      s.n++;
      if (x.kind === "debit") {
        var m = t.modes[x.mode === "quick" ? "quick" : "ecr"];
        t.debitN++; t.base += x.cents; s.debits += x.cents + x.tip;
        m.n++; m.base += x.cents;
        if (x.tip) { t.tipN++; t.tips += x.tip; m.tipN++; m.tips += x.tip; }
      } else if (x.kind === "cancellation") {
        t.cancelN++; t.cancel += x.cents; s.cancel += x.cents;
      } else {
        t.creditN++; t.credit += x.cents; s.credit += x.cents;
      }
    });
    t.debits = t.base + t.tips;
    t.total = t.debits - t.cancel - t.credit;
    return t;
  }

  // Payment methods, grouped as in Figma 1850:5027. Each logo comes from SCHEMES / WALLETS,
  // drawn at the height it has there: [scheme id, height].
  function logoAt(id, h) {
    var s = SCHEMES[id] || WALLETS[id];
    return { id: id, name: s.name, logo: s.logo, w: Math.round(s.w * h / s.h), h: h };
  }
  var METHOD_GROUPS = [
    { id: "cards", name: "Cards", schemes: [["cb", 30], ["mastercard", 31], ["visa", 31], ["amex", 30]] },
    { id: "conecs", name: "Conecs meal vouchers", schemes: [["conecs", 19]] },
    // QR wallets only: a CB card isn't a QR payment.
    { id: "qr", name: "QR codes", schemes: [["alipay", 20], ["wechat", 20]] }
  ].map(function (g) { g.schemes = g.schemes.map(function (s) { return logoAt(s[0], s[1]); }); return g; });
  var collapsedGroups = {};

  // Upcoming features, switched from the stage menu (☰, top-left of the page) and remembered per browser.
  var FLAGS_KEY = "payment-terminal:feature-flags";
  // "alipay-qr" takes effect from the next Present Card (see resolveScreen).
  // "pay-by-link" adds Pay by Link to the side menu (see applyFlagItems).
  var flags = { "ecr-modes": false, "alipay-qr": false, "pay-by-link": false };
  try {
    var savedFlags = JSON.parse(localStorage.getItem(FLAGS_KEY) || "{}");
    Object.keys(flags).forEach(function (k) { if (savedFlags && savedFlags[k] === true) flags[k] = true; });
  } catch (e) { /* storage blocked */ }

  // "10 Nov 2026 17:00", "10 nov. 2026 17:00" (Figma: "16 jan 2025 16:00")
  function stamp(d) {
    var day = new Intl.DateTimeFormat(window.I18N.locale(), { day: "numeric", month: "short", year: "numeric" });
    return frFirst(day.format(d), d) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function minus(cents) { return cents ? "-" + euros(cents) : euros(0); }     // never "-0,00 €"
  function cell(cents, neg) { return cents ? (neg ? "-" : "") + euros(cents) : "-"; }  // empty grid cells read "-"
  function signed(cents) { return cents < 0 ? "-" + euros(-cents) : euros(cents); }
  function tr(cls, label, amount) { return '<tr class="' + cls + '"><td>' + label + "</td><td>" + amount + "</td></tr>"; }
  function table(heading, body, total) {
    return '<table class="ds-table"><thead><tr><th scope="col">' + heading + '</th><th scope="col">' + T("Amount") + "</th></tr></thead>" +
      body + "<tfoot>" + tr("", T("Total"), total) + "</tfoot></table>";
  }

  var dsDay = null;   // midnight of the day the business day on show opens on

  /* The same screen also sums up the history (the chart button under its total): the
     transactions listed there, with its period and filters, and Back instead of the menu. */
  var dsJournal = null;    // the history's { from, to, rows } while the summary shows them
  var dsPills = dsView.querySelector("[data-ds-pills]");

  // A history row as the summary counts it: the tip is kept apart from the amount.
  function summaryRow(t) {
    var tip = t.tip || 0;
    return { kind: t.kind || "debit", cents: t.cents - tip, tip: tip, mode: t.mode || "ecr", status: t.status, scheme: t.scheme || "cb" };
  }

  // Cleared again by go() as soon as another screen shows.
  function openJournalSummary() {
    dsJournal = journalView;
    go("summary", EASE_IN_300);
    dsView.querySelector("[data-action='back-from-summary']").focus({ preventScroll: true });
  }

  // Accepted debits, split by mode when "ECR & Quick mode" is on (Figma 2563:15083).
  function debitRows(t) {
    var head = tr("ds-main", T("Accepted debits ({n})", { n: t.debitN }), euros(t.debits));
    if (!flags["ecr-modes"]) {
      return head +
        tr("ds-sub", T("Debits ({n})", { n: t.debitN }), euros(t.base)) +
        tr("ds-sub", T("Tips ({n})", { n: t.tipN }), euros(t.tips));
    }
    function mode(label, m) {
      return tr("ds-sub", T(label) + " (" + m.n + ")", euros(m.base + m.tips)) +
        tr("ds-sub ds-sub--2", T("Debits"), euros(m.base)) +
        tr("ds-sub ds-sub--2", T("Tips ({n})", { n: m.tipN }), euros(m.tips));
    }
    return head + mode("ECR mode*", t.modes.ecr) + mode("Quick mode**", t.modes.quick);
  }

  function infoBlock(t) {
    var n = t.modes.quick.n;
    var html = '<div class="ds-info"><h2 class="ds-info__head">' + T("More info") + '</h2><div class="ds-info__body">' +
      "<p>" + T("* Payments made with the cash machine connected") + "<br>" + T("** Payments made on the terminal, without the cash machine") + "</p>";
    if (n) {
      html += "<p>" + T(n === 1 ? "1 transaction was made without the cash machine." : "{n} transactions were made without the cash machine.", { n: n }) + "</p>" +
        "<p>" + T(n === 1 ? "Add it to the cash machine by hand, otherwise its total won’t match the one on the terminal."
          : "Add them to the cash machine by hand, otherwise its total won’t match the one on the terminal.") + "</p>";
    }
    return html + "</div></div>";
  }

  function methodGroup(g, t) {
    var rows = [], sum = { n: 0, debits: 0, cancel: 0, credit: 0 };
    g.schemes.forEach(function (s) {
      var v = t.schemes[s.id];
      if (!v || !v.n) return;
      sum.n += v.n; sum.debits += v.debits; sum.cancel += v.cancel; sum.credit += v.credit;
      rows.push('<tr><th scope="row"><span class="ds-type"><img src="' + s.logo + '" alt="' + s.name + '" width="' + s.w + '" height="' + s.h + '">(' + v.n + ")</span></th>" +
        "<td>" + cell(v.debits) + "</td><td>" + cell(v.cancel, true) + "</td><td>" + cell(v.credit, true) + "</td></tr>");
    });
    if (!rows.length) return "";
    var open = !collapsedGroups[g.id];
    return '<section class="ds-group">' +
      '<button class="ds-group__head" type="button" data-action="toggle-ds-group" data-group="' + g.id + '" aria-expanded="' + open + '" aria-controls="dsGrid-' + g.id + '">' +
        '<span class="ds-group__name">' + T(g.name) + " (" + sum.n + ")</span><span>" + signed(sum.debits - sum.cancel - sum.credit) + "</span>" +
        '<img src="assets/icon-down.svg" alt=""></button>' +
      '<table class="ds-grid" id="dsGrid-' + g.id + '"' + (open ? "" : " hidden") + ">" +
        '<thead><tr><th scope="col">' + T("Type") + '</th><th scope="col">' + T("Debits") + '</th><th scope="col">' + T("Cancellations") + '</th><th scope="col">' + T("Credits") + "</th></tr></thead>" +
        "<tbody>" + rows.join("") + "</tbody>" +
        '<tfoot><tr><th scope="row">' + T("Total") + "</th><td>" + cell(sum.debits) + "</td><td>" + cell(sum.cancel, true) + "</td><td>" + cell(sum.credit, true) + "</td></tr></tfoot>" +
      "</table></section>";
  }

  function renderSummary() {
    var rows, start, end;
    if (dsJournal) {
      rows = dsJournal.rows.map(summaryRow);   // exactly the rows listed in the history
      start = dsJournal.from; end = dsJournal.to;
      dsPills.innerHTML = filterPills.innerHTML;   // the history's applied filters, as pills
    } else {
      var w = windowFor(dsDay);
      rows = summaryTxns.filter(function (x) { return x.ts >= w.start && x.ts < w.end; });
      start = w.start; end = new Date(w.end - 60000);
    }
    dsView.setAttribute("data-ds-source", dsJournal ? "journal" : "daily");
    var t = totalsFor(rows);
    dsView.querySelector("[data-ds-period]").textContent = stamp(start) + " → " + stamp(end);
    dsView.querySelector("[data-ds-total]").textContent = signed(t.total);

    dsView.querySelector("[data-ds-panel='ops']").innerHTML = table(T("Type (transaction volume)"),
      "<tbody>" + debitRows(t) + "</tbody>" +
      "<tbody>" + tr("ds-main", T("Accepted cancellations ({n})", { n: t.cancelN }), minus(t.cancel)) + "</tbody>" +
      "<tbody>" + tr("ds-main", T("Accepted refunds ({n})", { n: t.creditN }), minus(t.credit)) + "</tbody>",
      signed(t.total)) + (flags["ecr-modes"] ? infoBlock(t) : "");

    dsView.querySelector("[data-ds-panel='methods']").innerHTML =
      '<div class="ds-groups">' + METHOD_GROUPS.map(function (g) { return methodGroup(g, t); }).join("") + "</div>";
  }

  function toggleDsGroup(btn) {
    var id = btn.getAttribute("data-group");
    collapsedGroups[id] = !collapsedGroups[id];
    btn.setAttribute("aria-expanded", String(!collapsedGroups[id]));
    btn.nextElementSibling.hidden = !!collapsedGroups[id];
  }

  // Stage menu › Upcoming features. Re-renders the summary in place if it is on screen.
  document.querySelectorAll("[data-flag]").forEach(function (input) {
    var key = input.getAttribute("data-flag");
    input.checked = !!flags[key];
    input.addEventListener("change", function () {
      flags[key] = input.checked;
      try { localStorage.setItem(FLAGS_KEY, JSON.stringify(flags)); } catch (e) { /* not remembered */ }
      if (current === "summary") renderSummary();
      applyFlagItems();
    });
  });

  // Side-menu entries that belong to an upcoming feature. Switching one off while its screens
  // are on show goes back to Charge.
  function applyFlagItems() {
    document.querySelectorAll("[data-flag-item]").forEach(function (li) {
      li.hidden = !flags[li.getAttribute("data-flag-item")];
    });
    var entry = current && drawer.querySelector("[data-target='" + sectionOf(current) + "']");
    if (entry && entry.closest("li").hidden) {
      if (!drawer.hidden) closeMenuNow();
      newSale();
    }
  }

  function activePanel() { return dsView.querySelector("[data-ds-panel]:not([hidden])"); }

  // Rows rise and fade in one after another, as in the history list.
  function cascadeRows(container, startDelay, selector) {
    if (reducedMotion.matches) return;
    container.querySelectorAll(selector || ".ds-table tbody tr, .ds-table tfoot tr, .ds-info, .ds-group__head, .ds-grid tr").forEach(function (el, i) {
      el.getAnimations().forEach(function (a) { a.cancel(); });
      el.animate(
        [{ opacity: 0, transform: "translateY(" + CASCADE.rise + "px)" }, { opacity: 1, transform: "none" }],
        { duration: CASCADE.duration, delay: startDelay + i * CASCADE.step, easing: EASE_OUT, fill: "backwards" }
      );
    });
  }

  function selectTab(tab, focus, animate) {
    dsView.querySelectorAll(".ds-tab").forEach(function (b) {
      var on = b.getAttribute("data-tab") === tab;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus({ preventScroll: true });
    });
    dsView.querySelectorAll("[data-ds-panel]").forEach(function (p) {
      p.hidden = p.getAttribute("data-ds-panel") !== tab;
    });
    if (animate) cascadeRows(activePanel(), 0);
  }

  // Tabs follow the ARIA pattern: arrow keys move between them.
  dsView.querySelector(".ds-tabs").addEventListener("keydown", function (e) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    var selected = dsView.querySelector(".ds-tab[aria-selected='true']").getAttribute("data-tab");
    var tab = e.key === "Home" ? "ops" : e.key === "End" ? "methods" : selected === "ops" ? "methods" : "ops";
    if (tab !== selected) selectTab(tab, true, true);
  });

  /* ---- Settings › Daily summary ---- */

  function renderHours() {
    customSwitch.checked = dayHours.custom;
    timesBox.hidden = !dayHours.custom;
    dsSetView.querySelector("[data-time-value='start']").textContent = hhmm(dayHours.start);
    dsSetView.querySelector("[data-time-value='end']").textContent = overnight(dayHours) ? T("{time} (next day)", { time: hhmm(dayHours.end) }) : hhmm(dayHours.end);
  }

  customSwitch.addEventListener("change", function () {
    dayHours.custom = customSwitch.checked;
    renderHours();
    if (dayHours.custom && !reducedMotion.matches) {
      timesBox.animate([{ opacity: 0, transform: "translateY(-16px)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: EASE_OUT });
    }
    announce(dayHours.custom
      ? T("Custom hours on. {start} to {end}", { start: hhmm(dayHours.start), end: hhmm(dayHours.end) })
      : T("Custom hours off. 00:00 to 23:59"));
  });

  /* ---- Time dialog ----
     As on the terminal: the hour field opens focused; typing replaces its value, and two
     digits (or a first digit above 2) move on to the minute. Arrow keys and the mouse
     wheel also step a field; Enter confirms, Esc or a tap on the dimmed screen cancels. */

  var timeDraft = null;   // { which: "start" | "end", h, m }
  var timeOpener = null;
  var timeFields = { h: timeLayer.querySelector("[data-unit='h']"), m: timeLayer.querySelector("[data-unit='m']") };
  var TIME_MAX = { h: 23, m: 59 };

  function openTime(btn) {
    var which = btn.getAttribute("data-which");
    timeOpener = btn;
    timeDraft = { which: which, h: Math.floor(dayHours[which] / 60), m: dayHours[which] % 60 };
    var title = T(which === "start" ? "Start time" : "End time");
    timeLayer.querySelector("[data-time-title]").textContent = title;
    renderField("h");
    renderField("m");
    markField("h");
    showLayer(timeLayer, 150, "[data-autofocus-time]");
    announce(title + ", " + hhmm(dayHours[which]));
  }

  // The field being edited: outlined, and the next digit typed replaces its value.
  function markField(unit) {
    timeFields.h.classList.toggle("is-active", unit === "h");
    timeFields.m.classList.toggle("is-active", unit === "m");
    timeFields[unit]._fresh = true;
  }

  function renderField(unit) {
    timeFields[unit].value = pad(timeDraft[unit]);
    timeFields[unit].setAttribute("aria-valuenow", String(timeDraft[unit]));
  }

  // Takes what was typed into a field (an empty field keeps its last value).
  function commitField(unit) {
    var v = parseInt(timeFields[unit].value, 10);
    if (!isNaN(v)) timeDraft[unit] = Math.min(v, TIME_MAX[unit]);
    renderField(unit);
  }

  function stepTime(unit, dir) {
    commitField(unit);
    timeDraft[unit] = (timeDraft[unit] + dir + TIME_MAX[unit] + 1) % (TIME_MAX[unit] + 1);
    renderField(unit);
    timeFields[unit]._fresh = true;
  }

  function closeTime(apply) {
    if (timeLayer.hidden) return;
    if (apply) {
      commitField("h");
      commitField("m");
      dayHours[timeDraft.which] = timeDraft.h * 60 + timeDraft.m;
      renderHours();
      announce(T(timeDraft.which === "start" ? "Start time" : "End time") + " " + hhmm(dayHours[timeDraft.which]));
    }
    hideLayer(timeLayer, 150, timeOpener);
  }

  Object.keys(timeFields).forEach(function (unit) {
    var f = timeFields[unit];
    // Caret at the start, as on the terminal; the next digit typed replaces the value.
    f.addEventListener("focus", function () {
      markField(unit);
      requestAnimationFrame(function () { if (document.activeElement === f) f.setSelectionRange(0, 0); });
    });
    f.addEventListener("blur", function () { if (!timeLayer.hidden) commitField(unit); });
    f.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); closeTime(true); return; }
      var dir = { ArrowUp: 1, PageUp: 1, ArrowDown: -1, PageDown: -1 }[e.key];
      if (dir) { e.preventDefault(); stepTime(unit, dir); return; }
      if (!/^[0-9]$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      var typed = (f._fresh || f.value.length >= 2 ? "" : f.value) + e.key;
      f._fresh = false;
      f.value = typed;
      f.setSelectionRange(typed.length, typed.length);
      if (unit === "h" && (typed.length === 2 || Number(typed) > 2)) { commitField("h"); markField("m"); timeFields.m.focus(); }
      else if (unit === "m" && typed.length === 2) commitField("m");
    });
    // Anything else that reaches the field (paste, an on-screen keyboard) is kept to two digits.
    f.addEventListener("input", function () {
      var clean = f.value.replace(/\D/g, "").slice(0, 2);
      if (clean !== f.value) f.value = clean;
      f._fresh = false;
    });
  });

  var wheelAcc = 0;
  timeLayer.addEventListener("wheel", function (e) {
    var f = e.target.closest(".tdialog__field");
    if (!f) return;
    e.preventDefault();
    wheelAcc += e.deltaY;
    while (Math.abs(wheelAcc) >= 80) {
      var dir = wheelAcc < 0 ? 1 : -1;
      stepTime(f.getAttribute("data-unit"), dir);
      wheelAcc += dir * 80;
    }
  }, { passive: false });

  // Returns true when the click belonged to the Daily summary screens.
  function handleSummaryClick(action, el) {
    switch (action) {
      case "toggle-ds-group": toggleDsGroup(el); return true;
      case "back-from-summary":
        go("journal", EASE_IN_300);
        views["journal"].querySelector("[data-action='open-journal-summary']").focus({ preventScroll: true });
        return true;
      case "summary-tab":
        if (el.getAttribute("aria-selected") !== "true") selectTab(el.getAttribute("data-tab"), false, true);
        return true;
      case "open-summary-settings":
        go("summary-settings", EASE_IN_300);
        dsSetView.querySelector("[data-action='back-to-settings']").focus({ preventScroll: true });
        return true;
      case "back-to-settings":
        go("settings", EASE_IN_300);
        views["settings"].querySelector("[data-action='open-summary-settings']").focus({ preventScroll: true });
        return true;
      case "edit-time": openTime(el); return true;
      case "cancel-time": closeTime(false); return true;
      case "confirm-time": closeTime(true); return true;
    }
    return false;
  }

  /* ------------------------------------------------------------------ *
   * File collection's history (menu › File collection's history)        *
   * Figma "PayXpress Compose" › File Collection (section 5991:7592).    *
   * ------------------------------------------------------------------ */

  var collView = views["collections"];
  var collList = collView.querySelector("[data-coll-list]");
  var collDays = collView.querySelector("[data-coll-days]");
  var collSkeleton = collView.querySelector("[data-coll-skeleton]");
  var collUpload = collView.querySelector("[data-coll-upload]");
  var collBarSpinner = collView.querySelector(".coll-spinner--bar");
  var sendLayer = collView.querySelector("[data-layer='send']");
  var cticket = collView.querySelector("[data-layer='cticket']");
  var cticketBody = cticket.querySelector("[data-cticket-body]");
  var mailLayer = collView.querySelector("[data-layer='mail']");

  // Prototype timings (Figma "After delay" on each frame)
  var COLL_T = {
    open: 2500,      // Frame 6: placeholders, then the list
    sending: 2500,   // Frame 8: spinner in the app bar
    reload: 1500,    // Frame 52: placeholders again, then the list with today's reports
    dim: 200,        // Frames 53 / 54: the dim, then the dialog or ticket
    typing: 800,     // Frame 44: the address types itself in
    mailSend: 1500   // Frame 46: "sending in progress", then "sent"
  };

  // Reports as in the Figma frames (11, 49, 9). "today" is 02/09/2026, the prototype's date.
  // The reference line ("File collection n° 56 - 01/09/2026 at 21:03:32") is built from the ticket.
  function report(title, status, contract, debits, credits, cancels, refused, ticket) {
    return { title: title, status: status, contract: contract, debits: debits, credits: credits, cancels: cancels, refused: refused, ticket: ticket };
  }
  function reportRef(r) {
    var tk = r.ticket;
    return tk.no === "created"
      ? T("File collection created - {date} at {time}", { date: tk.date, time: tk.time })
      : T("File collection n° {no} - {date} at {time}", { no: tk.no.replace("#", ""), date: tk.date, time: tk.time });
  }
  var COLL_DAYS = [
    { day: "01/09/2026", reports: [
      report("Contact v4", "issued", "3445567", [5, "900,38"], [2, "20,23"], [0, "0,00"], 1,
        { app: "CB CONTACT", date: "01/09/2026", time: "21:03:32", no: "#56", file: "#000004" }),
      report("Restaurant ticket - acct", "failed", "3190564", [7, "346,46"], [1, "5,04"], [0, "0,00"], 0,
        { app: "RESTAURANT TICKET", date: "01/09/2026", time: "21:03:12", no: "created", file: "#000002" }),
      report("Contactless v4", "issued", "3127683", [12, "783,97"], [0, "0,00"], [1, "9,99"], 2,
        { app: "CB CONTACT", date: "01/09/2026", time: "21:03:01", no: "#45", file: "#000003" })
    ] },
    { day: "31/08/2026", reports: [
      report("Contact v4", "issued", "3445567", [5, "30,00"], [2, "4,00"], [0, "0,00"], 1,
        { app: "CB CONTACT", date: "31/08/2026", time: "21:07:29", no: "#125", file: "#000001" }),
      report("Contactless v4", "issued", "3127683", [5, "548,25"], [0, "0,00"], [0, "0,00"], 3,
        { app: "CB CONTACTLESS", date: "31/08/2026", time: "10:23:02", no: "#43", file: "#000002" })
    ] },
    { day: "30/08/2026", reports: [
      report("Contactless v4", "issued", "7435567", [5, "1431,97"], [0, "0,00"], [0, "0,00"], 0,
        { app: "CB CONTACTLESS", date: "30/08/2026", time: "20:59:01", no: "#102", file: "#000001" })
    ] }
  ];
  // What "send" adds (Frame 9)
  var COLL_SENT = { day: "02/09/2026", reports: [
    report("VISA", "issued", "7435567", [5, "900,38"], [2, "20,23"], [0, "0,00"], 1,
      { app: "VISA", date: "02/09/2026", time: "16:25:57", no: "#61", file: "#000006" }),
    report("Contactless v4", "issued", "3127683", [12, "783,97"], [0, "0,00"], [1, "9,99"], 2,
      { app: "CB CONTACTLESS", date: "02/09/2026", time: "16:25:28", no: "#54", file: "#000005" })
  ] };
  var collSent = false;
  var collTimers = [];
  // "5 debits: 1 431,97 €": the count agrees with its noun, the amount gets its thousands space.
  function collCount(pair, one, other) {
    return window.I18N.tn(pair[0], one, other, { amount: fmt.format(parseFloat(pair[1].replace(",", "."))) });
  }
  var collOpener = null;   // the button that opened the report ticket
  var collReport = null;
  var collCollapsed = {};

  // Screen timers (loading, sending) and email-dialog timers are kept apart, so closing
  // the email dialog never cancels a send that is still running.
  var mailTimers = [];
  function collLater(fn, ms, list) { (list || collTimers).push(setTimeout(fn, reducedMotion.matches ? Math.min(ms, 600) : ms)); }
  function mailLater(fn, ms) { collLater(fn, ms, mailTimers); }
  function clearMailTimers() { mailTimers.forEach(clearTimeout); mailTimers = []; }
  function collClearTimers() { collTimers.forEach(clearTimeout); collTimers = []; clearMailTimers(); }

  function collAllDays() { return collSent ? [COLL_SENT].concat(COLL_DAYS) : COLL_DAYS; }

  function reportHtml(r, id) {
    return (
      '<article class="coll-item">' +
      // The whole cell opens the report ticket: this button covers it, under the two actions.
      '<button class="coll-item__open" type="button" data-action="open-cticket" data-report="' + id + '" aria-label="' + T("{title}, view the report", { title: T(r.title) }) + '" aria-haspopup="dialog"></button>' +
      '<div class="coll-item__head"><h2 class="coll-item__title">' + T(r.title) + "</h2>" +
      '<span class="coll-chip coll-chip--' + r.status + '">' + T(r.status) + "</span></div>" +
      '<p class="coll-line">' + T("Contract #{n}", { n: r.contract }) + "</p>" +
      '<p class="coll-line">' + reportRef(r) + "</p>" +
      '<p class="coll-desc">' + collCount(r.debits, "{n} debit: {amount} €", "{n} debits: {amount} €") + "<br>" +
        collCount(r.credits, "{n} credit: {amount} €", "{n} credits: {amount} €") + "<br>" +
        collCount(r.cancels, "{n} cancellation: {amount} €", "{n} cancellations: {amount} €") + "<br>" +
        // English says "1 refused" too; French agrees it: "1 refusée", "2 refusées".
        (window.I18N.lang() === "fr" && r.refused < 2 ? T("{n} refused (TNA) one", { n: r.refused }) : T("{n} refused (TNA)", { n: r.refused })) + "</p>" +
      '<div class="coll-item__actions">' +
      '<button class="coll-btn" type="button" data-action="open-mail" aria-label="' + T("{title}, email the report", { title: T(r.title) }) + '" aria-haspopup="dialog"><img src="assets/icon-email.svg" alt=""></button>' +
      // Print: press feedback only for now, no print flow yet.
      '<button class="coll-btn" type="button" aria-label="' + T("{title}, print the report", { title: T(r.title) }) + '"><img src="assets/icon-printer.svg" alt=""></button>' +
      "</div></article>"
    );
  }

  function renderCollections() {
    collDays.innerHTML = collAllDays().map(function (d, di) {
      var open = !collCollapsed[d.day];
      return (
        '<div class="day-group">' +
        '<button class="day coll-day" type="button" data-action="toggle-coll-day" data-day="' + d.day + '" aria-expanded="' + open + '">' +
        '<span class="day__label">' + d.day + '</span><img src="assets/icon-down.svg" alt=""></button>' +
        '<div class="coll-rows"' + (open ? "" : " hidden") + ">" +
        d.reports.map(function (r, ri) { return reportHtml(r, di + "-" + ri); }).join("") +
        "</div></div>"
      );
    }).join("");
  }

  function findReport(id) {
    var p = String(id).split("-");
    var d = collAllDays()[Number(p[0])];
    return d && d.reports[Number(p[1])];
  }

  // Placeholders over the list, then the list cascades in (Frame 6 → 1 → 11, and 52 → 9).
  function collLoad(ms, then) {
    collSkeleton.hidden = false;
    collDays.style.visibility = "hidden";   // the intro stays, as in Figma
    collLater(function () {
      renderCollections();
      collList.scrollTop = 0;
      collSkeleton.hidden = true;
      collDays.style.visibility = "";
      // Report cells are much taller than the history's rows, so they follow each other more slowly.
      cascadeVisible(collList, ".day, .coll-item", 0, 70);
      if (then) then();
    }, ms);
  }

  function enterCollections() {
    collClearTimers();
    collView.classList.remove("is-sending");
    collBarSpinner.classList.remove("is-on");
    collUpload.disabled = false;
    collLoad(COLL_T.open, function () { announce(T("{n} days of file collection reports", { n: collAllDays().length })); });
  }

  function leaveCollections() {
    collClearTimers();
    [mailLayer, cticket, sendLayer].forEach(function (l) { hideLayer(l, 0); });
  }

  // Day header: the chevron flips and the reports slide shut, or open (Frames 50 → 48 → 49, Smart Animate 300 ms ease-out).
  function toggleCollDay(btn) {
    var day = btn.getAttribute("data-day");
    var rows = btn.nextElementSibling;
    var open = !!collCollapsed[day];   // opening if it was collapsed
    collCollapsed[day] = !open;
    btn.setAttribute("aria-expanded", String(open));
    rows.getAnimations().forEach(function (a) { a.cancel(); });
    if (open) rows.hidden = false;
    if (reducedMotion.matches) { rows.hidden = !open; return; }
    var h = rows.scrollHeight;
    rows.animate([{ height: (open ? 0 : h) + "px" }, { height: (open ? h : 0) + "px" }], { duration: 300, easing: EASE_OUT })
      .finished.then(function () { if (!open) rows.hidden = true; }, function () {});
  }

  /* ---- Send the file collections now (Frames 53 → 4 → 8 → 52 → 9) ---- */

  // Dim first, then the dialog or ticket fades in over it (Figma: two 200 ms dissolves).
  function showOverDim(layer, focusSel) {
    showLayer(layer, 0, focusSel);
    if (reducedMotion.matches) return;
    layer.firstElementChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: COLL_T.dim, easing: EASE_IN });
    Array.prototype.slice.call(layer.children, 1).forEach(function (el) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: COLL_T.dim, delay: COLL_T.dim, easing: EASE_OUT, fill: "backwards" });
    });
  }

  function openSend() {
    if (collView.classList.contains("is-sending")) return;
    showOverDim(sendLayer, "[data-action='cancel-send']");
    announce(T("Send file collections? This triggers sending on all your active contracts."));
  }

  function confirmSend() {
    hideLayer(sendLayer, 300, null);
    collView.classList.add("is-sending");
    collBarSpinner.classList.add("is-on");
    collUpload.disabled = true;
    announce(T("Sending file collections"));
    collLater(function () {
      collView.classList.remove("is-sending");
      collBarSpinner.classList.remove("is-on");
      collUpload.disabled = false;
      collSent = true;
      collLoad(COLL_T.reload, function () {
        collUpload.focus({ preventScroll: true });
        announce(T("File collections sent. Today's reports added."));
      });
    }, COLL_T.sending);
  }

  /* ---- Report ticket (Frames 54 → 55) ---- */

  function line(t) { return '<p class="cticket__line">' + t + "</p>"; }
  var GAP = '<span class="cticket__gap"></span>';

  function openCticket(btn) {
    var r = findReport(btn.getAttribute("data-report"));
    if (!r) return;
    collOpener = btn;
    collReport = r;
    fillCticket(r);
    showOverDim(cticket, ".cticket__close");
    announce(T("File collection report, {title}", { title: T(r.title) }));
  }

  function fillCticket(r) {
    var t = r.ticket;
    cticketBody.innerHTML =
      '<p class="cticket__title">' + T("File collection for") + "<br>" + T("{app} application", { app: T(t.app) }) + "</p>" + GAP +
      line(T("the {date}", { date: t.date })) + line(T("at {time}", { time: t.time })) + GAP +
      line("payxpert france 69 lyon") + GAP +
      line("001696") + line("16808") + line("54003281000041") + line("2010") + GAP +
      line("7372") + line("10") + GAP +
      line("001") + GAP +
      line(t.no === "created" ? T("file collection created") : T("file collection {no}", { no: t.no })) + line(T("file {no}", { no: t.file })) + GAP +
      line(T("nb transactions in eur:")) + GAP +
      line(T("debits: {n}", { n: r.debits[0] })) + GAP +
      line(T("credits: {n}", { n: r.credits[0] })) + GAP +
      line(T("cancellations: {n}", { n: r.cancels[0] }));
  }

  // Back to the button that opened the ticket, or the upload button if its day was collapsed meanwhile.
  function collReturn() { return collOpener && collOpener.offsetParent ? collOpener : collUpload; }

  function closeCticket() { hideLayer(cticket, 0, collReturn()); }   // Figma: Close, no transition

  /* ---- Email the report (Frames 56 → 43 → 44 → 45 → 46 → 47) ---- */

  // The same dialog also emails a receipt copy from a transaction's details (@ under the ticket).
  // It is a copy of this one, so the two always look alike.
  var receiptMailLayer = mailLayer.cloneNode(true);
  receiptMailLayer.querySelector("[data-mail-title]").id = "receiptMailTitle";
  receiptMailLayer.querySelector(".cdialog").setAttribute("aria-labelledby", "receiptMailTitle");
  views["details"].appendChild(receiptMailLayer);

  // Each dialog keeps its own state on its layer (`layer._mail`); every @ that opens one
  // has data-action="open-mail" and gets the dialog of its own screen.
  // `title`: the heading while sending; `sent`: where OK on "Ticket has been sent" leads.
  function mailBox(layer, title, sent) {
    layer._mail = {
      layer: layer, dialog: layer.querySelector(".cdialog"), input: layer.querySelector("[data-mail-input]"),
      titleEl: layer.querySelector("[data-mail-title]"), title: title, sent: sent, openedBy: null
    };
    return layer._mail;
  }
  var MAILS = [
    // OK: back to the list (Frame 47 → 11), closing the report ticket if the dialog came from it.
    mailBox(mailLayer, function () { return T("File collection’s reports"); }, closeCticket),
    // OK: back to the receipt, which can still be printed. Heading: "Customer receipt" / "Merchant receipt".
    mailBox(receiptMailLayer, function () { return copyTicket.getAttribute("aria-label"); }, null)
  ];
  function mailOf(el) { return el.closest("[data-layer='mail']")._mail; }

  function setMailState(m, state) {
    m.dialog.setAttribute("data-mail-state", state);
    m.titleEl.textContent = state === "enter" ? T("Please enter your email") : m.title();
  }

  function openMail(btn) {
    var m = btn.closest("[data-view]").querySelector("[data-layer='mail']")._mail;
    m.openedBy = btn;
    clearMailTimers();
    setMailState(m, "enter");
    m.input.value = "";
    m.input._typed = false;
    showOverDim(m.layer, "[data-mail-input]");
    announce(T("Please enter your email"));
  }

  // Figma types "example@email.com" in when the field is tapped (Frame 44, 0.8 s).
  function typeExampleMail(m) {
    if (m.input.value || m.input._typed) return;
    m.input._typed = true;
    var text = "example@email.com";
    var step = COLL_T.typing / text.length;
    text.split("").forEach(function (ch, i) {
      mailLater(function () { if (m.input.value.length === i) m.input.value += ch; }, Math.round(step * (i + 1)));
    });
  }

  function validateMail(m) {
    if (!m.input.value.trim()) { m.input.focus(); typeExampleMail(m); return; }
    setMailState(m, "sending");
    announce(T("Electronic ticket sending in progress"));
    if (m.layer.contains(document.activeElement)) document.activeElement.blur();
    mailLater(function () {
      setMailState(m, "sent");
      m.layer.querySelector("[data-action='mail-ok']").focus({ preventScroll: true });
    }, COLL_T.mailSend);
  }

  // `done`: OK on "Ticket has been sent"; otherwise Cancel, the dim or Esc.
  function closeMail(m, done) {
    clearMailTimers();
    hideLayer(m.layer, 0, m.openedBy);
    if (done && m.sent) m.sent();
  }

  // Esc: closes the dialog unless it is sending. The dim: only while the address is entered.
  function escMail(m) {
    var state = m.dialog.getAttribute("data-mail-state");
    if (state !== "sending") closeMail(m, state === "sent");
  }
  function dimMail(m) {
    if (m.dialog.getAttribute("data-mail-state") === "enter") closeMail(m, false);
  }

  MAILS.forEach(function (m) {
    m.layer.querySelector(".cdialog__field").addEventListener("pointerdown", function () { typeExampleMail(m); });
    m.input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); validateMail(m); }
    });
  });

  function handleCollectionsClick(action, el) {
    switch (action) {
      case "toggle-coll-day": toggleCollDay(el); return true;
      case "open-send": openSend(); return true;
      case "cancel-send": hideLayer(sendLayer, 0, collUpload); return true;
      case "confirm-send": confirmSend(); return true;
      case "open-cticket": openCticket(el); return true;
      case "close-cticket": closeCticket(); return true;
      case "open-mail": openMail(el); return true;
      case "dim-mail": dimMail(mailOf(el)); return true;
      case "cancel-mail": closeMail(mailOf(el), false); return true;
      case "validate-mail": validateMail(mailOf(el)); return true;
      case "mail-ok": closeMail(mailOf(el), true); return true;
    }
    return false;
  }

  /* ------------------------------------------------------------------ *
   * Pay by Link (menu › Pay by Link, behind Upcoming features)          *
   * Figma "PayXpress Compose" › Pay by Link (section 6481:33361)        *
   * ------------------------------------------------------------------ */

  var MOVE_IN_300 = { duration: 300, easing: EASE_OUT, move: "in" };    // list → new payment link
  var MOVE_IN_400 = { duration: 400, easing: EASE_OUT, move: "in" };    // list → details
  var MOVE_OUT_400 = { duration: 400, easing: EASE_OUT, move: "out" };  // "Link sent" OK → list
  var PL_DIALOG_IN = 400;                                               // Dissolve 400 ms ease-out

  var plView = views["paylinks"];
  var plList = plView.querySelector("[data-pl-list]");
  var plSearch = plView.querySelector("[data-pl-search]");
  var plForm1 = views["paylink-new-1"].querySelector("[data-pl-form='1']");
  var plForm2 = views["paylink-new-2"].querySelector("[data-pl-form='2']");
  var plConfirm = views["paylink-new-2"].querySelector("[data-layer='pl-confirm']");
  var plDetails = views["paylink-details"].querySelector("[data-pl-details]");
  var plQr = views["paylink-details"].querySelector("[data-layer='pl-qr']");
  var plCollapsed = {};
  var plShown = null;        // the link on the details screen
  var plAttemptsOpen = true;
  var plQrOpener = null;

  var PL_STATUS = {
    creating: { label: "Creation in progress", icon: "assets/status-creating.svg" },
    awaiting: { label: "Awaiting payment", icon: "assets/status-awaiting.svg" },
    paid: { label: "Paid", icon: "assets/status-accepted.svg" },
    failed: { label: "Failed", icon: "assets/status-declined.svg" }
  };
  // Each language in its own name, in alphabetical order; the picker lists them in this order.
  var PL_LANGS = {
    ca: "Català", cs: "Čeština", da: "Dansk", de: "Deutsch", en: "English", es: "Español",
    fr: "Français", it: "Italiano", hu: "Magyar", nl: "Nederlands", no: "Norsk", pl: "Polski",
    pt: "Português", ro: "Română", fi: "Suomi", sv: "Svenska", el: "Ελληνικά", ja: "日本語", zh: "中文"
  };
  var PL_VALID_DAYS = 15;
  var PL_MAX_ATTEMPTS = 2;
  function plDay(d) { return dayLabel(d); }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function plToken() {
    var abc = "abcdefghijklmnopqrstuvwxyz0123456789", s = "";
    for (var i = 0; i < 22; i++) s += abc.charAt(Math.floor(Math.random() * abc.length));
    return "pay.link.payxpert.com/b2c/" + s;
  }

  // Figma 6481:35607 lists one day of links, dated yesterday. No sample link is awaiting
  // payment for now. Figma's #123D245D / John Watson opens on 6481:35584.
  var plSeq = 0;
  var paylinks = (function () {
    var day = addDays(midnight(new Date()), -1);
    return [
      ["17:40", "paid", "123456CD", 3500,"hudson@email.com", ["Martha", "Hudson", "221A Baker Street", "NW1 6XE", "London", "England", ""]],
      ["16:05", "paid", "123D245D", 1500, "watson@email.com", ["John", "Watson", "221B Baker Street", "NW1 6XE", "London", "England", "+44 7123456789"]],
      ["15:30", "failed", "ERO236-7", 4250, "lestrade@email.com", ["Greg", "Lestrade", "", "", "", "", "+44 7700900123"]],
      ["14:20", "paid", "124A771C", 1500, "adler@email.com", ["Irene", "Adler", "", "", "", "", ""]],
      ["13:55", "failed", "ERO241-2", 8990, "moriarty@email.com", ["James", "Moriarty", "", "", "", "", ""]],
      ["12:10", "paid", "125B902E", 1500, "mycroft@email.com", ["Mycroft", "Holmes", "Pall Mall", "SW1Y 5HL", "London", "England", ""]],
      ["11:45", "failed", "ERO247-9", 2400, "molly@email.com", ["Molly", "Hooper", "", "", "", "", ""]],
      ["10:30", "paid", "126C318F", 12000, "mary@email.com", ["Mary", "Morstan", "", "", "", "", "+44 7700900456"]],
      ["09:15", "failed", "ERO252-4", 1500, "gregson@email.com", ["Tobias", "Gregson", "", "", "", "", ""]]
    ].map(function (r) {
      var hm = r[0].split(":");
      var created = new Date(day); created.setHours(+hm[0], +hm[1], 12, 0);
      var c = r[5];
      var after = function (min) { return new Date(created.getTime() + min * 60000); };
      return {
        id: "pl" + (plSeq++), created: created, status: r[1], order: r[2], cents: r[3], email: r[4],
        merchant: "merchant@email.com", lang: "fr", url: plToken(),
        client: { first: c[0], last: c[1], address: c[2], postal: c[3], city: c[4], country: c[5], phone: c[6] },
        // Newest first. A paid link was declined once before it went through.
        attempts: r[1] === "paid" ? [{ at: after(9), ok: true }, { at: after(4), ok: false }]
          : r[1] === "failed" ? [{ at: after(11), ok: false }, { at: after(5), ok: false }] : []
      };
    });
  })();

  /* ---- L1 · List ---- */

  function plRowHtml(l) {
    var st = PL_STATUS[l.status];
    var pending = l.status === "creating";
    var inner =
      '<span class="txn__time"><span>' + clock(l.created) + "</span></span>" +
      '<span class="txn__sep"></span>' +
      '<span class="txn__info"><span class="txn__pan">#' + esc(l.order) + "</span>" +
      '<span class="txn__status"><img src="' + st.icon + '" alt="" width="32" height="32">' + T(st.label) + "</span></span>" +
      '<span class="txn__amount">' + euros(l.cents) + "</span>" +
      '<img src="assets/icon-next.svg" alt="" width="32" height="32">';
    return pending
      ? '<div class="txn txn--pl txn--static is-pending">' + inner + "</div>"
      : '<button class="txn txn--pl" type="button" data-action="pl-open" data-id="' + l.id + '"' +
        ' aria-label="' + T("{time}, order {order}, {status}, {amount}", { time: clock(l.created), order: esc(l.order), status: T(st.label), amount: euros(l.cents) }) + '">' + inner + "</button>";
  }

  function renderPaylinks() {
    var q = plSearch.value.trim().toLowerCase();
    var shown = paylinks.filter(function (l) { return !q || l.email.toLowerCase().indexOf(q) !== -1; });
    if (!shown.length) {
      plList.innerHTML = '<p class="journal-empty">' + T("No payment links for this email.") + "</p>";
      return;
    }
    plList.innerHTML = groupByDay(shown, function (l) { return plDay(l.created); }).map(function (g) {
      var open = !plCollapsed[g.day];
      return (
        '<div class="day-group">' +
        '<button class="day" type="button" data-action="pl-toggle-day" data-day="' + g.day + '" aria-expanded="' + open + '">' +
        '<span class="day__label">' + g.day + '</span><img src="assets/icon-down.svg" alt=""></button>' +
        '<div class="day-rows"' + (open ? "" : " hidden") + ">" + g.rows.map(plRowHtml).join("") + "</div>" +
        "</div>"
      );
    }).join("");
  }

  plSearch.addEventListener("input", function () {
    renderPaylinks();
    plList.scrollTop = 0;
  });

  /* ---- L2 / L3 · New payment link ----
     The fields start filled with Figma's example (Sherlock Holmes, order #ORD-39858-GH) so the
     flow can be clicked straight through; clearing a required field shows its error. */

  var PL_FIELDS = {
    payment: [
      { name: "amount", label: "Amount (€)", required: true, kind: "amount", value: "35,00", placeholder: "0,00" },
      { name: "order", label: "Order ID", required: true, value: "ORD-39858-GH", placeholder: "123456" },
      { name: "email", label: "Email of the client", required: true, kind: "email", value: "sherlock@email.com", placeholder: "example@email.com" },
      { name: "lang", label: "Communication language", required: true, kind: "select", value: "fr" },
      { name: "merchant", label: "Email of the merchant", kind: "email", value: "", placeholder: "example@email.com",
        hint: "If set, you’ll get an email from our platform when the transaction’s status changes to “Authorized” or “Refused”." }
    ],
    client: [
      { name: "first", label: "First name", required: true, value: "Sherlock", autocomplete: "given-name" },
      { name: "last", label: "Last name", required: true, value: "Holmes", autocomplete: "family-name" }
    ],
    address: [
      { name: "address", label: "Address", value: "221B Baker Street", placeholder: "1 Example street", autocomplete: "street-address" },
      { name: "postal", label: "Postal code", value: "NW1 6XE", placeholder: "31038", autocomplete: "postal-code" },
      { name: "city", label: "City", value: "London", autocomplete: "address-level2" },
      { name: "country", label: "Country", value: "England", autocomplete: "country-name" },
      { name: "phone", label: "Phone number", kind: "tel", value: "+44 7123456789", placeholder: "+33 6 66 66 66 66", autocomplete: "tel" }
    ]
  };
  var plFieldDefs = {};   // name → field
  Object.keys(PL_FIELDS).forEach(function (group) {
    PL_FIELDS[group].forEach(function (f) { plFieldDefs[f.name] = f; });
  });

  function plFieldHtml(f) {
    var id = "pl-" + f.name;
    var common = ' class="pl-field__input" id="' + id + '" name="' + f.name + '" aria-describedby="' + id + '-msg"' +
      (f.required ? ' aria-required="true"' : "");
    var control;
    if (f.kind === "select") {
      // Opens the language sheet (a native <select> would show the browser's own list).
      // Named by its label and the language on show: "Communication language *, Français".
      control = '<button type="button"' + common + ' data-action="pl-lang-open" aria-haspopup="dialog" aria-labelledby="' + id + '-label ' + id + '-text">' +
        '<span id="' + id + '-text" data-pl-lang-text></span></button><img class="pl-field__chev" src="assets/icon-down.svg" alt="">';
    } else {
      control = "<input" + common +
        ' type="' + (f.kind === "email" ? "email" : f.kind === "tel" ? "tel" : "text") + '"' +
        (f.kind === "amount" ? ' inputmode="decimal"' : "") +
        (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : "") +
        ' autocomplete="' + (f.autocomplete || "off") + '" spellcheck="false">';
    }
    return '<div class="pl-field" data-field="' + f.name + '">' +
      '<div class="pl-field__box">' + control + "</div>" +
      // The label is its own text node, so i18n.js can translate it apart from the " *".
      '<label class="pl-field__label" id="' + id + '-label" for="' + id + '"><span>' + f.label + "</span>" + (f.required ? " *" : "") + "</label>" +
      '<p class="pl-field__msg" id="' + id + '-msg">' + (f.hint ? T(f.hint) : "") + "</p>" +
      "</div>";
  }

  Object.keys(PL_FIELDS).forEach(function (group) {
    var box = document.querySelector("[data-pl-fields='" + group + "']");
    box.innerHTML = PL_FIELDS[group].map(plFieldHtml).join("");
  });

  function plInput(name) { return document.getElementById("pl-" + name); }

  function plSetError(name, msg) {
    var f = plFieldDefs[name];
    var input = plInput(name);
    var field = input.closest(".pl-field");
    field._error = msg;   // in English, so relocalize() can show it again in the other language
    field.classList.toggle("is-invalid", !!msg);
    if (msg) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
    field.querySelector(".pl-field__msg").textContent = T(msg || f.hint || "");
  }

  /* ---- Communication language: a bottom sheet with a scrolling list ----
     Same sheet as Filters / Print copies (slides up, 25% backdrop). About six and a half
     rows show, so the cut-off row says there is more; the chosen one is scrolled into view. */

  var plLangBtn = plInput("lang");
  var plLangLayer = views["paylink-new-1"].querySelector("[data-layer='pl-lang']");
  var plLangList = plLangLayer.querySelector("[data-pl-langs]");

  plLangList.innerHTML = Object.keys(PL_LANGS).map(function (k) {
    return '<button class="pl-lang" type="button" role="radio" aria-checked="false" tabindex="-1" data-action="pl-lang-pick" data-lang="' + k + '">' +
      '<span lang="' + k + '">' + PL_LANGS[k] + '</span><img src="assets/icon-check.svg" alt=""></button>';
  }).join("");
  var plLangRows = Array.prototype.slice.call(plLangList.querySelectorAll(".pl-lang"));

  function plLangEdges() {
    var top = plLangList.scrollTop;
    plLangList.classList.toggle("can-up", top > 1);
    plLangList.classList.toggle("can-down", top + plLangList.clientHeight < plLangList.scrollHeight - 1);
  }
  plLangList.addEventListener("scroll", plLangEdges, { passive: true });

  function plSetLang(code) {
    plLangBtn.value = code;
    var text = plLangBtn.querySelector("[data-pl-lang-text]");
    text.textContent = PL_LANGS[code];
    text.setAttribute("lang", code);
  }

  function plOpenLang() {
    plLangRows.forEach(function (row) {
      var on = row.getAttribute("data-lang") === plLangBtn.value;
      row.setAttribute("aria-checked", String(on));
      row.tabIndex = on ? 0 : -1;
    });
    showLayer(plLangLayer, 300);
    var picked = plLangList.querySelector("[aria-checked='true']") || plLangRows[0];
    // Centre the chosen language in the list, then focus it.
    plLangList.scrollTop = picked.offsetTop - (plLangList.clientHeight - picked.offsetHeight) / 2;
    plLangEdges();
    picked.focus({ preventScroll: true });
    announce(T("Communication language. {n} languages", { n: plLangRows.length }));
  }

  function plCloseLang() { hideLayer(plLangLayer, 300, plLangBtn); }

  function plPickLang(row) {
    plSetLang(row.getAttribute("data-lang"));
    plLangRows.forEach(function (r) { r.setAttribute("aria-checked", String(r === row)); });
    if (plLangBtn.closest(".pl-field").classList.contains("is-invalid")) plSetError("lang", plCheck("lang"));
    plCloseLang();
    announce(T("Communication language: {lang}", { lang: PL_LANGS[plLangBtn.value] }));
  }

  // Up / Down / Home / End move through the languages; Enter or Space picks one.
  plLangList.addEventListener("keydown", function (e) {
    var i = plLangRows.indexOf(document.activeElement);
    if (i === -1) return;
    var next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: plLangRows.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    next = Math.max(0, Math.min(plLangRows.length - 1, next));
    plLangRows[i].tabIndex = -1;
    plLangRows[next].tabIndex = 0;
    plLangRows[next].focus();   // scrolls it into view
  });

  function plResetForm() {
    Object.keys(plFieldDefs).forEach(function (name) {
      if (name === "lang") plSetLang(plFieldDefs[name].value);
      else plInput(name).value = plFieldDefs[name].value;
      plSetError(name, null);
    });
    plForm1.querySelector(".pl-form__fields").scrollTop = 0;
    plForm2.querySelector(".pl-form__fields").scrollTop = 0;
  }

  // "35", "35,5", "35.50", "1 250,00" → cents; NaN when it isn't an amount.
  function plCents(text) {
    var t = text.replace(/[\s  ]/g, "").replace(",", ".");
    if (!/^\d+(\.\d{0,2})?$/.test(t)) return NaN;
    return Math.round(parseFloat(t) * 100);
  }

  function plCheck(name) {
    var f = plFieldDefs[name];
    var v = plInput(name).value.trim();
    if (!v) return f.required ? "This field is mandatory" : null;
    if (f.kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "Enter a valid email address, like name@example.com";
    if (f.kind === "amount") {
      var c = plCents(v);
      if (!(c > 0)) return "Enter an amount above 0,00";
      if (c > 9999999) return "The amount can’t be more than 99 999,99 €";
    }
    return null;
  }

  // Checks a step's fields; shows each error and returns the first field in error, if any.
  function plValidate(form) {
    var first = null, firstMsg = "";
    form.querySelectorAll(".pl-field__input").forEach(function (input) {
      var msg = plCheck(input.name);
      plSetError(input.name, msg);
      if (msg && !first) { first = input; firstMsg = msg; }
    });
    if (first) {
      first.focus({ preventScroll: true });
      first.closest(".pl-field").scrollIntoView({ block: "nearest" });
      var n = form.querySelectorAll(".pl-field.is-invalid").length;
      announce(T(n === 1 ? "1 field needs attention." : "{n} fields need attention.", { n: n }) + " " + T(plFieldDefs[first.name].label) + ": " + T(firstMsg));
    }
    return first;
  }

  // Once a field shows an error, it is checked again as it is corrected.
  [plForm1, plForm2].forEach(function (form) {
    form.addEventListener("input", function (e) {
      var field = e.target.closest(".pl-field");
      if (field && field.classList.contains("is-invalid")) plSetError(e.target.name, plCheck(e.target.name));
    });
  });
  // The amount reads back as "35,00" once typed.
  plInput("amount").addEventListener("blur", function () {
    if (this.value.trim() && !plCheck("amount")) this.value = fmt.format(plCents(this.value.trim()) / 100);
  });

  plForm1.addEventListener("submit", function (e) {
    e.preventDefault();
    if (plValidate(plForm1)) return;
    go("paylink-new-2", INSTANT);   // Figma: Next, instant
  });

  plForm2.addEventListener("submit", function (e) {
    e.preventDefault();
    if (plValidate(plForm2)) return;
    var val = function (n) { return plInput(n).value.trim(); };
    var order = val("order").replace(/^#/, "");
    paylinks.unshift({
      id: "pl" + (plSeq++), created: new Date(), status: "creating", order: order, cents: plCents(val("amount")),
      email: val("email"), merchant: val("merchant"), lang: plInput("lang").value, url: plToken(),
      client: { first: val("first"), last: val("last"), address: val("address"), postal: val("postal"), city: val("city"), country: val("country"), phone: val("phone") },
      attempts: []
    });
    plConfirm.querySelector("[data-pl-confirm-order]").textContent = "#" + order;
    showLayer(plConfirm, PL_DIALOG_IN, "[data-action='pl-confirm-ok']");
    announce(T("Confirmation. The payment link for order {order} has been sent to the client.", { order: "#" + order }));
  });

  // OK slides the form (with the dialog on it) away to the right, uncovering the list.
  function plConfirmOk() {
    plSearch.value = "";
    renderPaylinks();
    plList.scrollTop = 0;
    go("paylinks", MOVE_OUT_400);   // the dialog leaves with its screen (see go)
  }

  /* ---- L4 · Details ---- */

  // `tall`: a multi-line value; `strong`: a black value (Figma: the order ID), not dark grey.
  function plRow(label, value, opts) {
    opts = opts || {};
    return '<div class="details__row' + (opts.tall ? " details__row--tall" : "") + '"><p class="details__label">' + label + "</p>" +
      '<p class="details__value' + (opts.strong ? " details__value--strong" : "") + '">' + value + "</p></div>";
  }

  function renderPlDetails(l) {
    var st = PL_STATUS[l.status];
    var c = l.client;
    var place = [c.city && c.postal ? c.city + ", " + c.postal : c.city || c.postal, c.country].filter(Boolean);
    var who = [c.first + " " + c.last, c.address].concat(place).filter(Boolean).join("\n") + (c.phone ? "\n\n" + T("Phone: {phone}", { phone: c.phone }) : "");
    var expires = new Date(l.created.getTime() + PL_VALID_DAYS * 86400000);
    var n = l.attempts.length;
    plDetails.innerHTML =
      '<div class="details__row details__row--status"><p class="details__label">' + T("Status") + "</p>" +
      '<p class="details__value details__status"><img src="' + st.icon + '" alt="" width="32" height="32"><span>' + T(st.label) + "</span></p></div>" +
      plRow(T("Amount"), euros(l.cents)) +
      plRow(T("Creation date"), longStamp(l.created)) +
      plRow(T("Order ID"), "#" + esc(l.order), { strong: true }) +
      plRow(T("Email of the client"), esc(l.email)) +
      plRow(T("Client’s information"), esc(who), { tall: true }) +
      plRow(T("Email of the merchant"), l.merchant ? esc(l.merchant) : T("Not set")) +
      plRow(T("Expiration date"), longStamp(expires)) +
      plRow(T("Communication language"), PL_LANGS[l.lang]) +
      '<div class="details__row details__row--url"><div><p class="details__label">' + T("URL for payment") + '</p><p class="details__value">' + l.url + "</p></div>" +
      '<button class="pl-qr-btn" type="button" data-action="pl-qr" aria-label="' + T("Show the payment URL as a QR code") + '" aria-haspopup="dialog"><img src="assets/icon-qr-link.svg" alt=""></button></div>' +
      plRow(T("Maximum accepted attempts"), String(PL_MAX_ATTEMPTS)) +
      '<button class="day" type="button" data-action="pl-toggle-attempts" aria-expanded="' + plAttemptsOpen + '" aria-controls="plAttempts">' +
      '<span class="day__label">' + T("Payment attempts") + '</span><span class="day__count">' + n + '</span><img src="assets/icon-down.svg" alt=""></button>' +
      '<div class="day-rows" id="plAttempts"' + (plAttemptsOpen ? "" : " hidden") + ">" +
      (n ? l.attempts.map(function (a) { return rowHtml({ time: clock(a.at), status: a.ok ? "accepted" : "declined", cents: l.cents }, true); }).join("") : '<p class="journal-empty">' + T("No payment attempts yet.") + "</p>") +
      "</div>";
  }

  function plOpen(id) {
    var l = paylinks.filter(function (x) { return x.id === id; })[0];
    if (!l || l.status === "creating") return;
    plShown = l;
    renderPlDetails(l);
    plDetails.scrollTop = 0;
    go("paylink-details", MOVE_IN_400);
  }

  function plCloseQr() { hideLayer(plQr, 0, plQrOpener); }   // Figma: Close, instant

  function plBackFromDetails() {
    go("paylinks", INSTANT);   // Figma: Back, instant
    var row = plShown && plList.querySelector("[data-id='" + plShown.id + "']");
    if (row) row.focus({ preventScroll: true });
  }

  function handlePaylinkClick(action, el) {
    switch (action) {
      case "pl-new":
        plResetForm();
        go("paylink-new-1", MOVE_IN_300);
        return true;
      case "pl-back-list":
        go("paylinks", INSTANT);
        return true;
      case "pl-back-step":
        go("paylink-new-1", INSTANT);
        plForm1.querySelector(".pl-form__btn").focus({ preventScroll: true });
        return true;
      case "pl-toggle-day": toggleDay(el, plCollapsed); return true;
      case "pl-open": plOpen(el.getAttribute("data-id")); return true;
      case "pl-back-details": plBackFromDetails(); return true;
      case "pl-toggle-attempts":
        plAttemptsOpen = !plAttemptsOpen;
        el.setAttribute("aria-expanded", String(plAttemptsOpen));
        el.nextElementSibling.hidden = !plAttemptsOpen;
        return true;
      case "pl-qr":
        plQrOpener = el;
        showLayer(plQr, PL_DIALOG_IN, ".cdialog__btn");
        announce(T("Scan the QR code"));
        return true;
      case "pl-qr-close": plCloseQr(); return true;
      case "pl-confirm-ok": plConfirmOk(); return true;
      case "pl-lang-open": plOpenLang(); return true;
      case "pl-lang-close": plCloseLang(); return true;
      case "pl-lang-pick": plPickLang(el); return true;
    }
    return false;
  }

  // The open modal layer, if any: menu, then the overlays of the current screen.
  // The overlays a screen can open, topmost first. go() closes them when their screen leaves.
  function screenLayers(id) {
    var ticket = id === "receipt" || id === "receipt-old" ? [views[id].querySelector(".ticket")] : null;
    return ticket || {
      details: [receiptMailLayer, copyTicket, printLayer], journal: [filtersLayer], "summary-settings": [timeLayer], collections: [mailLayer, cticket, sendLayer],
      "paylink-new-1": [plLangLayer], "paylink-new-2": [plConfirm], "paylink-details": [plQr]
    }[id] || [];
  }

  function openModal() {
    if (!drawer.hidden) return drawer;
    var layers = screenLayers(current);
    for (var i = 0; i < layers.length; i++) if (!layers[i].hidden) return layers[i];
    return null;
  }

  document.addEventListener("keydown", function (e) {
    var modal = openModal();
    if (!modal) return;

    // Tab stays inside the open menu, sheet or receipt (they are aria-modal).
    if (e.key === "Tab") {
      var items = Array.prototype.filter.call(modal.querySelectorAll("button:not([tabindex='-1']), input, [tabindex='0']"), function (b) { return b.offsetParent !== null; });
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) { last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) { first.focus(); e.preventDefault(); }
      return;
    }

    if (e.key !== "Escape") return;
    if (modal === drawer) closeMenu(true);
    else if (modal === copyTicket) closeCopy();
    else if (modal === printLayer) hideLayer(printLayer, 150, printBtn);
    else if (modal === filtersLayer) hideLayer(filtersLayer, 300, filterBtn);
    else if (modal === timeLayer) closeTime(false);
    else if (modal._mail) escMail(modal._mail);
    else if (modal === cticket) closeCticket();
    else if (modal === sendLayer) hideLayer(sendLayer, 0, collUpload);
    else if (modal === plConfirm) plConfirmOk();   // the link is sent either way: Esc = OK
    else if (modal === plQr) plCloseQr();
    else if (modal === plLangLayer) plCloseLang();
    else closeTicket(true);
  });

  // A mouse position in the window (clientX, clientY) as a point on the 720 × 1600 screen.
  // The screen can be warped onto an angled photo (views.js), where a pixel of mouse travel
  // covers a different distance at each spot, so positions are converted, not distances.
  function clientToScreen(clientX, clientY) {
    var box = fit.getBoundingClientRect();
    var scale = parseFloat(device.style.getPropertyValue("--scale"));
    var x = (clientX - box.left) / scale - screen.offsetLeft;
    var y = (clientY - box.top) / scale - screen.offsetTop;
    var p = new DOMMatrix(getComputedStyle(screen).transform).inverse().transformPoint(new DOMPoint(x, y));
    return { x: p.x / p.w, y: p.y / p.w };   // w is the perspective; 1 when the screen is flat
  }

  // Mouse drag scrolls the chip rows and the list, as a finger would on the terminal.
  (function dragToScroll() {
    var drag = null;
    var swallowClick = false;
    screen.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      var el = e.target.closest(".hscroll, .journal-list, .ds-panel, .coll-list, .pl-details, .pl-langs");
      if (!el) return;
      drag = {
        el: el, x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop,
        horizontal: el.classList.contains("hscroll"),
        from: clientToScreen(e.clientX, e.clientY), moved: false
      };
    });
    window.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      var dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(drag.horizontal ? dx : dy) < 6) return;
      drag.moved = true;
      document.body.classList.add("is-dragging");
      var to = clientToScreen(e.clientX, e.clientY);
      if (drag.horizontal) drag.el.scrollLeft = drag.left - (to.x - drag.from.x);
      else drag.el.scrollTop = drag.top - (to.y - drag.from.y);
    });
    window.addEventListener("pointerup", function () {
      if (drag && drag.moved) {
        swallowClick = true;
        setTimeout(function () { swallowClick = false; }, 0);
      }
      drag = null;
      document.body.classList.remove("is-dragging");
    });
    screen.addEventListener("click", function (e) {
      if (swallowClick) { e.stopPropagation(); e.preventDefault(); swallowClick = false; }
    }, true);
  })();

  /* ------------------------------------------------------------------ *
   * Input                                                               *
   * ------------------------------------------------------------------ */

  function press(key) {
    if (current !== "amount-entry" || !drawer.hidden) return;

    if (/^[0-9]$/.test(key)) {
      if (digits === "" && key === "0") return;   // no leading zeros
      if (digits.length >= MAX_DIGITS) { shakeAmount(); return; }
      digits += key;
    } else if (key === "back") {
      digits = digits.slice(0, -1);
    } else if (key === "clear") {
      digits = "";
    } else if (key === "ok") {
      if (!digits) { shakeAmount(); return; }     // brief D5
      setMethod("card");
      go("please-wait", DISSOLVE_300);
      return;
    }
    renderAmount();
  }

  screen.addEventListener("click", function (e) {
    var keyEl = e.target.closest("[data-key]");
    if (keyEl) { press(keyEl.getAttribute("data-key")); return; }

    var actionEl = e.target.closest("[data-action]");
    var action = actionEl && actionEl.getAttribute("data-action");

    if (handlePaylinkClick(action, actionEl)) return;
    if (handleHistoryClick(action, actionEl, e)) return;
    if (handleSummaryClick(action, actionEl)) return;
    if (handleCollectionsClick(action, actionEl)) return;

    if (current === "present-card" || current === "present-card-qr") {
      if (action === "cancel-transaction") { newSale(); return; }   // brief D2: cancel resets the sale
      // Not wired in Figma: the Alipay button opens its QR code.
      if (action === "pay-alipay") { setMethod("alipay"); go("alipay-qr", DISSOLVE_300); return; }
      // WeChat Pay is not accepted: its button does nothing (and doesn't count as a card tap).
      if (e.target.closest(".qr-method--wechat")) return;
      // Any other click on Present Card = the customer taps their card.
      if (e.target.closest(".view--card")) go("card-read", CARD_TAPPED);
      return;
    }

    if (current === "alipay-qr") {
      if (action === "cancel-transaction") { newSale(); return; }
      // Any click outside the buttons = the customer scans the code with their phone; then the
      // sale runs on as in Figma: Please wait 0.8 s → Authorization 2 s → Approved → Receipt.
      // Clicks in the first 500 ms are the tail of the Alipay tap (a double-click), not a scan.
      if (performance.now() - enteredAt < 500) return;
      if (!e.target.closest(".cta")) go("please-wait-2", DISSOLVE_300);
      return;
    }

    if (current === "receipt" || current === "receipt-old") {
      if (action === "open-ticket") openTicket();
      else if (action === "close-ticket") closeTicket(true);
      else if (action === "skip") newSale();
    }
  });

  /* ------------------------------------------------------------------ *
   * Start                                                               *
   * ------------------------------------------------------------------ */

  /* ---- Language (stage menu › Language) ----
     i18n.js translates the screens built once (HTML and templates); this re-renders the
     parts written as the prototype runs, so the screen on show switches in place. */
  function relocalize() {
    stampOldDate(oldDate);
    renderBadge();
    renderPills();
    renderJournal();
    if (detailTxn) fillDetails(detailTxn);
    setCopy(copyTicket.getAttribute("data-copy") || "customer");
    if (current === "summary") renderSummary();
    renderHours();
    if (timeDraft) timeLayer.querySelector("[data-time-title]").textContent = T(timeDraft.which === "start" ? "Start time" : "End time");
    if (collDays.children.length) renderCollections();
    if (collReport) fillCticket(collReport);
    MAILS.forEach(function (m) { setMailState(m, m.dialog.getAttribute("data-mail-state")); });
    renderPaylinks();
    if (plShown) renderPlDetails(plShown);
    Object.keys(plFieldDefs).forEach(function (name) { plSetError(name, plInput(name).closest(".pl-field")._error); });
  }
  window.I18N.translate(screen);
  window.I18N.onChange(relocalize);

  renderAmount();
  stampOldDate();
  renderBadge();
  renderPills();
  setCopy("customer");
  applyFlagItems();
  setMethod("card");
  views["details"].setAttribute("data-method", "card");
  go("amount-entry", INSTANT);

  // Debug hook for review tooling: window.__terminal.go('approved')
  window.__terminal = {
    go: function (id) { clearTimeout(holdTimer); go(id, INSTANT); clearTimeout(holdTimer); },
    setAmount: function (d) { digits = String(d); renderAmount(); },
    state: function () { return current; }
  };
})();
