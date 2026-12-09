// ============================================================
//  FORMULAIRE AUDIT POSE DE BAIE — IPKONEKT
//  Visite technique avant la fourniture et la pose d'une baie
//  informatique : emplacement, équipements présents, câblage,
//  électricité, conditions d'intervention et matériel à prévoir.
//  Génère un rapport Word prêt pour l'établissement du devis.
//
//  Mêmes briques que le formulaire Audit QOS : photoStore,
//  éditeur d'annotation (editor.js), autosave IndexedDB,
//  export / import JSON, génération Word (docx.umd.js),
//  envoi serveur via auth-upload.js.
//
//  Les parties dynamiques (équipements, photos, lignes de
//  matériel) vivent dans l'objet `state` ; les champs fixes sont
//  lus directement dans le DOM (par id, ou par name pour les
//  boutons radio).
// ============================================================

const photoStore = {};

// ---------- Couleurs du rapport Word ----------
const COLOR_TITLE    = "1F3864";
const COLOR_SUBTITLE = "2E75B6";
const COLOR_HEAD_ROW = "D9D9D9";
const COLOR_LABEL    = "F2F2F2";
const COLOR_FOOTER   = "808080";

// ---------- Listes de choix ----------
const EQUIP_TYPES = [
    "Box opérateur", "Routeur", "Routeur 4G / 5G", "Switch", "Boîtier fibre (ONT)",
    "Standard téléphonique", "Numeris / RNIS", "Serveur / NAS", "Onduleur", "Autre"
];
const EQUIP_SERVICE  = ["Oui", "Non", "À vérifier"];
const EQUIP_RACKABLE = ["Oui (équerres présentes)", "Oui (équerres manquantes)", "Non"];
const EQUIP_DEVENIR  = ["Intégré dans la baie", "Posé sur plateau", "Reste hors baie", "À déposer"];

// ---------- État du formulaire ----------
function uid() { return Math.random().toString(36).slice(2, 9); }

function newEquipement() {
    return {
        id: uid(), open: true,
        type: "", modele: "", proprietaire: "",
        enService: "", rackable: "", devenir: "",
        remarque: "", photos: []
    };
}
function newMateriel() {
    return { id: uid(), designation: "", qte: "", remarque: "" };
}
function newState() {
    return {
        photosRecul: [], photosEmplacement: [],
        equipements: [newEquipement()],
        photosCablage: [], photosElec: [],
        materiel: [],
        synthesePhotos: []
    };
}
let state = newState();

function getAt(path) {
    return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), state);
}
function setAt(path, value) {
    const ks = path.split(".");
    const last = ks.pop();
    const o = ks.reduce((acc, k) => (acc == null ? acc : acc[k]), state);
    if (o) o[last] = value;
}

// Complète un état importé (anciens exports, champs manquants) avec les valeurs par défaut
function mergeDefaults(target, defaults) {
    if (Array.isArray(defaults)) return Array.isArray(target) ? target : defaults;
    if (defaults && typeof defaults === "object") {
        const out = {};
        const t = (target && typeof target === "object") ? target : {};
        Object.keys(defaults).forEach(k => { out[k] = mergeDefaults(t[k], defaults[k]); });
        Object.keys(t).forEach(k => { if (!(k in out)) out[k] = t[k]; });
        return out;
    }
    return target === undefined || target === null ? defaults : target;
}
function normalizeState(raw) {
    const s = raw && typeof raw === "object" ? raw : {};
    const arr = (v) => (Array.isArray(v) ? v : []);
    return {
        photosRecul:       arr(s.photosRecul),
        photosEmplacement: arr(s.photosEmplacement),
        equipements:       arr(s.equipements).map(x => mergeDefaults(x, newEquipement())),
        photosCablage:     arr(s.photosCablage),
        photosElec:        arr(s.photosElec),
        materiel:          arr(s.materiel).map(x => mergeDefaults(x, newMateriel())),
        synthesePhotos:    arr(s.synthesePhotos)
    };
}

// Clés photoStore référencées par un objet d'état (pour purger lors d'une suppression)
function photoKeysIn(obj) {
    const keys = [];
    (function walk(o) {
        if (Array.isArray(o)) { o.forEach(walk); return; }
        if (o && typeof o === "object") {
            if (typeof o.key === "string" && o.key.startsWith("pb_")) keys.push(o.key);
            Object.values(o).forEach(walk);
        }
    })(obj);
    return keys;
}
function purgePhotos(obj) {
    photoKeysIn(obj).forEach(k => {
        const p = photoStore[k];
        if (p && p._url) { try { URL.revokeObjectURL(p._url); } catch (_) {} }
        delete photoStore[k];
    });
}

// ---------- ATTENTE DES LIBRAIRIES ----------
function waitForLibs() {
    return new Promise((resolve) => {
        const check = () => {
            if (typeof window.docx !== 'undefined' && typeof window.saveAs !== 'undefined') resolve();
            else setTimeout(check, 100);
        };
        check();
    });
}

function schedule() { if (window.__autosaveSchedule) window.__autosaveSchedule(); }

// ============================================================
//  RENDU DES PARTIES DYNAMIQUES
// ============================================================
const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function fText(label, path, o = {}) {
    return `<label class="pb-f${o.wide ? " wide" : ""}"><span>${label}</span>` +
        `<input type="${o.type || "text"}" data-path="${path}" value="${esc(getAt(path))}"` +
        `${o.placeholder ? ` placeholder="${esc(o.placeholder)}"` : ""}` +
        `${o.inputmode ? ` inputmode="${o.inputmode}"` : ""}></label>`;
}
function fSelect(label, path, options) {
    const cur = getAt(path) || "";
    return `<label class="pb-f"><span>${label}</span>` +
        `<select data-path="${path}"><option value="">-- Choisir --</option>` +
        options.map(v => `<option value="${esc(v)}"${cur === v ? " selected" : ""}>${esc(v)}</option>`).join("") +
        `</select></label>`;
}
function fRadio(label, path, options) {
    const cur = getAt(path);
    return `<fieldset class="pb-f pb-checks"><legend>${label}</legend>` +
        options.map(v => `<label class="pb-check"><input type="radio" name="r_${path}" data-path="${path}" value="${esc(v)}"${cur === v ? " checked" : ""}> ${esc(v)}</label>`).join("") +
        `</fieldset>`;
}

