// ============================================================
//  FORMULAIRE AUDIT DECT — IPKONEKT
//  Visite technique pour la téléphonie sans fil DECT.
//  Construit sur la même base que le formulaire CÂBLAGE WI-FI :
//  photoStore, éditeur d'annotation (editor.js), client-config.js
//  (donneurs d'ordre), rapport Word, autosave IndexedDB,
//  export / import JSON.
//
//  Spécificités :
//   • Les fiches (bornes, murs, points de mesure, percements) sont
//     décrites par des listes de champs (BORNE_GROUPS, MUR_FIELDS…).
//     Ajouter un champ dans la liste suffit : il apparaît dans le
//     formulaire, la sauvegarde ET le rapport Word.
//   • Points de mesure : résultat calculé d'après les seuils de la
//     section 7, posés sur les plans en vert / orange / rouge.
//   • Matériel à prévoir calculé à partir des bornes.
//   • Envoi au serveur par ../auth-upload.js (comme câblage, QOS…).
// ============================================================

const photoStore = {};

// ---------- Galeries de photos (hors bornes) ----------
const GALLERIES = {
    telephonie:     { containerId: "telephonieContainer",    btnId: "addTelephonieBtn",    label: "Téléphonie",         ph: "Ex : box opérateur, étiquette, adresse MAC…" },
    dect_existant:  { containerId: "dectExistantContainer",  btnId: "addDectExistantBtn",  label: "DECT existant",      ph: "Ex : borne du couloir, étiquette, combiné…" },
    baie_fermee:    { containerId: "baieFermeeContainer",    btnId: "addBaieFermeeBtn",    label: "Baie fermée",        ph: null },
    environnement:  { containerId: "environnementContainer", btnId: "addEnvironnementBtn", label: "Environnement",      ph: "Ex : rayonnage métallique, cage d'ascenseur…" },
    tests:          { containerId: "testsContainer",         btnId: "addTestsBtn",         label: "Matériel de mesure", ph: "Ex : borne de test en position B1, à 2,50 m" },
    blocage:        { containerId: "blocagesContainer",      btnId: "addBlocageBtn",       label: "Blocage",            ph: "Commentaire du blocage (nature, impact, localisation...)" },
    solution:       { containerId: "solutionsContainer",     btnId: "addSolutionBtn",      label: "Solution proposée",  ph: "Commentaire de la solution proposée..." }
};
const galleryCounters = {};
Object.keys(GALLERIES).forEach(k => { galleryCounters[k] = 0; });

// ---------- Photos fixes ----------
const FIXED_PHOTOS = {
    photo_devanture:        { title: "Devanture" },
    photo_baie_ouverte:     { title: "Baie ouverte" },
    photo_emplacement_baie: { title: "Emplacement prévu pour la baie" },
    photo_prise_baie:       { title: "Prise électrique d'alimentation de la baie" },
    photo_switch:           { title: "Switch et ports disponibles" },
    photo_travaux_hauteur:  { title: "Travail en hauteur" }
};

// ---------- Couleurs du rapport (identiques aux autres formulaires) ----------
const COLOR_TITLE        = "1F3864";
const COLOR_SUBTITLE     = "2E75B6";
const COLOR_TABLE_LABEL  = "F2F2F2";
const COLOR_PHOTO_BG     = "DEEBF7";
const COLOR_PHOTO_BORDER = "BDD7EE";
const COLOR_BORDER       = "BFBFBF";
const COLOR_FOOTER       = "808080";
const COLOR_WHITE        = "FFFFFF";

// ---------- Couleurs des bornes (attribuées automatiquement) ----------
const DECT_PALETTE = [
    { hex: "#0072CE", nom: "Bleu" },
    { hex: "#911EB4", nom: "Violet" },
    { hex: "#E022C9", nom: "Magenta" },
    { hex: "#00A6B8", nom: "Turquoise" },
    { hex: "#8B5A2B", nom: "Marron" },
    { hex: "#1B2A8A", nom: "Bleu marine" },
    { hex: "#C9A400", nom: "Jaune" },
    { hex: "#FF6F91", nom: "Rose" },
    { hex: "#E6194B", nom: "Rouge" },
    { hex: "#2E9E3E", nom: "Vert" },
    { hex: "#F58231", nom: "Orange" },
    { hex: "#7CB518", nom: "Vert clair" }
];
const COMMUN = { id: "commun", nom: "Cheminement commun", hex: "#5F6B7A", colorName: "Gris" };

// ---------- Résultats de mesure ----------
const VERDICTS = {
    ok:     { label: "Conforme",     hex: "#15803D" },
    limite: { label: "Limite",       hex: "#C2570C" },
    ko:     { label: "Non conforme", hex: "#C81E25" }
};
const VERDICT_NONE = "#5B6478";

// Seuils proposés (dBm). Sources : guides de déploiement des fabricants.
//  • Gigaset : -65 dBm recommandé, -70 suffisant, qualité de trame 98 % mini.
//  • Cisco 6800 DECT : vert au-dessus de -70, rouge à partir de -80
//    (signal entre bornes : on garde le seuil « vert », par prudence).
//  • Yealink W80 : -80 mini pour la voix, -85 entre bornes.
//  Ils restent modifiables dans la section 7.
const SEUILS = {
    gigaset: { seuil_bon: -65, seuil_min: -70, seuil_sync: -65, seuil_qualite: 98 },
    cisco:   { seuil_bon: -70, seuil_min: -80, seuil_sync: -70, seuil_qualite: 98 },
    yealink: { seuil_bon: -66, seuil_min: -80, seuil_sync: -85, seuil_qualite: 98 }
};

// Affaiblissement indicatif par matériau (guide de déploiement Yealink W80)
const MATERIAUX = {
    "Placo / plaque de plâtre": "1,3 à 2,3 dB",
    "Verre": "2 dB",
    "Brique 10 à 12 cm": "2,5 dB",
    "Brique 24 cm": "4 dB",
    "Brique 60 cm et plus": "4 à 4,5 dB",
    "Béton cellulaire": "6,6 dB",
    "Béton armé": "6 à 9 dB",
    "Verre armé": "8 dB",
    "Carreaux de plâtre": "",
    "Parpaing": "",
    "Pierre": "",
    "Bois": "",
    "Métal / bardage": "très fort, à mesurer",
    "Panneau sandwich (chambre froide)": "très fort, à mesurer"
};
const MATERIAU_LISTE = Object.keys(MATERIAUX);

// ============================================================
//  DESCRIPTION DES FICHES
//  type : text | number | select | multi | area | borne
// ============================================================
const BORNE_GROUPS = [
    { title: "Borne", fields: [
        { k: "etat", label: "État", type: "select", options: ["À installer", "Existante conservée", "Existante à déplacer", "Existante à déposer"] },
        { k: "role", label: "Rôle", type: "select", options: ["Borne DECT", "Borne principale / DECT manager", "Répéteur"] },
        { k: "modele", label: "Modèle", type: "text", ph: "Si différent de la section 3" },
        { k: "mac", label: "Adresse MAC / RPN", type: "text", ph: "Pour une borne en place" }
    ] },
    { title: "Position", fields: [
        { k: "emplacement", label: "Emplacement", type: "text", ph: "Ex : couloir devant l'accueil" },
        { k: "pose", label: "Type de pose", type: "select", options: ["Mur", "Plafond", "Faux plafond (dessous)", "Faux plafond (dedans)", "Poteau / charpente", "Mât", "Autre"] },
        { k: "support", label: "Matériau du support", type: "select", options: ["Placo", "Béton", "Brique", "Parpaing", "Bois", "Métal", "Dalle de faux plafond", "Pierre"], autre: true },
        { k: "hauteur", label: "Hauteur de pose (m)", type: "number", step: 0.1, unit: "m", hint: "Repère Yealink : 1,80 à 3 m, à 50 cm au moins du plafond" },
        { k: "dist1", label: "Distance au repère A (m)", type: "number", step: 0.1, unit: "m" },
        { k: "rep1", label: "Repère A", type: "text", ph: "Ex : mur de façade" },
        { k: "dist2", label: "Distance au repère B (m)", type: "number", step: 0.1, unit: "m" },
        { k: "rep2", label: "Repère B", type: "text", ph: "Ex : porte du local technique" },
        { k: "acces", label: "Accès pour la pose", type: "select", options: ["Escabeau", "PIRL / échafaudage", "Nacelle", "Sans moyen particulier"] },
        { k: "zone", label: "Zone couverte", type: "text", ph: "Ex : bureaux 1 à 6 et couloir" }
    ] },
    { title: "Liaison avec la borne voisine", fields: [
        { k: "voisine", label: "Borne voisine (synchronisation)", type: "borne" },
        { k: "dist_voisine", label: "Distance jusqu'à cette borne (m)", type: "number", step: 0.5, unit: "m" },
        { k: "rssi_sync", label: "Signal mesuré entre les bornes (dBm)", type: "number", step: 1, unit: "dBm", dbm: true, ph: "Ex : 62" },
        { k: "qual_sync", label: "Qualité de trame (%)", type: "number", step: 1, unit: "%" },
        { k: "murs_traverses", label: "Murs et planchers traversés", type: "multi", options: MATERIAU_LISTE, full: true }
    ] },
    { title: "Câble et alimentation", fields: [
        { k: "raccordement", label: "Raccordement", type: "select", options: ["Nouveau câble à tirer", "Prise RJ45 existante", "Câble en attente", "Sans câble (répéteur)"] },
        { k: "cable", label: "Type de câble", type: "select", options: ["Cat 6", "Cat 6A", "Cat 5e", "Cat 7", "Cat 6 extérieur", "Fibre"] },
        { k: "metrage", label: "Longueur de câble baie → borne (m)", type: "number", step: 1, unit: "m" },
        { k: "poe", label: "Alimentation", type: "select", options: ["PoE du switch", "Injecteur PoE", "Bloc secteur"] },
        { k: "port", label: "Prise ou port de brassage", type: "text", ph: "Ex : prise B12, port 14" },
        { k: "sameAs", label: "Même cheminement que", type: "borne" },
        { k: "passage", label: "Passage du câble", type: "multi", full: true, options: ["Faux plafond", "Chemin de câbles existant", "Chemin de câbles à poser", "Goulotte existante", "Goulotte à poser", "Gaine technique", "Tube IRL", "Vide sanitaire", "Faux plancher", "Extérieur"] },
        { k: "cheminement", label: "Description du cheminement", type: "area", full: true, ph: "Ex : sortie de baie, faux plafond du couloir, descente en goulotte jusqu'à l'accueil" }
    ] },
    { title: "Observations", fields: [
        { k: "remarque", label: "Remarques sur cette borne", type: "area", full: true }
    ] }
];
const BORNE_FIELDS = BORNE_GROUPS.flatMap(g => g.fields);
const BORNE_PHOTOS = [
    { k: "emplacement", label: "Emplacement de la borne", need: true },
    { k: "ensemble",    label: "Vue d'ensemble de la zone" },
    { k: "prise",       label: "Prise RJ45 / arrivée du câble" },
    { k: "etiquette",   label: "Étiquette (borne existante)" }
];

const PERC_FIELDS = [
    { k: "paroi", label: "Paroi", type: "select", options: ["Mur porteur", "Mur extérieur", "Cloison", "Dalle / plancher"] },
    { k: "materiau", label: "Matériau", type: "select", options: MATERIAU_LISTE },
    { k: "epaisseur", label: "Épaisseur (cm)", type: "number", step: 1, unit: "cm" },
    { k: "diametre", label: "Diamètre (mm)", type: "number", step: 1, unit: "mm" }
];

const MUR_FIELDS = [
    { k: "localisation", label: "Localisation", type: "text", ph: "Ex : RDC, entre bureaux et entrepôt" },
    { k: "paroi", label: "Paroi", type: "select", options: ["Mur porteur", "Mur extérieur", "Cloison", "Dalle / plancher", "Vitrage", "Porte"] },
    { k: "materiau", label: "Matériau", type: "select", options: MATERIAU_LISTE, autre: true },
    { k: "epaisseur", label: "Épaisseur (cm)", type: "number", step: 1, unit: "cm" },
    { k: "perte", label: "Perte mesurée à travers (dB)", type: "number", step: 1, unit: "dB" },
    { k: "percable", label: "Perçage possible", type: "select", options: ["Oui", "Non", "À valider"] },
    { k: "remarque", label: "Commentaire", type: "area", full: true }
];

const NIVEAU_FIELDS = [
    { k: "surface", label: "Surface (m²)", type: "number", step: 1, unit: "m²" },
    { k: "hsp", label: "Hauteur sous plafond (m)", type: "number", step: 0.1, unit: "m" },
    { k: "plafond", label: "Plafond", type: "select", options: ["Faux plafond démontable", "Faux plafond non démontable", "Faux plafond métallique", "Dalle béton apparente", "Charpente / toiture apparente"] }
];

const POINT_FIELDS = [
    { k: "zone", label: "Pièce ou zone", type: "text", ph: "Ex : bureau 3" },
    { k: "borne", label: "Borne reçue", type: "borne" },
    { k: "distance", label: "Distance à la borne (m)", type: "number", step: 0.5, unit: "m" },
    { k: "rssi", label: "Signal (dBm)", type: "number", step: 1, unit: "dBm", dbm: true, ph: "Ex : 62" },
    { k: "qualite", label: "Qualité de trame (%)", type: "number", step: 1, unit: "%" },
    { k: "voix", label: "Qualité de la voix", type: "select", options: ["Parfaite", "Légers défauts", "Hachée", "Aucun réseau", "Non testée"] },
    { k: "handover", label: "Passage d'une borne à l'autre", type: "select", options: ["Sans coupure", "Avec coupure", "Non testé", "Sans objet"] },
    { k: "remarque", label: "Commentaire", type: "text", ph: "Ex : mur béton entre la borne et le bureau" }
];

const TESTS_FONCTIONNELS = [
    { k: "interne", nom: "Appel interne entre deux combinés" },
    { k: "sortant", nom: "Appel sortant vers l'extérieur" },
    { k: "entrant", nom: "Appel entrant depuis l'extérieur" },
    { k: "duree", nom: "Appel de 5 minutes sans coupure" },
    { k: "marche", nom: "Appel en se déplaçant sur tout le site", aide: "Passage d'une borne à l'autre" },
    { k: "simultanes", nom: "Appels simultanés", aide: "Autant que le besoin noté en section 2" },
    { k: "transfert", nom: "Mise en attente et transfert" },
    { k: "sonnerie", nom: "Sonnerie audible dans toutes les zones" },
    { k: "retour", nom: "Retour du réseau après une zone sans signal" },
    { k: "coupure", nom: "Redémarrage après coupure électrique" },
    { k: "urgence", nom: "Numéros d'urgence autorisés", aide: "Vérifier la configuration, sans appeler" },
    { k: "pti", nom: "Alarme PTI / DATI", aide: "Si le site est concerné" }
];
const FONC_RESULTS = ["Réussi", "Échec", "Non testé", "Sans objet"];

let baieConformeManuel = false;
let syntheseManuel = false;

// ============================================================
//  ÉTAT DES FICHES
// ============================================================
let D = newState();

function newState() {
    return {
        niveaux: [], bornes: {}, points: {}, murs: [], materiel: [], fonc: {},
        seq: { niveau: 0, borne: 0, point: 0, mur: 0, mat: 0, photo: 0 }
    };
}

function newKey(prefix) { D.seq.photo++; return `${prefix}_${D.seq.photo}`; }
function blankFields(fields) {
    const o = {};
    fields.forEach(f => { o[f.k] = f.type === "multi" ? [] : ""; if (f.autre) o[f.k + "_autre"] = ""; });
    return o;
}

function getNiveau(id) { return D.niveaux.find(n => n.id === id) || null; }
function niveauLabel(n) {
    if (!n) return "";
    return (n.nom || "").trim() || `Niveau ${D.niveaux.findIndex(x => x.id === n.id) + 1}`;
}
function borneColor(b) { return DECT_PALETTE[(b.colorIdx || 0) % DECT_PALETTE.length].hex; }
function borneColorName(b) { return DECT_PALETTE[(b.colorIdx || 0) % DECT_PALETTE.length].nom; }

