// =================================================================
//  AUTH-UPLOAD.JS  —  Script PARTAGÉ par tous les formulaires
//  Version SUPABASE
//
//  Définit :
//    • window.login()          → authentification technicien
//    • window.logout()         → déconnexion
//    • window.sendToServer()   → envoi PDF + Word + JSON vers Supabase
//
//  Chaque index.html définit AVANT ce script :
//    window.__DOSSIER        ("pico-quatra" | "4g-5g" | "starlink")
//    window.__GET_DOCX_BLOB  → ()=>Promise<Blob>  (Word généré)
//    window.__GET_JSON_BLOB  → ()=>Promise<Blob>  (JSON généré)
// =================================================================

import {
    supabase, BUCKET_NAME, TABLE_NAME,
    TECHNICIENS, MOT_DE_PASSE_TECH
} from "./supabaseConfig.js";

// =================================================================
//  CLÉ SESSIONSTORAGE
// =================================================================
const SESSION_KEY = "techcouv_logged_user";

// =================================================================
//  AU CHARGEMENT : monter l'écran de login + remplir le sélecteur
// =================================================================
document.addEventListener("DOMContentLoaded", () => {
    const select = document.getElementById("loginTechSelect");
    if (select) {
        TECHNICIENS.forEach(t => {
            const opt = document.createElement("option");
            opt.value = t;
            opt.textContent = t;
            select.appendChild(opt);
        });
    }

    // Bouton de connexion
    const loginBtn = document.getElementById("loginBtn");
    if (loginBtn) loginBtn.addEventListener("click", login);

    // Soumission par "Entrée" dans le champ mot de passe
    const passInput = document.getElementById("loginPassword");
    if (passInput) {
        passInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") { e.preventDefault(); login(); }
        });
    }

    // Vérifier si l'utilisateur est déjà connecté
    const user = sessionStorage.getItem(SESSION_KEY);
    if (user && TECHNICIENS.includes(user)) {
        applyLoggedInState(user);
    } else {
        showLoginScreen();
    }
});

// =================================================================
//  ÉCRAN DE LOGIN — affichage / masquage
// =================================================================
function showLoginScreen() {
    const overlay = document.getElementById("loginOverlay");
    if (overlay) overlay.style.display = "flex";
    document.body.classList.add("locked");
}

function hideLoginScreen() {
    const overlay = document.getElementById("loginOverlay");
    if (overlay) overlay.style.display = "none";
    document.body.classList.remove("locked");
}

function applyLoggedInState(user) {
    hideLoginScreen();
    const badge = document.getElementById("loggedUserBadge");
    if (badge) {
        badge.textContent = "" + user;
        badge.style.display = "inline-flex";
    }
    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) logoutBtn.style.display = "inline-flex";

    // Vérifier s'il y a un JSON à charger automatiquement
    // (envoyé depuis le dashboard admin via "Ouvrir dans le formulaire")
    setTimeout(tryAutoImportJson, 800);
}

