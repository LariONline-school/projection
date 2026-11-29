        function init() {
            const container = document.getElementById('canvas-container');

            scene = new THREE.Scene();
            scene.background = new THREE.Color(THEME.bg);

            camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 200);
            camera.position.set(11, 10, 15);

            renderer = new THREE.WebGLRenderer({ antialias: true });
            renderer.setSize(container.clientWidth, container.clientHeight);
            renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
            renderer.shadowMap.enabled = true;
            container.appendChild(renderer.domElement);

            controls = new THREE.OrbitControls(camera, renderer.domElement);
            controls.enableDamping = true;
            controls.dampingFactor = 0.05;
            controls.enableZoom = false;
            controls.maxDistance = 120;
            controls.maxPolarAngle = Math.PI; 
            controls.minPolarAngle = 0;
            controls.mouseButtons = {
                LEFT: THREE.MOUSE.ROTATE,
                MIDDLE: THREE.MOUSE.NONE,
                RIGHT: THREE.MOUSE.NONE
            };
            controls.target.set(0, HALF / 2, 0);

            scene.add(new THREE.AmbientLight(0xffffff, 0.7));

            container.addEventListener('wheel', (e) => {
                e.preventDefault();
                if (penMode) return; // під час запису лабораторія нерухома
                if (e.shiftKey || e.ctrlKey) {
                    // Shift+колесо або щипок на тачпаді (приходить як wheel з ctrlKey): масштаб через той самий повзунок
                    const d = e.deltaY || e.deltaX; // на Windows із Shift колесо дає deltaX
                    const sl = document.getElementById('camera-zoom');
                    sl.value = THREE.MathUtils.clamp(parseFloat(sl.value) - d * (e.ctrlKey ? 0.8 : 0.05), 0, 100);
                    sl.dispatchEvent(new Event('input'));
                    return;
                }
                const panSpeed = 0.002 * Math.max(1, camera.position.distanceTo(controls.target) / 10);
                const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
                const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);

                accumInputVelocity.addScaledVector(right, e.deltaX * panSpeed);
                accumInputVelocity.addScaledVector(up, -e.deltaY * panSpeed);
            }, { passive: false });
        }

        function buildRoomBox() {
            roomGroup = new THREE.Group();
            gridsGroup = new THREE.Group();

            const wallMatConfig = { color: THEME.wall, side: THREE.DoubleSide, transparent: true, opacity: 0.4, roughness: 0.9, depthWrite: false }; // прозорі стінки не закривають те, що за ними
            const finiteGeo = new THREE.PlaneGeometry(ROOM_SIZE, ROOM_SIZE);

            const floorMesh = new THREE.Mesh(finiteGeo, new THREE.MeshStandardMaterial(wallMatConfig));
            floorMesh.rotation.x = -Math.PI / 2;
            floorMesh.position.set(0, 0, 0);
            roomGroup.add(floorMesh);
            wallMeshes.floor = floorMesh;

            const ceilingMesh = new THREE.Mesh(finiteGeo, new THREE.MeshStandardMaterial(wallMatConfig));
            ceilingMesh.rotation.x = Math.PI / 2;
            ceilingMesh.position.set(0, ROOM_SIZE, 0);
            roomGroup.add(ceilingMesh);
            wallMeshes.ceiling = ceilingMesh;

            const backMesh = new THREE.Mesh(finiteGeo, new THREE.MeshStandardMaterial(wallMatConfig));
            backMesh.position.set(0, HALF, -HALF);
            roomGroup.add(backMesh);
            wallMeshes.back = backMesh;

            const frontMesh = new THREE.Mesh(finiteGeo, new THREE.MeshStandardMaterial(wallMatConfig));
            frontMesh.rotation.y = Math.PI;
            frontMesh.position.set(0, HALF, HALF);
            roomGroup.add(frontMesh);
            wallMeshes.front = frontMesh;

            const leftMesh = new THREE.Mesh(finiteGeo, new THREE.MeshStandardMaterial(wallMatConfig));
            leftMesh.rotation.y = Math.PI / 2;
            leftMesh.position.set(-HALF, HALF, 0);
            roomGroup.add(leftMesh);
            wallMeshes.left = leftMesh;

            const rightMesh = new THREE.Mesh(finiteGeo, new THREE.MeshStandardMaterial(wallMatConfig));
            rightMesh.rotation.y = -Math.PI / 2;
            rightMesh.position.set(HALF, HALF, 0);
            roomGroup.add(rightMesh);
            wallMeshes.right = rightMesh;

            scene.add(roomGroup);

            const gridFloor = new THREE.GridHelper(ROOM_SIZE, 8, THEME.grid1, THEME.grid2);
            gridFloor.position.set(0, 0.01, 0);
            gridsGroup.add(gridFloor);
            gridMeshes.floor = gridFloor;

            const gridCeiling = new THREE.GridHelper(ROOM_SIZE, 8, THEME.grid1, THEME.grid2);
            gridCeiling.position.set(0, ROOM_SIZE - 0.01, 0);
            gridsGroup.add(gridCeiling);
            gridMeshes.ceiling = gridCeiling;

            const gridBack = new THREE.GridHelper(ROOM_SIZE, 8, THEME.grid1, THEME.grid2);
            gridBack.rotation.x = Math.PI / 2;
            gridBack.position.set(0, HALF, -HALF + 0.01);
            gridsGroup.add(gridBack);
            gridMeshes.back = gridBack;

            const gridFront = new THREE.GridHelper(ROOM_SIZE, 8, THEME.grid1, THEME.grid2);
            gridFront.rotation.x = Math.PI / 2;
            gridFront.position.set(0, HALF, HALF - 0.01);
            gridsGroup.add(gridFront);
            gridMeshes.front = gridFront;

            const gridLeft = new THREE.GridHelper(ROOM_SIZE, 8, THEME.grid1, THEME.grid2);
            gridLeft.rotation.z = Math.PI / 2;
            gridLeft.position.set(-HALF + 0.01, HALF, 0);
            gridsGroup.add(gridLeft);
            gridMeshes.left = gridLeft;

            const gridRight = new THREE.GridHelper(ROOM_SIZE, 8, THEME.grid1, THEME.grid2);
            gridRight.rotation.z = Math.PI / 2;
            gridRight.position.set(HALF - 0.01, HALF, 0);
            gridsGroup.add(gridRight);
            gridMeshes.right = gridRight;

            scene.add(gridsGroup);
        }

