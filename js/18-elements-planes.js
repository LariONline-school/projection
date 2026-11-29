        function addPlane(p1, p2, p3, recordUndo = true, customName = '', isInfinite = false) {
            if (recordUndo) saveState();
            const id = 'el_' + Date.now() + Math.random().toString(36).substr(2, 4);
            const group = new THREE.Group();
            const projGroup = new THREE.Group();
            group.add(projGroup);

            const planeMesh = createBoundedPlaneMesh(p1, p2, p3, isInfinite, { elemId: id });
            planeMesh.name = 'main_plane_mesh';
            group.add(planeMesh);
            draggableObjects.push(planeMesh);
            markPlaneOrder(planeMesh, p1, p2, p3);

            [ { pt: p1, idx: 1 }, { pt: p2, idx: 2 }, { pt: p3, idx: 3 } ].forEach(item => {
                const h = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), new THREE.MeshStandardMaterial({ color: 0xC18A76 }));
                h.name = `handle_${item.idx}`;
                h.position.copy(item.pt);
                h.scale.setScalar(pointSizeScale);
                h.userData = { elemId: id, handleIndex: item.idx };
                group.add(h);
                draggableObjects.push(h);
            });

            scene.add(group);
            elements.push({ id, type: 'plane', customName, p1: p1.clone(), p2: p2.clone(), p3: p3.clone(), isInfinite: isInfinite, meshGroup: group, projGroup, visible: true });
            renderElementsListUI();
            updateAllProjections();
        }

        function addPlaneFromSelectedObjects() {
            const selElems = elements.filter(e => selectedObjects.has(e.meshGroup));
            if (selElems.length === 0) {
                alert('Будь ласка, виберіть хоча б один або декілька елементів на сцені чи у списку.');
                return;
            }

            const pts = [];
            selElems.forEach(el => {
                if (el.type === 'point') pts.push(el.pos.clone());
                else if (el.type === 'segment' || el.type === 'line' || el.type === 'ray') { pts.push(el.p1.clone()); pts.push(el.p2.clone()); }
                else if (el.type === 'plane') { pts.push(el.p1.clone()); pts.push(el.p2.clone()); pts.push(el.p3.clone()); }
            });

            const uniquePts = [];
            pts.forEach(p => {
                if (!uniquePts.some(up => up.distanceTo(p) < 0.01)) uniquePts.push(p);
            });

            if (uniquePts.length < 3) {
                uniquePts.push(new THREE.Vector3(0, 1, 0));
                uniquePts.push(new THREE.Vector3(2, 2, 0));
                uniquePts.push(new THREE.Vector3(0, 4, 2));
            }

            let p1 = uniquePts[0], p2 = uniquePts[1], p3 = null;
            for (let i = 2; i < uniquePts.length; i++) {
                const candidate = uniquePts[i];
                const v1 = new THREE.Vector3().subVectors(p2, p1);
                const v2 = new THREE.Vector3().subVectors(candidate, p1);
                if (v1.cross(v2).lengthSq() > 0.001) { p3 = candidate; break; }
            }
            if (!p3) p3 = p1.clone().add(new THREE.Vector3(0, 3, 2));

            addPlane(p1, p2, p3);
        }

        function togglePlaneInfinity(id) {
            const elem = elements.find(e => e.id === id);
            if (elem && (elem.type === 'plane' || elem.type === 'line' || elem.type === 'ray')) {
                saveState();
                elem.isInfinite = !elem.isInfinite;
                rebuildElementGeometry(elem);
                renderElementsListUI();
                updateAllProjections();
            }
        }

        function deleteElement(id, recordUndo = true) {
            if (recordUndo) saveState();
            const idx = elements.findIndex(e => e.id === id);
            if (idx !== -1) {
                const el = elements[idx];
                scene.remove(el.meshGroup);
                el.meshGroup.children.forEach(child => {
                    const dIdx = draggableObjects.indexOf(child);
                    if (dIdx !== -1) draggableObjects.splice(dIdx, 1);
                });
                elements.splice(idx, 1);
                renderElementsListUI();
                updateAllProjections();
            }
        }

        function clearAllElements(recordUndo = true) {
            if (recordUndo) saveState();
            elements.forEach(el => scene.remove(el.meshGroup));
            elements = [];
            draggableObjects = [];
            flashlights.forEach(fl => scene.remove(fl.meshGroup));
            flashlights = [];
            clearSelection();
            renderElementsListUI();
            renderFlashlightsListUI();
            updateAllProjections();
        }

