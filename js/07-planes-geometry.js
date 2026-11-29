        function getPlaneBoundingBox(isInfinite) {
            if (isInfinite) {
                return { xmin: -30, xmax: 30, ymin: -30, ymax: 50, zmin: -30, zmax: 30 };
            } else {
                return { xmin: -HALF, xmax: HALF, ymin: 0, ymax: ROOM_SIZE, zmin: -HALF, zmax: HALF };
            }
        }

        function getWallBoundingBox(wallKey) {
            const isInf = infiniteWalls[wallKey];
            if (isInf) {
                return { xmin: -30, xmax: 30, ymin: -30, ymax: 50, zmin: -30, zmax: 30 };
            } else {
                return { xmin: -HALF, xmax: HALF, ymin: 0, ymax: ROOM_SIZE, zmin: -HALF, zmax: HALF };
            }
        }

        function getLineIntervalInBox(p0, dir, box) {
            let tmin = -1000, tmax = 1000;
            const p = [-dir.x, dir.x, -dir.y, dir.y, -dir.z, dir.z];
            const q = [p0.x - box.xmin, box.xmax - p0.x, p0.y - box.ymin, box.ymax - p0.y, p0.z - box.zmin, box.zmax - p0.z];

            for (let i = 0; i < 6; i++) {
                if (Math.abs(p[i]) < 0.000001) {
                    if (q[i] < 0) return null;
                } else {
                    const t = q[i] / p[i];
                    if (p[i] < 0) {
                        if (t > tmin) tmin = t;
                    } else {
                        if (t < tmax) tmax = t;
                    }
                    if (tmin > tmax) return null;
                }
            }
            return [tmin, tmax];
        }

        function clipLineToTwoBoxes(p0, dir, box1, box2) {
            const int1 = getLineIntervalInBox(p0, dir, box1);
            if (!int1) return null;
            const int2 = getLineIntervalInBox(p0, dir, box2);
            if (!int2) return null;

            const tMin = Math.max(int1[0], int2[0]);
            const tMax = Math.min(int1[1], int2[1]);
            if (tMin > tMax) return null;

            return [
                p0.clone().addScaledVector(dir, tMin),
                p0.clone().addScaledVector(dir, tMax)
            ];
        }

        function computePlanePolygon(p1, p2, p3, isInfinite = false) {
            const v1 = new THREE.Vector3().subVectors(p2, p1);
            const v2 = new THREE.Vector3().subVectors(p3, p1);
            const normal = new THREE.Vector3().crossVectors(v1, v2).normalize();
            if (normal.lengthSq() < 0.0001) normal.set(0, 1, 0);
            const constant = -normal.dot(p1);

            const box = getPlaneBoundingBox(isInfinite);
            const xMinLimit = box.xmin, xMaxLimit = box.xmax;
            const yMinLimit = box.ymin, yMaxLimit = box.ymax;
            const zMinLimit = box.zmin, zMaxLimit = box.zmax;

            if (isInfinite) {
                const center = p1.clone().add(p2).add(p3).multiplyScalar(1/3);
                let u = new THREE.Vector3(1, 0, 0);
                if (Math.abs(normal.dot(u)) > 0.9) u.set(0, 1, 0);
                u.crossVectors(normal, u).normalize();
                const v = new THREE.Vector3().crossVectors(normal, u).normalize();

                const bigRadius = 50;
                return [
                    center.clone().addScaledVector(u, bigRadius).addScaledVector(v, bigRadius),
                    center.clone().addScaledVector(u, bigRadius).addScaledVector(v, -bigRadius),
                    center.clone().addScaledVector(u, -bigRadius).addScaledVector(v, -bigRadius),
                    center.clone().addScaledVector(u, -bigRadius).addScaledVector(v, bigRadius)
                ];
            }

            const corners = [
                new THREE.Vector3(xMinLimit, yMinLimit, zMinLimit),
                new THREE.Vector3(xMaxLimit, yMinLimit, zMinLimit),
                new THREE.Vector3(xMaxLimit, yMinLimit, zMaxLimit),
                new THREE.Vector3(xMinLimit, yMinLimit, zMaxLimit),
                new THREE.Vector3(xMinLimit, yMaxLimit, zMinLimit),
                new THREE.Vector3(xMaxLimit, yMaxLimit, zMinLimit),
                new THREE.Vector3(xMaxLimit, yMaxLimit, zMaxLimit),
                new THREE.Vector3(xMinLimit, yMaxLimit, zMaxLimit)
            ];

            const edgeIndices = [
                [0,1],[1,2],[2,3],[3,0],
                [4,5],[5,6],[6,7],[7,4],
                [0,4],[1,5],[2,6],[3,7]
            ];

            const hitPoints = [];
            edgeIndices.forEach(([i, j]) => {
                const A = corners[i];
                const B = corners[j];
                const dir = new THREE.Vector3().subVectors(B, A);
                const denom = normal.dot(dir);
                if (Math.abs(denom) > 0.00001) {
                    const t = -(normal.dot(A) + constant) / denom;
                    if (t >= -0.0001 && t <= 1.0001) {
                        const pt = A.clone().addScaledVector(dir, Math.max(0, Math.min(1, t)));
                        if (!hitPoints.some(hp => hp.distanceTo(pt) < 0.001)) {
                            hitPoints.push(pt);
                        }
                    }
                }
            });

            if (hitPoints.length < 3) return [p1, p2, p3];

            const center = new THREE.Vector3();
            hitPoints.forEach(p => center.add(p));
            center.multiplyScalar(1 / hitPoints.length);

            let u = new THREE.Vector3(1, 0, 0);
            if (Math.abs(normal.dot(u)) > 0.9) u.set(0, 1, 0);
            u.crossVectors(normal, u).normalize();
            const v = new THREE.Vector3().crossVectors(normal, u).normalize();

            hitPoints.sort((a, b) => {
                const da = a.clone().sub(center);
                const angA = Math.atan2(da.dot(v), da.dot(u));
                const db = b.clone().sub(center);
                const angB = Math.atan2(db.dot(v), db.dot(u));
                return angA - angB;
            });

            return hitPoints;
        }

        // Площина, що лежить на стінці лабораторії, малюється після неї (і з зсувом глибини): інакше вони «б'ються» і картинка мерехтить.
        // Інші площини малюються в звичному порядку за відстанню, тож їх вигляд не змінюється.
        function markPlaneOrder(planeObj, p1, p2, p3) {
            const n = p2.clone().sub(p1).cross(p3.clone().sub(p1));
            let onWall = false;
            if (n.lengthSq() > 1e-12) {
                n.normalize();
                Object.values(ROOM_PLANES).forEach(rp => { if (Math.abs(n.dot(rp.plane.normal)) > 0.9999 && Math.abs(rp.plane.distanceToPoint(p1)) < 0.01) onWall = true; });
            }
            planeObj.traverse(o => { if (o.isMesh) o.renderOrder = onWall ? 2 : 0; });
        }

        function createBoundedPlaneMesh(p1, p2, p3, isInfinite = false, extraData = {}) {
            const group = new THREE.Group();
            const poly = computePlanePolygon(p1, p2, p3, isInfinite);
            if (poly.length < 3) return group;

            const vertices = [];
            const indices = [];

            const center = new THREE.Vector3();
            poly.forEach(p => center.add(p));
            center.multiplyScalar(1 / poly.length);

            vertices.push(center.x, center.y, center.z);
            poly.forEach(p => vertices.push(p.x, p.y, p.z));

            for (let i = 0; i < poly.length; i++) {
                const next = (i + 1) % poly.length;
                indices.push(0, i + 1, next + 1);
            }

            const geom = new THREE.BufferGeometry();
            geom.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
            geom.setIndex(indices);
            geom.computeVertexNormals();

            const mat = new THREE.MeshStandardMaterial({
                color: 0xC18A76,
                polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, // площина завжди зверху над стінкою, що збігається з нею
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.35,
                roughness: 1.0,
                metalness: 0.0
            });

            const mesh = new THREE.Mesh(geom, mat);
            mesh.userData = extraData;
            group.add(mesh);
            return group;
        }

        function rebuildElementGeometry(elem) {
            if (elem.type === 'segment' || elem.type === 'line' || elem.type === 'ray') {
                const lineMesh = elem.meshGroup.getObjectByName('main_line_mesh');
                if (lineMesh) {
                    elem.meshGroup.remove(lineMesh);
                    disposeObject(lineMesh);
                    const dIdx = draggableObjects.indexOf(lineMesh);
                    if (dIdx !== -1) draggableObjects.splice(dIdx, 1);
                }
                const thickness = (elem.type === 'line' ? lineThicknessScale : segmentThicknessScale) * 0.1;
                const pts = renderSpan(elem); // поза лабораторією відрізок не малюється
                if (pts) {
                    const newMesh = createThickCylinderLine(pts, linearColor(elem.type), thickness, { elemId: elem.id }, elem.type === 'ray');
                    newMesh.name = 'main_line_mesh';
                    elem.meshGroup.add(newMesh);
                    draggableObjects.push(newMesh);
                }

                const h1 = elem.meshGroup.getObjectByName('handle_1');
                const h2 = elem.meshGroup.getObjectByName('handle_2');
                if (h1) h1.position.copy(elem.p1);
                if (h2) h2.position.copy(elem.p2);
            } else if (elem.type === 'plane') {
                const planeMesh = elem.meshGroup.getObjectByName('main_plane_mesh');
                if (planeMesh) {
                    elem.meshGroup.remove(planeMesh);
                    if (planeMesh.geometry) planeMesh.geometry.dispose();
                    if (planeMesh.material) planeMesh.material.dispose();
                    disposeObject(planeMesh);
                    const pdi = draggableObjects.indexOf(planeMesh);
                    if (pdi !== -1) draggableObjects.splice(pdi, 1);
                }
                const newPlaneMesh = createBoundedPlaneMesh(elem.p1, elem.p2, elem.p3, elem.isInfinite, { elemId: elem.id });
                newPlaneMesh.name = 'main_plane_mesh';
                elem.meshGroup.add(newPlaneMesh);
                draggableObjects.push(newPlaneMesh);
                markPlaneOrder(newPlaneMesh, elem.p1, elem.p2, elem.p3);

                const h1 = elem.meshGroup.getObjectByName('handle_1');
                const h2 = elem.meshGroup.getObjectByName('handle_2');
                const h3 = elem.meshGroup.getObjectByName('handle_3');
                if (h1) h1.position.copy(elem.p1);
                if (h2) h2.position.copy(elem.p2);
                if (h3) h3.position.copy(elem.p3);
            } else if (elem.type === 'angle') {
                const old = elem.meshGroup.getObjectByName('main_angle_mesh');
                if (old) {
                    elem.meshGroup.remove(old);
                    disposeObject(old);
                    const aIdx = draggableObjects.indexOf(old);
                    if (aIdx !== -1) draggableObjects.splice(aIdx, 1);
                }
                const am = buildAngleMesh(elem);
                elem.meshGroup.add(am);
                draggableObjects.push(am);
                ['handle_1', 'handle_2', 'handle_3'].forEach((hn, i) => { const h = elem.meshGroup.getObjectByName(hn); if (h) h.position.copy(elem['p' + (i + 1)]); });
            } else if (elem.type === 'dihedral') {
                const old = elem.meshGroup.getObjectByName('main_dihedral_mesh');
                if (old) {
                    elem.meshGroup.remove(old);
                    disposeObject(old);
                    const dIdx = draggableObjects.indexOf(old);
                    if (dIdx !== -1) draggableObjects.splice(dIdx, 1);
                }
                const dm = buildDihedralMesh(elem);
                elem.meshGroup.add(dm);
                draggableObjects.push(dm);
                ['handle_1', 'handle_2', 'handle_3'].forEach((hn, i) => { const h = elem.meshGroup.getObjectByName(hn); if (h) h.position.copy(elem['p' + (i + 1)]); });
            }
        }