// Bornes et points dans l'ordre du site (niveau par niveau)
function orderedBornes() {
    const out = [];
    D.niveaux.forEach(n => n.bornes.forEach(id => { if (D.bornes[id]) out.push({ b: D.bornes[id], n }); }));
    return out;
}
function orderedPoints() {
    const out = [];
    D.niveaux.forEach(n => n.points.forEach(id => { if (D.points[id]) out.push({ p: D.points[id], n }); }));
    return out;
}
function pointName(id) { return "P" + (orderedPoints().findIndex(x => x.p.id === id) + 1); }

function pickColor() {
    const used = new Set(Object.values(D.bornes).map(b => b.colorIdx));
    for (let i = 0; i < DECT_PALETTE.length; i++) if (!used.has(i)) return i;
    return Object.keys(D.bornes).length % DECT_PALETTE.length;
}

function autoNames() {
    D.niveaux.forEach(n => n.bornes.forEach((id, i) => {
        const b = D.bornes[id];
        if (b && !b.nomManuel) b.nom = `Borne ${i + 1} ${niveauLabel(n)}`;
    }));
}

function addNiveau() {
    D.seq.niveau++;
    const idx = D.niveaux.length;
    const n = Object.assign(blankFields(NIVEAU_FIELDS), {
        id: "n" + D.seq.niveau, nom: idx === 0 ? "RDC" : `R+${idx}`, collapsed: false,
        plans: [{ key: newKey("plan"), comment: "" }], bornes: [], points: []
    });
    D.niveaux.push(n);
    addBorne(n.id);
    return n;
}

function addBorne(niveauId, from) {
    const n = getNiveau(niveauId);
    if (!n) return null;
    D.seq.borne++;
    const b = Object.assign(blankFields(BORNE_FIELDS), {
        id: "b" + D.seq.borne, niveauId, nom: "", nomManuel: false, colorIdx: pickColor(), collapsed: false,
        photos: {}, chem: [], perc: []
    });
    BORNE_PHOTOS.forEach(p => { b.photos[p.k] = newKey("bph"); });
    // Dupliquer : on garde les réglages, jamais la position ni les mesures
    if (from) {
        ["etat", "role", "modele", "pose", "support", "support_autre", "hauteur", "acces", "raccordement", "cable", "poe"]
            .forEach(k => { b[k] = from[k]; });
        b.passage = [...from.passage];
    }
    n.bornes.forEach(id => { if (D.bornes[id]) D.bornes[id].collapsed = true; });
    D.bornes[b.id] = b;
    n.bornes.push(b.id);
    autoNames();
    return b;
}

function addPoint(niveauId) {
    const n = getNiveau(niveauId);
    if (!n) return null;
    D.seq.point++;
    const p = Object.assign(blankFields(POINT_FIELDS), { id: "p" + D.seq.point, niveauId, photo: newKey("ppt") });
    const last = D.points[n.points[n.points.length - 1]];
    if (last) p.borne = last.borne;
    else if (n.bornes.length === 1) p.borne = n.bornes[0];
    D.points[p.id] = p;
    n.points.push(p.id);
    return p;
}

function addMur() {
    D.seq.mur++;
    const m = Object.assign(blankFields(MUR_FIELDS), { id: "m" + D.seq.mur, photo: newKey("mur") });
    D.murs.push(m);
    return m;
}

function addMateriel(vals = {}) {
    D.seq.mat++;
    const m = Object.assign({ id: "l" + D.seq.mat, designation: "", qte: "", unite: "u", comment: "", auto: false }, vals);
    D.materiel.push(m);
    return m;
}

function bornePhotoKeys(b) {
    return [...Object.values(b.photos), ...b.chem.map(i => i.key), ...b.perc.map(i => i.key)];
}

async function deleteBorne(id) {
    const b = D.bornes[id];
    if (!b) return;
    bornePhotoKeys(b).forEach(k => delete photoStore[k]);
    const n = getNiveau(b.niveauId);
    if (n) n.bornes = n.bornes.filter(x => x !== id);
    delete D.bornes[id];
    Object.values(D.bornes).forEach(o => {
        if (o.sameAs === id) o.sameAs = "";
        if (o.voisine === id) o.voisine = "";
    });
    Object.values(D.points).forEach(p => { if (p.borne === id) p.borne = ""; });
    autoNames();
    await purgeOwner(id);
}

async function deletePoint(id) {
    const p = D.points[id];
    if (!p) return;
    delete photoStore[p.photo];
    const n = getNiveau(p.niveauId);
    if (n) n.points = n.points.filter(x => x !== id);
    delete D.points[id];
    await purgeOwner(id);
}

async function deleteNiveau(id) {
    const n = getNiveau(id);
    if (!n) return;
    n.plans.forEach(p => delete photoStore[p.key]);
    for (const pid of n.points.slice()) await deletePoint(pid);
    for (const bid of n.bornes.slice()) await deleteBorne(bid);
    D.niveaux = D.niveaux.filter(x => x.id !== id);
    autoNames();
}

// ---------- Champs : valeurs affichables ----------
function fmtNum(v) { return String(v).trim().replace(".", ",").replace(/^-/, "\u2212"); }
function toNum(v) {
    const s = String(v == null ? "" : v).trim().replace(",", ".");
    if (!s) return null;
    const n = Number(s);
    return isFinite(n) ? n : null;
}
function oneLine(s) { return String(s || "").replace(/\s*\n+\s*/g, " ").trim(); }
function filled(v) { return Array.isArray(v) ? v.length > 0 : String(v == null ? "" : v).trim() !== ""; }

function fieldText(o, f) {
    const v = o[f.k];
    if (!filled(v)) return "";
    if (f.type === "multi") return v.join(", ");
    if (f.type === "borne") return D.bornes[v] ? D.bornes[v].nom : "";
    if (f.autre && v === "Autre") return oneLine(o[f.k + "_autre"]) || "Autre";
    if (f.type === "number") return fmtNum(v) + (f.unit ? ` ${f.unit}` : "");
    return String(v).trim();
}

// ============================================================
//  RÉSULTATS DES MESURES
// ============================================================
function seuil(id) { return toNum(document.getElementById(id)?.value); }

function signalLevel(v) {
    const r = toNum(v), bon = seuil("seuil_bon"), mini = seuil("seuil_min");
    if (r === null) return null;
    if (bon !== null && r >= bon) return "ok";
    if (mini !== null && r >= mini) return "limite";
    return "ko";
}
function qualLevel(v) {
    const q = toNum(v), s = seuil("seuil_qualite");
    if (q === null || s === null) return null;
    return q >= s ? "ok" : "ko";
}
// Résultat d'un point = le plus mauvais des critères renseignés
function pointVerdict(p) {
    const voix = { "Parfaite": "ok", "Légers défauts": "limite", "Hachée": "ko", "Aucun réseau": "ko" }[p.voix] || null;
    const hand = { "Sans coupure": "ok", "Avec coupure": "ko" }[p.handover] || null;
    const all = [signalLevel(p.rssi), qualLevel(p.qualite), voix, hand].filter(Boolean);
    if (!all.length) return null;
    return all.includes("ko") ? "ko" : (all.includes("limite") ? "limite" : "ok");
}
function syncVerdict(b) {
    const r = toNum(b.rssi_sync), s = seuil("seuil_sync"), q = qualLevel(b.qual_sync);
    if (r === null || s === null) return q;
    return r >= s && q !== "ko" ? "ok" : "ko";
}
function testStats() {
    const pts = orderedPoints().map(x => x.p);
    const st = { total: pts.length, ok: 0, limite: 0, ko: 0, vide: 0, min: null, minPoint: null, moy: null };
    let sum = 0, n = 0;
    pts.forEach(p => {
        const v = pointVerdict(p);
        st[v || "vide"]++;
        const r = toNum(p.rssi);
        if (r !== null) {
            sum += r; n++;
            if (st.min === null || r < st.min) { st.min = r; st.minPoint = p; }
        }
    });
    if (n) st.moy = Math.round(sum / n);
    return st;
}

// ---------- Comptage des bornes ----------
function borneCounts() {
    const all = orderedBornes().map(x => x.b).filter(b => !isBorneEmpty(b));
    const is = (s) => all.filter(b => b.etat === s).length;
    const poser = all.filter(b => b.etat === "À installer");
    return {
        total: all.length,
        installer: poser.length,
        installerBornes: poser.filter(b => b.role !== "Répéteur").length,
        repeteurs: all.filter(b => b.role === "Répéteur" && b.etat !== "Existante à déposer").length,
        conservees: is("Existante conservée"),
        deplacer: is("Existante à déplacer"),
        deposer: is("Existante à déposer"),
        nonPrecise: all.filter(b => !b.etat).length,
        // ports PoE du switch à fournir en plus de ceux déjà utilisés
        poe: all.filter(b => b.poe === "PoE du switch" && b.etat === "À installer").length
    };
}
function borneCountText(c) {
    const s = (n) => n > 1 ? "s" : "";
    const parts = [];
    if (c.installer) parts.push(`${c.installer} à installer` + (c.installer - c.installerBornes ? ` dont ${c.installer - c.installerBornes} répéteur${s(c.installer - c.installerBornes)}` : ""));
    if (c.conservees) parts.push(`${c.conservees} conservée${s(c.conservees)}`);
    if (c.deplacer) parts.push(`${c.deplacer} à déplacer`);
    if (c.deposer) parts.push(`${c.deposer} à déposer`);
    if (c.nonPrecise) parts.push(`${c.nonPrecise} sans état précisé`);
    return parts.length === 1 && !c.nonPrecise ? parts[0] : `${c.total}` + (parts.length ? ` (${parts.join(", ")})` : "");
}
function poeCheck() {
    const besoin = borneCounts().poe, libres = toNum(document.getElementById("ports_poe_libres")?.value);
    if (!besoin || libres === null) return null;
    return { besoin, libres, ok: libres >= besoin };
}

// ============================================================
//  PLANS : PHOTOS ANNOTÉES
// ============================================================
function photoInfo(key) {
    for (const n of D.niveaux) {
        if (n.plans.some(p => p.key === key)) return { kind: "plan", niveauId: n.id, label: planLabel(key) };
    }
    for (const b of Object.values(D.bornes)) {
        const ph = BORNE_PHOTOS.find(p => b.photos[p.k] === key);
        if (ph) return { kind: "borne", borneId: b.id, label: `${b.nom} — ${ph.label}` };
        const ci = b.chem.findIndex(i => i.key === key);
        if (ci >= 0) return { kind: "borne", borneId: b.id, label: `${b.nom} — Cheminement ${ci + 1}` };
        const pi = b.perc.findIndex(i => i.key === key);
        if (pi >= 0) return { kind: "borne", borneId: b.id, label: `${b.nom} — Percement ${pi + 1}` };
    }
    const pt = Object.values(D.points).find(p => p.photo === key);
    if (pt) return { kind: "other", label: `Point de mesure ${pointName(pt.id)}` };
    const mi = D.murs.findIndex(m => m.photo === key);
    if (mi >= 0) return { kind: "other", label: `Mur ${mi + 1}` };
    return null;
}

function planLabel(key) {
    for (const n of D.niveaux) {
        const i = n.plans.findIndex(p => p.key === key);
        if (i >= 0) return n.plans.length > 1 ? `Plan ${i + 1} — ${niveauLabel(n)}` : `Plan — ${niveauLabel(n)}`;
    }
    return "Plan";
}
function allPlanKeys() { return D.niveaux.flatMap(n => n.plans.map(p => p.key)); }
function annots(key) {
    const p = photoStore[key];
    return p && Array.isArray(p.annotations) ? p.annotations.filter(Boolean) : [];
}
const isOwned = (d) => ["borne", "arrow", "polyline"].includes(d.type) || d.assetKey === "_zone";

// Bornes / cheminement commun dessinés sur un plan (dans l'ordre du site)
function planOwners(key) {
    const set = new Set(annots(key).filter(d => d.owner && isOwned(d)).map(d => d.owner));
    const out = orderedBornes().map(x => x.b.id).filter(id => set.has(id));
    if (set.has("commun")) out.push("commun");
    return out;
}
function planHasPoints(key) { return annots(key).some(d => d.type === "mesure"); }
function findPlacement(ownerId, excludeKey, type = "borne") {
    for (const key of allPlanKeys()) {
        if (key !== excludeKey && annots(key).some(d => d.type === type && d.owner === ownerId)) return { key, label: planLabel(key) };
    }
    return null;
}
function hasTrace(borneId) {
    return allPlanKeys().some(k => annots(k).some(d => (d.type === "polyline" || d.type === "arrow") && (d.owner === borneId)));
}

function isBorneEmpty(b) {
    return !BORNE_FIELDS.some(f => filled(b[f.k])) && !b.nomManuel &&
        !bornePhotoKeys(b).some(k => photoStore[k]) && ![...b.chem, ...b.perc].some(i => filled(i.comment)) &&
        !findPlacement(b.id, null);
}

async function rerenderPhoto(key) {
    const p = photoStore[key];
    if (!p || !p.annotations || !window.Editor || !window.Editor.renderPhoto) return;
    try {
        const r = await window.Editor.renderPhoto(p);
        if (photoStore[key] !== p) return;   // photo remplacée entre-temps
        p.dataUrl = r.dataUrl;
        p.data = dataUrlToUint8Array(r.dataUrl);
        p.type = "jpg";
        p.naturalWidth = r.width;
        p.naturalHeight = r.height;
        const prev = document.getElementById("preview_" + key);
        if (prev) prev.src = r.dataUrl;
    } catch (err) {
        console.warn("Rendu de la photo impossible (" + key + ") :", err);
    }
}
// Photos portant un nom de borne ou un résultat de mesure → à régénérer quand ils changent
async function rerenderMarkerPhotos() {
    for (const k of Object.keys(photoStore)) {
        if (annots(k).some(d => d.type === "borne" || d.type === "mesure")) await rerenderPhoto(k);
    }
}
let _markerTimer = null;
function scheduleMarkerRerender() {
    clearTimeout(_markerTimer);
    _markerTimer = setTimeout(rerenderMarkerPhotos, 1200);
}
async function purgeOwner(ownerId) {
    for (const key of Object.keys(photoStore)) {
        const list = annots(key);
        const kept = list.filter(d => !(d.owner === ownerId && (isOwned(d) || d.type === "mesure")));
        if (kept.length !== list.length) {
            photoStore[key].annotations = kept;
            await rerenderPhoto(key);
        }
    }
}

// ---------- Pont avec l'éditeur d'annotation ----------
window.DectBridge = {
    getOwners() {
        return orderedBornes().map(({ b, n }) => ({ id: b.id, nom: b.nom, color: borneColor(b), niveauNom: niveauLabel(n) }));
    },
    getOwner(id) {
        if (id === "commun") return { id, nom: COMMUN.nom, color: COMMUN.hex };
        const b = D.bornes[id];
        return b ? { id, nom: b.nom, color: borneColor(b) } : null;
    },
    getPoints(niveauId) {
        const n = getNiveau(niveauId);
        return n ? n.points.map(id => Object.assign(this.getPoint(id), { id, zone: D.points[id].zone })) : [];
    },
    getPoint(id) {
        const p = D.points[id];
        if (!p) return null;
        const v = pointVerdict(p), r = toNum(p.rssi);
        return {
            nom: pointName(id),
            sub: r !== null ? `${fmtNum(r)} dBm` : (p.voix === "Aucun réseau" ? "Aucun réseau" : ""),
            color: v ? VERDICTS[v].hex : VERDICT_NONE
        };
    },
    defaultOwner(ctx, last) {
        if (ctx && ctx.kind === "borne" && D.bornes[ctx.borneId]) return ctx.borneId;
        if (ctx && ctx.kind === "plan") {
            const n = getNiveau(ctx.niveauId);
            if (last && D.bornes[last] && D.bornes[last].niveauId === ctx.niveauId) return last;
            if (n && n.bornes.length) return n.bornes[0];
        }
        const all = orderedBornes();
        return all.length ? all[0].b.id : "commun";
    },
    findPlanPlacement(borneId, excludeKey) { return findPlacement(borneId, excludeKey); },
    async removeBorneMarker(key, borneId) {
        if (!annots(key).length) return;
        photoStore[key].annotations = annots(key).filter(d => !(d.type === "borne" && d.owner === borneId));
        await rerenderPhoto(key);
        refreshDerived();
    },
    afterSave() { refreshDerived(); }
};

