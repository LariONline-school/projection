        function setupUIListeners() {
            document.getElementById('toggle-ceiling-lamp').addEventListener('change', (e) => {
                setCeilingLamp(e.target.checked, true);
            });

            document.getElementById('toggle-axes').addEventListener('change', e => { saveState(); setAxes(e.target.checked); });
            Object.keys(ROOM_PLANES).forEach(k => {
                document.getElementById('wall-' + k).addEventListener('change', () => {
                    applyWallVisibility(k);
                    updateAllProjections();
                });
            });

            document.getElementById('wall-opacity').addEventListener('input', (e) => {
                const val = parseFloat(e.target.value);
                document.getElementById('wall-opacity-val').innerText = Math.round(val * 100) + '%';
                Object.values(wallMeshes).forEach(mesh => { if (mesh && mesh.material) mesh.material.opacity = val; });
                applyLampOpacity(val);
            });

            document.getElementById('grid-opacity').addEventListener('input', (e) => {
                const val = parseFloat(e.target.value);
                document.getElementById('grid-opacity-val').innerText = Math.round(val * 100) + '%';
                Object.values(gridMeshes).forEach(grid => { if (grid && grid.material) { grid.material.opacity = val; grid.material.transparent = true; } });
            });

            document.getElementById('camera-zoom').addEventListener('input', (e) => {
                const val = parseFloat(e.target.value);
                document.getElementById('zoom-val').innerText = Math.round(val) + '%';
                
                if (isInsideRoom) {
                    const centerRoom = new THREE.Vector3(0, HALF, 0);
                    const maxDistInside = HALF - 0.8;
                    const minDistInside = 0.05;
                    const currentDist = minDistInside + (val / 100) * (maxDistInside - minDistInside);

                    const dir = camera.position.clone().sub(centerRoom);
                    if (dir.lengthSq() < 0.0001) dir.set(0, 0, 1);
                    dir.normalize();

                    camera.position.copy(centerRoom).addScaledVector(dir, currentDist);
                    controls.target.copy(centerRoom).addScaledVector(dir, currentDist + 1.0);
                } else {
                    const dist = 35 - (val / 100) * 27;
                    const dir = camera.position.clone().sub(controls.target).normalize();
                    camera.position.copy(controls.target).addScaledVector(dir, dist);
                }
            });

            document.getElementById('size-point-slider').addEventListener('input', (e) => {
                pointSizeScale = parseFloat(e.target.value);
                document.getElementById('point-size-val').innerText = Math.round(pointSizeScale * 100) + '%';
                updateAllSizesAndProjections();
            });

            document.getElementById('size-segment-slider').addEventListener('input', (e) => {
                segmentThicknessScale = parseFloat(e.target.value);
                document.getElementById('segment-thickness-val').innerText = Math.round(segmentThicknessScale * 100) + '%';
                updateAllSizesAndProjections();
            });

            document.getElementById('size-line-slider').addEventListener('input', (e) => {
                lineThicknessScale = parseFloat(e.target.value);
                document.getElementById('line-thickness-val').innerText = Math.round(lineThicknessScale * 100) + '%';
                updateAllSizesAndProjections();
            });

            document.getElementById('size-projection-slider').addEventListener('input', (e) => {
                projectionThicknessScale = parseFloat(e.target.value);
                document.getElementById('projection-thickness-val').innerText = Math.round(projectionThicknessScale * 100) + '%';
                updateAllProjections();
            });
        }

        let accordionStates = { 'acc-lights': false, 'acc-walls': true, 'acc-creator': true, 'acc-elements': true, 'acc-style': true, 'acc-file': true };

        function setPanelTab(name) {
            document.querySelectorAll('#sidebar [data-tab]').forEach(el => el.classList.toggle('hidden', el.dataset.tab !== name));
            document.querySelectorAll('#panel-tabs [data-tabbtn]').forEach(b => {
                b.className = 'py-1.5 rounded-xl font-semibold transition ' + (b.dataset.tabbtn === name ? 'bg-[color:var(--fill-wine-deep)] text-[color:var(--text-main)] shadow' : 'text-[color:var(--text-soft)] hover:bg-[color:var(--hover-soft)]');
            });
        }

        function toggleAccordion(id) {
            accordionStates[id] = !accordionStates[id];
            const content = document.getElementById(`content-${id}`);
            const icon = document.getElementById(`icon-${id}`);
            if (accordionStates[id]) {
                content.style.display = 'block';
                icon.style.transform = 'rotate(0deg)';
            } else {
                content.style.display = 'none';
                icon.style.transform = 'rotate(-90deg)';
            }
        }

        function initAccordions() {
            Object.keys(accordionStates).forEach(id => {
                const content = document.getElementById(`content-${id}`);
                const icon = document.getElementById(`icon-${id}`);
                if (!accordionStates[id]) {
                    content.style.display = 'none';
                    if (icon) icon.style.transform = 'rotate(-90deg)';
                } else {
                    content.style.display = 'block';
                    if (icon) icon.style.transform = 'rotate(0deg)';
                }
            });
        }

        // --- Category Switcher & Dynamic Action Panel ---
        // Група «Найпростіші»: точка, пряма, площина. Решта в групі «Інші» (назву можна змінити в HTML: кнопка #grp-other)
        const CAT_GROUPS = { basic: ['point', 'line', 'plane'], other: ['segment', 'ray', 'angle', 'dihedral', 'perpendicular'] };
        let categoryGroup = 'basic';
        function setCategoryGroup(g) { selectCategory(CAT_GROUPS[g].includes(activeCategory) ? activeCategory : CAT_GROUPS[g][0]); }

        function selectCategory(cat) {
            activeCategory = cat;
            const grp = CAT_GROUPS.basic.includes(cat) ? 'basic' : 'other';
            categoryGroup = grp;
            [['basic', 'grp-basic'], ['other', 'grp-other']].forEach(([g, id]) => {
                const gb = document.getElementById(id);
                if (gb) gb.className = 'py-1.5 rounded-lg font-semibold transition ' + (g === grp ? 'text-[color:var(--text-main)] bg-[color:var(--fill-wine-deep)] shadow' : 'text-[color:var(--text-soft)] hover:text-[color:var(--text-main)] hover:bg-[color:var(--hover-soft)]');
            });
            const spans = grp === 'basic' ? { point: 2, line: 2, plane: 2 } : { segment: 2, ray: 2, angle: 2, dihedral: 3, perpendicular: 3 };
            ['point', 'segment', 'ray', 'line', 'plane', 'angle', 'dihedral', 'perpendicular'].forEach(c => {
                const t = document.getElementById('tab-' + c);
                if (!t) return;
                t.className = (CAT_GROUPS[grp].includes(c) ? '' : 'hidden ') + 'col-span-' + (spans[c] || 2) + ' py-1.5 rounded-lg font-medium transition ' + (c === cat ? 'text-[color:var(--text-main)] bg-[color:var(--fill-wine-deep)] shadow' : 'text-[color:var(--text-soft)] hover:text-[color:var(--text-main)] hover:bg-[color:var(--hover-soft)]');
            });
            renderCoordsInputs();
            isCoordsPanelOpen = false;
            document.getElementById('coords-panel').classList.add('hidden');
            activateDrawMode(null);
        }

        function renderDynamicButtons() {
            const area = document.getElementById('dynamic-buttons-area');
            const tool = activeDrawTool, c = activeCategory;
            const b = (onclick, icon, color, label, active, extra = '') => `
                <button onclick="${onclick}" class="${extra} p-2 rounded-xl border flex flex-col items-center gap-1 transition text-[color:var(--text-main)] ${active ? 'bg-[color:var(--fill-wine-deep)] border-[color:var(--border-active)] ring-1 ring-[color:var(--border-active)]' : 'bg-[color:var(--bg-card)] hover:bg-[color:var(--hover-card)] border-[color:var(--border-deep)]'}">
                    <i class="fa-solid ${icon} text-sm" style="color:var(${color === '#C18A76' ? '--text-accent' : '--text-sage'})"></i>
                    <span class="text-center leading-tight">${label}</span>
                </button>`;
            const coords = b('toggleCoordsPanel()', 'fa-sliders', '#C18A76', 'Точні координати', isCoordsPanelOpen);
            let cols = 3, html = '';
            if (c === 'point') {
                cols = 2;
                html = b("activateDrawMode('point')", 'fa-location-dot', '#8B9B90', 'Клік у сцені', tool === 'point') + coords;
            } else if (c === 'segment' || c === 'ray' || c === 'line') {
                const click = c === 'ray' ? 'Два кліки (початок і напрям)' : 'Два кліки';
                html = coords
                    + b(`activateDrawMode('${c}_2click')`, 'fa-arrow-pointer', '#C18A76', click, tool === c + '_2click')
                    + b(`activateDrawMode('${c}_drag')`, 'fa-hand-pointer', '#C18A76', 'Провести лінію', tool === c + '_drag');
            } else if (c === 'plane') {
                cols = 2;
                html = b('toggleCoordsPanel()', 'fa-sliders', '#C18A76', 'Три точки за координатами', isCoordsPanelOpen)
                    + b("activateDrawMode('plane_3click')", 'fa-cube', '#C18A76', 'Три точки у просторі', tool === 'plane_3click')
                    + b('addPlaneFromSelectedObjects()', 'fa-object-group', '#8B9B90', 'Вибрані елементи', false, 'col-span-2');
            } else if (c === 'angle') {
                cols = 2;
                html = b("activateDrawMode('angle_3click')", 'fa-angle-left', '#C18A76', 'Три точки: край, вершина, край', tool === 'angle_3click')
                    + b("activateDrawMode('angle_deg')", 'fa-ruler-combined', '#C18A76', 'За градусною мірою', tool === 'angle_deg')
                    + b("activateDrawMode('angle_elems')", 'fa-arrows-to-dot', '#C18A76', 'З існуючих елементів (які перетинаються)', tool === 'angle_elems', 'col-span-2')
                    + `<div class="col-span-2 flex items-center gap-2 p-2 rounded-xl bg-[color:var(--bg-card)] border border-[color:var(--border-deep)]">
                        <label for="angle-deg" class="flex-1 text-xs text-[color:var(--text-soft)]">Градусна міра (вершина, сторона, потім напрям)</label>
                        <input id="angle-deg" type="number" min="1" max="179" step="1" value="${angleDeg}" oninput="setAngleDeg(this.value)" class="w-16 bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center text-xs text-[color:var(--text-main)] outline-none focus:border-[color:var(--border-focus)]">
                        <span class="text-xs text-[color:var(--text-soft)]">°</span>
                    </div>`;
            } else if (c === 'dihedral') {
                cols = 2;
                html = b("activateDrawMode('dihedral_4')", 'fa-book-open', '#C18A76', 'Ребро і дві точки граней', tool === 'dihedral_4')
                    + b("activateDrawMode('dihedral_deg')", 'fa-ruler-combined', '#C18A76', 'За градусною мірою', tool === 'dihedral_deg')
                    + b("activateDrawMode('dihedral_planes')", 'fa-clone', '#C18A76', 'З двох існуючих площин (які перетинаються)', tool === 'dihedral_planes', 'col-span-2')
                    + `<div class="col-span-2 flex items-center gap-2 p-2 rounded-xl bg-[color:var(--bg-card)] border border-[color:var(--border-deep)]">
                        <label for="angle-deg" class="flex-1 text-xs text-[color:var(--text-soft)]">Градусна міра (ребро, перша грань, потім напрям)</label>
                        <input id="angle-deg" type="number" min="1" max="179" step="1" value="${angleDeg}" oninput="setAngleDeg(this.value)" class="w-16 bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center text-xs text-[color:var(--text-main)] outline-none focus:border-[color:var(--border-focus)]">
                        <span class="text-xs text-[color:var(--text-soft)]">°</span>
                    </div>`;
            } else if (c === 'perpendicular') {
                cols = 1;
                html = b("activateDrawMode('perp')", 'fa-ruler-combined', '#8B9B90', 'Перпендикуляр', tool === 'perp')
                    + '<p class="text-xs leading-snug text-[color:var(--text-soft)]">1) Початок: точка чи ребро (магніт), площина або вільне місце в просторі. 2) Елемент у сцені чи у списку, або стінка кнопкою нижче.</p>';
                if (perpPhase === 'target') {
                    html += '<div class="grid grid-cols-3 gap-1">' + Object.keys(ROOM_PLANES).map(k =>
                        `<button onclick="finishPerp({ wallKey: '${k}' })" class="py-1.5 rounded-lg bg-[color:var(--tint-green-50)] hover:bg-[color:var(--hover-strong)] border border-[color:var(--border-main)] text-[11px] text-[color:var(--text-main)] transition">${ROOM_PLANES[k].name}</button>`
                    ).join('') + '</div>';
                }
            }
            {
                html += `<div class="col-span-full mt-1 p-2 rounded-xl bg-[color:var(--bg-card)] border border-[color:var(--border-deep)]" data-tip="Визначає віддаленість точки від ближньої стінки (0%) до дальніх об'єктів (100%). Регулювання: клавіші [ і ]">
                    <div class="flex justify-between text-[11px] text-[color:var(--text-soft)]"><span>Віддалення у просторі</span><span id="depth-val" class="text-[10px] font-mono">${Math.round(depthPct)}%</span></div>
                    <input id="depth-slider" type="range" min="0" max="100" value="${depthPct}" oninput="setDepth(this.value, true)" class="w-full accent-[color:var(--accent-terracotta)]">
                    <div class="flex justify-between px-2 -mt-0.5 mb-0.5">${Array.from({ length: 9 }, () => '<span class="w-px h-1.5 bg-[color:var(--fill-sage)]"></span>').join('')}</div>
                    <div class="flex justify-between text-[11px] text-[color:var(--text-soft-dim)]"><span>ближня стінка</span><span>дальні об'єкти</span></div>
                </div>`;
            }
            area.className = `grid grid-cols-${cols} gap-1.5 text-xs`;
            area.innerHTML = html;
        }

        function toggleCoordsPanel(forceOpen = null) {
            isCoordsPanelOpen = forceOpen !== null ? forceOpen : !isCoordsPanelOpen;
            const panel = document.getElementById('coords-panel');
            if (isCoordsPanelOpen) panel.classList.remove('hidden');
            else panel.classList.add('hidden');
            renderDynamicButtons();
        }

        function renderCoordsInputs() {
            const container = document.getElementById('coords-inputs-container');
            if (activeCategory === 'point') {
                container.innerHTML = `
                    <div class="grid grid-cols-3 gap-1.5">
                        <div><label class="text-[11px] text-[color:var(--text-soft)]">x (−4..4)</label><input type="number" id="inp-p-x" value="0" step="0.5" class="w-full bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded-lg p-1 text-center font-mono text-xs text-[color:var(--text-main)]"></div>
                        <div><label class="text-[11px] text-[color:var(--text-soft)]">y (−4..4)</label><input type="number" id="inp-p-y" value="0" step="0.5" class="w-full bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded-lg p-1 text-center font-mono text-xs text-[color:var(--text-main)]"></div>
                        <div><label class="text-[11px] text-[color:var(--text-soft)]">z (0..8)</label><input type="number" id="inp-p-z" value="3" step="0.5" class="w-full bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded-lg p-1 text-center font-mono text-xs text-[color:var(--text-main)]"></div>
                    </div>
                `;
            } else if (activeCategory === 'segment' || activeCategory === 'ray' || activeCategory === 'line') {
                container.innerHTML = `
                    <div class="space-y-1">
                        <span class="text-[11px] text-[color:var(--text-soft)]">Початок (A):</span>
                        <div class="grid grid-cols-3 gap-1"><input type="number" id="inp-a-x" value="-2" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"><input type="number" id="inp-a-y" value="2" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"><input type="number" id="inp-a-z" value="-1" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"></div>
                        <span class="text-[11px] text-[color:var(--text-soft)]">${activeCategory === 'ray' ? 'Кінець / напрям (B):' : activeCategory === 'line' ? 'Друга точка (B):' : 'Кінець (B):'}</span>
                        <div class="grid grid-cols-3 gap-1"><input type="number" id="inp-b-x" value="2" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"><input type="number" id="inp-b-y" value="5" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"><input type="number" id="inp-b-z" value="1" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"></div>
                    </div>
                `;
            } else if (activeCategory === 'plane') {
                container.innerHTML = `
                    <div class="space-y-1">
                        <span class="text-[11px] text-[color:var(--text-soft)]">Точка 1 (P1):</span>
                        <div class="grid grid-cols-3 gap-1"><input type="number" id="inp-p1-x" value="-2" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"><input type="number" id="inp-p1-y" value="1" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"><input type="number" id="inp-p1-z" value="-2" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"></div>
                        <span class="text-[11px] text-[color:var(--text-soft)]">Точка 2 (P2):</span>
                        <div class="grid grid-cols-3 gap-1"><input type="number" id="inp-p2-x" value="2" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"><input type="number" id="inp-p2-y" value="2" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"><input type="number" id="inp-p2-z" value="-2" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"></div>
                        <span class="text-[11px] text-[color:var(--text-soft)]">Точка 3 (P3):</span>
                        <div class="grid grid-cols-3 gap-1"><input type="number" id="inp-p3-x" value="0" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"><input type="number" id="inp-p3-y" value="6" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"><input type="number" id="inp-p3-z" value="2" class="bg-[color:var(--tint-green-30)] border border-[color:var(--border-main)] rounded p-1 text-center font-mono text-xs text-[color:var(--text-main)]"></div>
                    </div>
                `;
            }
            applyCoordDefaults();
        }

        // Типові значення полів у користувацьких координатах (x, y, z)
        function applyCoordDefaults() {
            const D = { 'inp-a': [-2, -2, 1], 'inp-b': [2, 2, 5], 'inp-p1': [-2, -2, 1], 'inp-p2': [-2, 2, 2], 'inp-p3': [2, 0, 6] };
            Object.keys(D).forEach(id => ['x', 'y', 'z'].forEach((a, i) => {
                const el = document.getElementById(id + '-' + a);
                if (el) { el.value = D[id][i]; el.placeholder = a; }
            }));
        }

        function executeExactCoordinatesCreation() {
            const read = id => {
                const g = a => parseFloat(document.getElementById(id + '-' + a).value) || 0;
                return U2W(g('x'), g('y'), g('z'));
            };
            if (activeCategory === 'point') {
                const p = read('inp-p');
                addPoint(p.x, p.y, p.z);
            } else if (activeCategory === 'segment' || activeCategory === 'ray' || activeCategory === 'line') {
                createLinear(activeCategory, read('inp-a'), read('inp-b'));
            } else if (activeCategory === 'plane') {
                addPlane(read('inp-p1'), read('inp-p2'), read('inp-p3'));
            }
            toggleCoordsPanel(false);
        }

        function activateDrawMode(mode) {
            activeDrawTool = mode;
            clickPoints = [];
            anglePicks = [];
            isDraggingToDraw = false;
            pendingClick = null;
            hoveredElemGroup = null;
            perpPhase = mode === 'perp' ? 'start' : null;
            if (referenceGroup) { scene.remove(referenceGroup); referenceGroup = null; }
            if (tempPreviewMesh) { scene.remove(tempPreviewMesh); tempPreviewMesh = null; }
            if (!mode) hideCursorMarker();
            renderer.domElement.style.cursor = mode ? 'crosshair' : '';

            const ind = document.getElementById('mode-indicator');
            if (mode) {
                const ray = mode.startsWith('ray');
                let txt = 'Клікніть у сцені';
                if (mode === 'plane_3click') txt = planeHint(3);
                else if (mode === 'angle_3click') txt = angleHint('3', 0);
                else if (mode === 'angle_elems') txt = angleHint('el', 0);
                else if (mode === 'dihedral_4') txt = dihedralHint('4', 0);
                else if (mode === 'dihedral_deg') txt = dihedralHint('deg', 0);
                else if (mode === 'dihedral_planes') txt = dihedralHint('pl', 0);
                else if (mode === 'angle_deg') {
                    // якщо виділено відрізок, промінь чи пряму: вершина в їхній першій точці, перша сторона вздовж них
                    const se = elements.filter(e => selectedObjects.has(e.meshGroup));
                    if (se.length === 1 && ['segment', 'ray', 'line'].includes(se[0].type)) { clickPoints = [se[0].p1.clone(), se[0].p2.clone()]; txt = angleHint('deg', 2); }
                    else txt = angleHint('deg', 0);
                }
                else if (mode === 'perp') txt = 'Крок 1: клікніть початок (магніт на точки й ребра; віддалення у просторі: повзунок). Esc скасовує';
                else if (mode.includes('2click')) txt = ray ? 'Клік 1: початок променя' : 'Клік 1: початок';
                else if (mode.includes('drag')) txt = ray ? 'Затисніть на початку й проведіть у напрямку променя' : 'Затисніть і проведіть лінію';
                setModeText(txt);
                ind.classList.remove('hidden');
            } else {
                ind.classList.add('hidden');
            }
            const sc = document.getElementById('sheet-cancel'), stt = document.getElementById('sheet-title');
            if (sc) sc.classList.toggle('hidden', !mode);
            const chn = document.getElementById('canvas-hint');
            if (chn && !mode) chn.classList.add('hidden');
            if (stt && !mode) stt.textContent = 'Панель керування';
            renderDynamicButtons();
        }

