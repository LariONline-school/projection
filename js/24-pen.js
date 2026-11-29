        // ---- Писати на екрані: штрихи — об'єкти (виділяються, переносяться, масштабуються, перефарбовуються, копіюються, скасовуються) ----
        let penMode = false, penTool = 'pen', penColorIdx = 1, penSize = 3, penNextId = 1;
        let penStrokes = [], penSel = new Set(), penUndoStack = [], penRedoStack = [], penClip = [], penPasteN = 0, penDrag = null;
        const penBox = () => document.getElementById('canvas-container');
        const penCanvas = () => document.getElementById('pen-canvas');
        const penDims = () => { const b = penBox(); return { w: b.clientWidth || 1, h: b.clientHeight || 1 }; };
        const penClone = arr => arr.map(s => ({ id: s.id, color: s.color, size: s.size, pts: s.pts.map(p => [p[0], p[1]]) }));
        function penPush() { penUndoStack.push(penClone(penStrokes)); if (penUndoStack.length > 100) penUndoStack.shift(); penRedoStack.length = 0; }
        function penFixSel() { const ids = new Set(penStrokes.map(s => s.id)); penSel = new Set([...penSel].filter(i => ids.has(i))); }
        function penUndo() { if (!penUndoStack.length) return; penRedoStack.push(penClone(penStrokes)); penStrokes = penUndoStack.pop(); penFixSel(); penRedraw(); }
        function penRedo() { if (!penRedoStack.length) return; penUndoStack.push(penClone(penStrokes)); penStrokes = penRedoStack.pop(); penFixSel(); penRedraw(); }
        const penSelList = () => penStrokes.filter(s => penSel.has(s.id));
        function penPx(s) { const { w, h } = penDims(); return s.pts.map(p => [p[0] * w, p[1] * h]); }
        function penSetPx(s, px) { const { w, h } = penDims(); s.pts = px.map(p => [p[0] / w, p[1] / h]); }
        function penBBox(list) {
            if (!list.length) return null;
            let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
            list.forEach(s => { const r = s.size / 2; penPx(s).forEach(([x, y]) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); }); });
            return { x0, y0, x1, y1 };
        }
        function penDistSeg(x, y, a, b) {
            const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
            const t = L2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)) : 0;
            return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y);
        }
        function penHitStroke(s, x, y, rad) {
            const p = penPx(s), tol = s.size / 2 + rad;
            if (p.length === 1) return Math.hypot(p[0][0] - x, p[0][1] - y) <= tol;
            for (let i = 0; i < p.length - 1; i++) if (penDistSeg(x, y, p[i], p[i + 1]) <= tol) return true;
            return false;
        }
        function penTop(x, y, rad) { for (let i = penStrokes.length - 1; i >= 0; i--) if (penHitStroke(penStrokes[i], x, y, rad)) return penStrokes[i]; return null; }
        const penColor = () => getComputedStyle(document.documentElement).getPropertyValue('--pen-' + penColorIdx).trim() || '#fff';

        function penDrawStroke(g, s, k) {
            const { w, h } = penDims();
            g.save(); g.scale(k, k);
            g.lineCap = g.lineJoin = 'round'; g.lineWidth = s.size; g.strokeStyle = g.fillStyle = s.color;
            const p = s.pts.map(q => [q[0] * w, q[1] * h]);
            if (p.length === 1) { g.beginPath(); g.arc(p[0][0], p[0][1], s.size / 2, 0, Math.PI * 2); g.fill(); }
            else {
                g.beginPath(); g.moveTo(p[0][0], p[0][1]);
                for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
                g.lineTo(p[p.length - 1][0], p[p.length - 1][1]); g.stroke();
            }
            g.restore();
        }
        function penHandles(bb) { return { nw: [bb.x0, bb.y0], ne: [bb.x1, bb.y0], sw: [bb.x0, bb.y1], se: [bb.x1, bb.y1] }; }
        function penRedraw() {
            const c = penCanvas(), g = c.getContext('2d'), k = c.width / (penBox().clientWidth || 1);
            g.clearRect(0, 0, c.width, c.height);
            penStrokes.forEach(s => penDrawStroke(g, s, k));
            if (!penMode) return;
            const cs = getComputedStyle(document.documentElement), accent = cs.getPropertyValue('--border-active').trim() || '#C9D6A0';
            g.save(); g.scale(k, k);
            const bb = penBBox(penSelList());
            if (bb) {
                g.strokeStyle = accent; g.lineWidth = 1.5; g.setLineDash([6, 4]);
                g.strokeRect(bb.x0 - 4, bb.y0 - 4, bb.x1 - bb.x0 + 8, bb.y1 - bb.y0 + 8); g.setLineDash([]);
                g.fillStyle = accent;
                Object.values(penHandles({ x0: bb.x0 - 4, y0: bb.y0 - 4, x1: bb.x1 + 4, y1: bb.y1 + 4 })).forEach(([x, y]) => g.fillRect(x - 5, y - 5, 10, 10));
            }
            if (penDrag && penDrag.mode === 'band') {
                const x = Math.min(penDrag.x0, penDrag.x1), y = Math.min(penDrag.y0, penDrag.y1), w = Math.abs(penDrag.x1 - penDrag.x0), h = Math.abs(penDrag.y1 - penDrag.y0);
                g.globalAlpha = 0.15; g.fillStyle = accent; g.fillRect(x, y, w, h); g.globalAlpha = 1; g.strokeStyle = accent; g.lineWidth = 1; g.strokeRect(x, y, w, h);
            }
            g.restore();
        }
        function penResize() {
            const c = penCanvas(), box = penBox();
            if (!c || !box.clientWidth) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            c.width = Math.round(box.clientWidth * dpr); c.height = Math.round(box.clientHeight * dpr);
            penRedraw();
        }
        function penUpdateBar() {
            document.querySelectorAll('[data-pen-color]').forEach(b => { const on = +b.dataset.penColor === penColorIdx; b.classList.toggle('ring-2', on); b.classList.toggle('ring-[color:var(--border-active)]', on); });
            document.querySelectorAll('[data-pen-size]').forEach(b => b.classList.toggle('bg-[color:var(--tint-green-50)]', +b.dataset.penSize === penSize));
            [['pen-tool-pen', 'pen'], ['pen-eraser', 'eraser'], ['pen-select', 'select']].forEach(([id, t]) => { const el = document.getElementById(id); if (el) el.classList.toggle('bg-[color:var(--tint-green-50)]', penTool === t); });
            const c = penCanvas(); if (c) c.style.cursor = !penMode ? '' : penTool === 'select' ? 'default' : penTool === 'eraser' ? 'cell' : 'crosshair';
        }
        function penSetTool(t) { penTool = t; penDrag = null; penUpdateBar(); penRedraw(); }
        function penApplyToSelection(fn) { if (!penSel.size) return false; penPush(); penSelList().forEach(fn); penRedraw(); return true; }
        function penSetColor(i) { penColorIdx = i; if (penTool === 'eraser') penTool = 'pen'; const col = penColor(); penApplyToSelection(s => { s.color = col; }); penUpdateBar(); }
        function penSetSize(v) { penSize = v; if (penTool === 'eraser') penTool = 'pen'; penApplyToSelection(s => { s.size = v; }); penUpdateBar(); }
        function penDeleteSel() { if (!penSel.size) return; penPush(); penStrokes = penStrokes.filter(s => !penSel.has(s.id)); penSel.clear(); penRedraw(); }
        function penCopy() { if (!penSel.size) return false; penClip = penClone(penSelList()); penPasteN = 0; return true; }
        function penPaste() {
            if (!penClip.length) return;
            penPush(); penPasteN++;
            const { w, h } = penDims(), off = 24 * penPasteN;
            penSel = new Set();
            penClone(penClip).forEach(s => { s.id = penNextId++; s.pts = s.pts.map(p => [p[0] + off / w, p[1] + off / h]); penStrokes.push(s); penSel.add(s.id); });
            penSetToolIfDraw(); penRedraw();
        }
        function penSetToolIfDraw() { if (penTool !== 'select') { penTool = 'select'; penUpdateBar(); } }
        function penSelectAll() { penTool = 'select'; penSel = new Set(penStrokes.map(s => s.id)); penUpdateBar(); penRedraw(); }
        function penClearAll() { if (!penStrokes.length) return; penPush(); penStrokes = []; penSel.clear(); penRedraw(); showUndoToast('Записи стерто', penUndo); }
        function penNudge(dx, dy) { if (!penSel.size) return; penPush(); const { w, h } = penDims(); penSelList().forEach(s => { s.pts = s.pts.map(p => [p[0] + dx / w, p[1] + dy / h]); }); penRedraw(); }

        function setPenMode(on) {
            penMode = !!on;
            const c = penCanvas();
            if (penMode) { activateDrawMode(null); hoveredSubElement = null; applyHighlightStyles(); controls.enabled = false; penResize(); }
            else { controls.enabled = true; penSel.clear(); penDrag = null; penRedraw(); }
            document.body.classList.toggle('pen-mode', penMode);
            c.classList.toggle('hidden', !penMode && !penStrokes.length);
            c.style.pointerEvents = penMode ? 'auto' : 'none';
            document.getElementById('pen-bar').classList.toggle('hidden', !penMode);
            document.getElementById('btn-pen').classList.toggle('ui-on', penMode);
            penUpdateBar();
        }

        function setupPen() {
            const c = penCanvas();
            const xy = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
            c.addEventListener('pointerdown', e => {
                if (!penMode) return;
                e.preventDefault(); c.setPointerCapture(e.pointerId);
                const [x, y] = xy(e), { w, h } = penDims();
                if (penTool === 'pen') {
                    penPush();
                    const s = { id: penNextId++, color: penColor(), size: penSize, pts: [[x / w, y / h]] };
                    penStrokes.push(s); penSel.clear(); penDrag = { mode: 'draw', s, last: [x, y] }; penRedraw();
                } else if (penTool === 'eraser') { penDrag = { mode: 'erase', pushed: false }; penEraseAt(x, y); }
                else {
                    const bb = penBBox(penSelList()), pad = bb && { x0: bb.x0 - 4, y0: bb.y0 - 4, x1: bb.x1 + 4, y1: bb.y1 + 4 };
                    const hk = pad && Object.entries(penHandles(pad)).find(([, p]) => Math.hypot(p[0] - x, p[1] - y) <= 10);
                    if (hk) {
                        const opp = { nw: 'se', ne: 'sw', sw: 'ne', se: 'nw' }[hk[0]], an = penHandles(pad)[opp];
                        penDrag = { mode: 'scale', anchor: an, d0: Math.max(Math.hypot(hk[1][0] - an[0], hk[1][1] - an[1]), 1), pushed: false, orig: penSelList().map(s => ({ s, px: penPx(s), size: s.size })) };
                    } else {
                        const hit = penTop(x, y, 4);
                        if (hit) { if (e.shiftKey) { if (penSel.has(hit.id)) penSel.delete(hit.id); else penSel.add(hit.id); } else if (!penSel.has(hit.id)) penSel = new Set([hit.id]); }
                        const inside = hit ? penSel.has(hit.id) : (pad && x >= pad.x0 && x <= pad.x1 && y >= pad.y0 && y <= pad.y1);
                        if (inside) penDrag = { mode: 'move', x0: x, y0: y, pushed: false, orig: penSelList().map(s => ({ s, px: penPx(s) })) };
                        else { if (!e.shiftKey) penSel.clear(); penDrag = { mode: 'band', x0: x, y0: y, x1: x, y1: y, base: new Set(penSel) }; }
                    }
                    penRedraw();
                }
            });
            c.addEventListener('pointermove', e => {
                if (!penDrag) return;
                const [x, y] = xy(e), { w, h } = penDims(), d = penDrag;
                if (d.mode === 'draw') {
                    d.s.pts.push([x / w, y / h]);
                    const g = c.getContext('2d'), k = c.width / w;
                    penDrawStroke(g, { color: d.s.color, size: d.s.size, pts: [[d.last[0] / w, d.last[1] / h], [x / w, y / h]] }, k);
                    d.last = [x, y];
                } else if (d.mode === 'erase') penEraseAt(x, y);
                else if (d.mode === 'move') {
                    if (!d.pushed) { if (Math.hypot(x - d.x0, y - d.y0) < 3) return; penPush(); d.pushed = true; }
                    d.orig.forEach(o => penSetPx(o.s, o.px.map(([px, py]) => [px + x - d.x0, py + y - d.y0]))); penRedraw();
                } else if (d.mode === 'scale') {
                    if (!d.pushed) { penPush(); d.pushed = true; }
                    const f = Math.max(0.1, Math.hypot(x - d.anchor[0], y - d.anchor[1]) / d.d0);
                    d.orig.forEach(o => { penSetPx(o.s, o.px.map(([px, py]) => [d.anchor[0] + (px - d.anchor[0]) * f, d.anchor[1] + (py - d.anchor[1]) * f])); o.s.size = Math.max(1, o.size * f); }); penRedraw();
                } else if (d.mode === 'band') {
                    d.x1 = x; d.y1 = y;
                    const rx0 = Math.min(d.x0, x), ry0 = Math.min(d.y0, y), rx1 = Math.max(d.x0, x), ry1 = Math.max(d.y0, y);
                    penSel = new Set(d.base);
                    penStrokes.forEach(s => { const b = penBBox([s]); if (b.x1 >= rx0 && b.x0 <= rx1 && b.y1 >= ry0 && b.y0 <= ry1) penSel.add(s.id); });
                    penRedraw();
                }
            });
            const end = () => { const d = penDrag; penDrag = null; if (d && d.mode !== 'draw') penRedraw(); else if (d) penRedraw(); };
            c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
            function penEraseAtImpl(x, y) {
                const rad = Math.max(penSize * 1.5, 8), hits = penStrokes.filter(s => penHitStroke(s, x, y, rad));
                if (!hits.length) return;
                if (penDrag && !penDrag.pushed) { penPush(); penDrag.pushed = true; }
                penStrokes = penStrokes.filter(s => !hits.includes(s)); penFixSel(); penRedraw();
            }
            window.penEraseAt = penEraseAtImpl;
            document.querySelectorAll('[data-pen-color]').forEach(b => b.onclick = () => penSetColor(+b.dataset.penColor));
            document.querySelectorAll('[data-pen-size]').forEach(b => b.onclick = () => penSetSize(+b.dataset.penSize));
            document.getElementById('pen-tool-pen').onclick = () => penSetTool('pen');
            document.getElementById('pen-eraser').onclick = () => penSetTool('eraser');
            document.getElementById('pen-select').onclick = () => penSetTool('select');
            document.getElementById('pen-undo').onclick = penUndo;
            document.getElementById('pen-redo').onclick = penRedo;
            document.getElementById('pen-copy').onclick = penCopy;
            document.getElementById('pen-paste').onclick = penPaste;
            document.getElementById('pen-delete').onclick = penDeleteSel;
            document.getElementById('pen-clear').onclick = penClearAll;
            document.getElementById('pen-done').onclick = () => setPenMode(false);

            // Гарячі клавіші (капчур: у режимі запису вони не доходять до решти програми, зокрема до Ctrl+Z лабораторії)
            window.addEventListener('keydown', e => {
                const t = document.activeElement && document.activeElement.tagName;
                if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
                const mod = e.ctrlKey || e.metaKey, code = e.code;
                if (!penMode) {
                    if (!mod && !e.altKey && code === 'KeyP' && !document.getElementById('edit-modal') && !document.getElementById('help-modal')) { e.preventDefault(); setPenMode(true); }
                    return;
                }
                let used = true;
                if (mod && code === 'KeyZ') { if (e.shiftKey) penRedo(); else penUndo(); }
                else if (mod && code === 'KeyY') penRedo();
                else if (mod && code === 'KeyC') penCopy();
                else if (mod && code === 'KeyX') { if (penCopy()) penDeleteSel(); }
                else if (mod && code === 'KeyV') penPaste();
                else if (mod && code === 'KeyA') penSelectAll();
                else if (mod) used = false;
                else if (code === 'Delete' || code === 'Backspace') penDeleteSel();
                else if (code === 'Escape') { if (penSel.size) { penSel.clear(); penRedraw(); } else setPenMode(false); }
                else if (code === 'KeyP') setPenMode(false);
                else if (code === 'KeyB') penSetTool('pen');
                else if (code === 'KeyE') penSetTool('eraser');
                else if (code === 'KeyV') penSetTool('select');
                else if (/^Digit[1-4]$/.test(code)) penSetColor(+code.slice(5));
                else if (code === 'BracketLeft' || code === 'BracketRight') { const sizes = [3, 6, 12], i = sizes.indexOf(penSize); penSetSize(sizes[Math.max(0, Math.min(2, i + (code === 'BracketRight' ? 1 : -1)))]); }
                else if (code === 'ArrowLeft' || code === 'ArrowRight' || code === 'ArrowUp' || code === 'ArrowDown') { const st = e.shiftKey ? 20 : 5; penNudge(code === 'ArrowLeft' ? -st : code === 'ArrowRight' ? st : 0, code === 'ArrowUp' ? -st : code === 'ArrowDown' ? st : 0); }
                else used = false;
                if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
            }, true);
            penUpdateBar();
        }

