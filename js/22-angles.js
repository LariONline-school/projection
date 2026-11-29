        // ---- Кути: край, вершина, край (p1, p2 = вершина, p3) ----
        let angleDeg = 60;
        function setAngleDeg(v) { angleDeg = THREE.MathUtils.clamp(parseFloat(v) || 60, 1, 179); }
        function angleHint(kind, n) {
            if (kind === '3') return ['Кут: оберіть перший край', 'Оберіть вершину кута', 'Оберіть другий край кута'][n];
            if (kind === 'el') return ['Оберіть перший елемент: клікніть на тій його частині, що утворює кут', 'Оберіть другий елемент (теж біля потрібної сторони кута)'][n];
            return ['Градусна міра: оберіть вершину', 'Оберіть точку на першій стороні (або виділіть відрізок чи промінь перед початком)', 'Оберіть напрям: куди будувати кут'][n];
        }
        // Кут з двох існуючих елементів, що перетинаються: клікаєте по кожному з них біля тієї частини, що утворює кут
        let anglePicks = [];
        function pickLinearAt(event) {
            updateMouseCoordinates(event);
            raycaster.setFromCamera(mouse, camera);
            const h = raycaster.intersectObjects(draggableObjects, true).find(x => {
                const q = elements.find(e => e.id === x.object.userData.elemId);
                return q && ['segment', 'ray', 'line'].includes(q.type) && !x.object.userData.handleIndex;
            });
            return h ? { el: elements.find(e => e.id === h.object.userData.elemId), point: h.point.clone() } : null;
        }
        function linearCross(e1, e2) {
            const mk = e => ({ a: e.p1, d: e.p2.clone().sub(e.p1), t0: e.type === 'line' ? -Infinity : 0, t1: e.type === 'segment' ? 1 : Infinity });
            const A = mk(e1), B = mk(e2);
            if (A.d.lengthSq() < 1e-12 || B.d.lengthSq() < 1e-12) return null;
            const w0 = A.a.clone().sub(B.a), a = A.d.dot(A.d), b = A.d.dot(B.d), c = B.d.dot(B.d), d = A.d.dot(w0), e = B.d.dot(w0), den = a * c - b * b;
            if (Math.abs(den) < 1e-9) return null;
            const t = (b * e - c * d) / den, u = (a * e - b * d) / den;
            if (t < A.t0 - 1e-4 || t > A.t1 + 1e-4 || u < B.t0 - 1e-4 || u > B.t1 + 1e-4) return null;
            const P1 = A.a.clone().addScaledVector(A.d, t), P2 = B.a.clone().addScaledVector(B.d, u);
            return P1.distanceTo(P2) < 0.02 ? P1.add(P2).multiplyScalar(0.5) : null;
        }
        // Кінець сторони кута: у бік клікнутої частини елемента
        function angleSideEnd(el, V, clickPt) {
            const d = el.p2.clone().sub(el.p1), len = d.length(), dir = d.clone().normalize();
            const sign = clickPt.clone().sub(V).dot(dir) >= 0 ? 1 : -1;
            let L;
            if (el.type === 'segment') { const tV = V.clone().sub(el.p1).dot(dir); L = sign > 0 ? len - tV : tV; }
            else L = Math.min(Math.max(clickPt.distanceTo(V), 1.2), 4);
            return V.clone().addScaledVector(dir, sign * Math.max(L, 0.3));
        }
        function angleElemsClick(event) {
            const pk = pickLinearAt(event);
            if (!pk) { notify('Клікніть по відрізку, променю чи прямій'); return; }
            if (anglePicks.length === 1 && anglePicks[0].el.id === pk.el.id) { notify('Оберіть інший елемент'); return; }
            anglePicks.push(pk);
            if (anglePicks.length < 2) { setModeText(angleHint('el', 1)); return; }
            const [p1, p2] = anglePicks, V = linearCross(p1.el, p2.el);
            anglePicks = [];
            if (!V) { notify('Ці елементи не перетинаються. Оберіть інші.'); setModeText(angleHint('el', 0)); return; }
            const A = angleSideEnd(p1.el, V, p1.point), B = angleSideEnd(p2.el, V, p2.point);
            const ag = angleGeomPts(A, V, B);
            if (!ag || ag.th < 0.02 || ag.th > Math.PI - 0.02) { notify('Тут кута немає: елементи лежать на одній прямій. Клікніть біля інших частин.'); setModeText(angleHint('el', 0)); return; }
            addAngle(A, V, B);
            activateDrawMode(null);
        }

        function angleGeomPts(A, V, B) {
            const u = A.clone().sub(V), w = B.clone().sub(V), lu = u.length(), lw = w.length();
            if (lu < 1e-4 || lw < 1e-4) return null;
            u.normalize(); w.normalize();
            const th = Math.acos(THREE.MathUtils.clamp(u.dot(w), -1, 1));
            return { V, u, w, th, deg: th * 180 / Math.PI, r: Math.min(0.7, 0.35 * Math.min(lu, lw)) };
        }
        function angleGeom(elem) { return angleGeomPts(elem.p1, elem.p2, elem.p3); }
        // Друга сторона за градусною мірою: у площині (вершина, перша сторона, напрям)
        function angleFromDeg(V, A, D, deg) {
            const u = A.clone().sub(V), len = u.length();
            if (len < 1e-4) return null;
            u.normalize();
            const d = D.clone().sub(V), perp = d.sub(u.clone().multiplyScalar(d.dot(u)));
            if (perp.length() < 1e-4) return null;
            perp.normalize();
            const th = THREE.MathUtils.degToRad(deg);
            return V.clone().addScaledVector(u, Math.cos(th) * len).addScaledVector(perp, Math.sin(th) * len);
        }
        // «Дужечка» біля вершини
        function angleArcPoints(a) {
            if (!a || a.th < 0.02 || a.th > Math.PI - 0.02) return null;
            const pts = [], sn = Math.sin(a.th);
            for (let i = 0; i <= 24; i++) {
                const t = i / 24;
                const dir = a.u.clone().multiplyScalar(Math.sin((1 - t) * a.th) / sn).add(a.w.clone().multiplyScalar(Math.sin(t * a.th) / sn));
                pts.push(a.V.clone().addScaledVector(dir, a.r));
            }
            return pts;
        }
        function buildAngleMesh(elem) {
            const g = new THREE.Group();
            g.name = 'main_angle_mesh';
            const th = segmentThicknessScale * 0.1, A = elem.p1, V = elem.p2, B = elem.p3;
            if (A.distanceTo(V) > 1e-4) g.add(createThickCylinderLine([A, V], THEME.segment, th, { elemId: elem.id }, false));
            if (B.distanceTo(V) > 1e-4) g.add(createThickCylinderLine([V, B], THEME.segment, th, { elemId: elem.id }, false));
            const arc = angleArcPoints(angleGeom(elem));
            if (arc) {
                const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 24, Math.max(0.03, th * 0.5), 6, false), new THREE.MeshStandardMaterial({ color: 0xC18A76 }));
                g.add(tube);
            }
            g.traverse(o => { if (o.isMesh) o.userData = Object.assign({}, o.userData, { elemId: elem.id }); });
            return g;
        }
        function addAngle(pA, pV, pB, recordUndo = true, name = '') {
            if (recordUndo) saveState();
            const id = 'el_' + Date.now() + Math.random().toString(36).substr(2, 4);
            const group = new THREE.Group(), projGroup = new THREE.Group();
            group.add(projGroup);
            [{ pt: pA, idx: 1 }, { pt: pV, idx: 2 }, { pt: pB, idx: 3 }].forEach(item => {
                const h = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), new THREE.MeshStandardMaterial({ color: 0xC18A76 }));
                h.name = `handle_${item.idx}`;
                h.position.copy(item.pt);
                h.scale.setScalar(pointSizeScale);
                h.userData = { elemId: id, handleIndex: item.idx };
                group.add(h);
                draggableObjects.push(h);
            });
            scene.add(group);
            const elem = { id, type: 'angle', customName: name, p1: pA.clone(), p2: pV.clone(), p3: pB.clone(), isInfinite: false, meshGroup: group, projGroup, visible: true };
            elements.push(elem);
            rebuildElementGeometry(elem);
            renderElementsListUI();
            updateAllProjections();
        }

