        // ---- Вікно «Назва та координати» ----
        // Ліхтарик у вікні редагування виглядає як елемент з однією точкою
        function flashAsEl(id) {
            const fl = flashlights.find(f => f.id === id);
            return fl ? { id: fl.id, type: 'flashlight', customName: fl.name, pos: fl.meshGroup.position, visible: true, _fl: fl } : null;
        }

        let editingId = null;
        function closeEditElement() {
            const m = document.getElementById('edit-modal');
            if (m) m.remove();
            editingId = null;
        }

        function openEditElement(id) {
            const el = elements.find(e => e.id === id) || flashAsEl(id);
            if (!el) return;
            closeEditElement();
            editingId = id;
            const T = el.type, nm = el.customName || '';
            const need = { point: 1, flashlight: 1, segment: 2, ray: 2, line: 2, plane: 3, angle: 3, dihedral: 2 }[T];
            const toks = nameTokens(nm), names = (toks.join('') === nm && toks.length === need) ? toks : [];
            const labels = { dihedral: ['Ребро: початок', 'Ребро: кінець'], angle: ['Край', 'Вершина', 'Край'], flashlight: ['Назва ліхтарика'], point: ['Назва точки'], segment: ['Початок', 'Кінець'], ray: ['Початок', 'Точка на промені'], line: ['Перша точка', 'Друга точка'], plane: ['Точка 1', 'Точка 2', 'Точка 3'] }[T];
            const hint = { dihedral: 'Дві великі літери: початок і кінець ребра (A, B) або одна мала грецька літера (α) біля дужки. Градуси задають кут між гранями.', angle: 'Три великі літери: край, вершина, край (A, B, C) або одна мала грецька літера (α) біля дужки.', flashlight: "Необов'язково. Велика латинська літера з індексом: L_1, L_2 (виходить L₁, L₂). Без назви це просто ліхтарик.", point: "Велика латинська літера: A. Можна зі штрихом або індексом: A', A_1.",
                segment: 'Перша літера прикріпиться до початку, друга до кінця: A та B.',
                ray: 'Перша літера прикріпиться до початку, друга до точки на промені.',
                line: 'Дві великі літери через точки прямої (A та B) або одна мала латинська літера (a).',
                plane: 'Три великі літери через точки площини (A, B, C) або одна мала грецька літера (α).' }[T];
            const pts = (T === 'point' || T === 'flashlight') ? [el.pos] : (T === 'plane' || T === 'angle' || T === 'dihedral') ? [el.p1, el.p2, el.p3] : [el.p1, el.p2];
            const inp = 'w-full bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded-lg px-2 py-1.5 text-xs text-[color:var(--text-main)] outline-none focus:border-[color:var(--border-focus)]';
            const nameInputs = labels.map((l, i) => `<label class="block flex-1 min-w-0"><span class="text-[11px] text-[color:var(--text-soft)]">${l}</span><input id="ed-n${i}" value="${names[i] || ''}" maxlength="8" autocomplete="off" placeholder="${'ABC'[i]}" class="${inp}"></label>`).join('');
            let extra = '';
            if (T === 'line') extra = `<label class="block"><span class="text-[11px] text-[color:var(--text-soft)]">або мала латинська літера</span><input id="ed-small" value="${RE_SMALL.test(nm) ? nm : ''}" maxlength="6" autocomplete="off" placeholder="a" class="${inp}"></label>`;
            if (T === 'plane' || T === 'angle' || T === 'dihedral') extra = `<label class="block"><span class="text-[11px] text-[color:var(--text-soft)]">або мала грецька літера</span><input id="ed-greek" value="${RE_GREEK.test(nm) ? nm : ''}" maxlength="6" autocomplete="off" placeholder="α" class="${inp}"><span class="flex flex-wrap gap-1 mt-1.5">${[...'αβγδεζηθικλμνξπρστφχψω'].map(g => `<button type="button" data-g="${g}" class="w-7 h-7 rounded-lg bg-[color:var(--tint-green-40)] hover:bg-[color:var(--hover-sage)] text-[color:var(--text-main)] text-sm">${g}</button>`).join('')}</span></label>`;
            if (T === 'dihedral') {
                const dgm = dihedralGeom(el);
                extra = `<label class="block"><span class="text-[11px] text-[color:var(--text-soft)]">Двогранний кут, °</span><input id="ed-deg" type="number" min="1" max="179" step="1" value="${dgm ? Math.round(dgm.deg * 10) / 10 : 60}" class="${inp}"></label>` + extra;
            }
            const coordRows = pts.map((p, i) => `<div><span class="text-[11px] text-[color:var(--text-soft)]">${(T === 'point' || T === 'flashlight') ? 'Координати' : (T === 'angle' ? labels[i] : T === 'dihedral' ? ['Ребро: початок', 'Ребро: кінець', 'Точка першої грані'][i] : 'Точка ' + (i + 1)) + (names[i] ? ' (' + fmtName(names[i]) + ')' : '')}</span><div class="grid grid-cols-3 gap-1.5">${[['x', 'z'], ['y', 'x'], ['z', 'y']].map(([ua, wa]) => `<input id="ed-${i}${ua}" type="number" step="0.1" value="${+p[wa].toFixed(3)}" placeholder="${ua}" class="${inp}">`).join('')}</div></div>`).join('');

            const wrap = document.createElement('div');
            wrap.id = 'edit-modal';
            wrap.className = 'fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/40';
            wrap.innerHTML = `<div class="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-2xl bg-[color:var(--bg-modal)] border border-[color:var(--border-deep)] text-[color:var(--text-main)] p-4 shadow-2xl space-y-3">
                <div class="flex items-center justify-between"><h3 class="text-sm font-bold">${T === 'flashlight' ? 'Ліхтарик' : elementBaseName(el)}${nm ? ' ' + fmtName(nm) : ''}</h3><button type="button" id="ed-x" class="w-9 h-9 rounded-lg bg-[color:var(--btn-bg-plain)] hover:bg-[color:var(--btn-bg-hover)]"><i class="fa-solid fa-xmark"></i></button></div>
                <div class="space-y-2"><div class="flex gap-2">${nameInputs}</div>${extra}<p class="text-xs leading-snug text-[color:var(--text-soft)]">${hint}</p></div>
                <div class="space-y-2">${coordRows}<p class="text-xs text-[color:var(--text-soft)]">Точка може бути й поза лабораторією: відрізок видно лише в її межах, доки не ввімкнено нескінченність потрібної стінки.</p></div>
                <p id="ed-err" class="hidden text-xs font-semibold text-[color:var(--text-accent)]"></p>
                <div class="flex gap-2"><button type="button" id="ed-ok" class="flex-1 h-9 rounded-xl bg-[color:var(--fill-green)] hover:bg-[color:var(--hover-green-light)] text-[color:var(--text-main)] text-xs font-semibold">Зберегти</button><button type="button" id="ed-cancel" class="flex-1 h-9 rounded-xl border border-[color:var(--border-main)] bg-[color:var(--btn-bg)] hover:bg-[color:var(--btn-bg-hover)] text-xs font-semibold text-[color:var(--text-main)]">Скасувати</button></div>
            </div>`;
            document.body.appendChild(wrap);
            wrap.addEventListener('mousedown', e => { if (e.target === wrap) closeEditElement(); });
            wrap.addEventListener('keydown', e => {
                if (e.key === 'Escape') closeEditElement();
                else if (e.key === 'Enter' && e.target.tagName === 'INPUT') saveEditElement();
            });
            wrap.querySelector('#ed-x').onclick = wrap.querySelector('#ed-cancel').onclick = closeEditElement;
            wrap.querySelector('#ed-ok').onclick = saveEditElement;
            wrap.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { const i = wrap.querySelector('#ed-greek'); i.value = b.dataset.g; i.focus(); });
            const first = wrap.querySelector('#ed-n0');
            setTimeout(() => { first.focus(); first.select(); }, 30);
        }

        function saveEditElement() {
            const el = elements.find(e => e.id === editingId) || flashAsEl(editingId), m = document.getElementById('edit-modal');
            if (!el || !m) { closeEditElement(); return; }
            const val = id => normName((m.querySelector('#' + id) || {}).value);
            const err = msg => { const e = m.querySelector('#ed-err'); e.textContent = msg; e.classList.remove('hidden'); };
            const T = el.type, need = { point: 1, flashlight: 1, segment: 2, ray: 2, line: 2, plane: 3, angle: 3, dihedral: 2 }[T];
            const parts = Array.from({ length: need }, (_, i) => val('ed-n' + i));
            const filled = parts.filter(Boolean);
            const bad = parts.find(p => p && !RE_ONE.test(p));
            if (bad) return err("«" + bad + "»: потрібна одна велика латинська літера, можна зі штрихом чи індексом: A, A', A_1");
            let name = '';
            if (T === 'line' && val('ed-small')) {
                if (!RE_SMALL.test(val('ed-small'))) return err('Для прямої підійде одна мала латинська літера, наприклад a');
                if (filled.length) return err('Залиште або дві точки, або одну малу літеру');
                name = val('ed-small');
            } else if ((T === 'plane' || T === 'angle' || T === 'dihedral') && val('ed-greek')) {
                if (!RE_GREEK.test(val('ed-greek'))) return err('Для площини підійде одна мала грецька літера, наприклад α');
                if (filled.length) return err('Залиште або три точки, або одну грецьку літеру');
                name = val('ed-greek');
            } else if (filled.length) {
                if (filled.length !== need) return err('Заповніть усі літери (' + need + ') або залиште поля порожніми');
                name = parts.join('');
            }
            const pts = (T === 'point' || T === 'flashlight') ? [el.pos] : (T === 'plane' || T === 'angle' || T === 'dihedral') ? [el.p1, el.p2, el.p3] : [el.p1, el.p2];
            const nv = pts.map((p, i) => { const g = a => parseFloat(m.querySelector('#ed-' + i + a).value); return new THREE.Vector3(g('y'), g('z'), g('x')); });
            if (nv.some(p => isNaN(p.x + p.y + p.z))) return err('Введіть усі координати числами');
            nv.forEach(p => p.clampScalar(-1000, 1000)); // лише захист від безглуздо великих чисел
            if (T === 'plane' && new THREE.Vector3().subVectors(nv[1], nv[0]).cross(new THREE.Vector3().subVectors(nv[2], nv[0])).length() < 1e-4) return err('Три точки площини лежать на одній прямій');
            if (T !== 'point' && T !== 'plane' && T !== 'flashlight' && nv[0].distanceTo(nv[1]) < 1e-4) return err('Дві точки збігаються');
            if (T === 'angle' && nv[2].distanceTo(nv[1]) < 1e-4) return err('Вершина збігається з краєм кута');
            let newTheta = null;
            if (T === 'dihedral') {
                const dv = parseFloat(m.querySelector('#ed-deg').value);
                if (!(dv >= 1 && dv <= 179)) return err('Двогранний кут має бути від 1° до 179°');
                newTheta = (el.theta < 0 ? -1 : 1) * dv * Math.PI / 180;
                if (!dihedralGeom({ p1: nv[0], p2: nv[1], p3: nv[2], theta: newTheta })) return err('Точка першої грані лежить на ребрі');
            }

            saveState();
            el.customName = name;
            if (el._fl) el._fl.name = name;
            pts.forEach((p, i) => p.copy(nv[i]));
            if (newTheta !== null) el.theta = newTheta;
            if (T === 'point') {
                el.meshGroup.children.forEach(c => { if (c.isMesh) c.position.copy(el.pos); });
            } else if (T !== 'flashlight') {
                rebuildElementGeometry(el);
                ['handle_1', 'handle_2', 'handle_3'].forEach((hn, i) => { const h = el.meshGroup.getObjectByName(hn); if (h && pts[i]) h.position.copy(pts[i]); });
            }
            closeEditElement();
            renderElementsListUI();
            renderFlashlightsListUI();
            updateAllProjections();
        }

        // Перенесення цілого елемента мишею
        function moveWholeElement(event) {
            const ms = moveState;
            if (!ms.moved) {
                if (Math.hypot(event.clientX - ms.cx, event.clientY - ms.cy) < 4) return; // дрібне тремтіння не вважаємо перенесенням
                saveState();
                ms.moved = true;
            }
            raycaster.setFromCamera(mouse, camera);
            const hit = new THREE.Vector3();
            if (!raycaster.ray.intersectPlane(dragPlane, hit)) return;
            const d = hit.sub(ms.start);
            ['p1', 'p2', 'p3'].forEach(k => { if (ms.orig[k]) ms.elem[k].copy(ms.orig[k]).add(d); });
            rebuildElementGeometry(ms.elem);
            ['handle_1', 'handle_2', 'handle_3'].forEach((hn, i) => {
                const h = ms.elem.meshGroup.getObjectByName(hn), p = ms.elem['p' + (i + 1)];
                if (h && p) h.position.copy(p);
            });
            updateAllProjections();
        }

