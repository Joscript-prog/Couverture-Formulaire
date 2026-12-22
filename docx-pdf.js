// =================================================================
//  DOCX-PDF.JS — convertit en PDF le rapport Word d'un formulaire
//
//  Utilisé par auth-upload.js au moment de l'envoi au serveur.
//  Tout se passe dans le navigateur : le Word est relu (JSZip),
//  chaque paragraphe / tableau / photo est repris, puis mis en page
//  par pdfmake. Le PDF a donc le même contenu que le Word, avec du
//  vrai texte (recherche et copie possibles).
//
//  Pris en charge : ce que produisent les app.js des formulaires
//  (paragraphes, tableaux, cellules fusionnées, photos, en-tête,
//  pied de page, numéros de page, sections, sauts de page).
//  Si un formulaire utilise un jour autre chose dans son Word,
//  c'est ici qu'il faut l'ajouter.
//
//  Les bibliothèques (dossier vendor/) ne sont chargées qu'au
//  premier envoi.
// =================================================================

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const BASE = new URL("./vendor/", import.meta.url).href;

// ---------- Chargement des bibliothèques ----------
let _libs = null;
function loadScript(name) {
    return new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = BASE + name;
        s.onload = resolve;
        s.onerror = () => { s.remove(); reject(new Error("Chargement impossible : " + name)); };
        document.head.appendChild(s);
    });
}
function loadLibs() {
    if (!_libs) {
        _libs = Promise.all(["pdfmake.min.js", "jszip.min.js", "pdf-fonts.js"].map(loadScript)).then(() => {
            window.pdfMake.addVirtualFileSystem(window.IPK_PDF_FONTS.files);
            window.pdfMake.addFonts({
                Rapport: { normal: "regular.ttf", bold: "bold.ttf", italics: "italic.ttf", bolditalics: "bolditalic.ttf" },
                Symboles: { normal: "sym.ttf", bold: "sym.ttf", italics: "sym.ttf", bolditalics: "sym.ttf" }
            });
        });
        _libs.catch(() => { _libs = null; });   // nouvel essai possible à l'envoi suivant
    }
    return _libs;
}

// ---------- Petits outils XML ----------
const kids = (el, name) => el ? [...el.children].filter(c => c.localName === name) : [];
const kid = (el, name) => kids(el, name)[0] || null;
const attr = (el, name) => el ? (el.getAttributeNS(W_NS, name) ?? el.getAttribute("w:" + name)) : null;
const numAttr = (el, name) => { const v = parseFloat(attr(el, name)); return isNaN(v) ? null : v; };
const isOn = (el) => !!el && !["false", "0", "none"].includes(attr(el, "val"));
const pt = (twips) => (twips || 0) / 20;
const color = (v) => v && /^[0-9a-f]{6}$/i.test(v) ? "#" + v : null;

// ---------- Choix de la police selon le caractère ----------
const inRanges = (ranges, c) => ranges.some(([a, b]) => c >= a && c <= b);
function splitByFont(text) {
    const F = window.IPK_PDF_FONTS, out = [];
    for (const ch of text.normalize("NFC")) {
        const c = ch.codePointAt(0);
        let font;
        if (c === 10 || inRanges(F.main, c)) font = "Rapport";
        else if (inRanges(F.sym, c)) font = "Symboles";
        else continue;   // émoji décoratif (ex : appareil photo) : absent du PDF
        const last = out[out.length - 1];
        if (last && last.font === font) last.text += ch;
        else out.push({ font, text: ch });
    }
    return out;
}

// ============================================================
//  LECTURE DU WORD
// ============================================================
class Converter {
    constructor(zip) {
        this.zip = zip;
        this.styles = {};
        this.defaults = { size: 10 };
        this.images = {};
    }

    async xml(path) {
        const f = this.zip.file(path);
        return f ? new DOMParser().parseFromString(await f.async("string"), "application/xml") : null;
    }

    // Images d'une partie du document (corps, en-tête…) : rId → data URL
    async loadRels(part) {
        const rels = {};
        const doc = await this.xml(`word/_rels/${part}.rels`);
        for (const r of doc ? [...doc.documentElement.children] : []) {
            const target = r.getAttribute("Target") || "";
            const id = r.getAttribute("Id");
            if (!/image$/.test(r.getAttribute("Type") || "")) { rels[id] = target; continue; }
            const file = this.zip.file("word/" + target.replace(/^\/?(word\/)?/, ""));
            if (!file) continue;
            const b64 = await file.async("base64");
            const mime = b64.startsWith("/9j/") ? "image/jpeg" : (b64.startsWith("iVBOR") ? "image/png" : null);
            if (mime) rels[id] = `data:${mime};base64,${b64}`;
        }
        return rels;
    }