// ============================================================
//  CLIENT FINAL — surcouche « sans donneur d'ordre »
// ============================================================
function isSansDonneurOrdre() {
    const sel = document.getElementById("client_final");
    return !sel || !sel.value || sel.value === "aucun";
}
function footerText() { return isSansDonneurOrdre() ? "Document confidentiel — Usage interne IPKONEKT" : clientFooterText(); }
function bannerText(sep) { return isSansDonneurOrdre() ? "IPKONEKT" : clientBannerText(sep); }
function headerLogoBytes() { return isSansDonneurOrdre() ? null : clientLogoBytes(); }

function waitForLibs() {
    return new Promise((resolve) => {
        const check = () => {
            if (typeof window.docx !== "undefined" && typeof window.saveAs !== "undefined") resolve();
            else setTimeout(check, 100);
        };
        check();
    });
}
function escapeHtml(s) {
    return String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function schedule() { if (window.__autosaveSchedule) window.__autosaveSchedule(); }
function scrollToEl(selector) {
    const el = document.querySelector(selector);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ============================================================
//  INIT
// ============================================================
document.addEventListener("DOMContentLoaded", async () => {
    await waitForLibs();

    const today = new Date().toLocaleDateString("sv-SE");   // AAAA-MM-JJ, heure locale
    ["date_audit", "signataire_date"].forEach(id => {
        const el = document.getElementById(id);
        if (el && !el.value) el.value = today;
    });

    document.body.addEventListener("click", handleGlobalClick);
    document.body.setAttribute("data-mode", "audit");
    Object.keys(GALLERIES).forEach(kind => {
        const btn = document.getElementById(GALLERIES[kind].btnId);
        if (btn) btn.addEventListener("click", () => { addGalleryItem(kind); schedule(); });
    });

    // Photos : un seul écouteur pour tout le formulaire
    document.body.addEventListener("change", async (e) => {
        const t = e.target;
        if (!t.matches || !t.matches('input[type="file"][data-photo-input]')) return;
        const key = t.dataset.photoInput, file = t.files && t.files[0];
        if (!file) return;
        await processPhoto(file, key);
        t.value = "";
        refreshDerived();
    });

    // Listes avec « Autre : précisez »
    document.querySelectorAll("select[data-autre]").forEach(s => s.addEventListener("change", applyAutre));

    // Sections conditionnelles
    const cb = document.getElementById("blocageEnabled");
    if (cb) cb.addEventListener("change", () => applyBlocageVisibility(cb.checked));
    document.querySelectorAll('input[name="baie_existante"], input[name="dect_existant"]').forEach(r =>
        r.addEventListener("change", applyConditionals));

    // Conformité de la baie
    ["nb_u_dispo", "nb_prises_baie"].forEach(id =>
        document.getElementById(id)?.addEventListener("input", () => updateBaieConformite(false)));
    document.querySelectorAll('input[name="baie_conforme"]').forEach(r =>
        r.addEventListener("click", () => { baieConformeManuel = true; updateConfBadge(); }));
    document.getElementById("confAutoBtn")?.addEventListener("click", () => {
        baieConformeManuel = false;
        updateBaieConformite(true);
    });

    // Seuils
    document.getElementById("seuil_ref")?.addEventListener("change", (e) => {
        const s = SEUILS[e.target.value];
        if (s) Object.keys(s).forEach(id => { document.getElementById(id).value = s[id]; });
        onSeuils();
    });
    ["seuil_bon", "seuil_min", "seuil_sync", "seuil_qualite"].forEach(id => {
        const el = document.getElementById(id);
        el.addEventListener("change", () => {
            if (id !== "seuil_qualite") negate(el);
            document.getElementById("seuil_ref").value = "perso";
            onSeuils();
        });
    });

    setupCardEvents();
    document.getElementById("addNiveauBtn").addEventListener("click", () => {
        const n = addNiveau();
        renderAll();
        scrollToEl(`.dect-niveau[data-oid="${n.id}"]`);
        schedule();
    });
    document.getElementById("addMurBtn").addEventListener("click", () => { addMur(); renderMurs(); refreshDerived(); schedule(); });
    document.getElementById("addMaterielBtn").addEventListener("click", () => { addMateriel(); renderMateriel(); schedule(); });
    document.getElementById("fillMaterielBtn").addEventListener("click", () => { fillMateriel(); renderMateriel(); schedule(); });

    // Synthèse automatique
    document.getElementById("synthese_bornes").addEventListener("input", () => { syntheseManuel = true; updateSyntheseBadge(); });
    document.getElementById("syntheseRegenBtn").addEventListener("click", () => {
        if (syntheseManuel && !confirm("Remplacer votre texte par la synthèse automatique ?")) return;
        syntheseManuel = false;
        refreshSynthese(true);
        schedule();
    });

    // Rappel avant génération
    document.getElementById("rappelBackBtn").addEventListener("click", () => closeRappelModal(false));
    document.getElementById("rappelGoBtn").addEventListener("click", () => closeRappelModal(true));
    const overlay = document.getElementById("rappelOverlay");
    overlay.addEventListener("click", (e) => { if (e.target === overlay) closeRappelModal(false); });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && overlay.classList.contains("shown")) closeRappelModal(false);
    });

    // Champs fixes qui influent sur les calculs
    document.querySelector(".container").addEventListener("input", (e) => { if (e.target.id) scheduleDerived(); });
    document.querySelector(".container").addEventListener("change", (e) => { if (e.target.id) scheduleDerived(); });

    const restored = await AUTOSAVE.restore();
    if (!restored) {
        addGalleryItem("telephonie");
        addGalleryItem("dect_existant");
        addGalleryItem("baie_fermee");
        addNiveau();
        addMur();
        addPoint(D.niveaux[0].id);
        renderAll();
    }
    AUTOSAVE.attach();
    applyConditionals();
    applyAutre();
    updateBaieConformite(false);
    refreshDerived();
});

// Le clavier numérique des téléphones n'a pas toujours le signe « - »
function negate(el) {
    const v = toNum(el.value);
    if (v !== null && v > 0) el.value = -v;
}
function onSeuils() {
    refreshDerived();
    scheduleMarkerRerender();
    schedule();
}

function applyAutre() {
    document.querySelectorAll("select[data-autre]").forEach(s => {
        const inp = document.getElementById(s.dataset.autre);
        if (inp) inp.hidden = s.value !== "Autre";
    });
}

function getMode() { return "audit"; }

// ---------- SECTIONS CONDITIONNELLES ----------
function radioVal(name) { return document.querySelector(`input[name="${name}"]:checked`)?.value || ""; }
function getBaieExistante() { return radioVal("baie_existante"); }
function applyConditionals() {
    const v = { Oui: "oui", Non: "non" };
    document.body.setAttribute("data-baie", v[getBaieExistante()] || "");
    document.body.setAttribute("data-existant", v[radioVal("dect_existant")] || "");
    scheduleDerived();
}
function applyBlocageVisibility(enabled) {
    document.body.setAttribute("data-blocage", enabled ? "on" : "off");
    if (enabled) ["blocage", "solution"].forEach(k => {
        if (!document.querySelector(`#${GALLERIES[k].containerId} .cheminement-item`)) addGalleryItem(k);
    });
}
function isBlocageEnabled() { return !!document.getElementById("blocageEnabled")?.checked; }

// ---------- CONFORMITÉ DE LA BAIE (même règle que Câblage Wi-Fi) ----------
function computeBaieConformite() {
    const u = toNum(document.getElementById("nb_u_dispo")?.value);
    const p = toNum(document.getElementById("nb_prises_baie")?.value);
    if (u === null && p === null) return null;
    return (u >= 2 && p >= 2) ? "Oui" : "Non";
}
function updateBaieConformite(force) {
    if (!baieConformeManuel || force) {
        const auto = computeBaieConformite();
        if (auto !== null) document.querySelector(`input[name="baie_conforme"][value="${auto}"]`).checked = true;
    }
    updateConfBadge();
}
function updateConfBadge() {
    const badge = document.getElementById("confBadge");
    const v = radioVal("baie_conforme");
    badge.style.display = v ? "inline-block" : "none";
    badge.textContent = `${v} (${baieConformeManuel ? "manuel" : "auto"})`;
    badge.className = "conf-badge " + (v === "Oui" ? "ok" : "ko");
    document.getElementById("confAutoBtn").style.display = baieConformeManuel ? "inline" : "none";
}

// ============================================================
//  CLICS GLOBAUX (annoter / effacer / supprimer / rappels)
// ============================================================
function handleGlobalClick(e) {
    const goto = e.target.closest("[data-goto]");
    if (goto) {
        const overlay = document.getElementById("rappelOverlay");
        if (overlay.classList.contains("shown")) closeRappelModal(false);
        gotoTarget(goto.dataset.goto);
        return;
    }

    const annBtn = e.target.closest("[data-annotate]");
    if (annBtn) {
        const key = annBtn.dataset.annotate;
        if (!photoStore[key]) { alert("Importez d'abord une photo."); return; }
        if (!window.Editor || !window.Editor.open) { alert("L'éditeur d'annotation n'est pas chargé."); return; }
        const info = photoInfo(key);
        if (info) window.Editor.open(key, info.label, { kind: info.kind, niveauId: info.niveauId, borneId: info.borneId, key });
        else window.Editor.open(key, FIXED_PHOTOS[key]?.title || annBtn.dataset.label || "Photo", { kind: "other", key });
        return;
    }

    const clearBtn = e.target.closest("[data-clear]");
    if (clearBtn) {
        const key = clearBtn.dataset.clear;
        if (annots(key).length && !confirm("Effacer cette photo et ses annotations ?")) return;
        delete photoStore[key];
        showPreview(key);
        refreshDerived();
        schedule();
        return;
    }

    const delItem = e.target.closest("[data-del-gallery]");
    if (delItem) {
        const item = delItem.closest(".cheminement-item");
        if (item && confirm("Supprimer cette photo ?")) {
            delete photoStore[item.dataset.photoKey];
            const kind = item.dataset.kind;
            item.remove();
            renumberGallery(kind);
            schedule();
        }
    }
}

// Va à un champ (id) ou à une fiche (« borne:b3 »), en dépliant ce qu'il faut
function gotoTarget(t) {
    const m = /^(\w+):(\w+)$/.exec(t);
    let el = null;
    if (m && m[1] === "borne" && D.bornes[m[2]]) {
        const b = D.bornes[m[2]];
        b.collapsed = false;
        getNiveau(b.niveauId).collapsed = false;
        renderNiveaux();
        refreshDerived();
        el = document.querySelector(`.dect-borne[data-oid="${b.id}"]`);
    } else if (m) {
        el = document.querySelector(`[data-okind="${m[1]}"][data-oid="${m[2]}"]`);
    } else {
        el = document.getElementById(t);
    }
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    if (el.matches("input, select, textarea")) el.focus({ preventScroll: true });
}

function showPreview(key) {
    const p = photoStore[key];
    const prev = document.getElementById("preview_" + key);
    if (prev) {
        if (p) prev.src = p.dataUrl; else prev.removeAttribute("src");
        prev.classList.toggle("shown", !!p);
    }
    document.querySelectorAll(`[data-annotate="${key}"]`).forEach(b => { b.disabled = !p; });
}

// ============================================================
//  GALERIES DE PHOTOS
// ============================================================
function photoBlockHtml(key, opts = {}) {
    const p = photoStore[key];
    return `
        <input type="file" accept="image/*" data-photo-input="${key}" aria-label="${escapeHtml(opts.label || "Photo")}">
        <img class="photo-preview${p ? " shown" : ""}" id="preview_${key}" alt=""${p ? ` src="${p.dataUrl}"` : ""}>
        <div class="chem-actions">
            <button type="button" class="annotate-btn" data-annotate="${key}" data-label="${escapeHtml(opts.label || "Photo")}"${p ? "" : " disabled"}>${opts.annotateLabel || "Annoter"}</button>
            <button type="button" class="clear-btn" data-clear="${key}">Effacer</button>
        </div>`;
}

function addGalleryItem(kind, opts = {}) {
    const cfg = GALLERIES[kind];
    const container = cfg && document.getElementById(cfg.containerId);
    if (!container) return null;
    const idx = opts.idx != null ? parseInt(opts.idx, 10) : galleryCounters[kind] + 1;
    galleryCounters[kind] = Math.max(galleryCounters[kind], idx);
    const key = `${kind}_${idx}`;
    const num = container.querySelectorAll(".cheminement-item").length + 1;
    const div = document.createElement("div");
    div.className = "cheminement-item";
    div.dataset.idx = idx;
    div.dataset.kind = kind;
    div.dataset.photoKey = key;
    div.innerHTML = `
        <div class="chem-header">
            <strong>${cfg.label} ${num}</strong>
            <button type="button" class="btn-delete" data-del-gallery title="Supprimer"></button>
        </div>
        ${photoBlockHtml(key, { label: `${cfg.label} ${num}` })}
        ${cfg.ph ? `<textarea class="cheminement-comment" placeholder="${escapeHtml(cfg.ph)}" aria-label="Commentaire">${escapeHtml(opts.comment || "")}</textarea>` : ""}`;
    container.appendChild(div);
    return div;
}
function renumberGallery(kind) {
    const cfg = GALLERIES[kind];
    document.querySelectorAll(`#${cfg.containerId} .cheminement-item .chem-header strong`)
        .forEach((s, i) => { s.textContent = `${cfg.label} ${i + 1}`; });
}

// ============================================================
//  RENDU DES FICHES
//  Chaque fiche porte data-okind (type) et data-oid (identifiant) ;
//  chaque champ porte data-f (nom du champ dans l'objet).
// ============================================================
function borneOptionsHtml(selected, excludeId, empty) {
    let html = `<option value="">${empty}</option>`;
    D.niveaux.forEach(n => {
        const opts = n.bornes.filter(id => id !== excludeId && D.bornes[id]);
        if (!opts.length) return;
        html += `<optgroup label="${escapeHtml(niveauLabel(n))}">` + opts.map(id =>
            `<option value="${id}"${selected === id ? " selected" : ""}>${escapeHtml(D.bornes[id].nom)}</option>`).join("") + "</optgroup>";
    });
    return html;
}

function fieldHtml(o, f) {
    const v = o[f.k];
    const cls = f.full ? ' class="span2"' : "";
    if (f.type === "multi") {
        return `<fieldset class="dect-multi span2"><legend>${f.label}</legend><div class="checkbox-group">` +
            f.options.map(x => `<label><input type="checkbox" data-fm="${f.k}" value="${escapeHtml(x)}"${(v || []).includes(x) ? " checked" : ""}> ${escapeHtml(x)}</label>`).join("") +
            `</div></fieldset>`;
    }
    let ctrl;
    if (f.type === "select") {
        const opts = f.autre ? [...f.options, "Autre"] : f.options;
        ctrl = `<select data-f="${f.k}"><option value="">— Choisir —</option>` +
            opts.map(x => `<option value="${escapeHtml(x)}"${v === x ? " selected" : ""}>${escapeHtml(x)}</option>`).join("") + `</select>`;
        if (f.autre) ctrl += `<input type="text" class="autre" data-f="${f.k}_autre" value="${escapeHtml(o[f.k + "_autre"])}" placeholder="Précisez" aria-label="${f.label} : précisez"${v === "Autre" ? "" : " hidden"}>`;
    } else if (f.type === "borne") {
        const empty = f.k === "sameAs" ? "— Non, cheminement propre à cette borne —" : "— Choisir —";
        ctrl = `<select data-f="${f.k}" data-bornes="1">${borneOptionsHtml(v, o.id, empty)}</select>`;
    } else if (f.type === "area") {
        ctrl = `<textarea data-f="${f.k}" placeholder="${escapeHtml(f.ph || "")}">${escapeHtml(v)}</textarea>`;
    } else if (f.type === "number") {
        ctrl = `<input type="number" inputmode="decimal" step="${f.step === 1 ? "any" : f.step}"${f.dbm ? "" : ' min="0"'} data-f="${f.k}"${f.dbm ? ' data-dbm="1"' : ""} value="${escapeHtml(v)}" placeholder="${escapeHtml(f.ph || "")}">`;
    } else {
        ctrl = `<input type="text" data-f="${f.k}" value="${escapeHtml(v)}" placeholder="${escapeHtml(f.ph || "")}">`;
    }
    return `<label${cls}>${f.label}${ctrl}${f.hint ? `<span class="hint">${f.hint}</span>` : ""}</label>`;
}
const gridHtml = (o, fields) => `<div class="dect-grid">${fields.map(f => fieldHtml(o, f)).join("")}</div>`;

