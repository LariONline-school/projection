        // ============================================================
        // ПІДСВІТКА при наведенні курсора та виділенні: МІНЯЙТЕ КОЛЬОРИ ТУТ
        // ============================================================
        const HIGHLIGHT_SMALL = 0xFF6B6B; // <-- ЛІНІЇ, ТОЧКИ, відрізки, промені та проєкції/перетини (дрібні елементи)
        const HIGHLIGHT_PLANE = 0xC9D6A0; // <-- ПЛОЩИНИ (світліший відтінок)
        // ============================================================

        // ============================================================
        // МАГНІТНІСТЬ: радіус притягання в пікселях екрана. Більше число = сильніше притягує
        // ============================================================
        const SNAP_POINT_PX = 18;  // <-- до точок і ручок елементів
        const SNAP_EDGE_PX = 8;    // <-- до ребер (ліній, променів, відрізків)
        const SNAP_CORNER_PX = 10; // <-- до кутів лабораторії
        let snapDisabled = false;  // стає true, поки затиснутий Shift: магніт повністю вимкнений
        const GRAB_PX = 20;        // <-- наскільки близько до точки треба навести, щоб її схопити й перетягти
        // ============================================================

        // ---- Теми: світла й темна палітри 3D-сцени (інтерфейс керується CSS) ----
        const THEMES = {
            dark: { bg: 0x2B2325, bgCss: '#2B2325', axisX: 0xC18A76, axisY: 0xC9D6A0, axisZ: 0xE4D4C8, wall: 0x3A5342, grid1: 0x8B9B90, grid2: 0x4A5D4E, line: 0xFFF5EA, segment: 0xE4D4C8, ray: 0xE8C07A, cursor: 0xFFF5EA, drop: 0xC9D6A0, ref: 0xE8C07A },
            light: { bg: 0xE4D4C8, bgCss: '#E4D4C8', axisX: 0x7A2633, axisY: 0x3A5342, axisZ: 0xC18A76, wall: 0x8B9B90, grid1: 0x3A5342, grid2: 0x8B9B90, line: 0x2B2325, segment: 0x7E4850, ray: 0x3A5342, cursor: 0x2B2325, drop: 0x3A5342, ref: 0x7A2633 }
        };
        let THEME = THEMES.dark;

        // Координати для користувача: x (уперед до глядача), y (праворуч), z (вгору). Світові: X праворуч, Y вгору, Z до глядача
        function U2W(x, y, z) { return new THREE.Vector3(y, z, x); }

        // ---- Осі координат: початок (0,0,0) на підлозі посередині; x, z від −4 до 4, y від 0 до 8 ----
        let axesOn = false, axesGroup = null;
        const AXIS_LABELS = [[new THREE.Vector3(HALF + 0.4, 0.03, 0), 'y'], [new THREE.Vector3(0, ROOM_SIZE + 0.3, 0), 'z'], [new THREE.Vector3(0, 0.03, HALF + 0.4), 'x']];

        function buildAxes() {
            if (axesGroup) { scene.remove(axesGroup); disposeObject(axesGroup); axesGroup = null; }
            if (!axesOn) return;
            axesGroup = new THREE.Group();
            const y0 = 0.03; // трохи над підлогою, щоб не мерехтіти разом із її сіткою
            [[new THREE.Vector3(-HALF, y0, 0), new THREE.Vector3(HALF, y0, 0), THEME.axisY],
             [new THREE.Vector3(0, y0, 0), new THREE.Vector3(0, ROOM_SIZE, 0), THEME.axisZ],
             [new THREE.Vector3(0, y0, -HALF), new THREE.Vector3(0, y0, HALF), THEME.axisX]
            ].forEach(([a, b, col]) => axesGroup.add(createThickCylinderLine([a, b], col, 0.035, {}, true)));
            const tick = (x, y, z, col) => {
                const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: col }));
                m.position.set(x, y, z);
                axesGroup.add(m);
            };
            for (let i = -HALF; i <= HALF; i++) if (i !== 0) { tick(i, y0, 0, THEME.axisY); tick(0, y0, i, THEME.axisX); }
            for (let i = 1; i < ROOM_SIZE; i++) tick(0, i, 0, THEME.axisZ);
            scene.add(axesGroup);
        }

        function setAxes(on) {
            axesOn = !!on;
            const cb = document.getElementById('toggle-axes');
            if (cb) cb.checked = axesOn;
            buildAxes();
        }

        function recolorGrid(g) {
            if (!g || !g.geometry || !g.geometry.attributes.color) return;
            const a = g.geometry.attributes.color, div = a.count / 4 - 1;
            const c1 = new THREE.Color(THEME.grid1), c2 = new THREE.Color(THEME.grid2);
            for (let i = 0; i <= div; i++) {
                const c = (i === div / 2) ? c1 : c2;
                for (let v = 0; v < 4; v++) a.setXYZ(i * 4 + v, c.r, c.g, c.b);
            }
            a.needsUpdate = true;
        }

        function updateThemeButton() {
            const light = document.documentElement.dataset.theme === 'light';
            document.getElementById('theme-icon').className = 'fa-solid ' + (light ? 'fa-moon' : 'fa-sun') + ' text-[color:var(--text-accent)]';
            document.getElementById('theme-label').innerText = light ? 'Темна' : 'Світла';
        }

        function applyTheme(name) {
            THEME = THEMES[name];
            document.documentElement.dataset.theme = name;
            try { localStorage.setItem('lab-theme', name); } catch (e) {}
            scene.background = new THREE.Color(THEME.bg);
            Object.values(wallMeshes).forEach(m => { if (m && m.material) m.material.color.setHex(THEME.wall); });
            Object.values(gridMeshes).forEach(recolorGrid);
            buildAxes();
            elements.forEach(el => { if (el.type === 'segment' || el.type === 'ray' || el.type === 'line') rebuildElementGeometry(el); });
            renderElementsListUI();
            updateAllProjections();
            applyHighlightStyles();
            updateThemeButton();
        }

        // «Крупний інтерфейс»: 125% або 150% (CSS zoom панелі, вікон і підказок); за замовчуванням вимкнено
        let uiZoom = 1;
        function setUiScale(level) {
            const root = document.documentElement;
            if (level) root.dataset.ui = level; else delete root.dataset.ui;
            uiZoom = level ? parseInt(level, 10) / 100 : 1;
            try { localStorage.setItem('lab-ui', level || ''); } catch (e) {}
            const b = document.getElementById('btn-ui-scale'), ic = document.getElementById('ui-scale-icon'), lab = document.getElementById('ui-scale-label');
            if (b) b.classList.toggle('ui-on', !!level);
            if (ic) ic.classList.toggle('hidden', !!level);
            if (lab) { lab.classList.toggle('hidden', !level); lab.textContent = level ? level + '%' : ''; }
        }
        function cycleUiScale() {
            const cur = document.documentElement.dataset.ui || null;
            setUiScale(cur === '125' ? '150' : cur === '150' ? null : '125');
        }

        function toggleTheme() { applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'); }

        // Панель прозора разом зі стінками: повзунок прозорості стінок керує і нею
        function applyLampOpacity(val) {
            if (!ceilingLampGroup) return;
            ceilingLampGroup.traverse(o => {
                if (o.isMesh && o.material) {
                    o.material.transparent = true;
                    o.material.opacity = val;
                    o.material.depthWrite = val > 0.95;
                }
            });
        }