    async loadStyles() {
        const doc = await this.xml("word/styles.xml");
        if (!doc) return;
        const dd = kid(kid(kid(doc.documentElement, "docDefaults"), "rPrDefault"), "rPr");
        this.defaults = Object.assign(this.defaults, this.runProps(dd));
        kids(doc.documentElement, "style").forEach(s => { this.styles[attr(s, "styleId")] = s; });
    }

    styleProps(id, depth = 0) {
        const s = this.styles[id];
        if (!s || depth > 8) return { r: {}, p: {} };
        const base = this.styleProps(attr(kid(s, "basedOn"), "val"), depth + 1);
        return {
            r: Object.assign({}, base.r, this.runProps(kid(s, "rPr"))),
            p: Object.assign({}, base.p, this.paraProps(kid(s, "pPr")))
        };
    }

    runProps(rPr) {
        const o = {};
        if (!rPr) return o;
        const sz = numAttr(kid(rPr, "sz"), "val");
        if (sz) o.size = sz / 2;
        const c = color(attr(kid(rPr, "color"), "val"));
        if (c) o.color = c;
        if (kid(rPr, "b")) o.bold = isOn(kid(rPr, "b"));
        if (kid(rPr, "i")) o.italics = isOn(kid(rPr, "i"));
        if (kid(rPr, "u")) o.underline = isOn(kid(rPr, "u"));
        return o;
    }

    paraProps(pPr) {
        const o = {};
        if (!pPr) return o;
        const jc = attr(kid(pPr, "jc"), "val");
        if (jc) o.align = { center: "center", right: "right", end: "right", both: "justify" }[jc] || "left";
        const sp = kid(pPr, "spacing");
        if (numAttr(sp, "before") !== null) o.before = pt(numAttr(sp, "before"));
        if (numAttr(sp, "after") !== null) o.after = pt(numAttr(sp, "after"));
        const left = numAttr(kid(pPr, "ind"), "left");
        if (left !== null) o.left = pt(left);
        if (kid(pPr, "keepNext")) o.keepNext = isOn(kid(pPr, "keepNext"));
        if (kid(pPr, "pageBreakBefore")) o.breakBefore = isOn(kid(pPr, "pageBreakBefore"));
        const bdr = kid(pPr, "pBdr");
        ["top", "bottom"].forEach(side => {
            const b = kid(bdr, side);
            if (b && attr(b, "val") !== "none" && numAttr(b, "sz")) {
                o[side + "Border"] = { w: numAttr(b, "sz") / 8, color: color(attr(b, "color")) || "#000000", gap: numAttr(b, "space") || 1 };
            }
        });
        return o;
    }

