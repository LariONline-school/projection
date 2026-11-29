        function updateMouseCoordinates(event) {
            const container = document.getElementById('canvas-container');
            const rect = container.getBoundingClientRect();
            if (typeof event.shiftKey === 'boolean') snapDisabled = event.shiftKey;
            if (event.pointerType) lastPointerType = event.pointerType;
            mousePx.x = event.clientX - rect.left;
            mousePx.y = event.clientY - rect.top;
            mouse.x = ((event.clientX - rect.left) / container.clientWidth) * 2 - 1;
            mouse.y = -((event.clientY - rect.top) / container.clientHeight) * 2 + 1;
        }

        function getIntersectionPoint(event) {
            const r = getPlacementPoint(event);
            return r ? r.point : null;
        }

        function onPointerDown(event) {
            if (activePointers.size > 1) return; // другий палець: це жест, а не клік
            framePending = null;
            updateMouseCoordinates(event);
            raycaster.setFromCamera(mouse, camera);

            // 1. Check Sub-elements (projections & intersections) first
            const subIntersects = raycaster.intersectObjects(subElementInteractives, true);
            if (subIntersects.length > 0 && !activeDrawTool && !nearestGrabbable()) {
                const hitObj = subIntersects[0].object;
                if (hitObj.userData.isSubElement) {
                    selectedSubElement = {
                        type: hitObj.userData.subType,
                        p1: hitObj.userData.p1,
                        p2: hitObj.userData.p2,
                        elemId: hitObj.userData.elemId,
                        isInfinite: !!hitObj.userData.isInfinite,
                        mesh: hitObj
                    };
                    selectedObjects.clear();
                    applyHighlightStyles();
                    renderElementsListUI();
                    return;
                }
            }

            // 2. Check full main elements
            const near = activeDrawTool ? null : nearestGrabbable();
            const intersects = near ? [{ object: near }] : raycaster.intersectObjects(draggableObjects, true);
            if (intersects.length > 0 && !activeDrawTool) {
                const hitObj = intersects[0].object;
                activeDraggedObject = hitObj;
                controls.enabled = false;

                const isMulti = event.shiftKey || event.ctrlKey || event.metaKey || multiSelectMode;

                if (hitObj.userData.elemId) {
                    const elemGroup = elements.find(e => e.id === hitObj.userData.elemId)?.meshGroup;
                    if (elemGroup) {
                        if (!isMulti) selectedObjects.clear();
                        selectedObjects.add(elemGroup);
                    }
                }

                if (!isMulti && !selectedObjects.has(hitObj) && !hitObj.userData.elemId) {
                    selectedObjects.clear();
                }
                if (!hitObj.userData.elemId) selectedObjects.add(hitObj);

                selectedSubElement = null;
                

                const worldPosition = new THREE.Vector3();
                activeDraggedObject.getWorldPosition(worldPosition);
                dragPlane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).negate(), worldPosition);

                // Захопили саму лінію чи площину (не точку, що її задає): переносимо весь елемент паралельно
                moveState = null;
                const mel = hitObj.userData.elemId && elements.find(e => e.id === hitObj.userData.elemId);
                if (mel && !hitObj.userData.handleIndex && mel.type !== 'point' && intersects[0].point) {
                    const sp = intersects[0].point.clone();
                    dragPlane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).negate(), sp);
                    moveState = { elem: mel, start: sp, cx: event.clientX, cy: event.clientY, moved: false,
                        orig: { p1: mel.p1 && mel.p1.clone(), p2: mel.p2 && mel.p2.clone(), p3: mel.p3 && mel.p3.clone() } };
                }
                
                applyHighlightStyles();
                renderElementsListUI();
                return;
            }

            if (!activeDrawTool) { const fr = pickLabFrame(); framePending = fr ? { obj: fr, x: event.clientX, y: event.clientY } : null; } // вершина чи ребро куба: виділяється на відпусканні

            // 3. Режими побудови: клік виконується при відпусканні кнопки (так можна й крутити сцену)
            if (activeDrawTool === 'point' || activeDrawTool === 'perp' || activeDrawTool === 'plane_3click' || activeDrawTool === 'angle_3click' || activeDrawTool === 'angle_deg' || activeDrawTool === 'angle_elems' || (activeDrawTool && activeDrawTool.startsWith('dihedral')) || (activeDrawTool && activeDrawTool.endsWith('_2click'))) {
                pendingClick = { x: event.clientX, y: event.clientY };
            } else if (activeDrawTool && activeDrawTool.endsWith('_drag')) {
                const pt = getIntersectionPoint(event);
                if (pt) {
                    dragStartPoint = pt.clone();
                    isDraggingToDraw = true;
                    controls.enabled = false;
                    tempPreviewMesh = createThickCylinderLine([dragStartPoint, dragStartPoint], 0xC18A76, segmentThicknessScale * 0.1);
                    scene.add(tempPreviewMesh);
                }
            }
        }

        function onPointerMove(event) {
            if (activePointers.size > 1) return;
            updateMouseCoordinates(event);

            if (activeDrawTool && !activeDraggedObject) {
                const r = getPlacementPoint(event, { planes: activeDrawTool === 'perp' && perpPhase === 'start' });
                if (r) {
                    showCursorMarker(r.point, r.kind);
                    const names = { point: 'точка', edge: 'ребро', corner: 'кут', plane: 'площина', space: 'простір', floor: 'підлога' };
                    document.getElementById('mode-indicator-text').innerText = `${modeBaseText}  ·  x ${r.point.z.toFixed(1)}  y ${r.point.x.toFixed(1)}  z ${r.point.y.toFixed(1)} (${names[r.kind]})`;
                    if (clickPoints.length >= 1 && clickPoints.length < 3) {
                        if (tempPreviewMesh) scene.remove(tempPreviewMesh);
                        let pa = clickPoints[clickPoints.length - 1], pb = r.point;
                        if (activeDrawTool === 'angle_deg' && clickPoints.length === 2) { const bp = angleFromDeg(clickPoints[0], clickPoints[1], r.point, angleDeg); if (bp) { pa = clickPoints[0]; pb = bp; } }
                        tempPreviewMesh = createThickCylinderLine([pa, pb], 0xC18A76, segmentThicknessScale * 0.1);
                        scene.add(tempPreviewMesh);
                    }
                }
            }

            if (activeDraggedObject) {
                const ud0 = activeDraggedObject.userData;
                const el0 = ud0.elemId && elements.find(e => e.id === ud0.elemId);
                if (moveState) { moveWholeElement(event); return; }
                if (!ud0.flashlightId && !ud0.handleIndex && !(el0 && el0.type === 'point')) return;
                raycaster.setFromCamera(mouse, camera);
                const intersection = new THREE.Vector3();
                if (raycaster.ray.intersectPlane(dragPlane, intersection)) {
                    if (ud0.flashlightId && !event.shiftKey && !flashFree) {
                        // Ліхтарик тримається в лабораторії; з Shift він може вийти за її межі
                        const raw = intersection.clone();
                        intersection.x = THREE.MathUtils.clamp(intersection.x, -HALF, HALF);
                        intersection.y = THREE.MathUtils.clamp(intersection.y, 0, ROOM_SIZE);
                        intersection.z = THREE.MathUtils.clamp(intersection.z, -HALF, HALF);
                        if (raw.distanceTo(intersection) > 0.02 && Date.now() - lastFlashHint > 4000) {
                            lastFlashHint = Date.now();
                            notify('Натисніть Shift або «Вільне переміщення», щоб вивести ліхтарик за межі лабораторії');
                        }
                    } else {
                        intersection.clampScalar(-60, 60); // точки й ліхтарик із Shift: без обмежень лабораторією
                    }
                    const sn = findSnap(ud0.elemId);
                    if (sn) intersection.copy(sn.pos);
                    showCursorMarker(intersection, sn ? sn.kind : 'space');

                    if (activeDraggedObject.userData.flashlightId) {
                        const fl = flashlights.find(f => f.id === activeDraggedObject.userData.flashlightId);
                        if (fl) fl.meshGroup.position.copy(intersection);
                    } else if (activeDraggedObject.userData.elemId) {
                        const elem = elements.find(e => e.id === activeDraggedObject.userData.elemId);
                        if (elem) {
                            if (elem.type === 'point') { elem.pos.copy(intersection); activeDraggedObject.position.copy(intersection); }
                            else if (elem.type === 'segment' || elem.type === 'line' || elem.type === 'ray') {
                                if (activeDraggedObject.userData.handleIndex === 1) elem.p1.copy(intersection);
                                if (activeDraggedObject.userData.handleIndex === 2) elem.p2.copy(intersection);
                                activeDraggedObject.position.copy(intersection);
                                rebuildElementGeometry(elem);
                            } else if (elem.type === 'plane' || elem.type === 'angle' || elem.type === 'dihedral') {
                                if (activeDraggedObject.userData.handleIndex === 1) elem.p1.copy(intersection);
                                if (activeDraggedObject.userData.handleIndex === 2) elem.p2.copy(intersection);
                                if (activeDraggedObject.userData.handleIndex === 3) elem.p3.copy(intersection);
                                activeDraggedObject.position.copy(intersection);
                                rebuildElementGeometry(elem);
                            }
                        }
                    }
                    updateAllProjections();
                }
                return;
            }

            if (!activeDraggedObject) {
                raycaster.setFromCamera(mouse, camera);
                
                const subIntersects = raycaster.intersectObjects(subElementInteractives, true);
                hoveredSubElement = subIntersects.length > 0 ? subIntersects[0].object : null;
                let hov = null;
                if (!activeDrawTool && !hoveredSubElement) {
                    hov = nearestGrabbable() || (raycaster.intersectObjects(draggableObjects, true)[0] || {}).object || null;
                }
                const hid = hov && hov.userData.elemId;
                hoveredElemGroup = hid ? ((elements.find(e => e.id === hid) || {}).meshGroup || null) : null;
                if (!activeDrawTool && !hoveredSubElement && !hov) hoveredSubElement = pickLabFrame();
                renderer.domElement.style.cursor = activeDrawTool ? 'crosshair' : ((hov || hoveredSubElement) ? 'pointer' : '');
                applyHighlightStyles();
            }

            if (isDraggingToDraw && tempPreviewMesh) {
                const currentPt = getIntersectionPoint(event);
                if (currentPt) {
                    scene.remove(tempPreviewMesh);
                    tempPreviewMesh = createThickCylinderLine([dragStartPoint, currentPt], 0xC18A76, segmentThicknessScale * 0.1);
                    scene.add(tempPreviewMesh);
                }
            }
        }

        function applyHighlightStyles() {
            // Основні елементи: вибір і наведення (проєкції всередині не чіпаємо)
            elements.forEach(elem => {
                const on = selectedObjects.has(elem.meshGroup) || elem.meshGroup === hoveredElemGroup;
                elem.meshGroup.children.forEach(branch => {
                    if (branch === elem.projGroup) return;
                    branch.traverse(child => {
                        const m = child.isMesh && child.material;
                        if (!m || !m.color) return;
                        if (m.userData.oc === undefined) {
                            m.userData.oc = m.color.getHex();
                            m.userData.oe = m.emissive ? m.emissive.getHex() : null;
                            m.userData.oo = m.opacity;
                        }
                        if (elem.onTop) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; } // вставлена копія малюється поверх оригіналу
                        if (on) {
                            // ПІДСВІТКА елемента: площина або дрібний елемент (ручки площини теж дрібні)
                            const hc = (elem.type === 'plane' && !(child.name || '').startsWith('handle')) ? HIGHLIGHT_PLANE : HIGHLIGHT_SMALL;
                            m.color.setHex(hc);
                            if (m.emissive) m.emissive.setHex(hc).multiplyScalar(0.4);
                            if (m.transparent) m.opacity = Math.min(1, m.userData.oo + 0.25);
                        } else {
                            m.color.setHex(m.userData.oc);
                            if (m.emissive && m.userData.oe !== null) m.emissive.setHex(m.userData.oe);
                            m.opacity = m.userData.oo;
                        }
                    });
                });
            });

            // Ліхтарики: виділений ліхтарик підсвічується (клік у сцені або по рядку списку)
            flashlights.forEach(fl => {
                const bulb = fl.meshGroup.getObjectByName('flashlight_bulb'), m = bulb && bulb.material;
                if (!m) return;
                if (m.userData.oc === undefined) { m.userData.oc = m.color.getHex(); m.userData.oe = m.emissive.getHex(); }
                if (selectedObjects.has(bulb)) { m.color.setHex(HIGHLIGHT_SMALL); m.emissive.setHex(HIGHLIGHT_SMALL); }
                else { m.color.setHex(m.userData.oc); m.emissive.setHex(m.userData.oe); }
            });

            // Вершини й ребра куба: видимі лише при наведенні чи виділенні
            labFrameObjs.forEach(o => {
                const on = (selectedSubElement && selectedSubElement.mesh === o) || hoveredSubElement === o;
                o.visible = !!on;
                if (on) o.material.color.setHex(HIGHLIGHT_SMALL);
            });

            // Проєкції та перетини підсвічуються окремо
            subElementInteractives.forEach(obj => {
                const target = obj.userData.visual || obj;
                const isSel = selectedSubElement && selectedSubElement.mesh === obj;
                const isHov = hoveredSubElement === obj;

                if (target.material && target.material.color) {
                    if (isSel || isHov) {
                        if (target.userData.origColor === undefined) target.userData.origColor = target.material.color.getHex();
                        target.material.color.setHex(HIGHLIGHT_SMALL); // ПІДСВІТКА проєкцій і перетинів
                    } else if (target.userData.origColor !== undefined) {
                        target.material.color.setHex(target.userData.origColor);
                    }
                }
            });

            updateSelectionButtons();
        }

        function onPointerUp(event) {
            if (framePending) { const fp = framePending; framePending = null; if (Math.hypot(event.clientX - fp.x, event.clientY - fp.y) < 6) selectLabFrame(fp.obj); }
            if (pendingClick) {
                const pc = pendingClick;
                pendingClick = null;
                if (Math.hypot(event.clientX - pc.x, event.clientY - pc.y) < 6) performDrawClick(event);
            }
            if (!activeDrawTool) hideCursorMarker();
            if (activeDraggedObject) { activeDraggedObject = null; controls.enabled = true; }
            moveState = null;
            if (isDraggingToDraw && tempPreviewMesh) {
                const endPt = getIntersectionPoint(event);
                scene.remove(tempPreviewMesh);
                tempPreviewMesh = null;
                isDraggingToDraw = false;
                controls.enabled = true;
                if (endPt && dragStartPoint.distanceTo(endPt) > 0.3) {
                    createLinear(activeDrawTool.split('_')[0], dragStartPoint, endPt);
                }
                activateDrawMode(null);
            }
        }