// =================================================================
//  AUTO-IMPORT JSON depuis le dashboard admin
//  Si l'admin a cliqué sur "Ouvrir dans le formulaire", il a
//  stocké le JSON dans localStorage. On le récupère et on l'injecte
//  dans le formulaire via la fonction d'import existante.
// =================================================================
function tryAutoImportJson() {
    const raw = localStorage.getItem("__techcouv_import_pending__");
    if (!raw) return;

    let payload;
    try {
        payload = JSON.parse(raw);
    } catch {
        localStorage.removeItem("__techcouv_import_pending__");
        return;
    }

    // Sécurité : on ne charge que si le JSON est récent (< 2 minutes)
    if (!payload.timestamp || Date.now() - payload.timestamp > 2 * 60 * 1000) {
        localStorage.removeItem("__techcouv_import_pending__");
        return;
    }

    // On retire immédiatement la clé pour qu'elle ne se réutilise
    // pas si l'utilisateur recharge la page.
    localStorage.removeItem("__techcouv_import_pending__");

    // Convertir la chaîne JSON en File (pour réutiliser les fonctions
    // d'import existantes des formulaires).
    const blob = new Blob([payload.jsonText], { type: "application/json" });
    const file = new File([blob], payload.fileName + ".json", { type: "application/json" });

    // Appeler la bonne fonction selon le formulaire courant
    const dossier = window.__DOSSIER;
    try {
        if (dossier === "pico-quatra" && typeof window.importFromJSON === "function") {
            window.importFromJSON(file);
        } else if (dossier === "starlink" && typeof window.importFromJSON === "function") {
            window.importFromJSON(file);
        } else if (dossier === "4g-5g" && typeof window.importJSON === "function") {
            // 4g-5g attend un event de type {target: {files: [file]}}
            window.importJSON({ target: { files: [file] } });
        } else if (dossier === "cablage" && typeof window.importJSON === "function") {
            // cablage : même signature que 4g-5g
            window.importJSON({ target: { files: [file] } });
        } else if (dossier === "qos" && typeof window.importJSON === "function") {
            // qos : même signature que cablage
            window.importJSON({ target: { files: [file] } });
        } else if (dossier === "pose-baie" && typeof window.importJSON === "function") {
            // pose-baie : même signature que qos
            window.importJSON({ target: { files: [file] } });
        } else if (dossier === "dect" && typeof window.importJSON === "function") {
            // dect : même signature que qos
            window.importJSON({ target: { files: [file] } });
        } else if (["cablage-wifi", "camera-alarme"].includes(dossier) && typeof window.importJSON === "function") {
            window.importJSON({ target: { files: [file] } });
        } else {
            console.warn("Fonction d'import non trouvée pour le dossier :", dossier);
            return;
        }
        showAutoImportBanner(payload.fileName);
    } catch (err) {
        console.error("Erreur d'auto-import :", err);
    }
}

// Affiche un bandeau d'info au technicien pour qu'il sache que
// le formulaire a été pré-rempli par l'admin.
function showAutoImportBanner(fileName) {
    // On évite de dupliquer le bandeau
    if (document.getElementById("__autoImportBanner__")) return;

    const banner = document.createElement("div");
    banner.id = "__autoImportBanner__";
    banner.style.cssText = `
        position: fixed; top: 0; left: 0; right: 0;
        z-index: 8888;
        background: #16a34a; color: #fff;
        padding: 12px 20px;
        font-family: 'Segoe UI', Tahoma, sans-serif;
        font-size: 0.92rem; font-weight: 600;
        text-align: center;
        box-shadow: 0 2px 8px rgba(0,0,0,0.2);
        display: flex; align-items: center; justify-content: center;
        gap: 12px; flex-wrap: wrap;
    `;
    banner.innerHTML = `
        <span>Formulaire pré-rempli depuis le dashboard admin : <strong>${escapeHtmlSafe(fileName)}</strong></span>
        <button id="__closeBanner__" style="background:rgba(255,255,255,0.25); color:#fff; border:none; padding:6px 14px; border-radius:4px; cursor:pointer; font-weight:600;">Fermer</button>
    `;
    document.body.appendChild(banner);
    document.getElementById("__closeBanner__").addEventListener("click", () => banner.remove());

    // Auto-fermeture après 10 secondes
    setTimeout(() => banner.remove(), 10000);
}

