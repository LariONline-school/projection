        // ---- Двогранний кут: ребро p1–p2, точка першої грані p3 і знаковий кут theta між гранями ----
        function dihedralHint(kind, n) {
            if (kind === '4') return ['Ребро: оберіть початок', 'Ребро: оберіть кінець', 'Оберіть точку першої грані', 'Оберіть точку другої грані'][n];
            if (kind === 'deg') return ['Ребро: оберіть початок', 'Ребро: оберіть кінець', 'Оберіть точку першої грані', 'Оберіть напрям: куди повернути другу грань'][n];
            return ['Оберіть першу площину: клікніть на тій її частині, що утворює кут', 'Оберіть другу площину (теж біля потрібної частини)'][n];
        }
        const dihedralPerp = (e, v) => v.clone().sub(e.clone().multiplyScalar(v.dot(e)));
        function dihedralGeom(elem) {
            const e = elem.p2.clone().sub(elem.p1), len = e.length();
            if (len < 1e-4) return null;
            e.normalize();
            const u = dihedralPerp(e, elem.p3.clone().sub(elem.p1));
            if (u.length() < 1e-4) return null;
            u.normalize();
            const th = elem.theta || 0;
            const w = u.clone().multiplyScalar(Math.cos(th)).add(e.clone().cross(u).multiplyScalar(Math.sin(th)));
            return { e, len, u, w, th, deg: Math.abs(th) * 180 / Math.PI, M: elem.p1.clone().add(elem.p2).multiplyScalar(0.5) };
        }
        function buildDihedralMesh(elem) {
            const g = new THREE.Group();
            g.name = 'main_dihedral_mesh';
            const dg = dihedralGeom(elem), th = segmentThicknessScale * 0.1;
            g.add(createThickCylinderLine([elem.p1, elem.p2], THEME.line, th, { elemId: elem.id }, false));
            if (dg) {
                const L = Math.max(1.5, Math.min(3.2, dg.len * 0.8));
                [dg.u, dg.w].forEach(dir => { // дві грані як напівпрозорі прямокутники від ребра
                    const a = elem.p1, b = elem.p2, c = b.clone().addScaledVector(dir, L), d = a.clone().addScaledVector(dir, L);
                    const geo = new THREE.BufferGeometry().setFromPoints([a, b, c, a, c, d]);
                    geo.computeVertexNormals();
                    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xC18A76, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })));
                });
                const arm = Math.min(1.1, L * 0.6); // лінійний кут посередині ребра: плечі й дужка
                [dg.u, dg.w].forEach(dir => g.add(createThickCylinderLine([dg.M, dg.M.clone().addScaledVector(dir, arm)], 0xC18A76, th * 0.6, { elemId: elem.id }, false)));
                const arc = angleArcPoints({ V: dg.M, u: dg.u, w: dg.w, th: Math.acos(THREE.MathUtils.clamp(dg.u.dot(dg.w), -1, 1)), r: arm * 0.6 });
                if (arc) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 24, Math.max(0.03, th * 0.5), 6, false), new THREE.MeshStandardMaterial({ color: 0xC18A76 })));
            }
            g.traverse(o => { if (o.isMesh) o.userData = Object.assign({}, o.userData, { elemId: elem.id }); });
            return g;
        }
        function addDihedral(E1, E2, F1, theta, recordUndo = true, name = '') {
            if (recordUndo) saveState();
            const id = 'el_' + Date.now() + Math.random().toString(36).substr(2, 4);
            const group = new THREE.Group(), projGroup = new THREE.Group();
            group.add(projGroup);
            [{ pt: E1, idx: 1 }, { pt: E2, idx: 2 }, { pt: F1, idx: 3 }].forEach(item => {
                const h = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), new THREE.MeshStandardMaterial({ color: 0xC18A76 }));
                h.name = `handle_${item.idx}`;
                h.position.copy(item.pt);
                h.scale.setScalar(pointSizeScale);
                h.userData = { elemId: id, handleIndex: item.idx };
                group.add(h);
                draggableObjects.push(h);
            });
            scene.add(group);
            const elem = { id, type: 'dihedral', customName: name, p1: E1.clone(), p2: E2.clone(), p3: F1.clone(), theta, isInfinite: false, meshGroup: group, projGroup, visible: true };
            elements.push(elem);
            rebuildElementGeometry(elem);
            renderElementsListUI();
            updateAllProjections();
        }
        // Побудова за точками: ребро (2 кліки), точка першої грані, потім або друга грань, або напрям повороту на задані градуси
        function finishDihedralClicks(tool) {
            const [E1, E2, F1, X] = clickPoints, kind = tool === 'dihedral_4' ? '4' : 'deg';
            const reset = msg => { notify(msg); clickPoints = []; if (tempPreviewMesh) { scene.remove(tempPreviewMesh); tempPreviewMesh = null; } setModeText(dihedralHint(kind, 0)); };
            const e = E2.clone().sub(E1);
            if (e.length() < 1e-3) return reset('Початок і кінець ребра збігаються. Оберіть інші точки.');
            e.normalize();
            const u = dihedralPerp(e, F1.clone().sub(E1)), x = dihedralPerp(e, X.clone().sub(E1));
            if (u.length() < 1e-3) return reset('Точка першої грані лежить на ребрі. Оберіть інакше.');
            u.normalize();
            let theta;
            if (kind === '4') {
                if (x.length() < 1e-3) return reset('Точка другої грані лежить на ребрі. Оберіть інакше.');
                x.normalize();
                theta = Math.atan2(e.dot(u.clone().cross(x)), u.dot(x));
                if (Math.abs(theta) < 0.02 || Math.abs(theta) > Math.PI - 0.02) return reset('Грані збігаються або лежать в одній площині. Оберіть інші точки.');
            } else {
                let sg = 1;
                if (x.length() > 1e-3) { const c = e.dot(u.clone().cross(x.normalize())); if (Math.abs(c) > 1e-3) sg = c > 0 ? 1 : -1; }
                theta = sg * THREE.MathUtils.degToRad(angleDeg);
            }
            addDihedral(E1, E2, F1, theta);
            activateDrawMode(null);
        }
        function pickPlaneAt(event) {
            updateMouseCoordinates(event);
            raycaster.setFromCamera(mouse, camera);
            const h = raycaster.intersectObjects(draggableObjects, true).find(x => { const q = elements.find(e => e.id === x.object.userData.elemId); return q && q.type === 'plane' && !x.object.userData.handleIndex; });
            return h ? { el: elements.find(e => e.id === h.object.userData.elemId), point: h.point.clone() } : null;
        }
        // З двох існуючих площин: ребро — лінія їх перетину в межах лабораторії, грані — частини площин біля місць кліків
        function dihedralPlanesClick(event) {
            const pk = pickPlaneAt(event);
            if (!pk) { notify('Клікніть по площині'); return; }
            if (anglePicks.length === 1 && anglePicks[0].el.id === pk.el.id) { notify('Оберіть іншу площину'); return; }
            anglePicks.push(pk);
            if (anglePicks.length < 2) { setModeText(dihedralHint('pl', 1)); return; }
            const [A, B] = anglePicks;
            anglePicks = [];
            const retry = msg => { notify(msg); setModeText(dihedralHint('pl', 0)); };
            const nrm = el => el.p2.clone().sub(el.p1).cross(el.p3.clone().sub(el.p1)).normalize();
            const nA = nrm(A.el), nB = nrm(B.el), dA = nA.dot(A.el.p1), dB = nB.dot(B.el.p1);
            const e0 = nA.clone().cross(nB), ee = e0.lengthSq();
            if (ee < 1e-8) return retry('Площини паралельні: двогранного кута немає.');
            const x0 = nB.clone().cross(e0).multiplyScalar(dA).add(e0.clone().cross(nA).multiplyScalar(dB)).multiplyScalar(1 / ee);
            const e = e0.clone().normalize(), iv = getLineIntervalInBox(x0, e, visibleBox());
            if (!iv || iv[1] - iv[0] < 0.3) return retry('Лінія перетину площин лежить поза лабораторією.');
            const E1 = x0.clone().addScaledVector(e, iv[0]), E2 = x0.clone().addScaledVector(e, iv[1]), M = E1.clone().add(E2).multiplyScalar(0.5);
            const u = dihedralPerp(e, A.point.clone().sub(x0)), w = dihedralPerp(e, B.point.clone().sub(x0));
            if (u.length() < 1e-3 || w.length() < 1e-3) return retry('Клікніть трохи далі від лінії перетину.');
            u.normalize(); w.normalize();
            addDihedral(E1, E2, M.clone().addScaledVector(u, 1), Math.atan2(e.dot(u.clone().cross(w)), u.dot(w)));
            activateDrawMode(null);
        }

