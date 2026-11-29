        // Точки перетину елементів (лінія з лінією, лінія з площиною): видимі й магнітні, у списку елементів їх немає
        let intersectionPts = [], intersectionGroup = null;
        function computeIntersectionPoints() {
            if (!intersectionGroup) { intersectionGroup = new THREE.Group(); scene.add(intersectionGroup); }
            while (intersectionGroup.children.length) { const c = intersectionGroup.children[0]; intersectionGroup.remove(c); disposeObject(c); }
            intersectionPts = [];
            const box = visibleBox(), eps = 0.02;
            const inBox = P => P.x >= box.xmin - eps && P.x <= box.xmax + eps && P.y >= box.ymin - eps && P.y <= box.ymax + eps && P.z >= box.zmin - eps && P.z <= box.zmax + eps;
            const defs = [], planes = [], anchors = [];
            elements.forEach(e => {
                if (!e.visible) return;
                [e.pos, e.p1, e.p2, e.p3].forEach(p => { if (p) anchors.push(p); });
                if (e.type === 'segment') defs.push({ id: e.id, a: e.p1, d: e.p2.clone().sub(e.p1), t0: 0, t1: 1 });
                else if (e.type === 'ray') defs.push({ id: e.id, a: e.p1, d: e.p2.clone().sub(e.p1), t0: 0, t1: Infinity });
                else if (e.type === 'line') defs.push({ id: e.id, a: e.p1, d: e.p2.clone().sub(e.p1), t0: -Infinity, t1: Infinity });
                else if (e.type === 'dihedral') defs.push({ id: e.id, a: e.p1, d: e.p2.clone().sub(e.p1), t0: 0, t1: 1 });
                else if (e.type === 'angle') {
                    defs.push({ id: e.id, a: e.p2, d: e.p1.clone().sub(e.p2), t0: 0, t1: 1 });
                    defs.push({ id: e.id, a: e.p2, d: e.p3.clone().sub(e.p2), t0: 0, t1: 1 });
                } else if (e.type === 'plane') planes.push(e);
            });
            const okT = (t, df) => t >= df.t0 - 1e-4 && t <= df.t1 + 1e-4;
            const add = P => {
                if (intersectionPts.length >= 200 || !inBox(P)) return;
                if (anchors.some(q => q.distanceTo(P) < 1e-3) || intersectionPts.some(q => q.distanceTo(P) < 1e-3)) return;
                intersectionPts.push(P.clone());
            };
            for (let i = 0; i < defs.length; i++) for (let j = i + 1; j < defs.length; j++) {
                const A = defs[i], B = defs[j];
                if (A.id === B.id || A.d.lengthSq() < 1e-12 || B.d.lengthSq() < 1e-12) continue;
                const w0 = A.a.clone().sub(B.a), a = A.d.dot(A.d), b = A.d.dot(B.d), c = B.d.dot(B.d), d = A.d.dot(w0), e = B.d.dot(w0);
                const den = a * c - b * b;
                if (Math.abs(den) < 1e-9) continue; // паралельні
                const t = (b * e - c * d) / den, u = (a * e - b * d) / den;
                if (!okT(t, A) || !okT(u, B)) continue;
                const P1 = A.a.clone().addScaledVector(A.d, t), P2 = B.a.clone().addScaledVector(B.d, u);
                if (P1.distanceTo(P2) < 0.02) add(P1.add(P2).multiplyScalar(0.5));
            }
            planes.forEach(pl => {
                const n = pl.p2.clone().sub(pl.p1).cross(pl.p3.clone().sub(pl.p1));
                if (n.lengthSq() < 1e-12) return;
                n.normalize();
                defs.forEach(df => {
                    const den = n.dot(df.d);
                    if (Math.abs(den) < 1e-9) return;
                    const t = n.dot(pl.p1.clone().sub(df.a)) / den;
                    if (okT(t, df)) add(df.a.clone().addScaledVector(df.d, t));
                });
            });
            intersectionPts.forEach(P => addPointProjection(intersectionGroup, P, 0xC18A76, null));
        }

        function computeAndRenderIntersections() {
            const planes = elements.filter(e => e.type === 'plane' && e.visible);
            if (planes.length === 0) return;

            planes.forEach((planeA, indexA) => {
                const boxA = getPlaneBoundingBox(planeA.isInfinite);
                const nA = new THREE.Vector3().subVectors(planeA.p2, planeA.p1).cross(new THREE.Vector3().subVectors(planeA.p3, planeA.p1)).normalize();
                if (nA.lengthSq() < 0.0001) nA.set(0, 1, 0);
                const constantA = -nA.dot(planeA.p1);

                // Intersections with Lab Walls (#7A2633)
                Object.keys(ROOM_PLANES).forEach(wallKey => {
                    const wallData = ROOM_PLANES[wallKey];
                    const boxWall = getWallBoundingBox(wallKey);
                    const planeW = wallData.plane;
                    
                    const dir = new THREE.Vector3().crossVectors(nA, planeW.normal);
                    if (dir.lengthSq() < 0.0001) return;
                    dir.normalize();

                    const denom = nA.dot(nA) * planeW.normal.dot(planeW.normal) - nA.dot(planeW.normal) * nA.dot(planeW.normal);
                    if (Math.abs(denom) < 0.0001) return;
                    const c1 = (planeW.normal.dot(planeW.normal) * (-constantA) - nA.dot(planeW.normal) * (-planeW.constant)) / denom;
                    const c2 = (nA.dot(nA) * (-planeW.constant) - nA.dot(planeW.normal) * (-constantA)) / denom;
                    const ptOnLine = new THREE.Vector3().copy(nA).multiplyScalar(c1).add(new THREE.Vector3().copy(planeW.normal).multiplyScalar(c2));

                    const clippedSeg = clipLineToTwoBoxes(ptOnLine, dir, boxA, boxWall);
                    if (clippedSeg) {
                        const lineGroup = createSubElementInteractiveLine(clippedSeg[0], clippedSeg[1], 0x7A2633, 0.08 * projectionThicknessScale, { isSubElement: true, subType: 'intersection', elemId: planeA.id, p1: clippedSeg[0], p2: clippedSeg[1], isInfinite: planeA.isInfinite && infiniteWalls[wallKey] });
                        planeA.projGroup.add(lineGroup);

                        // If ceiling lamp is on, render orthogonal projections and perpendicular dashed rays from line of intersection
                        if (isCeilingLampOn) {
                            const p1Floor = new THREE.Vector3(clippedSeg[0].x, 0.02, clippedSeg[0].z);
                            const p2Floor = new THREE.Vector3(clippedSeg[1].x, 0.02, clippedSeg[1].z);

                            // Perpendicular dashed rays
                            planeA.projGroup.add(createDashedLine(clippedSeg[0], p1Floor, 0x7A2633, { isSubElement: true, subType: 'perpendicular', elemId: planeA.id, p1: clippedSeg[0], p2: p1Floor }));
                            planeA.projGroup.add(createDashedLine(clippedSeg[1], p2Floor, 0x7A2633, { isSubElement: true, subType: 'perpendicular', elemId: planeA.id, p1: clippedSeg[1], p2: p2Floor }));

                            // Orthogonal projection segment on floor
                            planeA.projGroup.add(createSubElementInteractiveLine(p1Floor, p2Floor, 0x7A2633, 0.08 * projectionThicknessScale, { isSubElement: true, subType: 'projection_part', elemId: planeA.id, p1: p1Floor, p2: p2Floor, isInfinite: planeA.isInfinite && infiniteWalls[wallKey] && infiniteWalls.floor }));
                        }
                    }
                });

                // Intersections with other custom planes (#3A5342)
                for (let j = indexA + 1; j < planes.length; j++) {
                    const planeB = planes[j];
                    const boxB = getPlaneBoundingBox(planeB.isInfinite);
                    const nB = new THREE.Vector3().subVectors(planeB.p2, planeB.p1).cross(new THREE.Vector3().subVectors(planeB.p3, planeB.p1)).normalize();
                    if (nB.lengthSq() < 0.0001) continue;
                    const constantB = -nB.dot(planeB.p1);

                    const dir = new THREE.Vector3().crossVectors(nA, nB);
                    if (dir.lengthSq() < 0.0001) continue;
                    dir.normalize();

                    const denom = nA.dot(nA) * nB.dot(nB) - nA.dot(nB) * nA.dot(nB);
                    if (Math.abs(denom) < 0.0001) continue;
                    const c1 = (nB.dot(nB) * (-constantA) - nA.dot(nB) * (-constantB)) / denom;
                    const c2 = (nA.dot(nA) * (-constantB) - nA.dot(nB) * (-constantA)) / denom;
                    const ptOnLine = new THREE.Vector3().copy(nA).multiplyScalar(c1).add(new THREE.Vector3().copy(nB).multiplyScalar(c2));

                    const clippedSeg = clipLineToTwoBoxes(ptOnLine, dir, boxA, boxB);
                    if (clippedSeg) {
                        const lineGroup = createSubElementInteractiveLine(clippedSeg[0], clippedSeg[1], 0x3A5342, 0.08 * projectionThicknessScale, { isSubElement: true, subType: 'intersection', elemId: planeA.id, p1: clippedSeg[0], p2: clippedSeg[1], isInfinite: planeA.isInfinite && planeB.isInfinite });
                        planeA.projGroup.add(lineGroup);
                    }
                }
            });
        }

        function createSubElementInteractiveLine(pA, pB, color, radius, extraData) {
            const group = new THREE.Group();
            const distance = pA.distanceTo(pB);
            if (distance < 0.0001) return group;

            const geom = new THREE.CylinderGeometry(radius, radius, distance, 12);
            const mat = new THREE.MeshStandardMaterial({ color: color, roughness: 0.3 });
            const cylinder = new THREE.Mesh(geom, mat);

            cylinder.position.copy(pA).add(pB).multiplyScalar(0.5);
            cylinder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(pB, pA).normalize());
            cylinder.userData = extraData;
            group.add(cylinder);
            subElementInteractives.push(cylinder);

            // Add boundary spheres
            [pA, pB].forEach(pt => {
                const markerGeo = new THREE.SphereGeometry(radius * 1.5, 12, 12);
                const markerMat = new THREE.MeshBasicMaterial({ color: color });
                const marker = new THREE.Mesh(markerGeo, markerMat);
                marker.position.copy(pt);
                marker.userData = extraData;
                group.add(marker);
            });

            return group;
        }