// URL d'aperçu d'une photo (Blob) — régénérée quand l'éditeur remplace les octets
function photoUrl(key) {
    const p = photoStore[key];
    if (!p) return "";
    if (p._url && p._urlFor === p.data) return p._url;
    if (p._url) { try { URL.revokeObjectURL(p._url); } catch (_) {} }
    p._url = URL.createObjectURL(new Blob([p.data], { type: p.type === "png" ? "image/png" : "image/jpeg" }));
    p._urlFor = p.data;
    return p._url;
}

function photosBlock(title, path, note) {
    const list = getAt(path) || [];
    const items = list.map((ph, idx) => photoStore[ph.key] ? `
        <figure class="pb-photo">
            <img id="preview_${ph.key}" src="${photoUrl(ph.key)}" alt="">
            <figcaption>
                <button type="button" class="annotate-btn" data-act="annotate" data-key="${ph.key}">Annoter</button>
                <button type="button" class="clear-btn" data-act="delPhoto" data-path="${path}" data-idx="${idx}">Supprimer</button>
            </figcaption>
        </figure>` : "").join("");
    return `<div class="pb-photos">
        <div class="pb-photos-head">
            <strong>${title}</strong>
            <label class="pb-addphoto">+ Ajouter des photos
                <input type="file" accept="image/*" multiple data-photos="${path}">
            </label>
        </div>
        ${note ? `<p class="photo-cat-note">${note}</p>` : ""}
        ${items ? `<div class="pb-photo-grid">${items}</div>` : `<p class="pb-empty">Aucune photo.</p>`}
    </div>`;
}

function equipTitle(e, i) {
    const label = [e.type, e.modele].map(s => String(s || "").trim()).filter(Boolean).join(" — ");
    return `Équipement n°${i + 1}${label ? " : " + label : ""}`;
}

function equipementHtml(e, i) {
    const p = `equipements.${i}`;
    return `<details class="pb-card" data-open-path="${p}"${e.open !== false ? " open" : ""}>
        <summary><span>${esc(equipTitle(e, i))}</span>
            <button type="button" class="btn-delete" data-act="delEquip" data-i="${i}" title="Supprimer cet équipement"></button></summary>
        <div class="pb-body">
            <div class="pb-grid">
                ${fSelect("Type d'équipement", p + ".type", EQUIP_TYPES)}
                ${fText("Marque / modèle", p + ".modele", { placeholder: "Ex : Mikrotik hAP ax², D-Link DGS-1016D" })}
                ${fText("Opérateur / propriétaire", p + ".proprietaire", { placeholder: "Ex : SFR, Orange, donneur d'ordre, client" })}
            </div>
            <div class="pb-grid">
                ${fRadio("En service", p + ".enService", EQUIP_SERVICE)}
                ${fRadio("Rackable", p + ".rackable", EQUIP_RACKABLE)}
                ${fRadio("Devenir avec la baie", p + ".devenir", EQUIP_DEVENIR)}
            </div>
            ${fText("Remarque", p + ".remarque", { wide: true })}
            ${photosBlock("Photos de l'équipement", p + ".photos")}
        </div>
    </details>`;
}

function materielHtml(m, i) {
    const p = `materiel.${i}`;
    return `<div class="pb-card pb-line">
        <div class="pb-body">
            <div class="pb-grid">
                ${fText("Désignation", p + ".designation", { placeholder: "Ex : goulotte 40 x 60" })}
                ${fText("Quantité", p + ".qte", { placeholder: "Ex : 2, 15 m" })}
                ${fText("Remarque", p + ".remarque")}
            </div>
            <button type="button" class="clear-btn" data-act="delMateriel" data-i="${i}">Supprimer la ligne</button>
        </div>
    </div>`;
}

function renderAll() {
    const y = window.scrollY;
    const set = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
    set("photosReculContainer", photosBlock("Photos avec recul", "photosRecul"));
    set("photosEmplacementContainer", photosBlock("Photos de l'emplacement prévu", "photosEmplacement"));
    set("equipementsContainer", state.equipements.length
        ? state.equipements.map(equipementHtml).join("")
        : `<p class="pb-empty">Aucun équipement renseigné.</p>`);
    set("photosCablageContainer", photosBlock("Photos du câblage", "photosCablage"));
    set("photosElecContainer", photosBlock("Photos de l'alimentation électrique", "photosElec",
        "Prise murale qui alimente les multiprises, prise avec du recul."));
    set("materielContainer", state.materiel.map(materielHtml).join(""));
    set("synthesePhotosContainer", photosBlock("Photos / médias complémentaires", "synthesePhotos"));
    window.scrollTo(0, y);
}

// ============================================================
//  NORMALISATION D'IMAGE (identique aux autres formulaires)
//  Ré-encode chaque photo via <canvas> en JPEG propre :
//  format 100 % compatible Word, rotation EXIF appliquée,
//  redimensionnement (max 2000 px) → docx léger et fiable.
// ============================================================
async function normalizeImageFile(file, opts = {}) {
    const maxEdge = opts.maxEdge || 2000;
    const quality = opts.quality || 0.9;

    if (!file) throw new Error("no-file");

    const rawDataUrl = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload  = e => resolve(e.target.result);
        r.onerror = () => reject(new Error("read"));
        r.readAsDataURL(file);
    });
    return _renormalizeDataUrl(rawDataUrl, maxEdge, quality);
}

function _imageErrorMessage(err) {
    if (err && err.message === "decode") {
        return "Format d'image non supporté par ce navigateur (par exemple HEIC produit par certains iPhones).\n\n" +
               "Solution : sur l'iPhone, allez dans Réglages → Appareil photo → Formats et cochez « Le plus compatible » (JPG).\n" +
               "Ou convertissez la photo en JPG/PNG avant de l'ajouter.";
    }
    if (err && err.message === "read") {
        return "Impossible de lire ce fichier image.";
    }
    return "Erreur lors du traitement de cette image : " + (err && err.message ? err.message : err);
}

