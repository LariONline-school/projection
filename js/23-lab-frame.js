        // ---- Рамка лабораторії: вершини й ребра куба. Не елементи: лише магніт, а при наведенні показуються й виділяються ----
        const LAB_CORNERS = [], LAB_EDGES = [], labFrameObjs = [];
        [-HALF, HALF].forEach(x => [0, ROOM_SIZE].forEach(y => [-HALF, HALF].forEach(z => LAB_CORNERS.push(new THREE.Vector3(x, y, z)))));
        for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
            const a = LAB_CORNERS[i], b = LAB_CORNERS[j];
            if ((a.x !== b.x) + (a.y !== b.y) + (a.z !== b.z) === 1) LAB_EDGES.push([a, b]);
        }
        let framePending = null;
        function buildLabFrame() {
            const g = new THREE.Group();
            const mk = geo => {
                const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: HIGHLIGHT_SMALL, depthTest: false, transparent: true }));
                m.renderOrder = 12;
                m.visible = false;
                return m;
            };
            LAB_CORNERS.forEach(c => {
                const m = mk(new THREE.SphereGeometry(1, 12, 10));
                m.position.copy(c);
                m.userData = { isSubElement: true, subType: 'lab_corner', elemId: null, p1: c.clone(), p2: null };
                g.add(m); labFrameObjs.push(m);
            });
            LAB_EDGES.forEach(([a, b]) => {
                const m = mk(new THREE.CylinderGeometry(1, 1, a.distanceTo(b), 8));
                m.position.copy(a).add(b).multiplyScalar(0.5);
                m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
                m.userData = { isSubElement: true, subType: 'lab_edge', elemId: null, p1: a.clone(), p2: b.clone(), isInfinite: false };
                g.add(m); labFrameObjs.push(m);
            });
            scene.add(g);
            applyLabFrameSize();
        }
        // Товщина така сама, як у проєкцій, і керується тим самим повзунком («Проєкції»)
        function applyLabFrameSize() {
            const rp = 0.12 * projectionThicknessScale, rl = 0.08 * projectionThicknessScale;
            labFrameObjs.forEach(o => { if (o.userData.subType === 'lab_corner') o.scale.setScalar(rp); else o.scale.set(rl, 1, rl); });
        }
        // Вершини мають пріоритет над ребрами; відстань рахується в пікселях екрана
        function pickLabFrame() {
            let best = null, bd = 1e9;
            const R = lastPointerType === 'touch' ? 1.6 : 1;
            LAB_CORNERS.forEach((c, i) => {
                const s = toScreen(c);
                if (!s.ok) return;
                const d = Math.hypot(s.x - mousePx.x, s.y - mousePx.y);
                if (d < 14 * R && d < bd) { bd = d; best = labFrameObjs[i]; }
            });
            if (best) return best;
            LAB_EDGES.forEach(([a, b], i) => {
                const s0 = toScreen(a), s1 = toScreen(b);
                if (!s0.ok || !s1.ok) return;
                const dx = s1.x - s0.x, dy = s1.y - s0.y, L2 = dx * dx + dy * dy;
                if (L2 < 1) return;
                const t = Math.max(0, Math.min(1, ((mousePx.x - s0.x) * dx + (mousePx.y - s0.y) * dy) / L2));
                const d = Math.hypot(s0.x + t * dx - mousePx.x, s0.y + t * dy - mousePx.y);
                if (d < 8 * R && d < bd) { bd = d; best = labFrameObjs[8 + i]; }
            });
            return best;
        }
        function selectLabFrame(fr) {
            const u = fr.userData;
            selectedObjects.clear();
            selectedSubElement = { type: u.subType, p1: u.p1.clone(), p2: u.p2 ? u.p2.clone() : null, elemId: null, isInfinite: false, mesh: fr };
            applyHighlightStyles();
            renderElementsListUI();
        }

