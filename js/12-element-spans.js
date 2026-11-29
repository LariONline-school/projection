        function roomBox() {
            return { xmin: -HALF, xmax: HALF, ymin: 0, ymax: ROOM_SIZE, zmin: -HALF, zmax: HALF };
        }

        // Область, де видно відрізки: лабораторія, розширена в бік стінок із ввімкненою нескінченністю
        function visibleBox() {
            const B = 1e4, w = infiniteWalls;
            return { xmin: w.left ? -B : -HALF, xmax: w.right ? B : HALF, ymin: w.floor ? -B : 0, ymax: w.ceiling ? B : ROOM_SIZE, zmin: w.back ? -B : -HALF, zmax: w.front ? B : HALF };
        }
        function renderSpan(elem) {
            if (elem.type === 'segment') return clipSegmentToBox(elem.p1, elem.p2, visibleBox());
            return spanForElement(elem);
        }

        function linearColor(type) {
            if (type === 'line') return THEME.line;
            if (type === 'ray') return THEME.ray;
            return THEME.segment;
        }

        // Значок у списку має колір самого об'єкта у сцені (THEME.segment / ray / line; площина 0xC18A76)
        function elemIcon(type) { return { point: 'fa-circle', segment: 'fa-slash', ray: 'fa-arrow-right-long', line: 'fa-arrows-left-right', angle: 'fa-angle-left', dihedral: 'fa-book-open' }[type] || 'fa-shapes'; }
        function elemColorCss(type) {
            const h = n => '#' + n.toString(16).padStart(6, '0');
            return type === 'segment' || type === 'angle' ? h(THEME.segment) : type === 'ray' ? h(THEME.ray) : type === 'line' || type === 'dihedral' ? h(THEME.line) : '#C18A76';
        }

        function elementBaseName(elem) {
            if (elem.type === 'angle') { const ag = angleGeom(elem); return ag ? 'Кут ' + (Math.round(ag.deg * 10) / 10) + '°' : 'Кут'; }
            if (elem.type === 'dihedral') { const dgg = dihedralGeom(elem); return dgg ? 'Двогранний кут ' + (Math.round(dgg.deg * 10) / 10) + '°' : 'Двогранний кут'; }
            if (elem.type === 'point') return 'Точка';
            if (elem.type === 'segment') return 'Відрізок';
            if (elem.type === 'ray') return 'Промінь';
            if (elem.type === 'line') return 'Пряма';
            return 'Площина';
        }

        // segment: між двома точками; line: хорда лабораторії або далеко за неї;
        // ray: від початку в напрямку другої точки до стінки або далі.
        function spanForElement(elem) {
            if (!elem || elem.type === 'segment' || elem.type === 'point') return [elem.p1, elem.p2];
            return getLinearSpan(elem.p1, elem.p2, elem.type, !!elem.isInfinite);
        }

        function getLinearSpan(pA, pB, mode, isInfinite) {
            const dir = new THREE.Vector3().subVectors(pB, pA);
            if (dir.lengthSq() < 1e-8) return [pA.clone(), pB.clone()];
            dir.normalize();
            const far = 40;
            if (mode === 'line' && isInfinite) {
                return [pA.clone().addScaledVector(dir, -far), pA.clone().addScaledVector(dir, far)];
            }
            if (mode === 'ray' && isInfinite) {
                return [pA.clone(), pA.clone().addScaledVector(dir, Math.max(far, pA.distanceTo(pB)))];
            }
            const interval = getLineIntervalInBox(pA, dir, visibleBox());
            if (!interval) return [pA.clone(), pB.clone()];
            if (mode === 'ray') {
                if (interval[1] <= 0.02) return [pA.clone(), pB.clone()];
                return [pA.clone(), pA.clone().addScaledVector(dir, interval[1])];
            }
            return [
                pA.clone().addScaledVector(dir, interval[0]),
                pA.clone().addScaledVector(dir, interval[1])
            ];
        }

        function getClippedLinePoints(pA, pB, isInfinite = false) {
            return getLinearSpan(pA, pB, 'line', isInfinite);
        }

        function updateAllSizesAndProjections() {
            elements.forEach(elem => {
                if (elem.type === 'point') {
                    const pointMesh = elem.meshGroup.children.find(c => c.type === 'Mesh');
                    if (pointMesh) pointMesh.scale.setScalar(pointSizeScale);
                } else if (elem.type === 'segment' || elem.type === 'line' || elem.type === 'ray' || elem.type === 'plane' || elem.type === 'angle' || elem.type === 'dihedral') {
                    const h1 = elem.meshGroup.getObjectByName('handle_1');
                    const h2 = elem.meshGroup.getObjectByName('handle_2');
                    const h3 = elem.meshGroup.getObjectByName('handle_3');
                    if (h1) h1.scale.setScalar(pointSizeScale);
                    if (h2) h2.scale.setScalar(pointSizeScale);
                    if (h3) h3.scale.setScalar(pointSizeScale);
                    rebuildElementGeometry(elem);
                }
            });
            updateAllProjections();
        }

        function createThickCylinderLine(points, color, radius, extraData = {}, withArrow = false) {
            const group = new THREE.Group();
            const pA = points[0].clone();
            const pB = points[1].clone();
            const fullDir = new THREE.Vector3().subVectors(pB, pA);
            const fullLen = fullDir.length();
            if (fullLen < 0.0001) return group;
            fullDir.multiplyScalar(1 / fullLen);

            let shaftEnd = pB;
            if (withArrow) {
                const headLen = Math.min(0.38, fullLen * 0.28);
                if (fullLen > headLen + 0.05) {
                    shaftEnd = pB.clone().addScaledVector(fullDir, -headLen);
                    const cone = new THREE.Mesh(
                        new THREE.ConeGeometry(Math.max(radius * 2.6, 0.055), headLen, 14),
                        new THREE.MeshStandardMaterial({ color: color, roughness: 0.35 })
                    );
                    cone.position.copy(pB).addScaledVector(fullDir, -headLen / 2);
                    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), fullDir);
                    cone.userData = extraData;
                    group.add(cone);
                }
            }

            const distance = pA.distanceTo(shaftEnd);
            if (distance < 0.0001) return group;
            const geom = new THREE.CylinderGeometry(radius, radius, distance, 12);
            const mat = new THREE.MeshStandardMaterial({ color: color, roughness: 0.3 });
            const cylinder = new THREE.Mesh(geom, mat);
            cylinder.position.copy(pA).add(shaftEnd).multiplyScalar(0.5);
            cylinder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), fullDir);
            cylinder.userData = extraData;
            group.add(cylinder);
            return group;
        }