// ---------- TRAITEMENT PHOTO (centralisé) ----------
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
        const preview = document.getElementById("preview_" + key);
        if (preview) {
            preview.src = n.dataUrl;
            preview.classList.add("shown");
        }
        schedule();
    } catch (err) {
        console.error("Erreur photo :", err);
        alert(_imageErrorMessage(err));
    }
}

// Helper : dataUrl → Uint8Array
function dataUrlToUint8Array(dataUrl) {
    const base64 = dataUrl.split(",")[1] || "";
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

// Passe un dataUrl à travers un canvas pour garantir un JPEG propre
async function _renormalizeDataUrl(dataUrl, maxEdge = 2000, quality = 0.9) {
    const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload  = () => resolve(i);
        i.onerror = () => reject(new Error("decode"));
        i.src = dataUrl;
    });
    let w = img.naturalWidth  || img.width;
    let h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error("decode");
    const longest = Math.max(w, h);
    if (longest > maxEdge) {
        const r = maxEdge / longest;
        w = Math.round(w * r);
        h = Math.round(h * r);
    }
    const canvas = document.createElement("canvas");
    canvas.width  = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const cleanDataUrl = canvas.toDataURL("image/jpeg", quality);
    return {
        dataUrl: cleanDataUrl,
        bytes:   dataUrlToUint8Array(cleanDataUrl),
        type:    "jpg",
        width:   w,
        height:  h
    };
}

// ============================================================
//  ÉVÉNEMENTS
// ============================================================
function onField(e) {
    const el = e.target.closest ? e.target.closest("[data-path]") : null;
    if (!el) return;
    const p = el.dataset.path;
    if (el.type === "checkbox") setAt(p, el.checked);
    else if (el.type === "radio") { if (el.checked) setAt(p, el.value); }
    else setAt(p, el.value);
    // Titre de l'équipement mis à jour en direct
    const m = /^equipements\.(\d+)\.(type|modele)$/.exec(p);
    if (m) {
        const i = parseInt(m[1], 10);
        const sp = el.closest("details")?.querySelector(":scope > summary > span");
        if (sp && state.equipements[i]) sp.textContent = equipTitle(state.equipements[i], i);
    }
}

async function onPhotosChosen(input) {
    const path = input.dataset.photos;
    const files = Array.from(input.files || []);
    input.value = "";
    const list = getAt(path);
    if (!files.length || !Array.isArray(list)) return;
    for (const file of files) {
        const key = "pb_" + uid() + uid();
        await processPhoto(file, key);
        if (photoStore[key]) list.push({ key });
    }
    renderAll();
    schedule();
}

function handleClick(e) {
    const btn = e.target.closest("[data-act]");
    if (btn) {
        e.preventDefault();          // évite le repli du <details> quand le bouton est dans <summary>
        e.stopPropagation();
        const act = btn.dataset.act;
        const i = parseInt(btn.dataset.i, 10);
        if (act === "annotate") {
            const key = btn.dataset.key;
            if (!photoStore[key]) { alert("Photo introuvable."); return; }
            if (window.Editor && window.Editor.open) window.Editor.open(key, "Photo");
            else alert("L'éditeur d'annotation n'est pas chargé.");
            return;
        }
        if (act === "delPhoto") {
            const list = getAt(btn.dataset.path);
            const idx = parseInt(btn.dataset.idx, 10);
            if (Array.isArray(list) && list[idx] && confirm("Supprimer cette photo ?")) {
                purgePhotos(list[idx]);
                list.splice(idx, 1);
                renderAll(); schedule();
            }
            return;
        }
        if (act === "delEquip") {
            if (confirm("Supprimer cet équipement et ses photos ?")) {
                purgePhotos(state.equipements[i]); state.equipements.splice(i, 1); renderAll(); schedule();
            }
            return;
        }
        if (act === "delMateriel") {
            state.materiel.splice(i, 1); renderAll(); schedule();
            return;
        }
        return;
    }

    // Boutons statiques (ajouts)
    const id = e.target.closest("button") ? e.target.closest("button").id : "";
    if (id === "addEquipementBtn") { state.equipements.push(newEquipement()); renderAll(); schedule(); }
    if (id === "addMaterielBtn")   { state.materiel.push(newMateriel()); renderAll(); schedule(); }

    // Logo client (statique)
    const clr = e.target.closest("[data-clear]");
    if (clr) {
        const key = clr.dataset.clear;
        delete photoStore[key];
        const prev = document.getElementById("preview_" + key);
        if (prev) { prev.removeAttribute("src"); prev.classList.remove("shown"); }
        schedule();
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    await waitForLibs();

    const today = new Date().toISOString().slice(0, 10);
    ["date_audit", "date_creation"].forEach(id => {
        const el = document.getElementById(id);
        if (el && !el.value) el.value = today;
    });

    document.body.addEventListener("click", handleClick);
    document.body.addEventListener("input", onField);
    document.body.addEventListener("change", (e) => {
        onField(e);
        const t = e.target;
        if (t.matches && t.matches("input[data-photos]")) onPhotosChosen(t);
        if (t.matches && t.matches("input[data-photo-input]")) {
            const file = t.files && t.files[0];
            if (file) processPhoto(file, t.dataset.photoInput);
        }
    });
    // Mémorise les blocs repliés / dépliés (l'événement toggle ne remonte pas : capture)
    document.body.addEventListener("toggle", (e) => {
        const d = e.target;
        if (d && d.matches && d.matches("details[data-open-path]")) {
            const o = getAt(d.dataset.openPath);
            if (o && typeof o === "object") o.open = d.open;
        }
    }, true);

    const restored = await AUTOSAVE.restore();
    if (!restored) renderAll();
    AUTOSAVE.attach();
});

// ============================================================
//  COLLECTE / APPLICATION DES DONNÉES (export, import, autosave)
// ============================================================
function collectFormData() {
    const data = {
        version: "pose-baie-v1",
        exportedAt: new Date().toISOString(),
        fields: {}, radios: {}, checkboxes: {},
        state: JSON.parse(JSON.stringify(state)),
        photos: {}
    };
    document.querySelectorAll("input[id], textarea[id], select[id]").forEach(el => {
        if (el.type === "file" || el.type === "radio") return;
        if (el.type === "checkbox") { data.checkboxes[el.id] = el.checked; return; }
        data.fields[el.id] = el.value;
    });
    document.querySelectorAll('input[type="radio"][name]:checked').forEach(el => {
        if (!el.dataset.path) data.radios[el.name] = el.value;   // radios statiques uniquement
    });
    Object.keys(photoStore).forEach(k => {
        const p = photoStore[k];
        data.photos[k] = {
            type: p.type, dataUrl: p.dataUrl,
            originalDataUrl: p.originalDataUrl || null,
            annotations: p.annotations || null,
            annotated: !!p.annotated
        };
    });
    return data;
}

