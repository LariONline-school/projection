        function buildCeilingLamp() {
            ceilingLampGroup = new THREE.Group();
            const span = ROOM_SIZE - 0.08, fw = 0.22, depth = 0.14, y0 = ROOM_SIZE - 0.06; // менша за кімнату, щоб грані не збігалися зі стінками (інакше мерехтить)

            // Світна поверхня: м'яке сяйво до центру й ледь помітна сітка світлодіодів
            const cv = document.createElement('canvas');
            cv.width = cv.height = 256;
            const g = cv.getContext('2d');
            const grad = g.createRadialGradient(128, 128, 8, 128, 128, 190);
            grad.addColorStop(0, '#FFFFFF');
            grad.addColorStop(1, '#E8E3DA');
            g.fillStyle = grad;
            g.fillRect(0, 0, 256, 256);
            g.strokeStyle = 'rgba(150,140,130,0.10)';
            for (let i = 0; i <= 256; i += 16) {
                g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
            }
            const tex = new THREE.CanvasTexture(cv);

            const silver = new THREE.MeshStandardMaterial({ color: 0xCDD0D3, metalness: 0.85, roughness: 0.28 });
            const shade = new THREE.MeshStandardMaterial({ color: 0x8E9296, metalness: 0.6, roughness: 0.5 });

            const face = new THREE.Mesh(
                new THREE.PlaneGeometry(span - fw * 2, span - fw * 2),
                new THREE.MeshStandardMaterial({ color: 0xFFFFFF, emissive: 0xFFFFFF, emissiveMap: tex, emissiveIntensity: 0.08, roughness: 0.6, side: THREE.DoubleSide })
            );
            face.name = 'ceiling_bulb';
            face.rotation.x = Math.PI / 2;
            face.position.y = y0 - depth + 0.03;
            ceilingLampGroup.add(face);

            const box = (w, h, d, x, y, z, mat) => {
                const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
                m.position.set(x, y, z);
                ceilingLampGroup.add(m);
            };
            box(span - fw * 2, 0.02, span - fw * 2, 0, y0 - 0.05, 0, shade); // тильна пластина (нижче верху рами, без збігу площин)
            const yF = y0 - depth / 2;
            const s2 = span / 2 - fw / 2;
            box(span, depth, fw, 0, yF, -s2, silver);       // зовнішня срібна рамка
            box(span, depth, fw, 0, yF, s2, silver);
            box(fw, depth, span - fw * 2, -s2, yF, 0, silver);
            box(fw, depth, span - fw * 2, s2, yF, 0, silver);
            const lip = 0.05, inner = span / 2 - fw - lip / 2, ly = y0 - depth + 0.05; // внутрішня фаска
            box(span - fw * 2, 0.06, lip, 0, ly, -inner, shade);
            box(span - fw * 2, 0.06, lip, 0, ly, inner, shade);
            box(lip, 0.06, span - fw * 2 - lip * 2, -inner, ly, 0, shade);
            box(lip, 0.06, span - fw * 2 - lip * 2, inner, ly, 0, shade);

            ceilingLampLight = new THREE.DirectionalLight(0xFFF6EA, 0);
            ceilingLampLight.position.set(0, ROOM_SIZE - 0.4, 0);
            ceilingLampLight.target.position.set(0, 0, 0);
            ceilingLampGroup.add(ceilingLampLight);
            scene.add(ceilingLampLight.target);
            scene.add(ceilingLampGroup);
            applyLampOpacity(parseFloat(document.getElementById('wall-opacity').value));
        }

        function setCeilingLamp(on, recordUndo = false) {
            if (recordUndo) saveState();
            isCeilingLampOn = !!on;
            const input = document.getElementById('toggle-ceiling-lamp');
            if (input) input.checked = isCeilingLampOn;
            if (ceilingLampLight) ceilingLampLight.intensity = isCeilingLampOn ? 1.15 : 0;
            if (ceilingLampGroup) ceilingLampGroup.visible = isCeilingLampOn; // вимкнули світло: зникає і сама «люстра»
            const bulb = ceilingLampGroup?.getObjectByName('ceiling_bulb');
            if (bulb && bulb.material) bulb.material.emissiveIntensity = isCeilingLampOn ? 1.15 : 0.08;
            updateAllProjections();
        }

        function toggleInfiniteWall(wallKey, recordUndo = true) {
            if (recordUndo) saveState();
            infiniteWalls[wallKey] = !infiniteWalls[wallKey];
            const btn = document.getElementById(`btn-inf-${wallKey}`);
            const mesh = wallMeshes[wallKey];
            const grid = gridMeshes[wallKey];

            if (infiniteWalls[wallKey]) {
                btn.className = "px-1.5 py-0.5 rounded bg-[color:var(--fill-terracotta)] text-[color:var(--text-on-terracotta)] font-bold text-[11px] font-mono transition shadow";
                if (mesh) {
                    mesh.geometry.dispose();
                    mesh.geometry = new THREE.PlaneGeometry(ROOM_SIZE * 6, ROOM_SIZE * 6);
                }
                if (grid) {
                    gridsGroup.remove(grid);
                    const newGrid = new THREE.GridHelper(ROOM_SIZE * 6, 48, THEME.grid1, THEME.grid2);
                    if (wallKey === 'floor') newGrid.position.set(0, 0.01, 0);
                    else if (wallKey === 'ceiling') newGrid.position.set(0, ROOM_SIZE - 0.01, 0);
                    else if (wallKey === 'back') { newGrid.rotation.x = Math.PI / 2; newGrid.position.set(0, HALF, -HALF + 0.01); }
                    else if (wallKey === 'front') { newGrid.rotation.x = Math.PI / 2; newGrid.position.set(0, HALF, HALF - 0.01); }
                    else if (wallKey === 'left') { newGrid.rotation.z = Math.PI / 2; newGrid.position.set(-HALF + 0.01, HALF, 0); }
                    else if (wallKey === 'right') { newGrid.rotation.z = Math.PI / 2; newGrid.position.set(HALF - 0.01, HALF, 0); }
                    gridsGroup.add(newGrid);
                    gridMeshes[wallKey] = newGrid;
                }
            } else {
                btn.className = "px-1.5 py-0.5 rounded bg-[color:var(--fill-green-light)] text-[color:var(--text-main)] hover:bg-[color:var(--hover-sage)] text-[11px] font-mono transition";
                if (mesh) {
                    mesh.geometry.dispose();
                    mesh.geometry = new THREE.PlaneGeometry(ROOM_SIZE, ROOM_SIZE);
                }
                if (grid) {
                    gridsGroup.remove(grid);
                    const newGrid = new THREE.GridHelper(ROOM_SIZE, 8, THEME.grid1, THEME.grid2);
                    if (wallKey === 'floor') newGrid.position.set(0, 0.01, 0);
                    else if (wallKey === 'ceiling') newGrid.position.set(0, ROOM_SIZE - 0.01, 0);
                    else if (wallKey === 'back') { newGrid.rotation.x = Math.PI / 2; newGrid.position.set(0, HALF, -HALF + 0.01); }
                    else if (wallKey === 'front') { newGrid.rotation.x = Math.PI / 2; newGrid.position.set(0, HALF, HALF - 0.01); }
                    else if (wallKey === 'left') { newGrid.rotation.z = Math.PI / 2; newGrid.position.set(-HALF + 0.01, HALF, 0); }
                    else if (wallKey === 'right') { newGrid.rotation.z = Math.PI / 2; newGrid.position.set(HALF - 0.01, HALF, 0); }
                    gridsGroup.add(newGrid);
                    gridMeshes[wallKey] = newGrid;
                }
            }
            applyWallVisibility(wallKey);
            elements.forEach(el => { if (el.type === 'segment' || el.type === 'ray' || el.type === 'line') rebuildElementGeometry(el); });
            applyHighlightStyles();
            updateAllProjections();
        }

        function applyWallVisibility(k) {
            const cb = document.getElementById('wall-' + k);
            const on = cb ? cb.checked : true;
            if (wallMeshes[k]) wallMeshes[k].visible = on;
            if (gridMeshes[k]) {
                gridMeshes[k].visible = on;
                gridMeshes[k].material.transparent = true;
                gridMeshes[k].material.opacity = parseFloat(document.getElementById('grid-opacity').value);
            }
        }

        function addFlashlight(pos = new THREE.Vector3(-2, 5, 2), recordUndo = true, opts = {}) {
            if (recordUndo) saveState();
            const id = 'fl_' + Date.now() + Math.random().toString(36).substr(2, 4);
            const group = new THREE.Group();

            const bulb = new THREE.Mesh(
                new THREE.SphereGeometry(0.35, 24, 24),
                new THREE.MeshStandardMaterial({ color: 0xFFF5EA, emissive: 0xFFF5EA, emissiveIntensity: 1.0, roughness: 0.1 })
            );
            bulb.name = 'flashlight_bulb';
            group.add(bulb);

            const ring = new THREE.Mesh(
                new THREE.CylinderGeometry(0.2, 0.2, 0.15, 16),
                new THREE.MeshStandardMaterial({ color: 0xC18A76, metalness: 0.5 })
            );
            ring.position.set(0, -0.4, 0);
            group.add(ring);

            const light = new THREE.PointLight(0xFFF5EA, 3.0, 22);
            group.add(light);

            group.position.copy(pos);
            bulb.userData = { flashlightId: id };
            draggableObjects.push(bulb);
            scene.add(group);

            const act = opts.active !== false, vis = opts.visible !== false;
            light.intensity = (act && vis) ? 3.0 : 0;
            bulb.material.emissiveIntensity = (act && vis) ? 1.0 : 0.1;
            group.visible = vis;
            flashlights.push({ id, meshGroup: group, light: light, active: act, visible: vis, name: opts.name || '' });
            renderFlashlightsListUI();
            updateAllProjections();
        }

        function toggleFlashlightLight(id) {
            const fl = flashlights.find(f => f.id === id);
            if (fl) {
                fl.active = !fl.active;
                fl.light.intensity = (fl.active && fl.visible) ? 3.0 : 0;
                const bulb = fl.meshGroup.getObjectByName('flashlight_bulb');
                if (bulb) bulb.material.emissiveIntensity = (fl.active && fl.visible) ? 1.0 : 0.1;
                renderFlashlightsListUI();
                updateAllProjections();
            }
        }

        function toggleFlashlightVisibility(id) {
            const fl = flashlights.find(f => f.id === id);
            if (fl) {
                fl.visible = !fl.visible;
                fl.meshGroup.visible = fl.visible;
                fl.light.intensity = (fl.active && fl.visible) ? 3.0 : 0;
                renderFlashlightsListUI();
                updateAllProjections();
            }
        }

        function deleteFlashlight(id, recordUndo = true) {
            if (recordUndo) saveState();
            const idx = flashlights.findIndex(f => f.id === id);
            if (idx !== -1) {
                const fl = flashlights[idx];
                scene.remove(fl.meshGroup);
                fl.meshGroup.children.forEach(child => {
                    const dIdx = draggableObjects.indexOf(child);
                    if (dIdx !== -1) draggableObjects.splice(dIdx, 1);
                });
                flashlights.splice(idx, 1);
                renderFlashlightsListUI();
                updateAllProjections();
            }
        }

