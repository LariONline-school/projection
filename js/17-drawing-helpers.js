        // ---- Допомога при побудові: глибина, магніт, маркер ----
        let depthPct = 50, mousePx = { x: 0, y: 0 }, cursorMarker = null, modeBaseText = '', hoveredElemGroup = null, pendingClick = null;

        function setDepth(v, snap = false) {
            let x = Math.max(0, Math.min(100, parseFloat(v) || 0));
            // Магніт до кроків 12,5%: вимикається Shift і кнопкою «Магніт», як магніт точок
            if (snap && !snapDisabled && !snapOff) {
                const n = Math.round(x / 12.5) * 12.5;
                if (Math.abs(x - n) <= 2.5) x = n;
            }
            depthPct = x;
            const l = document.getElementById('depth-val'), s = document.getElementById('depth-slider');
            if (l) l.innerText = Math.round(depthPct) + '%';
            if (s) s.value = depthPct;
        }

        function notify(msg) {
            let t = document.getElementById('toast');
            if (!t) {
                t = document.createElement('div');
                t.id = 'toast';
                t.className = 'fixed left-1/2 top-4 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[color:var(--fill-wine-deep)] border border-[color:var(--border-terracotta)] text-[color:var(--text-main)] text-xs shadow-lg pointer-events-none transition-opacity';
                document.body.appendChild(t);
            }
            t.textContent = msg;
            t.style.opacity = 1;
            clearTimeout(t._h);
            t._h = setTimeout(() => { t.style.opacity = 0; }, 3500);
        }

        // Тост зі скасуванням: clearAllElements уже записав стан для undo, тож кнопка просто викликає undoAction()
        function showUndoToast(msg, undoFn) {
            const old = document.getElementById('undo-toast');
            if (old) old.remove();
            const t = document.createElement('div');
            t.id = 'undo-toast';
            t.className = 'fixed left-1/2 top-14 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2 rounded-xl bg-[color:var(--fill-wine-deep)] border border-[color:var(--border-terracotta)] text-[color:var(--text-main)] text-xs shadow-lg';
            t.innerHTML = `<span>${msg}</span><button type="button" class="font-bold underline">Скасувати</button>`;
            t.querySelector('button').onclick = () => { (undoFn || undoAction)(); t.remove(); };
            document.body.appendChild(t);
            setTimeout(() => t.remove(), 5500);
        }
        function clearAllWithUndo() {
            if (!elements.length && !flashlights.length) return;
            clearAllElements();
            showUndoToast('Сцену очищено');
        }

        function setModeText(t) {
            modeBaseText = t;
            document.getElementById('mode-indicator-text').innerText = t;
            const st = document.getElementById('sheet-title');
            if (st) st.textContent = t;
            const ch = document.getElementById('canvas-hint');
            if (ch) { ch.textContent = t; ch.classList.remove('hidden'); }
        }

        function toScreen(P) {
            const v = P.clone().project(camera);
            const c = document.getElementById('canvas-container');
            return { x: (v.x * 0.5 + 0.5) * c.clientWidth, y: (-v.y * 0.5 + 0.5) * c.clientHeight, ok: v.z > -1 && v.z < 1 };
        }

        // Магніт у пікселях екрана: точки (найсильніший), кути лабораторії, ребра елементів
        function findSnap(excludeElemId) {
            if (snapDisabled || snapOff) return null; // Shift затиснуто або магніт вимкнено кнопкою
            let best = null;
            const consider = (pos, kind, radius) => {
                const s = toScreen(pos);
                if (!s.ok) return;
                const d = Math.hypot(s.x - mousePx.x, s.y - mousePx.y);
                const R = radius * (lastPointerType === 'touch' ? 1.6 : 1); // палець менш точний за мишу
                if (d > R) return;
                const score = d / R;
                if (!best || score < best.score) best = { pos: pos.clone(), kind, score };
            };
            elements.forEach(el => {
                if (!el.visible || el.id === excludeElemId) return;
                [el.pos, el.p1, el.p2, el.p3].filter(Boolean).forEach(p => consider(p, 'point', SNAP_POINT_PX));
                if (el.type === 'segment' || el.type === 'ray' || el.type === 'line') {
                    const span = spanForElement(el);
                    const c = clipSegmentToBox(span[0], span[1], roomBox());
                    if (!c) return;
                    const s0 = toScreen(c[0]), s1 = toScreen(c[1]);
                    if (!s0.ok || !s1.ok) return;
                    const dx = s1.x - s0.x, dy = s1.y - s0.y, L = dx * dx + dy * dy;
                    if (L < 1) return;
                    const t = Math.max(0, Math.min(1, ((mousePx.x - s0.x) * dx + (mousePx.y - s0.y) * dy) / L));
                    consider(c[0].clone().lerp(c[1], t), 'edge', SNAP_EDGE_PX);
                }
            });
            [-HALF, HALF].forEach(x => [0, ROOM_SIZE].forEach(y => [-HALF, HALF].forEach(z => consider(new THREE.Vector3(x, y, z), 'corner', SNAP_CORNER_PX))));
            intersectionPts.forEach(p => consider(p, 'point', SNAP_POINT_PX)); // точки перетину елементів
            LAB_EDGES.forEach(([a, b]) => { // 12 ребер куба
                const s0 = toScreen(a), s1 = toScreen(b);
                if (!s0.ok || !s1.ok) return;
                const dx = s1.x - s0.x, dy = s1.y - s0.y, L2 = dx * dx + dy * dy;
                if (L2 < 1) return;
                const t = Math.max(0, Math.min(1, ((mousePx.x - s0.x) * dx + (mousePx.y - s0.y) * dy) / L2));
                consider(a.clone().lerp(b, t), 'edge', SNAP_EDGE_PX);
            });
            return best;
        }

        // Де саме ставиться точка: магніт -> площина під курсором -> глибина вздовж погляду всередині кімнати
        function getPlacementPoint(event, opts = {}) {
            updateMouseCoordinates(event);
            raycaster.setFromCamera(mouse, camera);
            const snap = findSnap(opts.excludeElemId);
            if (snap) return { point: snap.pos, kind: snap.kind };
            const ray = raycaster.ray;
            if (opts.planes) {
                const ph = raycaster.intersectObjects(draggableObjects, true).find(h => {
                    const e = elements.find(x => x.id === h.object.userData.elemId);
                    return e && e.type === 'plane' && e.visible;
                });
                if (ph) return { point: ph.point.clone(), kind: 'plane' };
            }
            const iv = getLineIntervalInBox(ray.origin, ray.direction, roomBox());
            if (iv) {
                const t0 = Math.max(0, iv[0]), t1 = iv[1];
                if (t1 > t0) return { point: ray.at(t0 + (t1 - t0) * depthPct / 100, new THREE.Vector3()), kind: 'space' };
            }
            const f = new THREE.Vector3();
            if (ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), f)) {
                f.x = THREE.MathUtils.clamp(f.x, -HALF, HALF);
                f.z = THREE.MathUtils.clamp(f.z, -HALF, HALF);
                return { point: f, kind: 'floor' };
            }
            return null;
        }

        function showCursorMarker(P, kind) {
            if (!cursorMarker) {
                cursorMarker = new THREE.Group();
                const dot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 16), new THREE.MeshBasicMaterial({ color: 0xFFF5EA, depthTest: false }));
                dot.name = 'dot';
                dot.renderOrder = 10;
                const line = new THREE.Line(
                    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
                    new THREE.LineBasicMaterial({ color: 0xC9D6A0, depthTest: false, transparent: true, opacity: 0.85 })
                );
                line.name = 'drop';
                line.renderOrder = 9;
                line.frustumCulled = false;
                cursorMarker.add(dot);
                cursorMarker.add(line);
                scene.add(cursorMarker);
            }
            cursorMarker.visible = true;
            const dot = cursorMarker.getObjectByName('dot'), line = cursorMarker.getObjectByName('drop');
            dot.position.copy(P);
            dot.material.color.setHex(kind === 'point' ? 0x8BE08B : kind === 'edge' ? 0xE8C07A : kind === 'corner' ? 0xC18A76 : THEME.cursor);
            line.material.color.setHex(THEME.drop);
            dot.scale.setScalar(kind === 'point' ? 1.6 : 1);
            const pos = line.geometry.attributes.position;
            pos.setXYZ(0, P.x, P.y, P.z);
            pos.setXYZ(1, P.x, 0.02, P.z);
            pos.needsUpdate = true;
        }

        function hideCursorMarker() { if (cursorMarker) cursorMarker.visible = false; }

        // Точки, які легко «схопити»: найближча до курсора в межах ~24 пікселів
        function nearestGrabbable() {
            let best = null, bd = GRAB_PX * (lastPointerType === 'touch' ? 1.8 : 1);
            draggableObjects.forEach(o => {
                const u = o.userData;
                const el = u.elemId && elements.find(e => e.id === u.elemId);
                const fl = u.flashlightId && flashlights.find(f => f.id === u.flashlightId);
                if (!(fl || u.handleIndex || (el && el.type === 'point'))) return;
                if ((el && !el.visible) || (fl && !fl.visible)) return;
                const s = toScreen(o.getWorldPosition(new THREE.Vector3()));
                if (!s.ok) return;
                const d = Math.hypot(s.x - mousePx.x, s.y - mousePx.y);
                if (d < bd) { bd = d; best = o; }
            });
            return best;
        }

        // Підказка для площини: лічильник береться з кількості вже поставлених точок
        function planeHint(left) {
            return left === 3 ? 'Оберіть 3 точки у робочому просторі' : left === 2 ? 'Оберіть ще 2 точки у робочому просторі' : 'Оберіть ще 1 точку у робочому просторі';
        }

        // Клік у режимі побудови виконується при відпусканні кнопки, якщо мишу майже не рухали
        function performDrawClick(event) {
            if (activeDrawTool === 'perp') { perpClick(event); return; }
            if (activeDrawTool === 'angle_elems') { angleElemsClick(event); return; }
            if (activeDrawTool === 'dihedral_planes') { dihedralPlanesClick(event); return; }
            const r = getPlacementPoint(event);
            if (!r) return;
            const pt = r.point;
            if (activeDrawTool === 'point') {
                addPoint(pt.x, pt.y, pt.z);
                activateDrawMode(null);
            } else if (activeDrawTool === 'plane_3click') {
                clickPoints.push(pt.clone());
                if (clickPoints.length === 3) {
                    const [pa, pb, pc] = clickPoints;
                    if (new THREE.Vector3().subVectors(pb, pa).cross(new THREE.Vector3().subVectors(pc, pa)).length() < 1e-4) {
                        notify('Три точки лежать на одній прямій. Оберіть інші.');
                        clickPoints = [];
                        if (tempPreviewMesh) { scene.remove(tempPreviewMesh); tempPreviewMesh = null; }
                        setModeText(planeHint(3));
                    } else {
                        addPlane(pa, pb, pc);
                        activateDrawMode(null);
                    }
                } else setModeText(planeHint(3 - clickPoints.length));
            } else if (activeDrawTool === 'dihedral_4' || activeDrawTool === 'dihedral_deg') {
                clickPoints.push(pt.clone());
                if (clickPoints.length === 4) finishDihedralClicks(activeDrawTool);
                else setModeText(dihedralHint(activeDrawTool === 'dihedral_4' ? '4' : 'deg', clickPoints.length));
            } else if (activeDrawTool === 'angle_3click') {
                clickPoints.push(pt.clone());
                if (clickPoints.length === 3) {
                    const ag = angleGeomPts(clickPoints[0], clickPoints[1], clickPoints[2]);
                    if (!ag || ag.th < 0.02 || ag.th > Math.PI - 0.02) {
                        notify('Кут вироджений: точки лежать на одній прямій або збігаються. Оберіть інші.');
                        clickPoints = [];
                        if (tempPreviewMesh) { scene.remove(tempPreviewMesh); tempPreviewMesh = null; }
                        setModeText(angleHint('3', 0));
                    } else { addAngle(clickPoints[0], clickPoints[1], clickPoints[2]); activateDrawMode(null); }
                } else setModeText(angleHint('3', clickPoints.length));
            } else if (activeDrawTool === 'angle_deg') {
                clickPoints.push(pt.clone());
                if (clickPoints.length === 3) {
                    const bpt = angleFromDeg(clickPoints[0], clickPoints[1], clickPoints[2], angleDeg);
                    if (!bpt) { notify('Напрям лежить на першій стороні. Оберіть точку збоку від неї.'); clickPoints.pop(); }
                    else { addAngle(clickPoints[1], clickPoints[0], bpt); activateDrawMode(null); }
                } else setModeText(angleHint('deg', clickPoints.length));
            } else if (activeDrawTool && activeDrawTool.endsWith('_2click')) {
                clickPoints.push(pt.clone());
                if (clickPoints.length === 2) {
                    createLinear(activeDrawTool.split('_')[0], clickPoints[0], clickPoints[1]);
                    activateDrawMode(null);
                } else {
                    setModeText(activeDrawTool.startsWith('ray') ? 'Клік 2: напрям променя' : 'Клік 2: кінець');
                }
            }
        }

        // ---- Перпендикуляр: 1) початок, 2) елемент або стінка ----
        function perpClick(event) {
            if (perpPhase === 'start') {
                const r = getPlacementPoint(event, { planes: true });
                if (r) setPerpStart(r.point);
                return;
            }
            updateMouseCoordinates(event);
            raycaster.setFromCamera(mouse, camera);
            const near = nearestGrabbable();
            if (near && near.userData.elemId) { finishPerp({ elemId: near.userData.elemId }); return; }
            const eh = raycaster.intersectObjects(draggableObjects, true).find(h => h.object.userData.elemId);
            if (eh) { finishPerp({ elemId: eh.object.userData.elemId }); return; }
            const keys = Object.keys(wallMeshes).filter(k => wallMeshes[k].visible);
            const wh = raycaster.intersectObjects(keys.map(k => wallMeshes[k]), false)
                .sort((a, b) => a.point.distanceTo(perpStartPoint) - b.point.distanceTo(perpStartPoint))[0];
            if (wh) finishPerp({ wallKey: keys.find(k => wallMeshes[k] === wh.object) });
            else notify('Оберіть елемент у сцені чи у списку або стінку кнопками в панелі.');
        }

        function setPerpStart(P) {
            perpStartPoint = P.clone();
            if (referenceGroup) scene.remove(referenceGroup);
            referenceGroup = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 16), new THREE.MeshBasicMaterial({ color: THEME.ref, depthTest: false }));
            referenceGroup.renderOrder = 11;
            referenceGroup.position.copy(P);
            scene.add(referenceGroup);
            perpPhase = 'target';
            setModeText('Крок 2: клікніть елемент, на який опустити перпендикуляр (або оберіть його у списку, або стінку в панелі)');
            renderDynamicButtons();
        }

        function finishPerp(t) {
            const P = perpStartPoint;
            let foot = null;
            if (t.wallKey) {
                foot = ROOM_PLANES[t.wallKey].plane.projectPoint(P, new THREE.Vector3());
            } else {
                const el = elements.find(e => e.id === t.elemId);
                if (!el) return;
                if (el.type === 'point' || el.type === 'angle' || el.type === 'dihedral') { notify('Перпендикуляр будують до прямої, променя, відрізка або площини.'); return; }
                if (el.type === 'plane') {
                    const n = new THREE.Vector3().subVectors(el.p2, el.p1).cross(new THREE.Vector3().subVectors(el.p3, el.p1)).normalize();
                    foot = new THREE.Plane().setFromNormalAndCoplanarPoint(n, el.p1).projectPoint(P, new THREE.Vector3());
                } else {
                    const d = new THREE.Vector3().subVectors(el.p2, el.p1).normalize();
                    foot = el.p1.clone().addScaledVector(d, new THREE.Vector3().subVectors(P, el.p1).dot(d));
                }
            }
            if (!foot || foot.distanceTo(P) < 1e-3) { notify('Початок лежить на цьому елементі, перпендикуляр має нульову довжину. Оберіть інший елемент.'); return; }
            activateDrawMode(null);
            addSegment(P, foot, true, '⊥');
        }

        function handlePerpFromList(id) {
            const el = elements.find(e => e.id === id);
            if (!el) return;
            if (perpPhase === 'start') {
                if (el.type === 'point') setPerpStart(el.pos);
                else notify('Початком може бути елемент «Точка» або клік у сцені.');
            } else if (perpPhase === 'target') finishPerp({ elemId: id });
        }