async function applyFormData(data) {
    if (!data || typeof data !== "object") return;
    if (data.fields) Object.keys(data.fields).forEach(id => {
        const el = document.getElementById(id);
        if (el && el.type !== "file") el.value = data.fields[id];
    });
    if (data.checkboxes) Object.keys(data.checkboxes).forEach(id => {
        const el = document.getElementById(id);
        if (el && el.type === "checkbox") el.checked = !!data.checkboxes[id];
    });
    document.querySelectorAll('input[type="radio"][name]:not([data-path])').forEach(el => { el.checked = false; });
    if (data.radios) Object.keys(data.radios).forEach(name => {
        const el = Array.from(document.querySelectorAll(`input[type="radio"][name="${name}"]`))
            .find(r => r.value === data.radios[name]);
        if (el) el.checked = true;
    });

    // Photos (ré-encodage JPEG propre pour un docx toujours valide)
    Object.keys(photoStore).forEach(k => {
        if (photoStore[k]._url) { try { URL.revokeObjectURL(photoStore[k]._url); } catch (_) {} }
        delete photoStore[k];
    });
    const logoPrev = document.getElementById("preview_logo_client");
    if (logoPrev) { logoPrev.removeAttribute("src"); logoPrev.classList.remove("shown"); }
    if (data.photos) {
        await Promise.all(Object.entries(data.photos).map(async ([k, p]) => {
            if (!p || !p.dataUrl) return;
            try {
                const n = await _renormalizeDataUrl(p.dataUrl);
                photoStore[k] = {
                    data: n.bytes, type: "jpg", dataUrl: n.dataUrl,
                    naturalWidth: n.width, naturalHeight: n.height,
                    originalDataUrl: p.originalDataUrl || null,
                    annotations: p.annotations || null, annotated: !!p.annotated
                };
            } catch (err) {
                console.warn("Photo non re-normalisable (" + k + ") :", err);
                photoStore[k] = {
                    data: dataUrlToUint8Array(p.dataUrl), type: p.type || "jpg", dataUrl: p.dataUrl,
                    originalDataUrl: p.originalDataUrl || null,
                    annotations: p.annotations || null, annotated: !!p.annotated
                };
            }
            const prev = document.getElementById("preview_" + k);
            if (prev) { prev.src = photoStore[k].dataUrl; prev.classList.add("shown"); }
        }));
    }

    state = normalizeState(data.state);
    renderAll();
}

// ---------- EXPORT / IMPORT JSON ----------
function baieFileBase() {
    const site = (document.getElementById("raison_sociale")?.value || "Site")
        .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9_-]/g, "_");
    const date = document.getElementById("date_audit")?.value || new Date().toISOString().slice(0, 10);
    return { site, date };
}

window.exportJSON = function () {
    try {
        const data = collectFormData();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const { site, date } = baieFileBase();
        saveAs(blob, `Audit_Pose_Baie_${site}_${date}.json`);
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
            await applyFormData(JSON.parse(e.target.result));
            alert("Données importées avec succès.");
        } catch (err) {
            console.error("Erreur import JSON :", err);
            alert("Le fichier n'est pas un export valide.");
        } finally {
            if (event.target && "value" in event.target) event.target.value = "";
        }
    };
    reader.readAsText(file);
};