    // ---------- Paragraphe → { nodes, props } ----------
    // width : largeur disponible (pt) ; field : { page, pages } dans les en-têtes et pieds de page
    paragraph(p, width, rels, field) {
        const pPr = kid(p, "pPr");
        const style = this.styleProps(attr(kid(pPr, "pStyle"), "val"));
        const props = Object.assign({ before: 0, after: 0, left: 0, align: "left" }, style.p, this.paraProps(pPr));
        const base = Object.assign({}, this.defaults, style.r);
        const parts = [[]];       // morceaux séparés par une tabulation à droite
        const images = [];
        let breakAfter = false, inField = null, lastProps = base;
        const rightTab = kids(kid(pPr, "tabs"), "tab").some(t => attr(t, "val") === "right");
        const addText = (text, r) => splitByFont(text).forEach(s => parts[parts.length - 1].push({
            text: s.text, font: s.font, fontSize: r.size, color: r.color, bold: !!r.bold, italics: !!r.italics,
            decoration: r.underline ? "underline" : undefined, preserveLeadingSpaces: true, preserveTrailingSpaces: true
        }));
        // Une tabulation peut être une balise <w:tab/> ou un caractère dans le texte
        const add = (text, r) => text.split("\t").forEach((t, i) => {
            if (i && rightTab) parts.push([]);
            else if (i) addText("   ", r);
            if (t) addText(t, r);
        });

        const runs = [...p.children].flatMap(c => c.localName === "r" ? [c] : (c.localName === "hyperlink" ? kids(c, "r") : []));
        runs.forEach(run => {
            const r = Object.assign({}, base, this.runProps(kid(run, "rPr")));
            lastProps = r;
            [...run.children].forEach(c => {
                if (c.localName === "fldChar") {
                    const t = attr(c, "fldCharType");
                    if (t === "begin") inField = "";
                    else if (t === "end") {
                        if (field && /NUMPAGES/.test(inField)) add(String(field.pages), r);
                        else if (field && /PAGE/.test(inField)) add(String(field.page), r);
                        inField = null;
                    }
                } else if (c.localName === "instrText") inField += c.textContent;
                else if (inField !== null) return;   // valeur en cache d'un champ
                else if (c.localName === "t") add(c.textContent, r);
                else if (c.localName === "tab") add("\t", r);
                else if (c.localName === "br") { if (attr(c, "type") === "page") breakAfter = true; else add("\n", r); }
                else if (c.localName === "drawing") {
                    const blip = c.getElementsByTagNameNS("*", "blip")[0], ext = c.getElementsByTagNameNS("*", "extent")[0];
                    const src = blip && rels[blip.getAttribute("r:embed")];
                    if (src && ext) images.push({ src, w: Number(ext.getAttribute("cx")) / 12700, h: Number(ext.getAttribute("cy")) / 12700 });
                }
            });
        });

        const avail = width - props.left;
        const nodes = [];
        const hasText = parts.some(x => x.length);
        const textNode = (runsOut, align) => ({ text: runsOut.length ? runsOut : " ", alignment: align, fontSize: runsOut.length ? undefined : lastProps.size });
        if (hasText || !images.length) {
            if (parts.length > 1) {
                nodes.push({ columns: parts.map((x, i) => Object.assign(textNode(x, i ? "right" : "left"), { width: i ? "auto" : "*" })) });
            } else nodes.push(textNode(parts[0], props.align));
        }
        if (images.length) {
            const total = images.reduce((a, i) => a + i.w, 0);
            const k = Math.min(1, avail / total);
            const img = (i) => ({ image: i.src, width: i.w * k, height: i.h * k });
            if (images.length === 1) nodes.push(Object.assign(img(images[0]), { alignment: props.align }));
            else {
                const side = Math.max(0, avail - total * k);
                nodes.push({ columns: images.map(i => Object.assign(img(i))), columnGap: 0, margin: [props.align === "center" ? side / 2 : (props.align === "right" ? side : 0), 0, 0, 0] });
            }
        }
        const rule = (b) => ({ canvas: [{ type: "line", x1: 0, y1: 0, x2: avail, y2: 0, lineWidth: b.w, lineColor: b.color }] });
        if (props.topBorder) nodes.unshift(Object.assign(rule(props.topBorder), { margin: [0, 0, 0, props.topBorder.gap] }));
        if (props.bottomBorder) nodes.push(Object.assign(rule(props.bottomBorder), { margin: [0, props.bottomBorder.gap, 0, 0] }));
        return { nodes, props, breakAfter };
    }

    // ---------- Suite de paragraphes et de tableaux ----------
    // top : vrai pour le corps du document (les titres y sont gardés avec la suite)
    blocks(parent, width, rels, field, top = false) {
        const out = [];
        let prevAfter = 0, pendingBreak = false;
        const push = (node) => {
            if (pendingBreak && out.length) node.pageBreak = "before";
            pendingBreak = false;
            out.push(node);
        };
        [...parent.children].forEach(c => {
            if (c.localName === "p") {
                const { nodes, props, breakAfter } = this.paragraph(c, width, rels, field);
                // Word garde le plus grand des deux espaces, pas la somme
                const before = Math.max(0, props.before - prevAfter);
                if (props.breakBefore) pendingBreak = true;
                const node = nodes.length === 1 ? Object.assign({}, nodes[0]) : { stack: nodes, unbreakable: true };
                const m = node.margin || [0, 0, 0, 0];
                node.margin = [props.left + m[0], before + m[1], 0, props.after + m[3]];
                // 1 = à garder avec la suite ; 2 = ne compte pas comme « suite » (détail du titre, ligne vide)
                if (top) {
                    if (props.keepNext) {
                        node.headlineLevel = 1;
                        if (node.stack) node.stack.forEach(n => { n.headlineLevel = 2; });
                    } else if (!c.textContent.trim() && !c.getElementsByTagNameNS("*", "blip").length) node.headlineLevel = 2;
                }
                push(node);
                prevAfter = props.after;
                if (breakAfter) pendingBreak = true;
                if (kid(kid(c, "pPr"), "sectPr")) pendingBreak = true;   // nouvelle section = nouvelle page
            } else if (c.localName === "tbl") {
                push(this.table(c, width, rels, field));
                prevAfter = 0;
            }
        });
        return out;
    }