function photoSlotHtml(key, label) {
    return `<div class="cheminement-item" data-photo-key="${key}"><div class="chem-header"><strong>${label}</strong></div>${photoBlockHtml(key, { label })}</div>`;
}

function borneCardHtml(b) {
    const items = (list, title, kind, ph) => list.map((it, i) => `
        <div class="cheminement-item" data-okind="${kind}" data-oid="${it.key}" data-photo-key="${it.key}">
            <div class="chem-header">
                <strong>${title} ${i + 1}</strong>
                <button type="button" class="btn-delete" data-act="del-${kind}" title="Supprimer"></button>
            </div>
            ${photoBlockHtml(it.key, { label: `${title} ${i + 1}` })}
            ${kind === "perc" ? gridHtml(it, PERC_FIELDS) : ""}
            <textarea class="cheminement-comment" data-f="comment" placeholder="${ph}" aria-label="Commentaire">${escapeHtml(it.comment)}</textarea>
        </div>`).join("");
    return `
    <div class="dect-borne${b.collapsed ? " collapsed" : ""}" data-okind="borne" data-oid="${b.id}" style="--borne-color:${borneColor(b)}">
        <div class="dect-borne-head">
            <button type="button" class="dect-toggle" data-act="toggle" aria-label="Replier ou déplier">▾</button>
            <span class="dect-dot" title="Couleur sur les plans : ${borneColorName(b)}"></span>
            <input type="text" class="dect-borne-nom" data-f="nom" value="${escapeHtml(b.nom)}" aria-label="Nom de la borne">
            <span class="dect-etat" data-etat>${escapeHtml(b.etat || "État à choisir")}</span>
            <button type="button" class="btn-lite" data-act="dup-borne" title="Nouvelle borne avec les mêmes réglages">Dupliquer</button>
            <button type="button" class="btn-delete" data-act="del-borne" title="Supprimer la borne"></button>
        </div>
        <div class="dect-borne-body">
            <div class="dect-placement"></div>
            ${BORNE_GROUPS.map(g => `
            <div class="dect-group">
                <div class="photo-cat-title small">${g.title}${g.title.startsWith("Liaison") ? ' <span class="dect-verdict" data-sync hidden></span>' : ""}</div>
                ${gridHtml(b, g.fields)}
            </div>`).join("")}
            <div class="photo-cat-title small">Photos de la borne</div>
            <div class="dect-photo-row">${BORNE_PHOTOS.map(p => photoSlotHtml(b.photos[p.k], p.label)).join("")}</div>
            <div class="photo-cat-title small">Photos du cheminement</div>
            <p class="photo-cat-note dect-sameas-note" hidden></p>
            <div class="gallery-grid">${items(b.chem, "Cheminement", "chem", "Commentaire (passage de câble, support, traversée…)")}</div>
            <button type="button" class="btn-secondary" data-act="add-chem">+ Ajouter une photo de cheminement</button>
            <div class="photo-cat-title small">Percements</div>
            <div class="gallery-grid">${items(b.perc, "Percement", "perc", "Commentaire (emplacement, rebouchage, coupe-feu…)")}</div>
            <button type="button" class="btn-secondary" data-act="add-perc">+ Ajouter un percement</button>
        </div>
    </div>`;
}

function niveauCardHtml(n) {
    const nb = n.bornes.length;
    return `
    <div class="dect-niveau${n.collapsed ? " collapsed" : ""}" data-okind="niveau" data-oid="${n.id}">
        <div class="dect-niveau-head">
            <button type="button" class="dect-toggle" data-act="toggle" aria-label="Replier ou déplier">▾</button>
            <label class="dect-niveau-label">Niveau
                <input type="text" class="dect-niveau-nom" data-f="nom" value="${escapeHtml(n.nom)}" placeholder="Ex : RDC, R+1, sous-sol, bâtiment B…">
            </label>
            <span class="dect-niveau-count">${nb} borne${nb > 1 ? "s" : ""}</span>
            <button type="button" class="btn-delete" data-act="del-niveau" title="Supprimer le niveau"></button>
        </div>
        <div class="dect-niveau-body">
            <div style="margin-top:12px;">${gridHtml(n, NIVEAU_FIELDS)}</div>
            <div class="photo-cat-title">Plan(s) du niveau</div>
            <p class="photo-cat-note">Plan d'évacuation ou plan d'architecte. Posez la baie, les bornes et les points de mesure, puis tracez les cheminements.</p>
            <div class="gallery-grid">
                ${n.plans.map(p => `
                <div class="cheminement-item" data-okind="plan" data-oid="${p.key}" data-photo-key="${p.key}">
                    <div class="chem-header">
                        <strong data-planlabel="${p.key}">${escapeHtml(planLabel(p.key))}</strong>
                        <button type="button" class="btn-delete" data-act="del-plan" title="Supprimer ce plan"></button>
                    </div>
                    ${photoBlockHtml(p.key, { label: "Plan", annotateLabel: "Annoter / tracer" })}
                    <div class="dect-legend" data-legend="${p.key}" hidden></div>
                    <textarea class="cheminement-comment" data-f="comment" placeholder="Commentaire du plan (facultatif)" aria-label="Commentaire du plan">${escapeHtml(p.comment)}</textarea>
                </div>`).join("")}
            </div>
            <button type="button" class="btn-secondary" data-act="add-plan">+ Ajouter un plan pour ce niveau</button>
            <div class="photo-cat-title">Bornes DECT du niveau</div>
            ${n.bornes.map(id => D.bornes[id] ? borneCardHtml(D.bornes[id]) : "").join("")}
            <button type="button" class="btn-secondary" data-act="add-borne">+ Ajouter une borne sur ce niveau</button>
        </div>
    </div>`;
}

function renderNiveaux() {
    document.getElementById("dectNiveaux").innerHTML = D.niveaux.map(niveauCardHtml).join("");
    document.getElementById("dectEmpty").hidden = D.niveaux.length > 0;
}

function renderPoints() {
    document.getElementById("pointsRoot").innerHTML = D.niveaux.map(n => `
        <div data-okind="niveau" data-oid="${n.id}">
            <div class="photo-cat-title small" data-niveaulabel="${n.id}">${escapeHtml(niveauLabel(n))}</div>
            ${n.points.map(id => {
                const p = D.points[id];
                return !p ? "" : `
                <div class="dect-card dect-point" data-okind="point" data-oid="${id}">
                    <div class="dect-card-head">
                        <span class="dect-num">${pointName(id)}</span>
                        <strong><span class="dect-verdict" data-verdict></span></strong>
                        <button type="button" class="btn-delete" data-act="del-point" title="Supprimer ce point"></button>
                    </div>
                    ${gridHtml(p, POINT_FIELDS)}
                    <div class="dect-photo-row" style="margin-top:12px;">${photoSlotHtml(p.photo, "Écran du combiné")}</div>
                </div>`;
            }).join("")}
            <button type="button" class="btn-secondary" data-act="add-point">+ Ajouter un point de mesure (<span data-niveauname="${n.id}">${escapeHtml(niveauLabel(n))}</span>)</button>
        </div>`).join("") || `<p class="photo-cat-note">Ajoutez d'abord un niveau en section 6.</p>`;
}

function renderMurs() {
    document.getElementById("mursRoot").innerHTML = D.murs.map((m, i) => `
        <div class="dect-card" data-okind="mur" data-oid="${m.id}">
            <div class="dect-card-head">
                <strong>Mur ${i + 1}</strong>
                <button type="button" class="btn-delete" data-act="del-mur" title="Supprimer"></button>
            </div>
            ${gridHtml(m, MUR_FIELDS)}
            <p class="dect-hint" data-affaib></p>
            <div class="dect-photo-row" style="margin-top:12px;">${photoSlotHtml(m.photo, "Photo du mur")}</div>
        </div>`).join("");
}

function renderFonc() {
    document.getElementById("foncRoot").innerHTML = TESTS_FONCTIONNELS.map(t => {
        const r = D.fonc[t.k] || {};
        return `
        <div class="dect-fonc" data-okind="fonc" data-oid="${t.k}">
            <div class="nom">${t.nom}${t.aide ? `<small>${t.aide}</small>` : ""}</div>
            <select data-f="res" aria-label="Résultat : ${escapeHtml(t.nom)}"><option value="">— Résultat —</option>${FONC_RESULTS.map(x => `<option${r.res === x ? " selected" : ""}>${x}</option>`).join("")}</select>
            <input type="text" data-f="comment" value="${escapeHtml(r.comment)}" placeholder="Remarque" aria-label="Remarque : ${escapeHtml(t.nom)}">
        </div>`;
    }).join("");
}

function renderMateriel() {
    document.getElementById("materielRoot").innerHTML = D.materiel.map(m => `
        <div class="dect-line" data-okind="mat" data-oid="${m.id}">
            <label>Désignation<input type="text" data-f="designation" value="${escapeHtml(m.designation)}"></label>
            <label>Quantité<input type="text" inputmode="decimal" data-f="qte" value="${escapeHtml(m.qte)}"></label>
            <label>Unité<input type="text" data-f="unite" value="${escapeHtml(m.unite)}"></label>
            <label>Remarque<input type="text" data-f="comment" value="${escapeHtml(m.comment)}"></label>
            <button type="button" class="btn-delete" data-act="del-mat" title="Supprimer la ligne"></button>
        </div>`).join("");
}

function renderAll() {
    renderNiveaux();
    renderPoints();
    renderMurs();
    renderFonc();
    renderMateriel();
    refreshDerived();
}

// ============================================================
//  ÉVÉNEMENTS DES FICHES
// ============================================================
function cardOf(el, kind) {
    const c = el.closest(kind ? `[data-okind="${kind}"]` : "[data-okind]");
    if (!c) return null;
    const id = c.dataset.oid, k = c.dataset.okind;
    let obj = null;
    if (k === "niveau") obj = getNiveau(id);
    else if (k === "borne") obj = D.bornes[id];
    else if (k === "point") obj = D.points[id];
    else if (k === "mur") obj = D.murs.find(m => m.id === id);
    else if (k === "mat") obj = D.materiel.find(m => m.id === id);
    else if (k === "fonc") obj = D.fonc[id] || (D.fonc[id] = { res: "", comment: "" });
    else if (k === "plan") obj = D.niveaux.flatMap(n => n.plans).find(p => p.key === id);
    else if (k === "chem" || k === "perc") obj = Object.values(D.bornes).flatMap(b => b[k]).find(i => i.key === id);
    return obj ? { el: c, kind: k, id, obj } : null;
}

function setupCardEvents() {
    const container = document.querySelector(".container");

    container.addEventListener("click", async (e) => {
        const btn = e.target.closest("[data-act]");
        if (!btn) return;
        const act = btn.dataset.act;
        const card = cardOf(btn);
        if (!card) return;
        const n = cardOf(btn, "niveau")?.obj, b = cardOf(btn, "borne")?.obj;

        if (act === "toggle") {
            card.obj.collapsed = !card.obj.collapsed;
            card.el.classList.toggle("collapsed", card.obj.collapsed);
        } else if (act === "add-borne" || act === "dup-borne") {
            const nb = addBorne(n.id, act === "dup-borne" ? b : null);
            renderAll();
            scrollToEl(`.dect-borne[data-oid="${nb.id}"]`);
        } else if (act === "add-plan") {
            n.plans.push({ key: newKey("plan"), comment: "" });
            renderNiveaux(); refreshDerived();
        } else if (act === "add-point") {
            const p = addPoint(n.id);
            renderPoints(); refreshDerived();
            scrollToEl(`.dect-point[data-oid="${p.id}"]`);
        } else if (act === "add-chem") {
            b.chem.push({ key: newKey("bchem"), comment: "" });
            renderNiveaux(); refreshDerived();
        } else if (act === "add-perc") {
            b.perc.push(Object.assign(blankFields(PERC_FIELDS), { key: newKey("bperc"), comment: "" }));
            renderNiveaux(); refreshDerived();
        } else if (act === "del-niveau") {
            const k = n.bornes.length, pk = n.points.length;
            if (!confirm(`Supprimer le niveau « ${niveauLabel(n)} » avec ses plans, ${k} borne${k > 1 ? "s" : ""} et ${pk} point${pk > 1 ? "s" : ""} de mesure ?`)) return;
            await deleteNiveau(n.id);
            renderAll(); scheduleMarkerRerender();
        } else if (act === "del-borne") {
            if (!confirm(`Supprimer « ${b.nom} », ses photos et ses tracés sur les plans ?`)) return;
            await deleteBorne(b.id);
            renderAll(); scheduleMarkerRerender();
        } else if (act === "del-point") {
            if (!confirm(`Supprimer le point ${pointName(card.id)} ?`)) return;
            await deletePoint(card.id);
            renderPoints(); refreshDerived(); scheduleMarkerRerender();
        } else if (act === "del-plan") {
            if (!confirm("Supprimer ce plan et ses tracés ?")) return;
            delete photoStore[card.id];
            n.plans = n.plans.filter(p => p.key !== card.id);
            renderNiveaux(); refreshDerived();
        } else if (act === "del-chem" || act === "del-perc") {
            if (!confirm("Supprimer cette photo ?")) return;
            delete photoStore[card.id];
            b[card.kind] = b[card.kind].filter(i => i.key !== card.id);
            renderNiveaux(); refreshDerived();
        } else if (act === "del-mur") {
            if (photoStore[card.obj.photo] || MUR_FIELDS.some(f => filled(card.obj[f.k]))) {
                if (!confirm("Supprimer cette fiche mur ?")) return;
            }
            delete photoStore[card.obj.photo];
            D.murs = D.murs.filter(m => m.id !== card.id);
            renderMurs(); refreshDerived();
        } else if (act === "del-mat") {
            D.materiel = D.materiel.filter(m => m.id !== card.id);
            renderMateriel();
        }
        schedule();
    });

    const onField = (e) => {
        const t = e.target, isChange = e.type === "change";
        if (!t.dataset || (!t.dataset.f && !t.dataset.fm)) return;
        const card = cardOf(t);
        if (!card) return;
        const o = card.obj;

        if (t.dataset.fm) {
            const k = t.dataset.fm, set = new Set(o[k] || []);
            if (t.checked) set.add(t.value); else set.delete(t.value);
            const f = BORNE_FIELDS.find(x => x.k === k);
            o[k] = f ? f.options.filter(x => set.has(x)) : [...set];
            scheduleDerived();
            return;
        }

        const k = t.dataset.f;
        if (k === "nom") {
            if (card.kind === "borne") {
                if (isChange && !t.value.trim()) { o.nomManuel = false; autoNames(); t.value = o.nom; }
                else if (!isChange) { o.nom = t.value; o.nomManuel = true; }
            } else {
                o.nom = t.value;
            }
            syncNames();
            return;
        }
        if (t.dataset.dbm && isChange) negate(t);
        o[k] = t.value;
        const other = card.el.querySelector(`[data-f="${k}_autre"]`);
        if (other) other.hidden = t.value !== "Autre";
        if (card.kind === "mat") o.auto = false;   // ligne retouchée : conservée au prochain calcul
        if (card.kind === "point") scheduleMarkerRerender();
        scheduleDerived();
    };
    container.addEventListener("input", onField);
    container.addEventListener("change", onField);
}

// Répercute un changement de nom sans reconstruire les fiches
function syncNames() {
    autoNames();
    document.querySelectorAll(".dect-borne").forEach(c => {
        const b = D.bornes[c.dataset.oid], inp = c.querySelector(".dect-borne-nom");
        if (b && inp && document.activeElement !== inp) inp.value = b.nom;
    });
    document.querySelectorAll("select[data-bornes]").forEach(sel => {
        const card = cardOf(sel);
        if (card) sel.innerHTML = borneOptionsHtml(card.obj[sel.dataset.f], card.id, sel.options[0].textContent);
    });
    document.querySelectorAll("[data-planlabel]").forEach(el => { el.textContent = planLabel(el.dataset.planlabel); });
    document.querySelectorAll("[data-niveaulabel], [data-niveauname]").forEach(el => {
        el.textContent = niveauLabel(getNiveau(el.dataset.niveaulabel || el.dataset.niveauname));
    });
    scheduleDerived();
    scheduleMarkerRerender();
}