// ============================================================
//  GÉNÉRATION DU RAPPORT WORD « Audit pose de baie »
//  Couverture, informations générales, emplacement, équipements,
//  câblage, électricité, intervention, matériel à prévoir,
//  points restant à valider, synthèse. Format A4, docx.umd.js.
// ============================================================
async function generateDocument() {
    const {
        Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
        Header, Footer, AlignmentType, WidthType, BorderStyle, VerticalAlign, ShadingType,
        HeadingLevel, PageNumber, TabStopType
    } = window.docx;

    const b64 = (s) => {
        const bin = atob(s);
        const res = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) res[i] = bin.charCodeAt(i);
        return res;
    };
    const val = (id) => {
        const el = document.getElementById(id);
        return el && el.value ? String(el.value).trim() : "";
    };
    const checked = (id) => !!document.getElementById(id)?.checked;
    const fmtDate = (iso) => {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
        return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || "");
    };
    const radioVal = (name) => {
        const el = Array.from(document.querySelectorAll(`input[type="radio"][name="${name}"]`)).find(r => r.checked);
        return el ? el.value : "";
    };
    const num = (id) => {
        const n = parseFloat(val(id).replace(",", "."));
        return isFinite(n) && n > 0 ? n : 0;
    };

    // ---------- Constantes de mise en page (A4) ----------
    const PAGE = { width: 11906, height: 16838 };
    const MARGIN = { top: 1666, right: 849, bottom: 1417, left: 1134, header: 426, footer: 400 };
    const TW = PAGE.width - MARGIN.left - MARGIN.right;   // largeur utile en DXA
    const LBL = Math.round(TW * 0.42);
    const HALF = Math.floor(TW / 2);
    const FONT = "Calibri";
    const SERIF = "Times New Roman";

    const line = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
    const borders = { top: line, bottom: line, left: line, right: line };
    const cellMargins = { top: 60, bottom: 60, left: 120, right: 120 };

    // ---------- Paragraphes / cellules ----------
    const run = (text, o = {}) => new TextRun({
        text: text == null ? "" : String(text),
        bold: !!o.bold, italics: !!o.italics, underline: o.underline ? {} : undefined,
        size: o.size || 20, color: o.color, font: o.font || FONT
    });
    const textParas = (text, o = {}) => {
        const lines = String(text == null ? "" : text).split(/\r?\n/);
        return lines.map(l => new Paragraph({
            alignment: o.align, spacing: { before: 20, after: 20 }, keepNext: !!o.keepNext,
            children: [run(l, o)]
        }));
    };
    const P = (text, o = {}) => new Paragraph({
        alignment: o.align, spacing: o.spacing || { before: 60, after: 60 }, keepNext: !!o.keepNext,
        bullet: o.bullet ? { level: 0 } : undefined,
        children: [run(text, o)]
    });
    const spacer = (n = 120) => new Paragraph({ spacing: { before: 0, after: n }, children: [] });

    const headRow = (title, span = 2) => new TableRow({
        cantSplit: true,
        children: [new TableCell({
            columnSpan: span, borders, margins: cellMargins,
            shading: { fill: COLOR_HEAD_ROW, type: ShadingType.CLEAR, color: "auto" },
            children: textParas(title, { bold: true, align: AlignmentType.CENTER, keepNext: true })
        })]
    });
    const kvRow = (label, value, o = {}) => new TableRow({
        cantSplit: true,
        children: [
            new TableCell({
                width: { size: LBL, type: WidthType.DXA }, borders, margins: cellMargins, verticalAlign: VerticalAlign.CENTER,
                shading: { fill: COLOR_LABEL, type: ShadingType.CLEAR, color: "auto" },
                children: textParas(label, { bold: true })
            }),
            new TableCell({
                width: { size: TW - LBL, type: WidthType.DXA }, borders, margins: cellMargins, verticalAlign: VerticalAlign.CENTER,
                children: textParas(value, o)
            })
        ]
    });
    const table = (rows) => new Table({
        width: { size: TW, type: WidthType.DXA }, columnWidths: [LBL, TW - LBL], rows
    });
    // Lignes libellé / valeur : les champs laissés vides ne sont pas repris dans le rapport
    const kvs = (pairs) => pairs.filter(([, v]) => String(v == null ? "" : v).trim()).map(([l, v]) => kvRow(l, v));
    const kvTable = (pairs) => {
        const rows = kvs(pairs);
        return rows.length ? [table(rows)] : [P("Non renseigné.", { italics: true, color: "888888" })];
    };
    // Tableau à colonnes multiples (en-tête grisé + lignes)
    const gridTable = (headers, widths, rows) => {
        const cell = (text, w, head) => new TableCell({
            width: { size: w, type: WidthType.DXA }, borders, margins: { top: 50, bottom: 50, left: 90, right: 90 },
            verticalAlign: VerticalAlign.CENTER,
            shading: head ? { fill: COLOR_HEAD_ROW, type: ShadingType.CLEAR, color: "auto" } : undefined,
            children: textParas(text, { bold: !!head, size: 18 })
        });
        return new Table({
            width: { size: TW, type: WidthType.DXA }, columnWidths: widths,
            rows: [
                new TableRow({ cantSplit: true, tableHeader: true, children: headers.map((h, i) => cell(h, widths[i], true)) }),
                ...rows.map(r => new TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, widths[i], false)) }))
            ]
        });
    };

    const or = (v, d = "Non renseigné") => (String(v || "").trim() ? String(v).trim() : d);
    const unit = (v, u) => (String(v || "").trim() ? `${String(v).trim()} ${u}` : "");

    // ---------- Photos : grille 2 colonnes, ratio conservé ----------
    const photoDims = (photo, maxW, maxH) => {
        const w = photo.naturalWidth || 4, h = photo.naturalHeight || 3;
        const r = Math.min(maxW / w, maxH / h, 1);
        return { width: Math.max(1, Math.round(w * r)), height: Math.max(1, Math.round(h * r)) };
    };
    const photoCell = (key) => {
        const p = photoStore[key];
        return new TableCell({
            width: { size: HALF, type: WidthType.DXA }, borders, margins: { top: 100, bottom: 100, left: 100, right: 100 },
            verticalAlign: VerticalAlign.CENTER,
            children: [p ? new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new ImageRun({ data: p.data, transformation: photoDims(p, 300, 230), type: p.type })]
            }) : new Paragraph({ children: [] })]
        });
    };
    const photoGrid = (list, title) => {
        const keys = (list || []).map(x => x.key).filter(k => photoStore[k]);
        if (!keys.length) return [];
        const rows = [];
        for (let i = 0; i < keys.length; i += 2) {
            const a = photoCell(keys[i]);
            const b = keys[i + 1] ? photoCell(keys[i + 1]) : new TableCell({
                width: { size: HALF, type: WidthType.DXA }, borders, children: [new Paragraph({ children: [] })]
            });
            rows.push(new TableRow({ cantSplit: true, children: [a, b] }));
        }
        const out = [];
        if (title) out.push(P(title, { bold: true, underline: true, keepNext: true, spacing: { before: 160, after: 60 } }));
        out.push(new Table({ width: { size: TW, type: WidthType.DXA }, columnWidths: [HALF, TW - HALF], rows }), spacer(120));
        return out;
    };

    // ---------- Titres ----------
    const heading = (level, text) => new Paragraph({
        heading: level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2,
        keepNext: true, keepLines: true,
        children: [new TextRun({ text, font: SERIF })]
    });

    // ============================================================
    //  CONTENU
    // ============================================================
    const content = [];
    const siteName = val("raison_sociale");
    const cpVille = [val("code_postal"), val("ville")].filter(Boolean).join(" ");

    // --- 1. Informations générales ---
    content.push(heading(1, "1   Informations générales"));
    const heures = [val("heure_arrivee"), val("heure_depart")].some(Boolean)
        ? `${val("heure_arrivee") || "…"} – ${val("heure_depart") || "…"}` : "";
    const interloc = [val("interlocuteur"), val("tel_interlocuteur")].filter(Boolean).join(" – ");
    const rowsInter = kvs([
        ["Numéro de ticket", val("numero_ticket")],
        ["OT / référence commande", val("numero_ot")],
        ["Numéro de dossier", val("numero_dossier")],
        ["Technicien", val("auditeur")],
        ["Date de la visite", fmtDate(val("date_audit"))],
        ["Heure d'arrivée / de départ", heures]
    ]);
    const rowsSite = kvs([
        ["Client / site", siteName],
        ["Adresse", [val("adresse"), cpVille].filter(Boolean).join(", ")],
        ["Interlocuteur sur site", interloc],
        ["Donneur d'ordre", val("donneur_ordre")]
    ]);
    content.push(table([headRow("Intervention"), ...rowsInter, ...(rowsSite.length ? [headRow("Site"), ...rowsSite] : [])]));

    // --- 2. Emplacement ---
    content.push(heading(1, "2   Emplacement de la baie"));
    const dims = [["largeur", val("place_largeur")], ["longueur", val("place_longueur")], ["hauteur", val("place_hauteur")]]
        .filter(([, v]) => v).map(([k, v]) => `${v} m de ${k}`).join(" × ");
    const pose = radioVal("pose_baie");
    const mur = radioVal("nature_mur");
    const murTxt = [mur, val("nature_mur_precision")].filter(Boolean).join(" – ");
    const mob = radioVal("mobilier_deplacer");
    const mobTxt = mob ? (mob === "Oui" ? ["Oui", val("mobilier_precision")].filter(Boolean).join(" – ") : "Non") : "";
    content.push(...kvTable([
        ["Espace disponible", dims],
        ["Pose de la baie", pose],
        ["Nature du mur", murTxt],
        ["Mobilier à déplacer", mobTxt],
        ["Remarques", val("emplacement_remarques")]
    ]));
    content.push(...photoGrid(state.photosRecul, "Photos avec recul :"));
    content.push(...photoGrid(state.photosEmplacement, "Photos de l'emplacement prévu :"));

    // --- 3. Équipements ---
    content.push(heading(1, "3   Équipements présents sur site"));
    const equips = state.equipements.filter(e =>
        [e.type, e.modele, e.proprietaire, e.enService, e.rackable, e.devenir, e.remarque].some(v => String(v || "").trim()) ||
        (e.photos || []).some(p => photoStore[p.key]));
    if (!equips.length) {
        content.push(P("Aucun équipement renseigné.", { italics: true, color: "888888" }));
    } else {
        const W = [1900, 2000, 1500, 1000, 1700];
        W.push(TW - W.reduce((a, b) => a + b, 0));
        content.push(gridTable(
            ["Équipement", "Marque / modèle", "Propriétaire", "En service", "Rackable", "Devenir"], W,
            equips.map((e, i) => [`${i + 1}. ${e.type || "Équipement"}`, e.modele, e.proprietaire, e.enService, e.rackable, e.devenir])
        ));
        content.push(spacer(120));
        equips.forEach((e, i) => {
            const hasPhotos = (e.photos || []).some(p => photoStore[p.key]);
            if (!String(e.remarque || "").trim() && !hasPhotos) return;
            content.push(heading(2, `Équipement ${i + 1} : ${[e.type, e.modele].filter(Boolean).join(" — ") || "sans nom"}`));
            if (String(e.remarque || "").trim()) content.push(P(e.remarque));
            content.push(...photoGrid(e.photos));
        });
    }
    const supp = radioVal("support_prevenir");
    const rowsDO = kvs([
        ["Autorisation d'intervenir sur leurs équipements", radioVal("autorisation_equipements")],
        ["Support à prévenir avant l'intervention", [supp, val("support_contact")].filter(Boolean).join(" – ")]
    ]);
    if (rowsDO.length) {
        content.push(spacer(60));
        content.push(table([headRow("Équipements du donneur d'ordre / de l'opérateur"), ...rowsDO]));
    }

    // --- 4. Câblage ---
    content.push(heading(1, "4   Câblage"));
    const postes = [
        ["nb_pc", "PC"], ["nb_telephones", "téléphones filaires"], ["nb_imprimantes", "imprimantes réseau"],
        ["nb_cameras", "caméras"], ["nb_bornes_wifi", "bornes Wi-Fi"], ["nb_autres", "autres équipements"]
    ].filter(([id]) => num(id)).map(([id, l]) => `${num(id)} ${l}`);
    const totalPostes = ["nb_pc", "nb_telephones", "nb_imprimantes", "nb_cameras", "nb_bornes_wifi", "nb_autres"]
        .reduce((a, id) => a + num(id), 0);
    let postesTxt = postes.join(", ");
    if (val("autres_precision")) postesTxt += ` (autres : ${val("autres_precision")})`;
    if (postes.length > 1) postesTxt += `\nTotal : ${totalPostes} équipements raccordés`;
    const rj = radioVal("prises_rj45");
    const reprise = radioVal("reprise_cables");
    content.push(...kvTable([
        ["Prises RJ45 murales", rj === "Non" ? "Non, câbles volants" : rj],
        ["Cheminement actuel des câbles", val("cheminement_actuel")],
        ["Équipements raccordés", postesTxt],
        ["Reprise des câbles au sol sous goulotte", reprise === "Non" ? "Non, baie seule" : reprise],
        ["Longueur de goulotte estimée", unit(val("goulotte_longueur"), "m")],
        ["Remarques", val("cablage_remarques")]
    ]));
    content.push(...photoGrid(state.photosCablage, "Photos du câblage :"));

    // --- 5. Électricité ---
    content.push(heading(1, "5   Électricité"));
    const alims = [["alim_prise_murale", "prise murale directe"], ["alim_rallonge", "rallonge"], ["alim_multiprise", "multiprise"]]
        .filter(([id]) => checked(id)).map(([, l]) => l);
    const alimTxt = alims.length ? alims.join(", ").replace(/^./, c => c.toUpperCase()) : "";
    const ond = radioVal("onduleur_present");
    content.push(...kvTable([
        ["Alimentation actuelle des équipements", alimTxt],
        ["Prise électrique murale à proximité de la baie", radioVal("prise_proximite")],
        ["Onduleur présent", ond === "Oui" ? ["Oui", val("onduleur_modele")].filter(Boolean).join(" – ") : ond],
        ["Remarques", val("elec_remarques")]
    ]));
    content.push(...photoGrid(state.photosElec, "Photos de l'alimentation électrique :"));

    // --- 6. Intervention ---
    content.push(heading(1, "6   Intervention"));
    const coup = radioVal("coupure_autorisee");
    const coupTxt = { "Oui": "Autorisée", "Non": "Non autorisée", "À valider": "À valider" }[coup] || "";
    content.push(...kvTable([
        ["Coupure réseau et téléphone pendant l'installation", coupTxt],
        ["Créneau convenu pour la coupure", val("coupure_creneau")],
        ["Contraintes d'accès / horaires", val("contraintes_acces")]
    ]));

    // --- 7. Matériel à prévoir ---
    content.push(heading(1, "7   Matériel à prévoir"));
    const mat = [];
    const tailleU = val("baie_taille_u").replace(/\s*u$/i, "");
    const porte = radioVal("baie_porte");
    if (tailleU || val("baie_dimensions") || porte) {
        const desc = ["Baie 19\"" + (tailleU ? ` ${tailleU}U` : ""), porte ? `porte ${porte.toLowerCase()}` : "",
            val("baie_dimensions") ? `${val("baie_dimensions")} mm (L × P × H)` : ""].filter(Boolean).join(", ");
        let rem = "";
        if (pose === "Au sol") rem = "Posée au sol, sans fixation murale" + (checked("baie_pieds") ? " – pieds ou roulettes à prévoir" : "");
        else if (pose === "Murale") rem = "Fixation murale" + (mur ? ` – mur en ${mur.toLowerCase()}` : "");
        else if (checked("baie_pieds")) rem = "Pieds ou roulettes à prévoir";
        mat.push([desc, "1", rem]);
    } else if (checked("baie_pieds")) {
        mat.push(["Pieds ou roulettes pour la baie", "1", ""]);
    }
    if (num("plateau_qte")) mat.push(["Plateau 19\"", String(num("plateau_qte")), "Pour les équipements non rackables"]);
    if (num("pdu_qte")) mat.push([`Bandeau multiprise rackable 19\"${num("pdu_prises") ? ` – ${num("pdu_prises")} prises` : ""}`,
        String(num("pdu_qte")), "Remplace les rallonges et multiprises"]);
    if (num("passe_cables_qte")) mat.push(["Passe-câbles / guide-câbles", String(num("passe_cables_qte")), ""]);
    if (val("panneau_brassage")) mat.push([`Panneau de brassage ${val("panneau_brassage")} ports`.replace(/ports ports$/, "ports"), "1", ""]);
    if (val("cordons_rj45")) mat.push(["Cordons RJ45", val("cordons_rj45"), ""]);
    const ondP = radioVal("onduleur_prevoir");
    if (ondP === "Oui") mat.push(["Onduleur", "1", ""]);
    if (ondP === "En option") mat.push(["Onduleur", "1", "En option"]);
    if (reprise === "Oui" || (reprise === "À valider" && val("goulotte_longueur"))) {
        mat.push(["Goulotte", unit(val("goulotte_longueur"), "m") || "À métrer", reprise === "À valider" ? "Si la reprise des câbles est validée" : ""]);
    }
    state.materiel.filter(m => String(m.designation || "").trim())
        .forEach(m => mat.push([m.designation.trim(), String(m.qte || "").trim(), String(m.remarque || "").trim()]));
    if (!mat.length) content.push(P("Aucun matériel renseigné.", { italics: true, color: "888888" }));
    else {
        const MW = [Math.round(TW * 0.5), Math.round(TW * 0.12)];
        MW.push(TW - MW[0] - MW[1]);
        content.push(gridTable(["Désignation", "Qté", "Remarque"], MW, mat));
    }

    // --- 8. Points restant à valider (repris automatiquement) ---
    const aValider = [];
    state.equipements.forEach((e, i) => {
        if (e.enService === "À vérifier") aValider.push(`${equipTitle(e, i)} : vérifier s'il est encore en service.`);
    });
    if (radioVal("autorisation_equipements") === "À valider") aValider.push("Autorisation d'intervenir sur les équipements du donneur d'ordre / de l'opérateur.");
    if (supp === "À valider") aValider.push("Support à prévenir avant l'intervention.");
    if (reprise === "À valider") aValider.push("Périmètre : baie seule, ou reprise des câbles au sol sous goulotte en plus.");
    if (coup === "À valider") aValider.push("Coupure réseau et téléphone pendant l'installation.");
    let sec = 8;
    if (aValider.length) {
        content.push(heading(1, `${sec}   Points restant à valider`));
        aValider.forEach(t => content.push(P(t, { bullet: true })));
        sec++;
    }

    // --- Synthèse ---
    const synth = val("synthese_texte");
    const synthPhotos = (state.synthesePhotos || []).some(p => photoStore[p.key]);
    if (synth || synthPhotos) {
        content.push(heading(1, `${sec}   Synthèse / remarques particulières`));
        if (synth) content.push(...textParas(synth));
        content.push(spacer(80));
        content.push(...photoGrid(state.synthesePhotos));
    }

    // ============================================================
    //  COUVERTURE
    // ============================================================
    const dateAudit = fmtDate(val("date_audit"));
    const siteLine = [siteName, cpVille].filter(Boolean).join(" – ");
    const coverTitle = (txt, o = {}) => new Paragraph({
        alignment: AlignmentType.CENTER, spacing: { before: o.before || 0, after: o.after || 0 },
        children: [new TextRun({ text: txt, font: SERIF, size: o.size || 56, bold: !!o.bold, color: o.color })]
    });
    const cover = [
        new Paragraph({
            alignment: AlignmentType.CENTER, spacing: { before: 600, after: 600 },
            children: [new ImageRun({ data: b64(LOGO_IPKONEKT_B64), transformation: { width: 180, height: Math.round(180 * 129 / 147) } })]
        }),
        coverTitle("Rapport d'audit"),
        coverTitle("Pose de baie informatique", { size: 40, color: COLOR_SUBTITLE, before: 120 }),
        coverTitle(dateAudit ? `Le ${dateAudit}` : "", { size: 32, before: 360 }),
        coverTitle(siteLine, { size: 32, before: 120 }),
        ...(val("donneur_ordre") ? [coverTitle(`Pour le compte de ${val("donneur_ordre")}`, { size: 24, before: 240, color: "595959" })] : []),
        new Paragraph({
            spacing: { before: 400, after: 400 },
            border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: COLOR_SUBTITLE, space: 1 } },
            children: []
        })
    ];
    const logoClient = photoStore["logo_client"];
    if (logoClient) {
        cover.push(new Paragraph({
            alignment: AlignmentType.CENTER, spacing: { before: 300, after: 0 },
            children: [new ImageRun({ data: logoClient.data, transformation: photoDims(logoClient, 260, 240), type: logoClient.type })]
        }));
    }

    // ============================================================
    //  EN-TÊTE / PIED DE PAGE
    // ============================================================
    const reference = val("reference_client") || siteName;
    const header = new Header({ children: [new Paragraph({
        children: [new ImageRun({ data: b64(LOGO_IPKONEKT_B64), transformation: { width: 60, height: 53 } })]
    })] });
    const footer = new Footer({ children: [
        new Paragraph({
            border: { top: { style: BorderStyle.SINGLE, size: 24, color: COLOR_TITLE, space: 4 } },
            tabStops: [{ type: TabStopType.RIGHT, position: TW }],
            children: [
                new TextRun({ text: `Référence : ${reference || "—"} / Audit pose de baie`, size: 16, font: FONT, color: COLOR_FOOTER }),
                new TextRun({ text: "\tPage ", size: 16, font: FONT, color: COLOR_FOOTER }),
                new TextRun({ children: [PageNumber.CURRENT], size: 16, font: FONT, color: COLOR_FOOTER })
            ]
        }),
        new Paragraph({ children: [new TextRun({ text: `Création : ${fmtDate(val("date_creation"))}`, size: 16, font: FONT, color: COLOR_FOOTER })] })
    ] });

    const pageProps = { page: { size: { width: PAGE.width, height: PAGE.height }, margin: MARGIN } };
    const doc = new Document({
        creator: "IPKONEKT",
        title: `Audit pose de baie — ${siteName}`,
        styles: {
            default: { document: { run: { font: FONT, size: 20 } } },
            paragraphStyles: [
                { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
                  run: { font: SERIF, size: 28, bold: true, color: COLOR_TITLE }, paragraph: { spacing: { before: 360, after: 160 } } },
                { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
                  run: { font: SERIF, size: 22, bold: true, underline: {}, color: "000000" }, paragraph: { spacing: { before: 220, after: 100 } } }
            ]
        },
        sections: [
            { properties: pageProps, children: cover },
            { properties: pageProps, headers: { default: header }, footers: { default: footer }, children: content }
        ]
    });

    const blob = await Packer.toBlob(doc);
    const { site, date } = baieFileBase();
    saveAs(blob, `Rapport_Audit_Pose_Baie_${site}_${date}.docx`);
}

