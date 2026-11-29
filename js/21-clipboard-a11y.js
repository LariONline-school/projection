        // Ctrl+C копіює виділені елементи; Ctrl+V вставляє там, де востаннє клацнули після копіювання,
        // а якщо не клацали, то поверх оригіналу (з пріоритетом у відмальовуванні, щоб не мерехтіло)
        const clip = { items: [], anchor: null };

        function copySelection() {
            const sel = elements.filter(e => selectedObjects.has(e.meshGroup));
            if (!sel.length) { notify('Спочатку виділіть елемент (Ctrl+C копіює виділене)'); return; }
            clip.items = sel.map(e => ({ type: e.type, inf: !!e.isInfinite, theta: e.theta, pos: e.pos && e.pos.clone(), p1: e.p1 && e.p1.clone(), p2: e.p2 && e.p2.clone(), p3: e.p3 && e.p3.clone() }));
            clip.anchor = null;
            notify('Скопійовано: ' + sel.length + '. Клацніть у сцені, де вставити, і натисніть Ctrl+V');
        }

        function pasteClipboard() {
            if (!clip.items.length) { notify('Немає що вставляти: виділіть елемент і натисніть Ctrl+C'); return; }
            saveState();
            const pts = clip.items.flatMap(it => [it.pos, it.p1, it.p2, it.p3].filter(Boolean));
            const ref = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
            const T = clip.anchor ? clip.anchor.clone().sub(ref) : new THREE.Vector3();
            selectedObjects.clear();
            selectedSubElement = null;
            clip.items.forEach(it => {
                const mv = p => p.clone().add(T);
                if (it.type === 'point') { const p = mv(it.pos); addPoint(p.x, p.y, p.z, false, ''); }
                else if (it.type === 'segment') addSegment(mv(it.p1), mv(it.p2), false, '');
                else if (it.type === 'ray') addRay(mv(it.p1), mv(it.p2), false, it.inf, '');
                else if (it.type === 'line') addLine(mv(it.p1), mv(it.p2), false, it.inf, '');
                else if (it.type === 'dihedral') addDihedral(mv(it.p1), mv(it.p2), mv(it.p3), it.theta || 0, false, '');
                else if (it.type === 'angle') addAngle(mv(it.p1), mv(it.p2), mv(it.p3), false, '');
                else if (it.type === 'plane') addPlane(mv(it.p1), mv(it.p2), mv(it.p3), false, '', it.inf);
                const ne = elements[elements.length - 1];
                if (!clip.anchor) ne.onTop = true;
                selectedObjects.add(ne.meshGroup);
            });
            applyHighlightStyles();
            renderElementsListUI();
            updateAllProjections();
        }

        function setupClipboard() {
            const dom = renderer.domElement;
            let down = null;
            dom.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
            dom.addEventListener('pointerup', e => {
                if (!down) return;
                const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
                down = null;
                if (moved > 6 || !clip.items.length || activeDrawTool) return;
                const r = getPlacementPoint(e);
                if (r) clip.anchor = r.point.clone(); // місце вставлення: останній клік після Ctrl+C
            });
            window.addEventListener('keydown', e => {
                if (penMode) return;
                const t = document.activeElement && document.activeElement.tagName;
                const typing = t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT';
                const modal = document.getElementById('edit-modal') || document.getElementById('help-modal');
                if (!typing && !modal && !e.ctrlKey && !e.metaKey && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); deleteSelection(); return; }
                if (!(e.ctrlKey || e.metaKey)) return;
                if (typing) return;
                if (e.code === 'KeyC') { e.preventDefault(); copySelection(); }
                else if (e.code === 'KeyV') { e.preventDefault(); pasteClipboard(); }
            });
        }

        // Доступність: кнопкам лише з іконкою даємо aria-label із тексту data-tip
        function labelIconButtons() {
            document.querySelectorAll('button[data-tip]:not([aria-label])').forEach(b => {
                if (!b.innerText.trim()) b.setAttribute('aria-label', b.getAttribute('data-tip').replace(/\s*\n\s*/g, '. '));
            });
        }
        function setupA11y() {
            let t = null;
            labelIconButtons();
            new MutationObserver(() => { clearTimeout(t); t = setTimeout(labelIconButtons, 50); }).observe(document.body, { childList: true, subtree: true });
        }

        // ---- Видалення виділеного (Delete / Backspace) ----
        function deleteSelection() {
            const els = elements.filter(e => selectedObjects.has(e.meshGroup));
            const fls = flashlights.filter(f => selectedObjects.has(f.meshGroup.getObjectByName('flashlight_bulb')));
            if (!els.length && !fls.length) return;
            saveState();
            els.forEach(e => deleteElement(e.id, false));
            fls.forEach(f => deleteFlashlight(f.id, false));
            selectedObjects.clear();
            selectedSubElement = null;
            applyHighlightStyles();
            renderElementsListUI();
            renderFlashlightsListUI();
            showUndoToast('Видалено: ' + (els.length + fls.length));
        }