// ============================================================
//  AFFICHAGES CALCULÉS
// ============================================================
let _derivedTimer = null;
function scheduleDerived() {
    clearTimeout(_derivedTimer);
    _derivedTimer = setTimeout(refreshDerived, 200);
}

function refreshDerived() {
    clearTimeout(_derivedTimer);
    // Légendes sous les plans
    document.querySelectorAll("[data-legend]").forEach(el => {
        const owners = planOwners(el.dataset.legend);
        el.hidden = !owners.length;
        el.innerHTML = `<span class="dect-legend-title">Sur ce plan :</span>` + owners.map(id => {
            const o = window.DectBridge.getOwner(id);
            return `<span class="dect-chip" style="--chip:${o.color}">${escapeHtml(o.nom)}</span>`;
        }).join("");
    });
    // Bornes
    document.querySelectorAll(".dect-borne").forEach(card => {
        const b = D.bornes[card.dataset.oid];
        if (!b) return;
        const pl = findPlacement(b.id, null);
        const el = card.querySelector(".dect-placement");
        el.textContent = pl ? `Posée sur : ${pl.label}` : "Pas encore posée sur un plan (bouton « Annoter / tracer » du plan).";
        el.classList.toggle("placed", !!pl);
        card.querySelector("[data-etat]").textContent = b.etat || "État à choisir";
        const sync = card.querySelector("[data-sync]"), v = syncVerdict(b);
        sync.hidden = !v;
        sync.className = "dect-verdict " + (v || "");
        sync.textContent = v === "ok" ? "Signal suffisant" : "Signal insuffisant";
        const ref = D.bornes[b.sameAs], note = card.querySelector(".dect-sameas-note");
        note.hidden = !ref;
        if (ref) note.textContent = `Même cheminement que « ${ref.nom} » : ajoutez seulement les photos de la partie propre à cette borne.`;
    });
    // Points de mesure
    document.querySelectorAll(".dect-point").forEach(card => {
        const p = D.points[card.dataset.oid];
        if (!p) return;
        const v = pointVerdict(p), el = card.querySelector("[data-verdict]");
        card.style.setProperty("--pt", v ? VERDICTS[v].hex : VERDICT_NONE);
        el.className = "dect-verdict " + (v || "");
        el.textContent = v ? VERDICTS[v].label : "À mesurer";
    });
    // Murs
    document.querySelectorAll('[data-okind="mur"]').forEach(card => {
        const m = D.murs.find(x => x.id === card.dataset.oid);
        const a = m && MATERIAUX[m.materiau];
        card.querySelector("[data-affaib]").textContent = a ? `Affaiblissement indicatif : ${a}` : "";
    });
    // Compteurs
    const c = borneCounts();
    document.getElementById("nbBornesInfo").textContent = c.total ? `Nombre de bornes (section 6) : ${borneCountText(c)}` : "Nombre de bornes : ajoutez les bornes en section 6.";
    const poe = poeCheck(), pi = document.getElementById("poeInfo");
    pi.hidden = !poe;
    if (poe) {
        pi.textContent = poe.ok ? `Ports PoE suffisants : ${poe.besoin} nécessaire${poe.besoin > 1 ? "s" : ""}, ${poe.libres} libre${poe.libres > 1 ? "s" : ""}.`
            : `Ports PoE insuffisants : ${poe.besoin} nécessaire${poe.besoin > 1 ? "s" : ""}, ${poe.libres} libre${poe.libres > 1 ? "s" : ""}. Prévoir un switch ou des injecteurs PoE.`;
        pi.classList.toggle("ko", !poe.ok);
    }
    const st = testStats();
    const cell = (v, l) => `<div class="dect-stat"><b>${v}</b><span>${l}</span></div>`;
    document.getElementById("testStats").innerHTML = cell(st.total - st.vide, "points mesurés") + cell(st.ok, "conformes") + cell(st.limite, "limites") +
        cell(st.ko, "non conformes") + (st.min !== null ? cell(`${fmtNum(st.min)} dBm`, `signal le plus faible (${pointName(st.minPoint.id)})`) : "");
    refreshSynthese(false);
    renderRappels();
}

// ============================================================
//  RAPPELS (non bloquants)
// ============================================================
function computeRappels() {
    const out = [];
    const v = (id) => String(document.getElementById(id)?.value || "").trim();
    const add = (goto, text, color = "#f0ad4e") => out.push({ goto, text, color });

    const miss = [["numero_ticket", "le numéro de ticket"], ["raison_sociale", "la raison sociale"], ["ville", "la ville"]].filter(([id]) => !v(id));
    if (miss.length) add(miss[0][0], `En-tête et client : ${miss.map(x => x[1]).join(", ")}.`);
    if (!v("ipbx")) add("ipbx", "Section 3 : la technologie de téléphonie (3CX, Wildix…).");
    if (!v("solution")) add("solution", "Section 3 : la solution DECT proposée.");
    if (!getBaieExistante()) add("nb_u_dispo", "Section 4 : baie existante ou à installer.");
    if (!D.murs.some(m => m.materiau)) add("addMurBtn", "Section 5 : aucun type de mur renseigné.");

    const all = orderedBornes();
    if (!all.length) add("addNiveauBtn", "Section 6 : aucune borne.");
    all.forEach(({ b }) => {
        const m = [];
        if (!b.etat) m.push("l'état");
        if (b.etat !== "Existante à déposer") {
            if (!findPlacement(b.id, null)) m.push("la position sur un plan");
            if (!filled(b.emplacement)) m.push("l'emplacement");
            if (!filled(b.hauteur)) m.push("la hauteur");
            if (b.raccordement === "Nouveau câble à tirer" || !b.raccordement) {
                if (!b.raccordement) m.push("le raccordement");
                if (!filled(b.metrage)) m.push("la longueur de câble");
                if (!filled(b.cheminement) && !b.passage.length && !b.sameAs && !hasTrace(b.id)) m.push("le cheminement");
            }
            if (all.length > 1 && !filled(b.rssi_sync) && !all.some(x => x.b.voisine === b.id && filled(x.b.rssi_sync))) m.push("le signal avec la borne voisine");
        }
        if (!photoStore[b.photos.emplacement]) m.push("la photo de l'emplacement");
        if (m.length) add(`borne:${b.id}`, `« ${b.nom} » : ${m.join(", ")}.`, borneColor(b));
    });

    const st = testStats();
    if (st.total - st.vide === 0) add("testStats", "Section 7 : aucun point de mesure rempli.");
    else if (st.vide) add("testStats", `Section 7 : ${st.vide} point${st.vide > 1 ? "s" : ""} sans mesure.`);
    if (!TESTS_FONCTIONNELS.some(t => D.fonc[t.k]?.res)) add("foncRoot", "Section 7 : aucun test fonctionnel rempli.");
    if (!v("avis")) add("avis", "Section 10 : la conclusion de l'audit.");
    if (!photoStore.photo_devanture) add("preview_photo_devanture", "Section 2 : la photo de la devanture.");
    return out;
}
function rappelsHtml(list) {
    return list.map(r => `
        <li>
            <span class="rappel-dot" style="background:${r.color}"></span>
            <button type="button" data-goto="${r.goto}">${escapeHtml(r.text)}</button>
        </li>`).join("");
}
function renderRappels() {
    const list = computeRappels();
    document.getElementById("rappelsBox").hidden = !list.length;
    document.getElementById("rappelsList").innerHTML = rappelsHtml(list);
}
let _rappelResolve = null;
function askRappels(list) {
    document.getElementById("rappelModalList").innerHTML = rappelsHtml(list);
    document.getElementById("rappelOverlay").classList.add("shown");
    return new Promise(resolve => { _rappelResolve = resolve; });
}
function closeRappelModal(go) {
    document.getElementById("rappelOverlay").classList.remove("shown");
    const r = _rappelResolve;
    _rappelResolve = null;
    if (r) r(!!go);
}

// ============================================================
//  MATÉRIEL À PRÉVOIR (calcul)
// ============================================================
function selText(id) {
    const v = document.getElementById(id)?.value || "";
    return v === "Autre" ? (document.getElementById(id + "_autre")?.value.trim() || "Autre") : v;
}

function fillMateriel() {
    const val = (id) => String(document.getElementById(id)?.value || "").trim();
    D.materiel = D.materiel.filter(m => !m.auto && (filled(m.designation) || filled(m.qte)));
    const manuel = D.materiel;
    D.materiel = [];
    const add = (designation, qte, unite = "u", comment = "") => {
        if (qte !== null && !(qte > 0)) return;
        addMateriel({ designation, qte: qte === null ? "" : String(qte).replace(".", ","), unite, comment, auto: true });
    };

    const poser = orderedBornes().map(x => x.b).filter(b => b.etat === "À installer");
    const solution = selText("solution");
    // Bornes groupées par modèle
    const groups = {};
    poser.forEach(b => {
        const k = `${b.role === "Répéteur" ? "Répéteur DECT" : "Borne DECT"}|${oneLine(b.modele) || solution}`;
        groups[k] = (groups[k] || 0) + 1;
    });
    Object.keys(groups).forEach(k => {
        const [type, modele] = k.split("|");
        add(type + (modele ? ` ${modele}` : ""), groups[k]);
    });
    if (val("dect_manager") === "Boîtier séparé") add("DECT manager", 1, "u", solution);
    add("Combiné DECT" + (val("modele_combine") ? ` ${val("modele_combine")}` : ""), toNum(val("nb_combines")) || 0);
    add("Chargeur supplémentaire", toNum(val("nb_chargeurs")) || 0);
    if (val("accessoires")) add("Accessoires", null, "", val("accessoires"));
    add("Injecteur PoE", poser.filter(b => b.poe === "Injecteur PoE").length);

    // Câble : bornes à installer ou à déplacer avec un nouveau câble
    const tirer = orderedBornes().map(x => x.b).filter(b => b.raccordement === "Nouveau câble à tirer" && b.etat !== "Existante à déposer");
    const parCable = {};
    tirer.forEach(b => {
        const k = b.cable || "type à préciser";
        parCable[k] = parCable[k] || { m: 0, n: 0, sans: 0 };
        const m = toNum(b.metrage);
        if (m) parCable[k].m += m; else parCable[k].sans++;
        parCable[k].n++;
    });
    Object.keys(parCable).forEach(k => {
        const c = parCable[k];
        const note = `${c.n} liaison${c.n > 1 ? "s" : ""}, sans marge` + (c.sans ? `, ${c.sans} longueur${c.sans > 1 ? "s" : ""} à mesurer` : "");
        add(`Câble réseau ${k}`, c.m || null, "m", note);
    });
    add("Prise ou connecteur RJ45 côté borne", tirer.filter(b => b.cable !== "Fibre").length);
    add("Cordon de brassage RJ45", poser.filter(b => b.raccordement && !b.raccordement.startsWith("Sans câble")).length);
    if (tirer.some(b => b.passage.includes("Goulotte à poser"))) add("Goulotte", null, "m", "Longueur à préciser");
    if (tirer.some(b => b.passage.includes("Chemin de câbles à poser"))) add("Chemin de câbles", null, "m", "Longueur à préciser");
    if (tirer.some(b => b.passage.includes("Tube IRL"))) add("Tube IRL", null, "m", "Longueur à préciser");
    const poe = poeCheck();
    if (poe && !poe.ok) add("Switch PoE ou injecteurs", null, "u", `Il manque ${poe.besoin - poe.libres} port${poe.besoin - poe.libres > 1 ? "s" : ""} PoE`);
    if (getBaieExistante() === "Non") add("Baie de brassage", 1);
    if (val("onduleur") === "À prévoir") add("Onduleur", 1);
    if (orderedBornes().some(({ b }) => b.acces === "Nacelle")) add("Location de nacelle", 1);
    if (orderedBornes().some(({ b }) => b.acces === "PIRL / échafaudage")) add("PIRL / échafaudage", 1);

    D.materiel.push(...manuel);
    if (!D.materiel.length) alert("Rien à calculer pour l'instant : indiquez l'état des bornes (« À installer ») en section 6.");
}

// ============================================================
//  SYNTHÈSE AUTOMATIQUE
// ============================================================
function lcFirst(s) {
    // « À installer » → « à installer », mais « PIRL » et « R+1 » restent tels quels
    return s && /^.[\s\p{Ll}]/u.test(s) ? s[0].toLowerCase() + s.slice(1) : (s || "");
}
function borneChemText(b) {
    const own = [b.passage.map((x, i) => i ? lcFirst(x) : x).join(", "), oneLine(b.cheminement)].filter(Boolean).join(". ");
    const ref = D.bornes[b.sameAs];
    return ref ? `identique à ${ref.nom}` + (own ? `, puis ${lcFirst(own)}` : "") : own;
}
function bornePoseText(b) {
    const f = (k) => fieldText(b, BORNE_FIELDS.find(x => x.k === k));
    return [f("pose"), b.support ? `support ${lcFirst(f("support"))}` : "", b.hauteur ? `hauteur ${f("hauteur")}` : ""].filter(Boolean).join(", ");
}
function bornePositionText(b) {
    return [[b.dist1, b.rep1, "A"], [b.dist2, b.rep2, "B"]].filter(x => filled(x[0]))
        .map(([d, r, n]) => `à ${fmtNum(d)} m ${oneLine(r) ? `du repère « ${oneLine(r)} »` : `du repère ${n}`}`).join(" et ");
}

function buildSynthese() {
    const blocks = [];
    const c = borneCounts();
    if (c.total) blocks.push(`Nombre de bornes DECT : ${borneCountText(c)}.`);
    orderedBornes().forEach(({ b }) => {
        if (isBorneEmpty(b)) return;
        const lines = [[b.nom, b.etat ? lcFirst(b.etat) : "", oneLine(b.emplacement)].filter(Boolean).join(" — ")];
        const pose = bornePoseText(b), pos = bornePositionText(b), chem = borneChemText(b);
        if (pose) lines.push(`   • Pose : ${lcFirst(pose)}${pos ? `, ${pos}` : ""}`);
        else if (pos) lines.push(`   • Position : ${pos}`);
        if (filled(b.metrage)) lines.push(`   • Câble : ${fmtNum(b.metrage)} m depuis la baie${b.cable ? ` (${b.cable})` : ""}`);
        if (chem) lines.push(`   • Cheminement : ${lcFirst(chem)}`);
        if (b.perc.length) lines.push(`   • Percements : ${b.perc.length}`);
        const v = D.bornes[b.voisine];
        if (v && (filled(b.dist_voisine) || filled(b.rssi_sync))) {
            lines.push(`   • Liaison avec ${v.nom} : ` + [filled(b.dist_voisine) ? `${fmtNum(b.dist_voisine)} m` : "", filled(b.rssi_sync) ? `${fmtNum(b.rssi_sync)} dBm` : ""].filter(Boolean).join(", ") +
                (syncVerdict(b) === "ko" ? " (insuffisant)" : ""));
        }
        blocks.push(lines.join("\n"));
    });

    const st = testStats(), n = st.total - st.vide;
    if (n) {
        const lines = [`Mesures : ${n} point${n > 1 ? "s" : ""}, dont ${st.ok} conforme${st.ok > 1 ? "s" : ""}, ${st.limite} limite${st.limite > 1 ? "s" : ""} et ${st.ko} non conforme${st.ko > 1 ? "s" : ""}.`];
        if (st.min !== null) lines.push(`   • Signal le plus faible : ${fmtNum(st.min)} dBm (${[pointName(st.minPoint.id), oneLine(st.minPoint.zone)].filter(Boolean).join(", ")})`);
        const bad = orderedPoints().filter(({ p }) => pointVerdict(p) === "ko");
        if (bad.length) lines.push(`   • À corriger : ${bad.map(({ p, n: niv }) => `${pointName(p.id)} ${oneLine(p.zone) || niveauLabel(niv)}`).join(", ")}`);
        blocks.push(lines.join("\n"));
    }
    const echecs = TESTS_FONCTIONNELS.filter(t => D.fonc[t.k]?.res === "Échec");
    if (echecs.length) blocks.push(`Tests fonctionnels en échec : ${echecs.map(t => lcFirst(t.nom)).join(", ")}.`);
    return blocks.join("\n\n");
}
function refreshSynthese(force) {
    const ta = document.getElementById("synthese_bornes");
    if (!syntheseManuel || force) ta.value = buildSynthese();
    updateSyntheseBadge();
}
function updateSyntheseBadge() {
    const badge = document.getElementById("syntheseBadge");
    badge.textContent = syntheseManuel ? "Modifiée à la main" : "Mise à jour automatique";
    badge.className = "conf-badge " + (syntheseManuel ? "ko" : "ok");
    document.getElementById("syntheseRegenBtn").style.display = syntheseManuel ? "inline-flex" : "none";
}

