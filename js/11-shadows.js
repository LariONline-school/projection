        function isWallActive(wallKey) {
            if (infiniteWalls[wallKey]) return true;
            const m = wallMeshes[wallKey];
            return m ? m.visible : true;
        }

        // Перший удар променя від джерела світла об стіни лабораторії
        function firstWallHitFromLight(L, dir) {
            let best = null;
            const e = 1e-4;
            for (const key of Object.keys(ROOM_PLANES)) {
                if (!isWallActive(key)) continue;
                const pl = ROOM_PLANES[key].plane;
                const denom = pl.normal.dot(dir);
                if (Math.abs(denom) < 1e-9) continue;
                if (denom > 0) continue; // промінь заходить у лабораторію через цю стіну: вона його не перехоплює
                const t = -pl.distanceToPoint(L) / denom;
                if (t <= 1e-6) continue;
                const hit = L.clone().addScaledVector(dir, t);
                if (!infiniteWalls[key]) {
                    if (hit.x < -HALF - e || hit.x > HALF + e || hit.y < -e || hit.y > ROOM_SIZE + e || hit.z < -HALF - e || hit.z > HALF + e) continue;
                }
                if (!best || t < best.t) best = { point: hit, wallKey: key, t: t };
            }
            return best;
        }

        // Тінь однієї точки: куди потрапляє промінь, що пройшов крізь точку
        function getNearestFlashlightHit(lightPos, targetPoint) {
            const dir = new THREE.Vector3().subVectors(targetPoint, lightPos);
            const distObj = dir.length();
            if (distObj < 1e-6) return null;
            dir.normalize();
            const hit = firstWallHitFromLight(lightPos, dir);
            if (!hit || hit.t <= distObj + 0.01) return null;
            const point = hit.point.clone().addScaledVector(ROOM_PLANES[hit.wallKey].normal, 0.02);
            return { point: point, wallKey: hit.wallKey };
        }

        function clipLinearGE(range, c0, c1) { // залишає t, для яких c0 + c1*t >= 0
            if (Math.abs(c1) < 1e-12) return c0 >= 0 ? range : null;
            const t = -c0 / c1;
            if (c1 > 0) range[0] = Math.max(range[0], t);
            else range[1] = Math.min(range[1], t);
            return range[0] <= range[1] ? range : null;
        }

        // Центральна проєкція відрізка A-B на площину стіни - це завжди ПРЯМИЙ відрізок
        function projectSegmentOntoWall(L, A, B, wallKey) {
            const pl = ROOM_PLANES[wallKey].plane;
            const fL = pl.distanceToPoint(L);
            if (fL < 1e-4) return null;
            const fA = pl.distanceToPoint(A), fB = pl.distanceToPoint(B);
            const d = fB - fA;
            const lower = 0.01, upper = fL - 0.001;
            if (upper <= lower) return null;

            let r = clipLinearGE([0, 1], fA - lower, d);   // об'єкт має бути перед стіною
            if (!r) return null;
            r = clipLinearGE(r, upper - fA, -d);           // промінь має встигнути дійти до стіни
            if (!r) return null;

            const Q = t => {
                const p = new THREE.Vector3().lerpVectors(A, B, t);
                const g = fA + d * t;
                return L.clone().addScaledVector(p.sub(L), fL / (fL - g));
            };
            return [Q(r[0]), Q(r[1])];
        }

        function clipSegmentToBox(a, b, box) {
            const e = 1e-4;
            const bx = { xmin: box.xmin - e, xmax: box.xmax + e, ymin: box.ymin - e, ymax: box.ymax + e, zmin: box.zmin - e, zmax: box.zmax + e };
            const dir = new THREE.Vector3().subVectors(b, a);
            if (dir.lengthSq() < 1e-10) return null;
            const iv = getLineIntervalInBox(a, dir, bx);
            if (!iv) return null;
            const t0 = Math.max(0, iv[0]), t1 = Math.min(1, iv[1]);
            if (t1 - t0 < 1e-6) return null;
            return [a.clone().addScaledVector(dir, t0), a.clone().addScaledVector(dir, t1)];
        }

        // Точка Q на стіні освітлена, якщо промінь від лампи вперше б'є саме в неї
        function isShadowPointReal(L, Q) {
            const dir = new THREE.Vector3().subVectors(Q, L);
            if (dir.length() < 1e-9) return false;
            dir.normalize();
            const hit = firstWallHitFromLight(L, dir);
            return !!hit && hit.point.distanceTo(Q) < 1e-3;
        }

        // Відсікає частини, закриті іншими стінами, і ділить рівно на ребрах (бісекція)
        function trimByFirstHit(L, C0, C1) {
            const N = 24;
            const at = s => C0.clone().lerp(C1, s);
            const valid = s => isShadowPointReal(L, at(s));
            const bisect = (sBad, sGood) => {
                for (let k = 0; k < 24; k++) {
                    const mid = (sBad + sGood) / 2;
                    if (valid(mid)) sGood = mid; else sBad = mid;
                }
                return sGood;
            };
            const flags = [];
            for (let i = 0; i <= N; i++) flags.push(valid(i / N));

            const out = [];
            let i = 0;
            while (i <= N) {
                if (!flags[i]) { i++; continue; }
                let j = i;
                while (j + 1 <= N && flags[j + 1]) j++;
                const sStart = i > 0 ? bisect((i - 1) / N, i / N) : 0;
                const sEnd = j < N ? bisect((j + 1) / N, j / N) : 1;
                if (sEnd - sStart > 1e-6) out.push([at(sStart), at(sEnd)]);
                i = j + 1;
            }
            return out;
        }

        // Тінь відрізка A-B = набір прямих відрізків, по одному на кожну стіну, якої вона торкається
        function computeShadowPieces(L, A, B) {
            const pieces = [];
            Object.keys(ROOM_PLANES).forEach(wallKey => {
                if (!isWallActive(wallKey)) return;
                const q = projectSegmentOntoWall(L, A, B, wallKey);
                if (!q) return;
                const c = clipSegmentToBox(q[0], q[1], getWallBoundingBox(wallKey));
                if (!c) return;
                trimByFirstHit(L, c[0], c[1]).forEach(s => pieces.push({ p1: s[0], p2: s[1], wallKey: wallKey }));
            });
            return pieces;
        }

        function drawFlashlightShadowOptimal(elem, lightPos, projGroup) {
            const color = 0x3A5342;
            const radius = 0.08 * projectionThicknessScale;

            // 1. Промінь і проєкція-крапка від кожної точки, що задає елемент
            getDefiningPoints(elem).forEach(P => {
                const res = getNearestFlashlightHit(lightPos, P);
                if (!res) return;
                projGroup.add(createDashedLine(lightPos, res.point, color, { isSubElement: true, subType: 'perpendicular', elemId: elem.id, p1: lightPos.clone(), p2: res.point.clone() }));
                addPointProjection(projGroup, res.point, color, elem.id);
            });

            // 2. Тінь ребер: тільки прямі відрізки, злами лише на ребрах лабораторії
            const sourceInfinite = !!elem.isInfinite && (elem.type === 'line' || elem.type === 'ray' || elem.type === 'plane');
            getElementEdges(elem).forEach(([a, b]) => {
                computeShadowPieces(lightPos, a, b).forEach(piece => {
                    const n = ROOM_PLANES[piece.wallKey].normal;
                    const s = piece.p1.clone().addScaledVector(n, 0.02);
                    const e = piece.p2.clone().addScaledVector(n, 0.02);
                    projGroup.add(createSubElementInteractiveLine(s, e, color, radius, { isSubElement: true, subType: 'projection_part', elemId: elem.id, p1: s, p2: e, isInfinite: sourceInfinite && infiniteWalls[piece.wallKey] }));
                });
            });
        }

