        function copyVec(v) {
            return v ? { x: v.x, y: v.y, z: v.z } : null;
        }

        function vec3(v) {
            return new THREE.Vector3(v.x, v.y, v.z);
        }

        function nextElementId() {
            elementSeq += 1;
            return 'el_' + Date.now().toString(36) + '_' + elementSeq.toString(36);
        }

        function captureScene() {
            return {
                kind: 'larion-lab',
                version: 1,
                ceilingLamp: isCeilingLampOn,
                axes: axesOn,
                infiniteWalls: Object.assign({}, infiniteWalls),
                elements: elements.map(e => ({
                    id: e.id,
                    type: e.type,
                    name: e.customName,
                    pos: copyVec(e.pos),
                    p1: copyVec(e.p1),
                    p2: copyVec(e.p2),
                    p3: copyVec(e.p3),
                    theta: e.theta,
                    isInfinite: !!e.isInfinite
                })),
                flashlights: flashlights.map(f => ({
                    id: f.id,
                    name: f.name,
                    pos: { x: f.meshGroup.position.x, y: f.meshGroup.position.y, z: f.meshGroup.position.z },
                    active: f.active,
                    visible: f.visible
                }))
            };
        }

        function saveState() {
            undoStack.push(JSON.stringify(captureScene()));
            if (undoStack.length > 50) undoStack.shift();
            redoStack = [];
        }

        function undoAction() {
            if (undoStack.length === 0) return;
            redoStack.push(JSON.stringify(captureScene()));
            restoreState(undoStack.pop());
        }

        function redoAction() {
            if (redoStack.length === 0) return;
            undoStack.push(JSON.stringify(captureScene()));
            restoreState(redoStack.pop());
        }

        function applySceneData(data, replaceRoom) {
            if (data.axes !== undefined) setAxes(data.axes);
            if (data.elements) {
                data.elements.forEach(item => {
                    if (item.type === 'point' && item.pos) addPoint(item.pos.x, item.pos.y, item.pos.z, false, item.name || '');
                    else if (item.type === 'segment' && item.p1 && item.p2) addSegment(vec3(item.p1), vec3(item.p2), false, item.name || '');
                    else if (item.type === 'ray' && item.p1 && item.p2) addRay(vec3(item.p1), vec3(item.p2), false, !!item.isInfinite, item.name || '');
                    else if (item.type === 'line' && item.p1 && item.p2) addLine(vec3(item.p1), vec3(item.p2), false, !!item.isInfinite, item.name || '');
                    else if (item.type === 'dihedral' && item.p1 && item.p2 && item.p3) addDihedral(vec3(item.p1), vec3(item.p2), vec3(item.p3), item.theta || 0, false, item.name || '');
                    else if (item.type === 'angle' && item.p1 && item.p2 && item.p3) addAngle(vec3(item.p1), vec3(item.p2), vec3(item.p3), false, item.name || '');
                    else if (item.type === 'plane' && item.p1 && item.p2 && item.p3) addPlane(vec3(item.p1), vec3(item.p2), vec3(item.p3), false, item.name || '', !!item.isInfinite);
                });
            }
            if (data.flashlights) {
                data.flashlights.forEach(flData => {
                    addFlashlight(vec3(flData.pos), false, { active: flData.active !== false, visible: flData.visible !== false, name: flData.name });
                });
            }
            if (replaceRoom && data.infiniteWalls) {
                Object.keys(infiniteWalls).forEach(key => {
                    if (!!data.infiniteWalls[key] !== !!infiniteWalls[key]) toggleInfiniteWall(key, false);
                });
            }
            if (replaceRoom && typeof data.ceilingLamp === 'boolean') setCeilingLamp(data.ceilingLamp, false);
        }

        function restoreState(jsonString) {
            clearAllElements(false);
            applySceneData(JSON.parse(jsonString), true);
        }

        function updateSelectionButtons() {
            const hasSelection = selectedObjects.size > 0 || !!selectedSubElement;
            const hasFlash = !selectedSubElement && [...selectedObjects].some(o => o.userData && o.userData.flashlightId);
            if (!hasFlash) flashFree = false; // вільне переміщення діє, лише поки виділено ліхтарик
            const clearBtn = document.getElementById('btn-clear-selection');
            const promoteBtn = document.getElementById('btn-promote-element');
            const freeBtn = document.getElementById('btn-free-move');
            const row = document.getElementById('selection-row');
            if (row) row.classList.toggle('hidden', !hasSelection);
            if (clearBtn) clearBtn.classList.toggle('hidden', !hasSelection);
            if (promoteBtn) promoteBtn.classList.toggle('hidden', !selectedSubElement);
            if (freeBtn) {
                freeBtn.className = (hasFlash ? '' : 'hidden ') + 'inline-flex flex-1 justify-center whitespace-nowrap items-center gap-1.5 border px-3 h-8 rounded-xl text-xs font-semibold shadow-md text-[color:var(--text-main)] '
                    + (flashFree ? 'bg-[color:var(--fill-green)] hover:bg-[color:var(--hover-green-light)] border-[color:var(--border-sage)]' : 'bg-[color:var(--btn-bg)] hover:bg-[color:var(--btn-bg-hover)] border-[color:var(--border-main)]');
            }
        }

        let flashFree = false;
        function toggleFreeMove() { flashFree = !flashFree; updateSelectionButtons(); }

        function clearSelection() {
            selectedObjects.clear();
            selectedSubElement = null;
            applyHighlightStyles();
            renderElementsListUI();
        }

        // Перетворює виділену проєкцію / перетин на повноцінний елемент сцени за її виглядом:
        // проєкція точки -> точка; нескінченний випадок -> пряма; інакше -> відрізок.
        function promoteSelectedSubElement() {
            const sub = selectedSubElement;
            if (!sub) return;
            saveState();
            if (sub.type === 'projection_point' || sub.type === 'lab_corner') {
                addPoint(sub.p1.x, sub.p1.y, sub.p1.z, false);
            } else if (sub.isInfinite) {
                addLine(sub.p1.clone(), sub.p2.clone(), false, true);
            } else {
                addSegment(sub.p1.clone(), sub.p2.clone(), false);
            }
            clearSelection();
        }

