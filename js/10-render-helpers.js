        const UNIT_CYL_GEO = new THREE.CylinderGeometry(1, 1, 1, 8);
        UNIT_CYL_GEO.userData.shared = true;

        function disposeObject(root) {
            root.traverse(c => {
                if (c.geometry && !(c.geometry.userData && c.geometry.userData.shared)) c.geometry.dispose();
                if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => m.dispose());
                if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose();
            });
        }

        // Точки, що задають елемент (для площини - три точки, для відрізка/прямої - дві)
        function getDefiningPoints(elem) {
            if (elem.type === 'point') return [elem.pos];
            if (elem.type === 'dihedral') return [elem.p1, elem.p2];
            if (elem.type === 'plane' || elem.type === 'angle') return [elem.p1, elem.p2, elem.p3];
            if (elem.type === 'ray') return spanForElement(elem);
            return [elem.p1, elem.p2];
        }

        // Прямолінійні ребра, з яких складається елемент (контур для площини)
        function getElementEdges(elem) {
            if (elem.type === 'segment' || elem.type === 'line' || elem.type === 'ray') return [spanForElement(elem)];
            if (elem.type === 'dihedral') return [[elem.p1, elem.p2]];
            if (elem.type === 'angle') return [[elem.p1, elem.p2], [elem.p2, elem.p3]];
            if (elem.type === 'plane') {
                const poly = computePlanePolygon(elem.p1, elem.p2, elem.p3, elem.isInfinite);
                const edges = [];
                if (poly.length >= 3) {
                    for (let i = 0; i < poly.length; i++) edges.push([poly[i], poly[(i + 1) % poly.length]]);
                }
                return edges;
            }
            return [];
        }

        // Проєкція точки: крапка (її можна виділити і зробити елементом-точкою)
        function addPointProjection(projGroup, pos, color, elemId) {
            const r = 0.12 * projectionThicknessScale;
            const dot = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 16), new THREE.MeshBasicMaterial({ color: color }));
            dot.position.copy(pos);
            projGroup.add(dot);

            const hit = new THREE.Mesh(new THREE.SphereGeometry(Math.max(r * 1.8, 0.1), 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
            hit.position.copy(pos);
            hit.userData = { isSubElement: true, subType: 'projection_point', elemId: elemId, p1: pos.clone(), p2: null, visual: dot };
            projGroup.add(hit);
            subElementInteractives.push(hit);
        }

        // Пунктир зі справжніх 3D-циліндрів (instancing): товщина така сама, як у проєкцій
        function createDashedLine(pA, pB, color, extraData = {}) {
            const group = new THREE.Group();
            const distance = pA.distanceTo(pB);
            if (distance < 0.0001) return group;

            const radius = 0.08 * projectionThicknessScale;
            const dashLen = 0.2, gapLen = 0.15, step = dashLen + gapLen;
            const dir = new THREE.Vector3().subVectors(pB, pA).normalize();
            const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

            const maxCount = Math.max(1, Math.ceil(distance / step));
            const inst = new THREE.InstancedMesh(UNIT_CYL_GEO, new THREE.MeshStandardMaterial({ color: color, roughness: 0.3 }), maxCount);
            const m = new THREE.Matrix4(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
            let n = 0;
            for (let i = 0; i < maxCount; i++) {
                const s = i * step;
                if (s >= distance) break;
                const len = Math.min(dashLen, distance - s);
                pos.copy(pA).addScaledVector(dir, s + len / 2);
                scl.set(radius, len, radius);
                m.compose(pos, quat, scl);
                inst.setMatrixAt(n++, m);
            }
            inst.count = n;
            inst.instanceMatrix.needsUpdate = true;
            inst.frustumCulled = false;
            group.add(inst);

            // Невидима товстіша трубка для зручного виділення пунктиру мишкою
            const tubeR = Math.max(radius * 1.8, 0.05);
            const tube = new THREE.Mesh(new THREE.CylinderGeometry(tubeR, tubeR, distance, 8), new THREE.MeshBasicMaterial({ visible: false }));
            tube.position.copy(pA).add(pB).multiplyScalar(0.5);
            tube.quaternion.copy(quat);
            tube.userData = Object.assign({}, extraData, { visual: inst });
            group.add(tube);
            subElementInteractives.push(tube);

            return group;
        }

        function drawOrthogonalProjectionOnWall(elem, wallKey, projGroup) {
            if (wallKey !== 'floor') return;
            const isInf = infiniteWalls.floor;
            const color = 0x7A2633;
            const radius = 0.08 * projectionThicknessScale;
            const insideFloor = (x, z) => isInf || (Math.abs(x) <= HALF + 0.05 && Math.abs(z) <= HALF + 0.05);

            // Проєкції точок, що задають елемент (для площини - три її точки)
            getDefiningPoints(elem).forEach(P => {
                if (!insideFloor(P.x, P.z)) return;
                const fp = new THREE.Vector3(P.x, 0.02, P.z);
                projGroup.add(createDashedLine(P, fp, color, { isSubElement: true, subType: 'perpendicular', elemId: elem.id, p1: P.clone(), p2: fp.clone() }));
                addPointProjection(projGroup, fp, color, elem.id);
            });

            // Ортогональна проєкція ребер - це прямі відрізки на підлозі
            const pieceInfinite = !!infiniteWalls.floor && !!elem.isInfinite && (elem.type === 'line' || elem.type === 'ray' || elem.type === 'plane');
            getElementEdges(elem).forEach(([a, b]) => {
                const fa = new THREE.Vector3(a.x, 0.02, a.z);
                const fb = new THREE.Vector3(b.x, 0.02, b.z);
                const clipped = isInf ? [fa, fb] : clipSegmentToFloorXZ(fa, fb);
                if (clipped) {
                    projGroup.add(createSubElementInteractiveLine(clipped[0], clipped[1], color, radius, { isSubElement: true, subType: 'projection_part', elemId: elem.id, p1: clipped[0], p2: clipped[1], isInfinite: pieceInfinite }));
                }
            });
        }

        function clipSegmentToFloorXZ(start, end) {
            const dx = end.x - start.x;
            const dz = end.z - start.z;
            let tMin = 0, tMax = 1;
            const p = [-dx, dx, -dz, dz];
            const q = [start.x + HALF, HALF - start.x, start.z + HALF, HALF - start.z];

            for (let i = 0; i < 4; i++) {
                if (Math.abs(p[i]) < 0.000001) {
                    if (q[i] < 0) return null;
                } else {
                    const t = q[i] / p[i];
                    if (p[i] < 0) tMin = Math.max(tMin, t);
                    else tMax = Math.min(tMax, t);
                    if (tMin > tMax) return null;
                }
            }
            return [
                new THREE.Vector3(start.x + tMin * dx, 0.02, start.z + tMin * dz),
                new THREE.Vector3(start.x + tMax * dx, 0.02, start.z + tMax * dz)
            ];
        }