// ============================================================
//  NORMALISATION D'IMAGE (identique aux formulaires Couverture)
// ============================================================
async function normalizeImageFile(file, opts = {}) {
    const maxEdge = opts.maxEdge || 2000;
    const quality = opts.quality || 0.9;
    if (!file) throw new Error("no-file");

    const rawDataUrl = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = e => resolve(e.target.result);
        r.onerror = () => reject(new Error("read"));
        r.readAsDataURL(file);
    });
    const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error("decode"));
        i.src = rawDataUrl;
    });
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error("decode");
    const longest = Math.max(w, h);
    if (longest > maxEdge) {
        const r = maxEdge / longest;
        w = Math.round(w * r);
        h = Math.round(h * r);
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext("2d");
    c.fillStyle = "#FFFFFF";
    c.fillRect(0, 0, w, h);
    c.drawImage(img, 0, 0, w, h);
    const cleanDataUrl = canvas.toDataURL("image/jpeg", quality);
    return { dataUrl: cleanDataUrl, bytes: dataUrlToUint8Array(cleanDataUrl), type: "jpg", width: w, height: h };
}

function _imageErrorMessage(err) {
    if (err && err.message === "decode") {
        return "Format d'image non supporté par ce navigateur (par exemple HEIC produit par certains iPhones).\n\n" +
               "Solution : sur l'iPhone, allez dans Réglages → Appareil photo → Formats et cochez « Le plus compatible » (JPG).\n" +
               "Ou convertissez la photo en JPG/PNG avant de l'ajouter.";
    }
    if (err && err.message === "read") return "Impossible de lire ce fichier image.";
    return "Erreur lors du traitement de cette image : " + (err && err.message ? err.message : err);
}

async function processPhoto(file, key) {
    if (!file) return;
    try {
        const n = await normalizeImageFile(file);
        photoStore[key] = {
            data: n.bytes,
            type: "jpg",
            dataUrl: n.dataUrl,
            naturalWidth: n.width,
            naturalHeight: n.height,
            originalDataUrl: null,
            annotations: null,
            annotated: false
        };
        showPreview(key);
        schedule();
    } catch (err) {
        console.error("Erreur photo :", err);
        alert(_imageErrorMessage(err));
    }
}

function dataUrlToUint8Array(dataUrl) {
    const binary = atob(dataUrl.split(",")[1] || "");
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

async function _renormalizeDataUrl(dataUrl, maxEdge = 2000, quality = 0.9) {
    const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error("decode"));
        i.src = dataUrl;
    });
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error("decode");
    const longest = Math.max(w, h);
    if (longest > maxEdge) {
        const r = maxEdge / longest;
        w = Math.round(w * r);
        h = Math.round(h * r);
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext("2d");
    c.fillStyle = "#FFFFFF";
    c.fillRect(0, 0, w, h);
    c.drawImage(img, 0, 0, w, h);
    const cleanDataUrl = canvas.toDataURL("image/jpeg", quality);
    return { dataUrl: cleanDataUrl, bytes: dataUrlToUint8Array(cleanDataUrl), type: "jpg", width: w, height: h };
}

// ============================================================
//  COLLECTE / APPLICATION DES DONNÉES (export, import, autosave)
// ============================================================
const VERSION = "dect-v1";

function collectFormData() {
    const data = {
        version: VERSION,
        exportedAt: new Date().toISOString(),
        fields: {}, radios: {}, checkboxes: {}, multis: {}, galleries: {},
        baieConformeManuel, syntheseManuel,
        dect: JSON.parse(JSON.stringify(D)),
        photos: {}
    };
    // Champs fixes (les fiches n'ont pas d'id : elles sont dans « dect »)
    document.querySelectorAll("input[id], textarea[id], select[id]").forEach(el => {
        if (["file", "radio", "password"].includes(el.type)) return;
        if (el.closest("#editorOverlay, #loginOverlay")) return;
        if (el.type === "checkbox") data.checkboxes[el.id] = el.checked;
        else data.fields[el.id] = el.value;
    });
    document.querySelectorAll('input[type="radio"]:checked').forEach(el => { if (el.name) data.radios[el.name] = el.value; });
    document.querySelectorAll("[data-multi]").forEach(g => { data.multis[g.dataset.multi] = multiVals(g.dataset.multi); });
    Object.keys(GALLERIES).forEach(kind => {
        data.galleries[kind] = [...document.querySelectorAll(`#${GALLERIES[kind].containerId} .cheminement-item`)].map(item => ({
            idx: item.dataset.idx, comment: item.querySelector(".cheminement-comment")?.value || ""
        }));
    });
    Object.keys(photoStore).forEach(k => {
        const p = photoStore[k];
        data.photos[k] = { type: p.type, dataUrl: p.dataUrl, originalDataUrl: p.originalDataUrl || null, annotations: p.annotations || null, annotated: !!p.annotated };
    });
    return data;
}
function multiVals(name) {
    return [...document.querySelectorAll(`[data-multi="${name}"] input:checked`)].map(i => i.value);
}

// Remet les fiches importées au format actuel (champs ajoutés depuis, références cassées)
function normalizeState(w) {
    const s = newState();
    if (!w || typeof w !== "object") return s;
    Object.assign(s.seq, w.seq || {});
    const arr = (x) => Array.isArray(x) ? x : [];
    const withPhoto = (o, k, p) => { if (!o[k]) o[k] = `${p}_x${o.id}`; return o; };
    Object.values(w.bornes || {}).forEach(b => {
        if (!b || !b.id) return;
        const o = Object.assign(blankFields(BORNE_FIELDS), { nom: "", nomManuel: false, colorIdx: 0, collapsed: false }, b);
        o.photos = Object.assign({}, b.photos);
        BORNE_PHOTOS.forEach(p => { if (!o.photos[p.k]) o.photos[p.k] = `bph_x${b.id}_${p.k}`; });
        o.chem = arr(b.chem);
        o.perc = arr(b.perc).map(i => Object.assign(blankFields(PERC_FIELDS), { comment: "" }, i));
        BORNE_FIELDS.filter(f => f.type === "multi").forEach(f => { o[f.k] = arr(o[f.k]); });
        s.bornes[b.id] = o;
    });
    Object.values(w.points || {}).forEach(p => {
        if (p && p.id) s.points[p.id] = withPhoto(Object.assign(blankFields(POINT_FIELDS), p), "photo", "ppt");
    });
    s.niveaux = arr(w.niveaux).map(n => Object.assign(blankFields(NIVEAU_FIELDS), n, {
        plans: arr(n.plans), bornes: arr(n.bornes).filter(id => s.bornes[id]), points: arr(n.points).filter(id => s.points[id])
    }));
    s.murs = arr(w.murs).map(m => withPhoto(Object.assign(blankFields(MUR_FIELDS), m), "photo", "mur"));
    s.materiel = arr(w.materiel);
    s.fonc = w.fonc && typeof w.fonc === "object" ? w.fonc : {};
    return s;
}

async function applyFormData(data) {
    if (!data || typeof data !== "object") return;
    Object.entries(data.fields || {}).forEach(([id, v]) => {
        const el = document.getElementById(id);
        if (el && el.type !== "file" && el.closest(".container")) el.value = v;
    });
    Object.entries(data.checkboxes || {}).forEach(([id, v]) => {
        const el = document.getElementById(id);
        if (el && el.type === "checkbox" && el.closest(".container")) el.checked = !!v;
    });
    document.querySelectorAll('.container input[type="radio"]').forEach(el => { el.checked = (data.radios || {})[el.name] === el.value; });
    document.querySelectorAll("[data-multi]").forEach(g => {
        const vals = (data.multis || {})[g.dataset.multi] || [];
        g.querySelectorAll("input").forEach(i => { i.checked = vals.includes(i.value); });
    });
    baieConformeManuel = !!data.baieConformeManuel;
    syntheseManuel = !!data.syntheseManuel && data.version === VERSION;

    // Photos d'abord : les fiches s'affichent ensuite avec leurs photos
    Object.keys(photoStore).forEach(k => delete photoStore[k]);
    await Promise.all(Object.entries(data.photos || {}).map(async ([k, p]) => {
        if (!p || !p.dataUrl) return;
        const extra = { originalDataUrl: p.originalDataUrl || null, annotations: p.annotations || null, annotated: !!p.annotated };
        try {
            const n = await _renormalizeDataUrl(p.dataUrl);
            photoStore[k] = { data: n.bytes, type: "jpg", dataUrl: n.dataUrl, naturalWidth: n.width, naturalHeight: n.height, ...extra };
        } catch (err) {
            console.warn("Photo illisible (" + k + ") :", err);
        }
    }));

    Object.keys(GALLERIES).forEach(kind => {
        document.getElementById(GALLERIES[kind].containerId).innerHTML = "";
        galleryCounters[kind] = 0;
        ((data.galleries || {})[kind] || []).forEach(it => addGalleryItem(kind, it));
    });
    Object.keys(FIXED_PHOTOS).forEach(showPreview);

    D = normalizeState(data.dect);
    if (!D.niveaux.length) addNiveau();

    applyBlocageVisibility(isBlocageEnabled());
    applyConditionals();
    applyAutre();
    updateConfBadge();
    renderAll();
}

// ---------- EXPORT / IMPORT JSON ----------
function safeFileName(s) {
    return String(s || "Site").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "_");
}
function baseFileName() {
    return `Audit_DECT_${safeFileName(document.getElementById("raison_sociale").value)}_${document.getElementById("date_audit").value}`;
}
window.buildJsonBlob = () => new Blob([JSON.stringify(collectFormData(), null, 2)], { type: "application/json" });

window.exportJSON = function () {
    try {
        saveAs(window.buildJsonBlob(), `${baseFileName()}.json`);
    } catch (err) {
        console.error("Erreur export JSON :", err);
        alert("Impossible d'exporter le formulaire.");
    }
};

window.importJSON = function (event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const data = JSON.parse(e.target.result);
            if (data.version !== VERSION &&
                !confirm("Ce fichier ne vient pas du formulaire Audit DECT.\nSeuls les champs communs (en-tête, client, baie…) seront repris.\n\nImporter quand même ?")) return;
            await applyFormData(data);
            schedule();
            alert("Données importées.");
        } catch (err) {
            console.error("Erreur import JSON :", err);
            alert("Le fichier n'est pas un export valide.");
        } finally {
            event.target.value = "";
        }
    };
    reader.readAsText(file);
};

// ============================================================
//  GÉNÉRATION DU RAPPORT WORD
// ============================================================
window.generateDocument = async function () {
    refreshDerived();
    const missing = computeRappels();
    if (missing.length && !(await askRappels(missing))) return;

    const btn = document.getElementById("btnGenerateWord");
    const status = document.getElementById("status");
    btn.disabled = true;
    btn.textContent = "Génération…";
    status.textContent = "Génération du rapport Word…";
    status.className = "status loading";
    try {
        saveAs(await window.buildReportBlob(), `${baseFileName()}.docx`);
        status.textContent = "Rapport Word généré.";
        status.className = "status success";
    } catch (err) {
        console.error("Erreur génération Word :", err);
        status.textContent = "Erreur lors de la génération : " + (err.message || err);
        status.className = "status error";
    } finally {
        btn.disabled = false;
        btn.textContent = "Générer le rapport Word";
    }
};