function escapeHtmlSafe(s) {
    return String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

// =================================================================
//  LOGIN — authentification technicien (simple)
// =================================================================
export function login() {
    const select = document.getElementById("loginTechSelect");
    const passInput = document.getElementById("loginPassword");
    const errorBox  = document.getElementById("loginError");

    const tech = select ? select.value : "";
    const pwd  = passInput ? passInput.value : "";

    if (!tech) {
        showLoginError("Veuillez sélectionner un technicien.");
        return;
    }
    if (!TECHNICIENS.includes(tech)) {
        showLoginError("Technicien inconnu.");
        return;
    }
    if (pwd !== MOT_DE_PASSE_TECH) {
        showLoginError("Mot de passe incorrect.");
        return;
    }

    if (errorBox) errorBox.style.display = "none";
    sessionStorage.setItem(SESSION_KEY, tech);
    applyLoggedInState(tech);
}
window.login = login;

function showLoginError(msg) {
    const errorBox = document.getElementById("loginError");
    if (errorBox) {
        errorBox.textContent = msg;
        errorBox.style.display = "block";
    } else {
        alert(msg);
    }
}

// =================================================================
//  LOGOUT — déconnecte et réaffiche l'écran de login
// =================================================================
export function logout() {
    if (!confirm("Voulez-vous vous déconnecter ?")) return;
    sessionStorage.removeItem(SESSION_KEY);
    location.reload();
}
window.logout = logout;

// =================================================================
//  HELPERS
// =================================================================
function val(id) {
    const el = document.getElementById(id);
    return el ? (el.value || "").trim() : "";
}

function getMode() {
    const el = document.getElementById("modeIntervention");
    return el && el.value === "travaux" ? "travaux" : "audit";
}

// Récupère le numéro de commande selon le formulaire courant
function getNumeroCommande() {
    return val("numero_ot") || val("ref_commande") || "";
}

// =================================================================
//  NOM DES FICHIERS (identique pour tous les formulaires)
//  « Numéro ticket - Nom du client - Ville du site - PV AUDIT »
//  ou « … - PV TRAVAUX »
// =================================================================
export function reportFileName() {
    const pv = (getMode() === "travaux") ? "PV TRAVAUX" : "PV AUDIT";
    return [val("numero_ticket"), val("raison_sociale"), val("ville"), pv]
        .map(s => s.replace(/[\/\\:*?"<>|\x00-\x1F]+/g, " ").replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join(" - ");
}
window.reportFileName = reportFileName;

// Les Word et JSON téléchargés depuis les formulaires prennent aussi ce nom
function installFileNames() {
    const original = window.saveAs;
    if (typeof original !== "function" || original.__ipk) return;
    const renamed = function (blob, name, ...rest) {
        const ext = (/\.(docx|json)$/i.exec(name || "") || [])[0];
        return original(blob, ext ? reportFileName() + ext.toLowerCase() : name, ...rest);
    };
    renamed.__ipk = true;
    window.saveAs = renamed;
}
Promise.resolve(window.__libsLoaded).then(installFileNames);

// Emplacement dans Supabase Storage : « formulaire/date-heure/nom ».
// Chaque envoi a son propre dossier : renvoyer un rapport, ou envoyer deux
// formulaires pour le même ticket, n'écrase jamais un fichier déjà reçu.
// Supabase refuse les accents dans les chemins (« Invalid key ») : le nom
// avec accents est gardé dans la table et sert au téléchargement.
function buildStoragePath(fileName) {
    const clean = fileName
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/œ/g, "oe").replace(/Œ/g, "OE").replace(/æ/g, "ae").replace(/Æ/g, "AE")
        .replace(/[^A-Za-z0-9 ._()-]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    const d = new Date(), p = (n) => String(n).padStart(2, "0");
    const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
    return `${window.__DOSSIER || "inconnu"}/${stamp}/${clean}`;
}

// Affichage d'un message à l'utilisateur (réutilise #status si présent)
function showMessage(msg, kind) {
    const s = document.getElementById("status");
    if (s) {
        s.textContent = msg;
        s.className = kind || "info";
        setTimeout(() => { s.textContent = ""; s.className = ""; }, 7000);
    } else {
        alert(msg);
    }
}

// =================================================================
//  ENVOI VERS LE SERVEUR SUPABASE
//  - PDF + Word + JSON envoyés dans Supabase Storage (bucket "rapports")
//  - Métadonnées enregistrées dans la table SQL "rapports"
// =================================================================
export async function sendToServer() {
    // 1) vérifier connexion technicien
    const tech = sessionStorage.getItem(SESSION_KEY);
    if (!tech || !TECHNICIENS.includes(tech)) {
        showMessage("Vous devez être connecté pour envoyer.", "error");
        showLoginScreen();
        return;
    }

    // 2) vérifier les champs qui composent le nom des fichiers
    const ticket = val("numero_ticket");
    const requis = [["numero_ticket", "Numéro de ticket"], ["raison_sociale", "Raison sociale"], ["ville", "Ville"]];
    const manque = requis.filter(([id]) => !val(id));
    if (manque.length) {
        showMessage(`À remplir avant l'envoi : ${manque.map(m => m[1]).join(", ")}.`, "error");
        const f = document.getElementById(manque[0][0]);
        if (f) { f.focus(); f.scrollIntoView({behavior:"smooth", block:"center"}); }
        return;
    }

    // 3) vérifier que les hooks Word + JSON sont fournis par le formulaire
    if (typeof window.__GET_DOCX_BLOB !== "function" ||
        typeof window.__GET_JSON_BLOB !== "function") {
        showMessage("Erreur interne : hooks Word/JSON non disponibles.", "error");
        console.error("Hooks manquants : window.__GET_DOCX_BLOB / window.__GET_JSON_BLOB");
        return;
    }

    // 4) désactiver le bouton et afficher la progression
    const btn = document.getElementById("sendToServerBtn");
    if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = "Envoi en cours..."; }
    showMessage("Génération des fichiers...", "info");

    try {
        // 5) générer Word et JSON
        const docxBlob = await window.__GET_DOCX_BLOB();
        const jsonBlob = await window.__GET_JSON_BLOB();
        if (!docxBlob || !jsonBlob) throw new Error("Génération Word ou JSON impossible.");

        // 6) PDF à partir du Word. En cas d'échec, le rapport part quand même :
        //    l'admin recrée alors le PDF depuis le Word au téléchargement.
        const baseName = reportFileName();
        let pdfBlob = null;
        try {
            showMessage("Création du PDF...", "info");
            const { docxToPdf } = await import("./docx-pdf.js");
            pdfBlob = await docxToPdf(docxBlob, baseName);
        } catch (err) {
            console.error("PDF non créé :", err);
        }

        // 7) déposer les fichiers dans Supabase Storage
        const basePath = buildStoragePath(baseName);
        const docxPath = `${basePath}.docx`;
        const jsonPath = `${basePath}.json`;
        const files = [
            ["Word", docxPath, docxBlob, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
            ["JSON", jsonPath, jsonBlob, "application/json"]
        ];
        if (pdfBlob) files.push(["PDF", `${basePath}.pdf`, pdfBlob, "application/pdf"]);
        for (const [label, path, blob, contentType] of files) {
            showMessage(`Envoi du ${label}...`, "info");
            const { error } = await supabase.storage.from(BUCKET_NAME).upload(path, blob, { contentType });
            if (error) throw new Error(`Envoi du ${label} : ${error.message}`);
        }

        // 8) enregistrer les métadonnées dans la table "rapports"
        //    (words_size = Word + PDF, pour que le total de stockage de l'admin soit juste)
        const { error: errInsert } = await supabase
            .from(TABLE_NAME)
            .insert({
                file_name:       baseName,
                dossier:         window.__DOSSIER || "inconnu",
                tech:            tech,
                mode:            getMode(),
                numero_ticket:   ticket,
                numero_commande: getNumeroCommande(),
                raison_sociale:  val("raison_sociale"),
                ville:           val("ville"),
                words_size:      docxBlob.size + (pdfBlob ? pdfBlob.size : 0),
                json_size:       jsonBlob.size,
                docx_path:       docxPath,
                json_path:       jsonPath
            });
        if (errInsert) throw new Error("Insertion métadonnées : " + errInsert.message);

        // 9) succès — ne PAS réinitialiser le formulaire
        showMessage(`Rapport envoyé (${pdfBlob ? "PDF, Word et JSON" : "Word et JSON"}) : ${baseName}`, "success");

    } catch (err) {
        console.error("Erreur d'envoi :", err);
        showMessage("Erreur lors de l'envoi : " + (err.message || err), "error");
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = btn.dataset.label || "Envoyer au serveur";
        }
    }
}
window.sendToServer = sendToServer;