    // ---------- Tableau ----------
    table(tbl, width, rels, field) {
        const tblPr = kid(tbl, "tblPr");
        let grid = kids(kid(tbl, "tblGrid"), "gridCol").map(g => pt(numAttr(g, "w")));
        const rows = kids(tbl, "tr");
        const spanOf = (tc) => numAttr(kid(kid(tc, "tcPr"), "gridSpan"), "val") || 1;
        const nCols = Math.max(grid.length, ...rows.map(r => kids(r, "tc").reduce((a, tc) => a + spanOf(tc), 0)));
        // Certaines grilles sont absentes ou fausses : on se fie aux largeurs des cellules
        const full = rows.find(r => kids(r, "tc").length === nCols);
        const cellW = full ? kids(full, "tc").map(tc => pt(numAttr(kid(kid(tc, "tcPr"), "tcW"), "w"))) : [];
        if (cellW.length === nCols && cellW.every(w => w > 5)) grid = cellW;
        while (grid.length < nCols) grid.push(width / nCols);
        const sum = grid.reduce((a, b) => a + b, 0);
        if (!sum) grid = grid.map(() => width / nCols);
        else if (sum > width + 1) grid = grid.map(w => w * width / sum);

        const tblB = kid(tblPr, "tblBorders");
        const side = (tcB, name, tblName) => {
            const b = kid(tcB, name) || kid(tblB, tblName);
            if (!b || ["none", "nil"].includes(attr(b, "val")) || !numAttr(b, "sz")) return null;
            return { w: numAttr(b, "sz") / 8, color: color(attr(b, "color")) || "#000000" };
        };
        const defMar = kid(tblPr, "tblCellMar");
        const hLines = [], vLines = [];
        const thick = (arr, i, b) => { if (b) arr[i] = Math.max(arr[i] || 0, b.w); };

        const body = rows.map((tr, ri) => {
            const cells = [];
            kids(tr, "tc").forEach(tc => {
                const tcPr = kid(tc, "tcPr"), tcB = kid(tcPr, "tcBorders"), mar = kid(tcPr, "tcMar"), span = spanOf(tc), ci = cells.length;
                const margin = (name, def) => {
                    const v = numAttr(kid(mar, name), "w") ?? numAttr(kid(defMar, name), "w");
                    return v === null ? def : pt(v);
                };
                const m = [margin("left", 5.4), margin("top", 0), margin("right", 5.4), margin("bottom", 0)];
                const last = ri === rows.length - 1, end = ci + span === nCols;
                const b = [side(tcB, "left", ci ? "insideV" : "left"), side(tcB, "top", ri ? "insideH" : "top"),
                    side(tcB, "right", end ? "right" : "insideV"), side(tcB, "bottom", last ? "bottom" : "insideH")];
                thick(vLines, ci, b[0]); thick(hLines, ri, b[1]); thick(vLines, ci + span, b[2]); thick(hLines, ri + 1, b[3]);
                const w = grid.slice(ci, ci + span).reduce((a, x) => a + x, 0) - m[0] - m[2] - 1;
                const vm = kid(tcPr, "vMerge");
                const merged = vm && attr(vm, "val") !== "restart";
                const cell = merged ? { text: "" } : {
                    stack: this.blocks(tc, w, rels, field), margin: m,
                    verticalAlignment: { center: "middle", bottom: "bottom" }[attr(kid(tcPr, "vAlign"), "val")] || "top"
                };
                if (vm && !merged) {
                    let n = 1;
                    for (let k = ri + 1; k < rows.length; k++) {
                        let pos = 0;
                        const below = kids(rows[k], "tc").find(x => { const at = pos; pos += spanOf(x); return at === ci; });
                        const bm = below && kid(kid(below, "tcPr"), "vMerge");
                        if (!bm || attr(bm, "val") === "restart") break;
                        n++;
                    }
                    if (n > 1) cell.rowSpan = n;
                }
                if (span > 1) cell.colSpan = span;
                cell.border = b.map(x => !!x);
                cell.borderColor = b.map(x => x ? x.color : "#FFFFFF");
                const fill = color(attr(kid(tcPr, "shd"), "fill"));
                if (fill) cell.fillColor = fill;
                cells.push(cell);
                for (let k = 1; k < span; k++) cells.push({ text: "" });
            });
            while (cells.length < nCols) cells.push({ text: "", border: [false, false, false, false] });
            return cells;
        });

        // Les titres de colonnes se répètent ; un titre de photo reste avec sa photo
        let headerRows = 0;
        while (headerRows < rows.length - 1 && isOn(kid(kid(rows[headerRows], "trPr"), "tblHeader"))) headerRows++;
        const hasImage = (tr) => tr && tr.getElementsByTagNameNS("*", "blip").length > 0;
        const splittable = rows.some(r => !kid(kid(r, "trPr"), "cantSplit") && r.textContent.length > 900);
        const layout = {
            hLineWidth: (i) => hLines[i] || 0, vLineWidth: (i) => vLines[i] || 0,
            paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0
        };
        const node = {
            table: { widths: grid.map((w, i) => Math.max(4, w - (vLines[i] || 0))), body, headerRows, keepWithHeaderRows: headerRows ? 1 : 0, dontBreakRows: !splittable },
            layout
        };
        const jc = attr(kid(tblPr, "jc"), "val"), free = width - grid.reduce((a, b) => a + b, 0);
        if (free > 1 && (jc === "center" || jc === "right")) node.margin = [jc === "center" ? free / 2 : free, 0, 0, 0];
        // Tableau que Word garde d'un seul tenant (chaque ligne « liée à la suivante »), ou titre + photo
        const linked = (tr) => [...tr.getElementsByTagNameNS(W_NS, "keepNext")].some(isOn);
        const together = rows.length > 1 && rows.length <= 16 && tbl.textContent.length < 1500 && rows.slice(0, -1).every(linked);
        if (together || (rows.length <= 4 && rows.some(hasImage))) return { stack: [node], unbreakable: true };
        return node;
    }