// Construit le Word en mémoire (téléchargement ET envoi au serveur)
window.buildReportBlob = async function () {
    refreshDerived();
    await rerenderMarkerPhotos();   // noms et mesures à jour sur les plans

    const {
        Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, Header, Footer,
        AlignmentType, WidthType, BorderStyle, VerticalAlign, ShadingType, HeadingLevel, PageNumber
    } = window.docx;

    const W = 9360;   // largeur utile (twips)
    const val = (id) => String(document.getElementById(id)?.value || "").trim();
    const num = (id, unit) => val(id) ? fmtNum(val(id)) + (unit ? ` ${unit}` : "") : "";
    const multi = (name) => multiVals(name).join(", ");
    const hex = (c) => String(c || "").replace("#", "").toUpperCase();
    const dateFr = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split("-").reverse().join("/") : s;

    // ---------- helpers de style ----------
    const line = (color, size = 4) => ({ style: BorderStyle.SINGLE, size, color });
    const box = (b) => ({ top: b, bottom: b, left: b, right: b });
    const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
    const grid = box(line(COLOR_BORDER));
    const run = (text, o = {}) => new TextRun(Object.assign({ text, size: 20, font: "Calibri" }, o));
    const P = (text, o = {}) => new Paragraph({
        alignment: o.align, spacing: o.spacing || { before: 60, after: 60 }, keepNext: !!o.keepNext,
        children: [run(text || "", { bold: o.bold, italics: o.italics, size: o.size || 20, color: o.color || "000000" })]
    });
    const spacer = (h = 80) => P("", { spacing: { before: h, after: h }, size: 8 });
    const note = (t) => P(t, { italics: true, size: 18, color: "666666" });

    const heading = (level, text, extra = []) => {
        const H = {
            1: { size: 28, color: COLOR_TITLE, before: 360, after: 120, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: COLOR_TITLE, space: 4 } } },
            2: { size: 24, color: COLOR_TITLE, before: 280, after: 100 },
            3: { size: 22, color: COLOR_SUBTITLE, before: 220, after: 80 }
        }[level];
        return new Paragraph({
            heading: { 1: HeadingLevel.HEADING_1, 2: HeadingLevel.HEADING_2, 3: HeadingLevel.HEADING_3 }[level],
            spacing: { before: H.before, after: H.after }, keepNext: true, keepLines: true, border: H.border,
            children: [...extra, run(text, { bold: true, size: H.size, color: H.color })]
        });
    };

    const cell = (text, width, o = {}) => new TableCell({
        width: { size: width, type: WidthType.DXA }, columnSpan: o.span, verticalAlign: VerticalAlign.CENTER,
        shading: o.fill ? { fill: o.fill, type: ShadingType.CLEAR, color: "auto" } : undefined,
        margins: { top: o.pad ?? 70, bottom: o.pad ?? 70, left: 110, right: 110 }, borders: grid,
        children: String(text == null ? "" : text).split("\n").map(t => new Paragraph({
            keepNext: !!o.keepNext, alignment: o.align,
            children: [run(t, { bold: !!o.bold, color: o.color || "000000", size: o.size || 19 })]
        }))
    });
    const label = (text, width, o = {}) => cell(text, width, Object.assign({ fill: COLOR_TABLE_LABEL, bold: true }, o));
    const table = (widths, rows) => new Table({ width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: widths, rows });

    // Tableau « libellé / valeur » sur 2 colonnes. Une ligne : [libellé, valeur, { full, color, need }].
    // Les valeurs vides sont omises, sauf need : « Non renseigné ».
    const kv = (items) => {
        const w = [1950, 2730, 1950, 2730];
        const list = items.filter(i => i && (filled(i[1]) || (i[2] && i[2].need)));
        if (!list.length) return null;
        const v = (i, width, span) => filled(i[1])
            ? cell(i[1], width, { span, bold: i[2]?.bold, color: i[2]?.color })
            : cell("Non renseigné", width, { span, color: "888888" });
        const rows = [];
        const push = (children) => rows.push(new TableRow({ cantSplit: true, children }));
        for (let i = 0; i < list.length; i++) {
            const a = list[i], b = list[i + 1];
            const wide = (x) => x[2]?.full || String(x[1]).length > 70;
            if (wide(a) || !b || wide(b)) push([label(a[0], w[0]), v(a, w[1] + w[2] + w[3], 3)]);
            else { push([label(a[0], w[0]), v(a, w[1]), label(b[0], w[2]), v(b, w[3])]); i++; }
        }
        return table(w, rows);
    };
    // Tableau à en-tête répété
    const dataTable = (widths, head, rows) => table(widths, [
        new TableRow({ cantSplit: true, tableHeader: true, children: head.map((h, i) => label(h, widths[i], { size: 17 })) }),
        ...rows.map(r => new TableRow({
            cantSplit: true,
            children: r.map((c, i) => Array.isArray(c) ? cell(c[0], widths[i], Object.assign({ size: 17 }, c[1])) : cell(c, widths[i], { size: 17 }))
        }))
    ]);
    const textBlock = (title, text) => table([W], [
        new TableRow({ cantSplit: true, children: [label(title, W, { keepNext: true })] }),
        new TableRow({ children: [cell(text, W, { pad: 130 })] })
    ]);

    // ---------- photos ----------
    const dims = (photo, maxW, maxH) => {
        const w = photo.naturalWidth || 4, h = photo.naturalHeight || 3, r = Math.min(maxW / w, maxH / h);
        return { width: Math.max(1, Math.round(w * r)), height: Math.max(1, Math.round(h * r)) };
    };
    const photoLine = line(COLOR_PHOTO_BORDER, 6);
    const photoTitle = (t, width) => new TableCell({
        width: { size: width, type: WidthType.DXA }, shading: { fill: COLOR_PHOTO_BG, type: ShadingType.CLEAR, color: "auto" },
        margins: { top: 70, bottom: 70, left: 120, right: 120 }, verticalAlign: VerticalAlign.CENTER, borders: box(photoLine),
        children: [new Paragraph({ keepNext: true, children: [run(t, { bold: true, color: COLOR_TITLE })] })]
    });
    const photoBody = (it, width, maxW, maxH) => new TableCell({
        width: { size: width, type: WidthType.DXA }, margins: { top: 120, bottom: 120, left: 80, right: 80 },
        verticalAlign: VerticalAlign.CENTER, borders: box(photoLine),
        children: [
            new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new ImageRun({ data: photoStore[it.key].data, transformation: dims(photoStore[it.key], maxW, maxH), type: photoStore[it.key].type })]
            }),
            ...(filled(it.comment) ? [new Paragraph({ spacing: { before: 80 }, children: [run(oneLine(it.comment), { italics: true, size: 18 })] })] : [])
        ]
    });
    const blankCell = (width) => new TableCell({ width: { size: width, type: WidthType.DXA }, borders: box(none), children: [new Paragraph({ children: [] })] });
    const children = [];
    // Un tableau vide (null) est ignoré avec l'espace qui le suit, pour garder le titre collé à la suite
    const push = (...els) => els.forEach((e, i) => { if (e && !(i > 0 && els[i - 1] === null)) children.push(e); });

    // Photos deux par deux ; les photos absentes sont ignorées
    const pushPhotos = (items) => {
        const list = items.filter(i => i.key && photoStore[i.key]);
        for (let i = 0; i < list.length; i += 2) {
            const pair = list.slice(i, i + 2), w = W / 2;
            push(table([w, w], [
                new TableRow({ cantSplit: true, children: [photoTitle(pair[0].title, w), pair[1] ? photoTitle(pair[1].title, w) : blankCell(w)] }),
                new TableRow({ cantSplit: true, children: [photoBody(pair[0], w, 292, 330), pair[1] ? photoBody(pair[1], w, 292, 330) : blankCell(w)] })
            ]), spacer(40));
        }
        return list.length;
    };
    const pushPlan = (title, key, comment) => push(table([W], [
        new TableRow({ cantSplit: true, children: [photoTitle(title, W)] }),
        new TableRow({ cantSplit: true, children: [photoBody({ key, comment }, W, 600, 640)] })
    ]));
    const gallery = (kind) => [...document.querySelectorAll(`#${GALLERIES[kind].containerId} .cheminement-item`)]
        .filter(i => photoStore[i.dataset.photoKey])
        .map((i, n) => ({ title: `${GALLERIES[kind].label} ${n + 1}`, key: i.dataset.photoKey, comment: i.querySelector(".cheminement-comment")?.value || "" }));
    const verdictCell = (v) => v ? [VERDICTS[v].label, { bold: true, color: hex(VERDICTS[v].hex) }] : "—";
    const fieldRows = (o, fields) => fields.map(f => [f.label.replace(/ \((m|dBm|%|cm|mm|m²|dB)\)$/, ""), fieldText(o, f), { full: f.full }]);

    // ============================================================
    //  CONTENU
    // ============================================================
    push(new Table({
        width: { size: W, type: WidthType.DXA }, columnWidths: [W],
        rows: [new TableRow({ children: [new TableCell({
            width: { size: W, type: WidthType.DXA }, shading: { fill: COLOR_TITLE, type: ShadingType.CLEAR, color: "auto" },
            margins: { top: 240, bottom: 80, left: 200, right: 200 }, borders: grid,
            children: [
                new Paragraph({ alignment: AlignmentType.CENTER, children: [run("RAPPORT D'AUDIT - TÉLÉPHONIE SANS FIL DECT", { bold: true, size: 32, color: COLOR_WHITE })] }),
                new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 60, after: 240 }, children: [run(bannerText("│"), { size: 22, color: COLOR_WHITE })] })
            ]
        })] })]
    }), spacer());

    // === L'ESSENTIEL ===
    const counts = borneCounts(), st = testStats(), nPts = st.total - st.vide;
    const avis = val("avis");
    const avisColor = { "Couverture conforme": VERDICTS.ok.hex, "Couverture non conforme": VERDICTS.ko.hex }[avis] || VERDICTS.limite.hex;
    const metres = orderedBornes().map(x => x.b).filter(b => b.raccordement === "Nouveau câble à tirer").reduce((a, b) => a + (toNum(b.metrage) || 0), 0);
    push(kv([
        ["Site", [val("raison_sociale"), val("ville")].filter(Boolean).join(", "), { full: true, bold: true }],
        ["Conclusion", avis, { full: true, need: true, bold: true, color: avis ? hex(avisColor) : undefined }],
        ["Téléphonie", selText("ipbx")],
        ["Solution DECT", selText("solution")],
        ["Nombre de bornes", counts.total ? borneCountText(counts) : "", { full: true }],
        ["Points mesurés", nPts ? `${nPts} : ${st.ok} conforme${st.ok > 1 ? "s" : ""}, ${st.limite} limite${st.limite > 1 ? "s" : ""}, ${st.ko} non conforme${st.ko > 1 ? "s" : ""}` : "", { full: true }],
        ["Signal le plus faible", st.min !== null ? `${fmtNum(st.min)} dBm (${pointName(st.minPoint.id)})` : ""],
        ["Câble à tirer", metres ? `${fmtNum(Math.round(metres * 10) / 10)} m` : ""]
    ]));

    // === 1. INFORMATIONS GÉNÉRALES ===
    push(heading(1, "1.   Informations générales"));
    push(kv([
        ["Numéro de ticket", val("numero_ticket"), { need: true }],
        ["OT / Référence commande", val("numero_ot")],
        ["Numéro de dossier", val("numero_dossier")],
        ["Date d'intervention", dateFr(val("date_audit"))],
        ["Technicien / Intervenant", val("auditeur"), { need: true }],
        ["Raison sociale", val("raison_sociale"), { need: true }],
        ["Adresse", [val("adresse"), [val("code_postal"), val("ville")].filter(Boolean).join(" ")].filter(Boolean).join(", "), { full: true, need: true }],
        ["Horaire d'ouverture", val("horaire")],
        ["Procédure d'accès", val("procedure_acces")],
        ["Téléphone du site", val("tel_site")],
        ["Contact sur site", [val("contact_nom"), val("contact_fonction")].filter(Boolean).join(", ")],
        ["Téléphone du contact", val("contact_tel")],
        ["Mail du contact", val("contact_mail")]
    ]));

    // === 2. BESOIN ET SITE ===
    push(heading(1, "2.   Besoin et site"));
    push(kv([
        ["Objet de l'audit", selText("type_audit"), { full: true, need: true }],
        ["Type de site", selText("type_site")],
        ["Surface à couvrir", num("surface_site", "m²")],
        ["Nombre de bâtiments", num("nb_batiments")],
        ["Nombre de niveaux", num("nb_niveaux")],
        ["Utilisateurs DECT", num("nb_utilisateurs")],
        ["Appels simultanés (max)", num("appels_simultanes")],
        ["Zones à couvrir", val("zones_couvrir"), { full: true }],
        ["Zones particulières", multi("zones_particulieres"), { full: true }],
        ["Contraintes d'usage", multi("contraintes_usage"), { full: true }],
        ["Problèmes signalés", val("zones_sans_reseau"), { full: true }]
    ]), spacer(40));
    pushPhotos([{ title: "Devanture", key: "photo_devanture" }]);

    // === 3. TÉLÉPHONIE ===
    push(heading(1, "3.   Téléphonie et solution DECT"), heading(3, "3.1   Téléphonie"));
    push(kv([
        ["Technologie / IPBX", selText("ipbx"), { need: true, bold: true }],
        ["Version / licence", val("ipbx_version")],
        ["Hébergement", val("ipbx_hebergement")],
        ["SBC / passerelle", val("ipbx_sbc")],
        ["Opérateur (trunk SIP)", val("operateur_sip")],
        ["Configuration des bornes", val("provisioning")],
        ["Contact téléphonie", val("contact_telephonie"), { full: true }]
    ]), spacer(40));
    pushPhotos(gallery("telephonie"));

    push(heading(3, "3.2   DECT existant"));
    const existant = radioVal("dect_existant");
    push(kv([
        ["Installation existante", existant, { need: true }],
        ...(existant === "Oui" ? [
            ["Marque et modèle", val("ex_marque")],
            ["Bornes en place", num("ex_nb_bornes")],
            ["Combinés en service", num("ex_nb_combines")],
            ["Modèle des combinés", val("ex_combines")],
            ["Devenir", val("ex_devenir")],
            ["Défauts constatés", multi("ex_problemes"), { full: true }],
            ["Détails", val("ex_details"), { full: true }]
        ] : [])
    ]), spacer(40));
    if (existant === "Oui") pushPhotos(gallery("dect_existant"));

    push(heading(3, "3.3   Solution proposée"));
    push(kv([
        ["Marque et modèle", selText("solution"), { need: true, bold: true }],
        ["Architecture", val("architecture")],
        ["DECT manager", val("dect_manager")],
        ["Synchronisation", val("synchro")],
        ["Nombre de bornes", counts.total ? borneCountText(counts) : "", { full: true, need: true }],
        ["Combinés à fournir", [num("nb_combines"), val("modele_combine")].filter(Boolean).join(" x ")],
        ["Chargeurs supplémentaires", num("nb_chargeurs")],
        ["Accessoires", val("accessoires")]
    ]));

    // === 4. BAIE ET RÉSEAU ===
    push(heading(1, "4.   Baie de brassage et réseau"));
    const baie = getBaieExistante(), conf = radioVal("baie_conforme");
    push(kv([
        ["Baie sur site", baie === "Oui" ? "Oui" : (baie === "Non" ? "Non, baie à installer" : ""), { need: true }],
        ...(baie === "Oui" ? [
            ["Baie conforme", conf, { bold: true, color: conf === "Oui" ? hex(VERDICTS.ok.hex) : hex(VERDICTS.ko.hex) }],
            ["U disponibles", num("nb_u_dispo")],
            ["Prises électriques libres", num("nb_prises_baie")]
        ] : []),
        ...(baie === "Non" ? [["Emplacement proposé", val("emplacement_baie"), { full: true }]] : []),
        ["Commentaire", val("commentaire_baie"), { full: true }]
    ]), spacer(40));
    const poe = poeCheck();
    push(kv([
        ["Switch", val("switch_modele")],
        ["Ports libres", num("ports_libres")],
        ["Ports PoE libres", num("ports_poe_libres")],
        ["Ports PoE nécessaires", poe ? `${poe.besoin} : ${poe.ok ? "suffisant" : "insuffisant"}` : (counts.poe ? String(counts.poe) : ""), { bold: true, color: poe ? hex(VERDICTS[poe.ok ? "ok" : "ko"].hex) : undefined }],
        ["Norme PoE", val("poe_norme")],
        ["Puissance PoE disponible", num("budget_poe", "W")],
        ["VLAN voix", val("vlan_voix")],
        ["Adressage des bornes", val("adressage")],
        ["Priorité voix (QoS)", val("qos")],
        ["Câblage en place", val("cat_cablage")],
        ["Onduleur", val("onduleur")],
        ["Accès Internet", val("acces_internet")]
    ]), spacer(40));
    pushPhotos([
        ...(baie === "Oui" ? [{ title: "Baie ouverte", key: "photo_baie_ouverte" }, ...gallery("baie_fermee")] : []),
        ...(baie === "Non" ? [{ title: "Emplacement prévu pour la baie", key: "photo_emplacement_baie" }, { title: "Prise électrique de la baie", key: "photo_prise_baie" }] : []),
        { title: "Switch et ports disponibles", key: "photo_switch" }
    ]);

    // === 5. BÂTIMENT ===
    push(heading(1, "5.   Bâtiment, murs et environnement radio"));
    push(kv([
        ["Construction", selText("type_construction"), { need: true }],
        ["Planchers", selText("type_plancher")],
        ["Obstacles", multi("obstacles"), { full: true }],
        ["Perturbations", multi("perturbations"), { full: true }],
        ["Autres bornes DECT détectées", num("dect_voisins")],
        ["Commentaire", val("commentaire_batiment"), { full: true }]
    ]));
    const murs = D.murs.filter(m => photoStore[m.photo] || MUR_FIELDS.some(f => filled(m[f.k])));
    if (murs.length) {
        const f = (k) => MUR_FIELDS.find(x => x.k === k);
        push(heading(3, "5.1   Types de murs, cloisons et planchers"));
        push(dataTable([560, 2250, 1350, 1750, 900, 1450, 1100],
            ["N°", "Localisation", "Paroi", "Matériau", "Épaisseur", "Affaiblissement", "Perçage"],
            murs.map((m, i) => [
                `M${i + 1}`, fieldText(m, f("localisation")) + (filled(m.remarque) ? `\n${oneLine(m.remarque)}` : ""), fieldText(m, f("paroi")), fieldText(m, f("materiau")), fieldText(m, f("epaisseur")),
                filled(m.perte) ? `${fmtNum(m.perte)} dB mesurés` : (MATERIAUX[m.materiau] ? `${MATERIAUX[m.materiau]} (indicatif)` : "—"),
                fieldText(m, f("percable"))
            ])));
        push(note("Les valeurs indicatives viennent du guide de déploiement Yealink W80. La mesure sur place fait foi."));
        pushPhotos(murs.map((m, i) => ({ title: `M${i + 1}${m.materiau ? ` : ${fieldText(m, f("materiau"))}` : ""}`, key: m.photo, comment: m.localisation })));
    }
    const env = gallery("environnement");
    if (env.length) { push(heading(3, "5.2   Obstacles et environnement")); pushPhotos(env); }

    // === 6. BORNES ===
    push(heading(1, "6.   Bornes DECT : plans, positions et cheminements"));
    const bornes = orderedBornes().filter(({ b }) => !isBorneEmpty(b));
    const F = (b, k) => fieldText(b, BORNE_FIELDS.find(x => x.k === k));
    if (!bornes.length) push(note("Aucune borne renseignée."));
    else {
        push(heading(3, "6.1   Récapitulatif"));
        push(dataTable([300, 1650, 950, 1350, 1960, 900, 900, 1350],
            ["", "Borne", "Niveau", "État", "Emplacement", "Hauteur", "Câble", "Alimentation"],
            bornes.map(({ b, n }) => [["", { fill: hex(borneColor(b)) }], [b.nom, { bold: true }], niveauLabel(n), b.etat || "—", oneLine(b.emplacement) || "—", F(b, "hauteur") || "—", F(b, "metrage") || "—", b.poe || "—"])));
        const liens = bornes.filter(({ b }) => D.bornes[b.voisine]);
        if (liens.length) {
            push(heading(3, "6.2   Distances et signal entre les bornes"));
            push(dataTable([2000, 2000, 1000, 1000, 950, 1310, 1100],
                ["Borne", "Borne voisine", "Distance", "Signal", "Trame", "Murs traversés", "Résultat"],
                liens.map(({ b }) => [[b.nom, { bold: true }], D.bornes[b.voisine].nom, F(b, "dist_voisine") || "—", F(b, "rssi_sync") || "—", F(b, "qual_sync") || "—", F(b, "murs_traverses") || "—",
                    (() => { const v = syncVerdict(b); return v ? [v === "ok" ? "Suffisant" : "Insuffisant", { bold: true, color: hex(VERDICTS[v].hex) }] : "—"; })()])));
            if (seuil("seuil_sync") !== null) push(note(`Signal minimum retenu entre deux bornes : ${fmtNum(val("seuil_sync"))} dBm.`));
        }
    }

    const levels = D.niveaux.filter(n => n.plans.some(p => photoStore[p.key]) || NIVEAU_FIELDS.some(f => filled(n[f.k])) || bornes.some(x => x.n.id === n.id));
    levels.forEach((n) => {
        push(heading(2, `Niveau : ${niveauLabel(n)}`));
        push(kv(fieldRows(n, NIVEAU_FIELDS)), spacer(40));
        n.plans.filter(p => photoStore[p.key]).forEach(p => {
            pushPlan(planLabel(p.key), p.key, p.comment);
            const owners = planOwners(p.key), pts = planHasPoints(p.key);
            if (owners.length || pts) {
                push(spacer(20), table([500, W - 500], [
                    ...owners.map(id => {
                        const o = window.DectBridge.getOwner(id);
                        const nom = id === "commun" ? `${COMMUN.nom} (gris) : tronçon partagé par plusieurs bornes` : `${o.nom} (${borneColorName(D.bornes[id]).toLowerCase()})`;
                        return new TableRow({ cantSplit: true, children: [cell("", 500, { fill: hex(o.color), pad: 30 }), cell(nom, W - 500, { pad: 30 })] });
                    }),
                    ...(pts ? [new TableRow({ cantSplit: true, children: [cell("P", 500, { pad: 30, bold: true, align: AlignmentType.CENTER }), cell("Points de mesure : vert conforme, orange limite, rouge non conforme", W - 500, { pad: 30 })] })] : [])
                ]));
            }
            push(spacer(40));
        });

        bornes.filter(x => x.n.id === n.id).forEach(({ b }) => {
            push(heading(3, b.nom, [run("● ", { bold: true, size: 26, color: hex(borneColor(b)) })]));
            const skip = new Set(["sameAs", "passage", "cheminement", "dist1", "rep1", "dist2", "rep2", "voisine", "dist_voisine", "rssi_sync", "qual_sync", "murs_traverses", "remarque"]);
            const rows = [["Couleur sur les plans", borneColorName(b)], ...fieldRows(b, BORNE_FIELDS.filter(f => !skip.has(f.k)))];
            const pl = findPlacement(b.id, null), v = D.bornes[b.voisine], sv = syncVerdict(b);
            const posi = bornePositionText(b), chem = borneChemText(b);
            rows.push(["Position", posi ? posi[0].toUpperCase() + posi.slice(1) : "", { full: true }]);
            rows.push(["Plan", pl ? pl.label : "Borne non posée sur un plan", { full: true }]);
            rows.push(["Borne voisine", v || filled(b.rssi_sync) ? [v ? v.nom : "", F(b, "dist_voisine"), F(b, "rssi_sync"), F(b, "qual_sync") ? `trame ${F(b, "qual_sync")}` : "", sv ? (sv === "ok" ? "signal suffisant" : "signal insuffisant") : ""].filter(Boolean).join(", ") : "", { full: true }]);
            rows.push(["Murs traversés", F(b, "murs_traverses"), { full: true }]);
            rows.push(["Cheminement", chem ? chem[0].toUpperCase() + chem.slice(1) : "", { full: true, need: b.raccordement === "Nouveau câble à tirer" }]);
            b.perc.forEach((p, i) => rows.push([`Percement ${i + 1}`, [...PERC_FIELDS.map(f => f.k === "epaisseur" && filled(p[f.k]) ? `épaisseur ${fieldText(p, f)}` : (f.k === "diametre" && filled(p[f.k]) ? `diamètre ${fieldText(p, f)}` : fieldText(p, f))), oneLine(p.comment)].filter(Boolean).join(", ") || "Voir photo", { full: true }]));
            rows.push(["Remarques", b.remarque, { full: true }]);
            push(kv(rows), spacer(40));
            pushPhotos([
                ...BORNE_PHOTOS.map(p => ({ title: p.label, key: b.photos[p.k] })),
                ...b.chem.map((i, k) => ({ title: `Cheminement ${k + 1}`, key: i.key, comment: i.comment })),
                ...b.perc.map((i, k) => ({ title: `Percement ${k + 1}`, key: i.key, comment: i.comment }))
            ]);
        });
    });

    // === 7. TESTS ===
    push(heading(1, "7.   Résultats des tests"), heading(3, "7.1   Conditions de mesure"));
    push(kv([
        ["Méthode", selText("test_methode"), { full: true }],
        ["Matériel de mesure", val("test_materiel")],
        ["Hauteur de la borne de test", num("test_hauteur", "m")],
        ["Site pendant les mesures", val("test_conditions")],
        ["Seuils retenus", `Bon à partir de ${fmtNum(val("seuil_bon"))} dBm, minimum ${fmtNum(val("seuil_min"))} dBm, qualité de trame minimum ${fmtNum(val("seuil_qualite"))} %`, { full: true }]
    ]), spacer(40));
    pushPhotos(gallery("tests"));

    const isPointEmpty = (p) => !pointVerdict(p) && !photoStore[p.photo] && !POINT_FIELDS.some(f => f.k !== "borne" && filled(p[f.k]));
    const pts = orderedPoints().filter(({ p }) => !isPointEmpty(p));
    push(heading(3, "7.2   Points de mesure"));
    if (!pts.length) push(note("Aucun point de mesure renseigné."));
    else {
        const PF = (p, k) => fieldText(p, POINT_FIELDS.find(x => x.k === k));
        push(dataTable([520, 1900, 1480, 860, 900, 740, 960, 940, 1060],
            ["N°", "Niveau et zone", "Borne reçue", "Distance", "Signal", "Trame", "Voix", "Passage", "Résultat"],
            pts.map(({ p, n }) => [
                [pointName(p.id), { bold: true }],
                [niveauLabel(n), oneLine(p.zone)].filter(Boolean).join(", ") + (filled(p.remarque) ? `\n${oneLine(p.remarque)}` : ""),
                PF(p, "borne") || "—", PF(p, "distance") || "—", PF(p, "rssi") || "—", PF(p, "qualite") || "—", p.voix || "—", p.handover || "—", verdictCell(pointVerdict(p))
            ])));
        if (nPts) push(P(`Bilan : ${st.ok} conforme${st.ok > 1 ? "s" : ""}, ${st.limite} limite${st.limite > 1 ? "s" : ""}, ${st.ko} non conforme${st.ko > 1 ? "s" : ""} sur ${nPts} point${nPts > 1 ? "s" : ""}.` + (st.moy !== null ? ` Signal moyen : ${fmtNum(st.moy)} dBm.` : ""), { bold: true }));
        push(note("Le résultat d'un point est celui du critère le plus mauvais : signal, trame, voix ou passage d'une borne à l'autre."));
        pushPhotos(pts.map(({ p }) => ({ title: `${pointName(p.id)}${p.zone ? ` : ${oneLine(p.zone)}` : ""}`, key: p.photo })));
    }
    const fonc = TESTS_FONCTIONNELS.filter(t => D.fonc[t.k] && (filled(D.fonc[t.k].res) || filled(D.fonc[t.k].comment)));
    push(heading(3, "7.3   Tests fonctionnels"));
    if (!fonc.length) push(note("Aucun test fonctionnel renseigné."));
    else push(dataTable([4200, 1500, 3660], ["Test", "Résultat", "Remarque"], fonc.map(t => {
        const r = D.fonc[t.k], c = { "Réussi": "ok", "Échec": "ko" }[r.res];
        return [t.nom, [r.res || "—", c ? { bold: true, color: hex(VERDICTS[c].hex) } : {}], oneLine(r.comment)];
    })));
    if (val("commentaire_tests")) push(spacer(40), textBlock("Commentaire sur les tests", val("commentaire_tests")));

    // === 8. MATÉRIEL ET TRAVAUX ===
    push(heading(1, "8.   Matériel et travaux"));
    const mat = D.materiel.filter(m => filled(m.designation));
    if (mat.length) push(dataTable([4300, 1000, 860, 3200], ["Désignation", "Quantité", "Unité", "Remarque"],
        mat.map(m => [m.designation, [filled(m.qte) ? fmtNum(m.qte) : "à définir", { align: AlignmentType.CENTER }], m.unite, oneLine(m.comment)])), spacer(40));
    else push(note("Aucun matériel renseigné."));
    push(kv([
        ["Techniciens", num("nb_techniciens")],
        ["Durée estimée", val("duree_travaux")],
        ["Jours et horaires", val("horaires_travaux")],
        ["Diagnostic amiante", val("amiante")],
        ["Prérequis", multi("prerequis"), { full: true }],
        ["À la charge du client", val("prerequis_client"), { full: true }]
    ]), spacer(40));
    pushPhotos([{ title: "Travail en hauteur", key: "photo_travaux_hauteur" }]);

    // === 9. BLOCAGE (optionnel) ===
    let next = 9;
    if (isBlocageEnabled()) {
        push(heading(1, "9.   Blocage"), heading(3, "9.1   Blocages constatés"));
        if (!pushPhotos(gallery("blocage"))) push(note("Aucune photo de blocage."));
        push(heading(3, "9.2   Solution proposée"));
        if (!pushPhotos(gallery("solution"))) push(note("Aucune photo de solution."));
        next = 10;
    }

    // === COMPTE RENDU ===
    push(heading(1, `${next}.   Compte rendu`));
    if (avis) push(kv([["Conclusion", avis, { full: true, bold: true, color: hex(avisColor) }]]), spacer(40));
    [["Synthèse", "synthese_bornes"], ["Compte rendu et recommandations", "compte_rendu_global"], ["Points restant à valider", "points_a_valider"]].forEach(([t, id]) => {
        if (val(id)) push(textBlock(t, val(id)), spacer(40));
    });
    push(table([W / 2, W / 2], [
        new TableRow({ cantSplit: true, children: [label("Signature du technicien", W / 2, { keepNext: true }), label("Signature du client", W / 2, { keepNext: true })] }),
        new TableRow({ cantSplit: true, children: [
            cell(`Nom : ${val("signataire_nom") || val("auditeur")}\nDate : ${dateFr(val("signataire_date"))}\n\n\n`, W / 2, { pad: 120 }),
            cell(`Nom : ${val("signataire_client")}\nDate : \n\n\n`, W / 2, { pad: 120 })
        ] })
    ]));

    // ---------- DOCUMENT FINAL ----------
    const clientLogo = headerLogoBytes();
    const headCell = (kids, align) => new TableCell({
        width: { size: W / 2, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, borders: box(none),
        children: [new Paragraph({ alignment: align, children: kids })]
    });
    const doc = new Document({
        title: "Audit DECT", creator: "IPKONEKT",
        styles: { default: { document: { run: { font: "Calibri", size: 20 } } } },
        sections: [{
            properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1700, right: 1273, bottom: 1080, left: 1273 } } },
            headers: { default: new Header({ children: [new Table({
                width: { size: W, type: WidthType.DXA }, columnWidths: [W / 2, W / 2],
                borders: Object.assign(box(none), { insideHorizontal: none, insideVertical: none }),
                rows: [new TableRow({ children: [
                    headCell([new ImageRun({ data: b64ToUint8Array(LOGO_IPKONEKT_B64), transformation: { width: 60, height: 54 }, type: "png" })], AlignmentType.LEFT),
                    headCell(clientLogo ? [new ImageRun({ data: clientLogo, transformation: clientLogoSize(54), type: "png" })] : [], AlignmentType.RIGHT)
                ] })]
            })] }) },
            footers: { default: new Footer({ children: [new Paragraph({
                tabStops: [{ type: "right", position: W }],
                children: [
                    run(footerText(), { italics: true, size: 16, color: COLOR_FOOTER }),
                    new TextRun({ children: ["\tPage ", PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES], size: 16, color: COLOR_FOOTER, font: "Calibri" })
                ]
            })] }) },
            children
        }]
    });
    return Packer.toBlob(doc);
};

