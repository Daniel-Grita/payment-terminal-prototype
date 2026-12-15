/*
 * Language of the terminal screens: English or French (stage menu › Language).
 *
 * The English text in index.html and app.js is the source. FR below maps each English
 * string to its French version:
 *   - translate(root) swaps the text and the aria-label / alt / placeholder / title of
 *     everything already on screen (the static screens and the ones app.js builds once),
 *     keeping the English on each node so it can switch back;
 *   - t("English", { n: 3 }) is for the text app.js writes as it runs ({n} is filled in).
 * Strings with no entry stay as they are (names, brands and numbers).
 *
 * French spacing (a no-break space before : ; ? ! and inside « ») is added when this
 * file loads, so the entries below are written with an ordinary space.
 */
(function () {
  "use strict";

  var STORE_KEY = "payment-terminal:lang";
  var LANGS = ["en", "fr"];

  var FR = {
    /* ---- Amount entry ---- */
    "Amount entry": "Saisie du montant",
    "Menu": "Menu",
    "Originator Name": "Nom du commerçant",
    "Originator name": "Nom du commerçant",
    "debit": "débit",
    "with tips": "avec pourboire",
    "Keypad": "Clavier",
    "Clear amount": "Effacer le montant",
    "Delete last digit": "Effacer le dernier chiffre",
    "Confirm amount": "Valider le montant",
    "Enter the amount. {amount} euros": "Saisissez le montant. {amount} euros",

    /* ---- Payment ---- */
    "please wait": "veuillez patienter",
    "Please wait": "Veuillez patienter",
    "Insert, swipe or tap": "Insérez, glissez",
    "your card": "ou présentez votre carte",
    "Insert, swipe or tap your card": "Insérez, glissez ou présentez votre carte",
    "Insert, swipe or tap your card, or pay by QR code with Alipay": "Insérez, glissez ou présentez votre carte, ou payez par QR code avec Alipay",
    "card read": "carte lue",
    "Card read": "Carte lue",
    "Authorization": "Autorisation",
    "Authorization, please wait": "Autorisation, veuillez patienter",
    "or": "ou",
    "Pay by QR code": "Payer par QR code",
    "Pay with Alipay": "Payer avec Alipay",
    "cancel transaction": "annuler la transaction",
    "Tap card": "Présenter la carte",
    "QR code to scan with the Alipay app": "QR code à scanner avec l’application Alipay",
    "scan customer’s QR code": "scanner le QR code du client",
    "Customer scans the QR code": "Le client scanne le QR code",
    "Alipay. The customer scans the QR code to pay": "Alipay. Le client scanne le QR code pour payer",
    "Approved. Payment accepted": "Approuvé. Paiement accepté",
    "Approved": "Approuvé",
    "Payment accepted": "Paiement accepté",
    "Approved. Cardholder receipt?": "Approuvé. Ticket client ?",
    "Cardholder receipt?": "Ticket client ?",
    "Digital receipt options": "Ticket dématérialisé",
    "view receipt": "voir le ticket",
    "send by email": "envoyer par e-mail",
    "scan qr code": "scanner le QR code",
    "Print your receipt": "Ticket papier",
    "print": "imprimer",
    "skip": "pas de ticket",

    /* ---- Receipt ticket ---- */
    "Customer receipt": "Ticket client",
    "Merchant receipt": "Ticket commerçant",
    "customer receipt": "ticket client",
    "merchant receipt": "ticket commerçant",
    "bank card": "carte bancaire",
    "contactless": "sans contact",
    "debit mastercard": "débit mastercard",
    "authorization: 777122": "autorisation : 777122",
    "ref.": "réf.",
    "amount:": "montant :",
    "sale": "vente",
    "please keep": "à conserver",
    "Send this receipt by email": "Envoyer ce ticket par e-mail",
    "Print this receipt": "Imprimer ce ticket",
    "close": "fermer",

    /* ---- Side menu ---- */
    "Main": "Principal",
    "Charge": "Encaisser",
    "Pay by Link": "Paiement par lien",
    "Transaction’s history": "Historique des transactions",
    "Daily summary": "Total journalier",
    "File collection’s history": "Historique des télécollectes",
    "Settings": "Paramètres",
    "Support": "Assistance",
    "About": "À propos",

    /* ---- Transaction's history ---- */
    "Transaction’s History": "Historique des transactions",
    "Filters": "Filtres",
    "Filters, {n} active": "Filtres, {n} actifs",
    "today": "aujourd’hui",
    "7 last days": "7 derniers jours",
    "30 last days": "30 derniers jours",
    "current month": "mois en cours",
    "custom": "personnalisé",
    "Applied filters": "Filtres appliqués",
    "Search by": "Rechercher par",
    "card number": "numéro de carte",
    "amount": "montant",
    "Transaction type": "Type de transaction",
    "all": "tous",
    "credit": "crédit",
    "cancellation": "annulation",
    "Transaction status": "Statut de la transaction",
    "accepted": "acceptée",
    "declined": "refusée",
    "Merchant account": "Compte commerçant",
    "Processing schemes": "Réseaux de paiement",
    "Remote collection status": "Statut de télécollecte",
    "collected": "télécollectée",
    "not collected": "non télécollectée",
    "apply filters": "appliquer les filtres",
    "cancel": "annuler",
    "reset": "réinitialiser",
    "Debit accepted": "Débit accepté",
    "Debit declined": "Débit refusé",
    "card ending {n}": "carte se terminant par {n}",
    "Credit accepted": "Crédit accepté",
    "Credit declined": "Crédit refusé",
    "Cancellation accepted": "Annulation acceptée",
    "Cancellation declined": "Annulation refusée",
    "Period": "Période",
    "Not collected yet": "Pas encore télécollectée",
    "No transactions match these filters.": "Aucune transaction ne correspond à ces filtres.",
    "{n} transactions": "{n} transactions",

    /* ---- Transaction's details ---- */
    "Transactions’ details": "Détails de la transaction",
    "Transactions’ Details": "Détails de la transaction",
    "Back": "Retour",
    "Print a duplicate": "Imprimer un duplicata",
    "Operation date": "Date de l’opération",
    "Status": "Statut",
    "Authorization number": "Numéro d’autorisation",
    "Bank authorization not requested": "Autorisation bancaire non demandée",
    "File collection date": "Date de télécollecte",
    "Reference of the file collection": "Référence de la télécollecte",
    "POS": "TPE",
    "PayXpert ID": "Identifiant PayXpert",
    "Editing a duplicate": "Édition d’un duplicata",
    "Customer copy": "Copie client",
    "Merchant copy": "Copie commerçant",
    "{date} at {time}": "{date} à {time}",

    /* ---- Daily summary ---- */
    "Daily Summary": "Total journalier",
    "Total of transactions:": "Total des transactions :",
    "Summary": "Synthèse",
    "Summary of these transactions": "Synthèse de ces transactions",
    "operations": "opérations",
    "payment methods": "moyens de paiement",
    "Type (transaction volume)": "Type (nombre de transactions)",
    "Amount": "Montant",
    "Total": "Total",
    "Accepted debits ({n})": "Débits acceptés ({n})",
    "Debits ({n})": "Débits ({n})",
    "Tips ({n})": "Pourboires ({n})",
    "Debits": "Débits",
    "ECR mode*": "Mode caisse*",
    "Quick mode**": "Mode rapide**",
    "Accepted cancellations ({n})": "Annulations acceptées ({n})",
    "Accepted refunds ({n})": "Crédits acceptés ({n})",
    "More info": "Plus d’infos",
    "* Payments made with the cash machine connected": "* Paiements effectués avec la caisse connectée",
    "** Payments made on the terminal, without the cash machine": "** Paiements effectués sur le terminal, sans la caisse",
    "1 transaction was made without the cash machine.": "1 transaction a été effectuée sans la caisse.",
    "{n} transactions were made without the cash machine.": "{n} transactions ont été effectuées sans la caisse.",
    "Add it to the cash machine by hand, otherwise its total won’t match the one on the terminal.": "Ajoutez-la à la caisse manuellement, sinon son total ne correspondra pas à celui du terminal.",
    "Add them to the cash machine by hand, otherwise its total won’t match the one on the terminal.": "Ajoutez-les à la caisse manuellement, sinon son total ne correspondra pas à celui du terminal.",
    "Cards": "Cartes",
    "QR codes": "QR codes",
    "Type": "Type",
    "Cancellations": "Annulations",
    "Credits": "Crédits",

    /* ---- Settings ---- */
    "Transactions": "Transactions",
    "General, Tips, Dematerialization, Offline mode": "Général, Pourboires, Dématérialisation, Mode hors ligne",
    "Multi-beneficiaries": "Multi-bénéficiaires",
    "Concert configuration": "Configuration Concert",
    "Sessions": "Sessions",
    "Security": "Sécurité",
    "Debug": "Débogage",
    "Daily summary settings": "Paramètres du total journalier",
    "Custom start and end time": "Heures de début et de fin personnalisées",
    "Default: from 00:00 to 23:59": "Par défaut : de 00:00 à 23:59",
    "Start time": "Heure de début",
    "End time": "Heure de fin",
    "{time} (next day)": "{time} (lendemain)",
    "Hour": "Heure",
    "Minute": "Minute",
    "confirm": "confirmer",
    "Custom hours on. {start} to {end}": "Heures personnalisées activées. De {start} à {end}",
    "Custom hours off. 00:00 to 23:59": "Heures personnalisées désactivées. De 00:00 à 23:59",

    /* ---- File collection's history ---- */
    "File Collection’s History": "Historique des télécollectes",
    "Send file collections": "Envoyer les télécollectes",
    "All file collection history reports": "Rapports de télécollecte",
    "from the last 7 days until today": "des 7 derniers jours",
    "File collection’s reports": "Rapports de télécollecte",
    "You are going to trigger file collection’s sending on all your active contracts.": "Vous allez déclencher l’envoi des télécollectes sur tous vos contrats actifs.",
    "Do you confirm ?": "Confirmez-vous ?",
    "send": "envoyer",
    "File collection report": "Rapport de télécollecte",
    "Send this report by email": "Envoyer ce rapport par e-mail",
    "Print this report": "Imprimer ce rapport",
    "Please enter your email": "Saisissez votre adresse e-mail",
    "Email": "E-mail",
    "Electronic ticket sending in progress ...": "Envoi du ticket électronique en cours ...",
    "Electronic ticket sending in progress": "Envoi du ticket électronique en cours",
    "Ticket has been sent": "Le ticket a été envoyé",
    "validate": "valider",
    "ok": "ok",
    "issued": "envoyée",
    "failed": "en échec",
    "Restaurant ticket - acct": "Titre-restaurant - acct",
    "File collection n° {no} - {date} at {time}": "Télécollecte n° {no} - {date} à {time}",
    "File collection created - {date} at {time}": "Télécollecte créée - {date} à {time}",
    "Contract #{n}": "Contrat n° {n}",
    "RESTAURANT TICKET": "TITRE-RESTAURANT",
    "Conecs meal vouchers": "Conecs titres-restaurant",
    "mock payxpert2 cont...": "bouchonné payxpert2 cont...",
    "CB Contact - Elitt - Payxpert contract": "CB Contact - Elitt - Contrat Payxpert",

    /* ---- Old UI (the previous software) ---- */
    "Transaction complete": "Transaction terminée",
    "Debit": "Débit",
    "Contactless payment": "Paiement sans contact",
    "was accepted": "accepté",
    "Merchant receipt?": "Ticket commerçant ?",
    "View receipt": "Voir le ticket",
    "Close": "Fermer",
    "On {date} at {time}": "Le {date} à {time}",
    "Debit, CB. Contactless payment accepted": "Débit, CB. Paiement sans contact accepté",
    "Payment accepted. Merchant receipt?": "Paiement accepté. Ticket commerçant ?",
    "{n} debit: {amount} €": "{n} débit : {amount} €",
    "{n} debits: {amount} €": "{n} débits : {amount} €",
    "{n} credit: {amount} €": "{n} crédit : {amount} €",
    "{n} credits: {amount} €": "{n} crédits : {amount} €",
    "{n} cancellation: {amount} €": "{n} annulation : {amount} €",
    "{n} cancellations: {amount} €": "{n} annulations : {amount} €",
    "{n} refused (TNA)": "{n} refusées (TNA)",
    "{n} refused (TNA) one": "{n} refusée (TNA)",
    "{title}, view the report": "{title}, voir le rapport",
    "{title}, email the report": "{title}, envoyer le rapport par e-mail",
    "{title}, print the report": "{title}, imprimer le rapport",
    "File collection for": "Télécollecte pour",
    "{app} application": "l’application {app}",
    "the {date}": "le {date}",
    "at {time}": "à {time}",
    "file collection created": "télécollecte créée",
    "file collection {no}": "télécollecte {no}",
    "file {no}": "fichier {no}",
    "nb transactions in eur:": "nb transactions en eur :",
    "debits: {n}": "débits : {n}",
    "credits: {n}": "crédits : {n}",
    "cancellations: {n}": "annulations : {n}",
    "{n} days of file collection reports": "{n} jours de rapports de télécollecte",
    "Send file collections? This triggers sending on all your active contracts.": "Envoyer les télécollectes ? L’envoi sera déclenché sur tous vos contrats actifs.",
    "Sending file collections": "Envoi des télécollectes",
    "File collections sent. Today's reports added.": "Télécollectes envoyées. Les rapports du jour ont été ajoutés.",
    "File collection report, {title}": "Rapport de télécollecte, {title}",

    /* ---- Pay by Link ---- */
    "Pay By Link": "Paiement par lien",
    "start a new payment": "démarrer un nouveau paiement",
    "Search for a transaction by client’s email": "Rechercher une transaction par e-mail du client",
    "Search by client’s email": "Rechercher par e-mail du client",
    "New payment link, step 1 of 2": "Nouveau lien de paiement, étape 1 sur 2",
    "New payment link, step 2 of 2": "Nouveau lien de paiement, étape 2 sur 2",
    "New payment link, step 1 of 2: payment details": "Nouveau lien de paiement, étape 1 sur 2 : détails du paiement",
    "New payment link, step 2 of 2: the client": "Nouveau lien de paiement, étape 2 sur 2 : le client",
    "New Payment Link (1/2)": "Nouveau lien de paiement (1/2)",
    "New Payment Link (2/2)": "Nouveau lien de paiement (2/2)",
    "Payment details": "Détails du paiement",
    "This link stays active for 15 days after it’s created": "Ce lien reste actif 15 jours après sa création",
    "next": "suivant",
    "Communication language": "Langue de communication",
    "Client’s main information": "Informations principales du client",
    "Additional information": "Informations complémentaires",
    "Adding the client’s address gives the payment a better chance of being accepted.": "Ajouter l’adresse du client augmente les chances que le paiement soit accepté.",
    "send link": "envoyer le lien",
    "Confirmation": "Confirmation",
    "The payment link for order": "Le lien de paiement de la commande",
    "has been sent to the client.": "a été envoyé au client.",
    "Confirmation. The payment link for order {order} has been sent to the client.": "Confirmation. Le lien de paiement de la commande {order} a été envoyé au client.",
    "Pay by Link details": "Détails du paiement par lien",
    "Pay By Link Details": "Détails du paiement par lien",
    "Scan the QR code": "Scannez le QR code",
    "QR code for the payment link": "QR code du lien de paiement",
    "Creation in progress": "Création en cours",
    "Awaiting payment": "En attente de paiement",
    "Paid": "Payé",
    "Failed": "Échoué",
    "No payment links for this email.": "Aucun lien de paiement pour cet e-mail.",
    "{time}, order {order}, {status}, {amount}": "{time}, commande {order}, {status}, {amount}",
    "Amount (€)": "Montant (€)",
    "Order ID": "N° de commande",
    "Email of the client": "E-mail du client",
    "Email of the merchant": "E-mail du commerçant",
    "If set, you’ll get an email from our platform when the transaction’s status changes to “Authorized” or “Refused”.":
      "Si ce champ est renseigné, vous recevrez un e-mail de notre plateforme quand le statut de la transaction passera à « Autorisée » ou « Refusée ».",
    "First name": "Prénom",
    "Last name": "Nom",
    "Address": "Adresse",
    "Postal code": "Code postal",
    "City": "Ville",
    "Country": "Pays",
    "Phone number": "Numéro de téléphone",
    "example@email.com": "nom@exemple.fr",
    "1 Example street": "1 rue de l’Exemple",
    "This field is mandatory": "Ce champ est obligatoire",
    "Enter a valid email address, like name@example.com": "Saisissez une adresse e-mail valide, par exemple nom@exemple.com",
    "Enter an amount above 0,00": "Saisissez un montant supérieur à 0,00",
    "The amount can’t be more than 99 999,99 €": "Le montant ne peut pas dépasser 99 999,99 €",
    "1 field needs attention.": "1 champ à corriger.",
    "{n} fields need attention.": "{n} champs à corriger.",
    "Communication language. {n} languages": "Langue de communication. {n} langues",
    "Communication language: {lang}": "Langue de communication : {lang}",
    "Creation date": "Date de création",
    "Client’s information": "Informations du client",
    "Phone: {phone}": "Téléphone : {phone}",
    "Not set": "Non renseigné",
    "Expiration date": "Date d’expiration",
    "URL for payment": "Lien de paiement",
    "Show the payment URL as a QR code": "Afficher l’URL de paiement en QR code",
    "Maximum accepted attempts": "Nombre maximum de tentatives",
    "Payment attempts": "Tentatives de paiement",
    "No payment attempts yet.": "Aucune tentative de paiement pour l’instant."
  };

  // Static text that holds a date and time: "10/11/2025 at 17:12:04" → "10/11/2025 à 17:12:04".
  var PATTERNS = [
    [/^(\d\d\/\d\d\/\d{2,4}) at (\d\d:\d\d(?::\d\d)?)$/, "$1 à $2"]
  ];

  // French spacing: a no-break space before : ; ? ! » and after «.
  Object.keys(FR).forEach(function (k) {
    FR[k] = FR[k].replace(/ ([:;?!»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
  });

  var lang = "en";
  try { if (LANGS.indexOf(localStorage.getItem(STORE_KEY)) > 0) lang = localStorage.getItem(STORE_KEY); } catch (e) { /* storage blocked */ }
  document.documentElement.setAttribute("lang", lang);

  function fill(s, vars) {
    return vars ? s.replace(/\{(\w+)\}/g, function (m, k) { return k in vars ? vars[k] : m; }) : s;
  }

  // The text in the language on show; {name} is replaced from `vars`.
  function t(en, vars) {
    return fill(lang === "fr" && Object.prototype.hasOwnProperty.call(FR, en) ? FR[en] : en, vars);
  }

  // A static string in the language on show, or null when it has no translation.
  function lookup(en) {
    if (Object.prototype.hasOwnProperty.call(FR, en)) return lang === "fr" ? FR[en] : en;
    for (var i = 0; i < PATTERNS.length; i++) {
      if (PATTERNS[i][0].test(en)) return lang === "fr" ? en.replace(PATTERNS[i][0], PATTERNS[i][1]) : en;
    }
    return null;
  }

  // Swaps one piece of text, keeping its surrounding spaces. `store` holds the English
  // original and what was last written, so text that app.js changed meanwhile is re-read.
  function swap(current, store) {
    if (store.en == null || current !== store.set) {
      var key = current.replace(/\s+/g, " ").trim();
      if (!key || lookup(key) == null) { store.en = null; return null; }
      store.en = current;
    }
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(store.en);
    var out = m[1] + lookup(m[2].replace(/\s+/g, " ")) + m[3];
    store.set = out;
    return out;
  }

  var ATTRS = ["aria-label", "alt", "placeholder", "title"];

  // Translates the text and labels of everything under `root`.
  function translate(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode;
        return p && (p.nodeName === "SCRIPT" || p.nodeName === "STYLE" || p.closest("[data-i18n-skip]"))
          ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
    });
    var node;
    while ((node = walker.nextNode())) {
      var store = node._i18n || (node._i18n = {});
      var out = swap(node.nodeValue, store);
      if (out != null && out !== node.nodeValue) node.nodeValue = out;
    }
    var els = root.querySelectorAll("[" + ATTRS.join("],[") + "]");
    Array.prototype.forEach.call(els, function (el) {
      if (el.closest("[data-i18n-skip]")) return;
      var stores = el._i18nAttr || (el._i18nAttr = {});
      ATTRS.forEach(function (a) {
        if (!el.hasAttribute(a)) return;
        var v = el.getAttribute(a);
        var out = swap(v, stores[a] || (stores[a] = {}));
        if (out != null && out !== v) el.setAttribute(a, out);
      });
    });
  }

  // A count with its noun: "1 debit", "3 debits". French also takes the singular for 0.
  function tn(n, one, other, vars) {
    var single = lang === "fr" ? n < 2 : n === 1;
    vars = vars || {};
    vars.n = n;
    return t(single ? one : other, vars);
  }

  var listeners = [];

  function setLang(next, root) {
    if (LANGS.indexOf(next) === -1) return;
    lang = next;
    document.documentElement.setAttribute("lang", lang);
    try { localStorage.setItem(STORE_KEY, lang); } catch (e) { /* not remembered */ }
    translate(root || document.getElementById("screen"));
    listeners.forEach(function (fn) { fn(lang); });
  }

  window.I18N = {
    t: t,
    tn: tn,
    translate: translate,
    lang: function () { return lang; },
    locale: function () { return lang === "fr" ? "fr-FR" : "en-GB"; },
    setLang: setLang,
    onChange: function (fn) { listeners.push(fn); }
  };
})();