// ---------- EXPOSITION GLOBALE ----------
window.closeEditor = () => window.Editor?.close();
window.saveAnnotation = () => window.Editor?.save();
window.generateDocument = generateDocument;
window.resetForm = async () => {
    if (!confirm("Réinitialiser tout le formulaire ?\nLa sauvegarde automatique de cette session sera également effacée.")) return;
    try { await AUTOSAVE.clear(); } catch (_) {}
    location.reload();
};

// ============================================================
//  SAUVEGARDE AUTOMATIQUE DANS LE NAVIGATEUR (IndexedDB)
//  Même mécanisme que les autres formulaires, avec une base
//  dédiée "pose-baie" (indépendante des autres formulaires).
// ============================================================
const AUTOSAVE = (() => {
    const DB_NAME = "pose-baie";
    const STORE   = "autosave";
    const KEY     = "current";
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
            req.onerror   = () => reject(req.error || new Error("idb-open"));
        });
        return _dbPromise;
    }

    async function _put(value) {
        const db = await _openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, "readwrite");
            tx.objectStore(STORE).put(value, KEY);
            tx.oncomplete = () => resolve();
            tx.onerror    = () => reject(tx.error || new Error("idb-put"));
        });
    }

    async function _get() {
        const db = await _openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, "readonly");
            const r = tx.objectStore(STORE).get(KEY);
            r.onsuccess = () => resolve(r.result || null);
            r.onerror   = () => reject(r.error || new Error("idb-get"));
        });
    }

    async function _clear() {
        const db = await _openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, "readwrite");
            tx.objectStore(STORE).delete(KEY);
            tx.oncomplete = () => resolve();
            tx.onerror    = () => reject(tx.error || new Error("idb-clear"));
        });
    }

    // Garde-fou : ne jamais remplacer une sauvegarde pleine par un formulaire vide
    function _hasContent(o) {
        if (Array.isArray(o)) return o.some(_hasContent);
        if (o && typeof o === "object") {
            return Object.entries(o).some(([k, v]) => k !== "id" && k !== "open" && _hasContent(v));
        }
        return o === true || (typeof o === "string" && o.trim() !== "");
    }
    function _isEmptyData(d) {
        if (!d) return true;
        const hasField = d.fields && Object.entries(d.fields).some(([k, v]) => !/^date_/.test(k) && String(v || "").trim() !== "");
        const hasRadio = d.radios && Object.keys(d.radios).length > 0;
        const hasCheck = d.checkboxes && Object.values(d.checkboxes).some(Boolean);
        const hasPhoto = d.photos && Object.keys(d.photos).length > 0;
        return !hasField && !hasRadio && !hasCheck && !hasPhoto && !_hasContent(d.state);
    }

    async function _saveNow() {
        if (_suspended) return;
        try {
            const data = collectFormData();
            if (_isEmptyData(data)) {
                let existing = null;
                try { existing = await _get(); } catch (_) {}
                if (existing && !_isEmptyData(existing)) {
                    console.warn("Autosave ignoré : formulaire vide, sauvegarde existante conservée.");
                    return;
                }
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
            // Délai pour laisser les photos se ré-appliquer (mobile) avant de réactiver
            setTimeout(() => { _suspended = false; }, 1500);
        }
        return true;
    }

    function attach() {
        ["input", "change"].forEach(evt => {
            document.body.addEventListener(evt, schedule, true);
        });
        window.addEventListener("beforeunload", () => { _saveNow(); });
        window.addEventListener("pagehide", () => { _saveNow(); });
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "hidden") _saveNow();
        });
        // Sauvegarde périodique de sécurité (annotations, mutations programmatiques...)
        setInterval(_saveNow, 30000);
    }

    async function clear() {
        clearTimeout(_timer);
        try { await _clear(); } catch (_) {}
    }

    return { attach, restore, schedule, clear, saveNow: _saveNow };
})();

window.__autosaveSchedule = () => AUTOSAVE.schedule();
