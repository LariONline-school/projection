        // ---- Назви елементів: літери, індекси, мітки у просторі ----
        const TOK = "[A-Z](?:_\\d+|'+)?";
        const RE_ONE = new RegExp('^' + TOK + '$'), RE_TOK = new RegExp(TOK, 'g');
        const RE_SMALL = /^[a-z](?:_\d+|'+)?$/, RE_GREEK = /^[α-ω](?:_\d+|'+)?$/;
        const SUBS = '₀₁₂₃₄₅₆₇₈₉';
        function normName(t) { return String(t || '').trim().replace(/[`’′]/g, "'"); }
        // A_1 -> A₁, A' -> A′ (так назва виглядає у списку та у просторі)
        function fmtName(n) { return String(n || '').replace(/_(\d+)/g, (m, d) => [...d].map(c => SUBS[c]).join('')).replace(/'/g, '′'); }
        function nameTokens(n) { return (n || '').match(RE_TOK) || []; }

        // До яких місць у просторі прикріплюються літери назви
        function labelSpecs(el) {
            const n = el.customName || '', out = [];
            if (!el.visible || !n) return out;
            const toks = nameTokens(n), whole = toks.join('') === n;
            if (el.type === 'point') {
                if (whole && toks.length === 1) out.push([el.pos, n]);
            } else if (el.type === 'segment' || el.type === 'ray') {
                if (whole && toks.length === 2) out.push([el.p1, toks[0]], [el.p2, toks[1]]);
            } else if (el.type === 'line') {
                if (whole && toks.length === 2) out.push([el.p1, toks[0]], [el.p2, toks[1]]);
                else if (RE_SMALL.test(n)) {
                    const sp = spanForElement(el), c = clipSegmentToBox(sp[0], sp[1], roomBox()) || sp;
                    out.push([c[1].clone().lerp(c[0], 0.08), n]); // біля кінця прямої, а не посередині
                }
            } else if (el.type === 'dihedral') {
                if (whole && toks.length === 2) out.push([el.p1, toks[0]], [el.p2, toks[1]]);
                else if (RE_GREEK.test(n) || RE_SMALL.test(n)) {
                    const dg = dihedralGeom(el);
                    if (dg) { const bis = dg.u.clone().add(dg.w); if (bis.lengthSq() < 1e-6) bis.copy(dg.u); bis.normalize(); out.push([dg.M.clone().addScaledVector(bis, 0.9), n]); }
                }
            } else if (el.type === 'angle') {
                if (whole && toks.length === 3) out.push([el.p1, toks[0]], [el.p2, toks[1]], [el.p3, toks[2]]);
                else if (RE_GREEK.test(n) || RE_SMALL.test(n)) {
                    const ag = angleGeom(el);
                    if (ag) { const bis = ag.u.clone().add(ag.w); if (bis.lengthSq() < 1e-6) bis.copy(ag.u); bis.normalize(); out.push([ag.V.clone().addScaledVector(bis, ag.r * 1.8), n]); }
                }
            } else if (el.type === 'plane') {
                if (whole && toks.length === 3) out.push([el.p1, toks[0]], [el.p2, toks[1]], [el.p3, toks[2]]);
                else if (RE_GREEK.test(n)) {
                    // біля верхнього кута видимої частини площини, трохи всередину, щоб підпис не перекривав її
                    const poly = computePlanePolygon(el.p1, el.p2, el.p3, false);
                    if (poly && poly.length >= 3) {
                        let v = poly[0];
                        poly.forEach(q => { if (q.y > v.y + 1e-6 || (Math.abs(q.y - v.y) < 1e-6 && q.x > v.x)) v = q; });
                        const cen = poly.reduce((a, q) => a.add(q), new THREE.Vector3()).multiplyScalar(1 / poly.length);
                        out.push([v.clone().lerp(cen, 0.12), n]);
                    } else out.push([new THREE.Vector3().add(el.p1).add(el.p2).add(el.p3).multiplyScalar(1 / 3), n]);
                }
            }
            return out;
        }

        let labelsGroup = null;
        const labelSprites = new Map();

        // Підпис завжди 12 px, незалежно від масштабу сцени (sizeAttenuation: false)
        function makeLabelSprite(text) {
            const light = document.documentElement.dataset.theme === 'light';
            const txt = fmtName(text), K = 3, fs = 12, font = `italic 600 ${fs * K}px Inter, sans-serif`;
            const cv = document.createElement('canvas'), g = cv.getContext('2d');
            g.font = font;
            const w = Math.ceil(g.measureText(txt).width) + 8 * K, h = Math.ceil(fs * K * 1.5);
            cv.width = w; cv.height = h;
            g.font = font; g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 2.5 * K;
            g.strokeStyle = light ? '#E4D4C8' : '#2B2325';
            g.strokeText(txt, w / 2, h / 2);
            g.fillStyle = light ? '#2B2325' : '#FFF5EA';
            g.fillText(txt, w / 2, h / 2);
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false, sizeAttenuation: false }));
            sp.renderOrder = 30;
            sp.center.set(-0.1, -0.2);
            sp.userData = { wpx: w / K, hpx: h / K, text, light };
            return sp;
        }

        function disposeLabel(sp) { labelsGroup.remove(sp); sp.material.map.dispose(); sp.material.dispose(); }

        function updateLabels() {
            if (!labelsGroup) { labelsGroup = new THREE.Group(); scene.add(labelsGroup); }
            const H = document.getElementById('canvas-container').clientHeight || 1;
            const f = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
            const light = document.documentElement.dataset.theme === 'light';
            const items = [];
            elements.forEach(el => labelSpecs(el).forEach(([pos, text], i) => items.push([el.id + ':' + i, pos, text])));
            if (axesOn) AXIS_LABELS.forEach(([pos, text], i) => items.push(['axis:' + i, pos, text]));
            flashlights.forEach(f => { if (f.visible && f.name) items.push(['fl:' + f.id, f.meshGroup.position.clone().add(new THREE.Vector3(0, 0.5, 0)), f.name]); });
            const seen = new Set();
            items.forEach(([key, pos, text]) => {
                seen.add(key);
                let sp = labelSprites.get(key);
                if (sp && (sp.userData.text !== text || sp.userData.light !== light)) { disposeLabel(sp); sp = null; }
                if (!sp) { sp = makeLabelSprite(text); labelSprites.set(key, sp); labelsGroup.add(sp); }
                sp.position.copy(pos);
                sp.scale.set(sp.userData.wpx / H * f, sp.userData.hpx / H * f, 1);
            });
            labelSprites.forEach((sp, key) => { if (!seen.has(key)) { disposeLabel(sp); labelSprites.delete(key); } });
        }

