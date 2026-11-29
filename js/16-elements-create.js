        function addPoint(x, y, z, recordUndo = true, name = '') {
            if (recordUndo) saveState();
            const id = 'el_' + Date.now() + Math.random().toString(36).substr(2, 4);
            const pos = new THREE.Vector3(x, y, z);
            const group = new THREE.Group();
            const projGroup = new THREE.Group();
            group.add(projGroup);

            const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), new THREE.MeshStandardMaterial({ color: 0x8B9B90, emissive: 0x8B9B90, emissiveIntensity: 0.3 }));
            mesh.position.copy(pos);
            mesh.scale.setScalar(pointSizeScale);
            mesh.userData = { elemId: id };
            group.add(mesh);
            draggableObjects.push(mesh);
            scene.add(group);

            elements.push({ id, type: 'point', customName: name || '', pos, meshGroup: group, projGroup, visible: true });
            renderElementsListUI();
            updateAllProjections();
        }

        function addLinear(type, pA, pB, recordUndo, isInfinite, name) {
            if (recordUndo) saveState();
            const id = 'el_' + Date.now() + Math.random().toString(36).substr(2, 4);
            const group = new THREE.Group();
            const projGroup = new THREE.Group();
            group.add(projGroup);

            [[pA, 1], [pB, 2]].forEach(([pt, idx]) => {
                const h = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), new THREE.MeshStandardMaterial({ color: 0xC18A76 }));
                h.name = 'handle_' + idx;
                h.position.copy(pt);
                h.scale.setScalar(pointSizeScale);
                h.userData = { elemId: id, handleIndex: idx };
                group.add(h);
                draggableObjects.push(h);
            });

            scene.add(group);
            const elem = { id, type, customName: name || '', p1: pA.clone(), p2: pB.clone(), isInfinite: !!isInfinite, meshGroup: group, projGroup, visible: true };
            elements.push(elem);
            rebuildElementGeometry(elem);
            renderElementsListUI();
            updateAllProjections();
        }

        function addSegment(pA, pB, recordUndo = true, name = '') { addLinear('segment', pA, pB, recordUndo, false, name); }
        function addRay(pA, pB, recordUndo = true, isInfinite = false, name = '') { addLinear('ray', pA, pB, recordUndo, isInfinite, name); }
        function addLine(pA, pB, recordUndo = true, isInfinite = false, name = '') { addLinear('line', pA, pB, recordUndo, isInfinite, name); }

        function createLinear(type, a, b) {
            const inf = false;
            if (type === 'ray') addRay(a, b, true, inf);
            else if (type === 'line') addLine(a, b, true, inf);
            else addSegment(a, b);
        }