    // ============================================================
    //  DOCUMENT COMPLET
    // ============================================================
    async convert(title) {
        await this.loadStyles();
        const doc = await this.xml("word/document.xml");
        if (!doc) throw new Error("Word illisible");
        const body = kid(doc.documentElement, "body");
        const rels = await this.loadRels("document.xml");
        const sections = [...body.getElementsByTagNameNS(W_NS, "sectPr")];
        const sect = sections[sections.length - 1];
        const size = kid(sect, "pgSz"), mar = kid(sect, "pgMar");
        const page = { width: pt(numAttr(size, "w") || 11906), height: pt(numAttr(size, "h") || 16838) };
        const M = { left: 1440, right: 1440, top: 1440, bottom: 1440, header: 708, footer: 708 };
        Object.keys(M).forEach(k => { M[k] = pt(numAttr(mar, k) ?? M[k]); });
        const width = page.width - M.left - M.right;

        const partOf = async (name) => {
            const id = kid(sect, name)?.getAttribute("r:id");
            const file = id && rels[id];
            return file ? { root: (await this.xml("word/" + file)).documentElement, rels: await this.loadRels(file) } : null;
        };
        const header = await partOf("headerReference"), footer = await partOf("footerReference");
        // Page de garde : première section sans en-tête (une page)
        const firstPage = sections.length > 1 && !kid(sections[0], "headerReference") ? 2 : 1;

        // Un en-tête plus haut que la marge repousse le texte, comme dans Word
        const headH = header ? Math.max(0, ...[...header.root.getElementsByTagNameNS("*", "extent")].map(e => Number(e.getAttribute("cy")) / 12700)) : 0;
        const top = Math.max(M.top, headH ? M.header + headH + 12 : 0);

        const zone = (part, field) => part ? this.blocks(part.root, width, part.rels, field) : [];
        const dd = {
            pageSize: page,
            pageMargins: [M.left, top, M.right, M.bottom],
            info: { title: title || "Rapport", author: "IPKONEKT", creator: "IPKONEKT" },
            defaultStyle: { font: "Rapport", fontSize: this.defaults.size },
            content: this.blocks(body, width, rels, null, true),
            header: (p, n) => p < firstPage ? null : { stack: zone(header, { page: p, pages: n }), margin: [M.left, M.header, M.right, 0] },
            footer: (p, n) => p < firstPage ? null : { stack: zone(footer, { page: p, pages: n }), margin: [M.left, Math.max(4, M.bottom - M.footer - 14), M.right, 0] },
            // Un titre ne reste pas seul en bas de page
            pageBreakBefore: (node, q) => node.headlineLevel === 1 && !q.getFollowingNodesOnPage().some(n => !n.headlineLevel)
        };
        return window.pdfMake.createPdf(dd).getBlob();
    }
}

/** Convertit le Word (Blob) en PDF (Blob). */
export async function docxToPdf(docxBlob, title) {
    await loadLibs();
    const zip = await window.JSZip.loadAsync(docxBlob);
    return new Converter(zip).convert(title);
}