// ---------- RÉINITIALISER ----------
window.resetForm = async () => {
    if (!confirm("Réinitialiser tout le formulaire ?\nLa sauvegarde automatique de cette session sera également effacée.")) return;
    try { await AUTOSAVE.clear(); } catch (_) {}
    location.reload();
};

// ============================================================
//  SAUVEGARDE AUTOMATIQUE DANS LE NAVIGATEUR (IndexedDB)
//  Base dédiée « dect » (indépendante des autres formulaires).
// ============================================================
const AUTOSAVE = (() => {
    const DB_NAME = "dect";
    const STORE = "autosave";
    const KEY = "current";
    const DEBOUNCE_MS = 1200;

    let _dbPromise = null;
    let _timer = null;
    let _suspended = false;

    function _openDB() {
        if (_dbPromise) return _dbPromise;
        _dbPromise = new Promise((resolve, reject) => {
            if (!("indexedDB" in window)) { reject(new Error("no-indexeddb")); return; }
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error || new Error("idb-open"));
        });
        return _dbPromise;
    }
    async function _put(value) {
        const db = await _openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, "readwrite");
            tx.objectStore(STORE).put(value, KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error("idb-put"));
        });
    }
    async function _get() {
        const db = await _openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, "readonly");
            const r = tx.objectStore(STORE).get(KEY);
            r.onsuccess = () => resolve(r.result || null);
            r.onerror = () => reject(r.error || new Error("idb-get"));
        });
    }
    async function _clear() {
        const db = await _openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, "readwrite");
            tx.objectStore(STORE).delete(KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error("idb-clear"));
        });
    }

    // Garde-fou : ne jamais remplacer une sauvegarde pleine par un formulaire vide
    function _isEmptyData(d) {
        if (!d) return true;
        const auto = ["date_audit", "signataire_date", "modeIntervention", "client_final", "synthese_bornes",
            "seuil_ref", "seuil_bon", "seuil_min", "seuil_sync", "seuil_qualite"];
        const s = d.dect || {};
        return !Object.entries(d.fields || {}).some(([k, v]) => !auto.includes(k) && filled(v)) &&
            !Object.keys(d.photos || {}).length &&
            !Object.keys(d.radios || {}).length &&
            !Object.values(d.multis || {}).some(filled) &&
            !Object.values(s.bornes || {}).some(b => b.nomManuel || BORNE_FIELDS.some(f => filled(b[f.k]))) &&
            !Object.values(s.points || {}).some(p => POINT_FIELDS.some(f => f.k !== "borne" && filled(p[f.k]))) &&
            !(s.murs || []).some(m => MUR_FIELDS.some(f => filled(m[f.k]))) &&
            !Object.values(s.fonc || {}).some(f => filled(f.res) || filled(f.comment));
    }

    async function _saveNow() {
        if (_suspended) return;
        try {
            const data = collectFormData();
            if (_isEmptyData(data)) {
                let existing = null;
                try { existing = await _get(); } catch (_) {}
                if (existing && !_isEmptyData(existing)) return;
            }
            data.__autosavedAt = new Date().toISOString();
            await _put(data);
        } catch (err) {
            console.warn("Autosave échoué :", err);
        }
    }

    function schedule() {
        if (_suspended) return;
        clearTimeout(_timer);
        _timer = setTimeout(_saveNow, DEBOUNCE_MS);
    }

    async function restore() {
        let data = null;
        try { data = await _get(); } catch (err) { console.warn("Lecture autosave impossible :", err); }
        if (!data) return false;
        _suspended = true;
        try {
            await applyFormData(data);
        } catch (err) {
            console.error("Restauration autosave échouée :", err);
        } finally {
            setTimeout(() => { _suspended = false; }, 1500);
        }
        return true;
    }

    function attach() {
        ["input", "change"].forEach(evt => document.body.addEventListener(evt, schedule, true));
        window.addEventListener("beforeunload", () => { _saveNow(); });
        window.addEventListener("pagehide", () => { _saveNow(); });
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "hidden") _saveNow();
        });
        setInterval(_saveNow, 30000);
    }

    async function clear() {
        clearTimeout(_timer);
        _suspended = true;
        try { await _clear(); } catch (_) {}
    }

    return { attach, restore, schedule, clear, saveNow: _saveNow };
})();

window.__autosaveSchedule = () => AUTOSAVE.schedule();
