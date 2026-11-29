        window.onload = function() {
            THEME = THEMES[document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'];
            init();
            buildRoomBox();
            buildCeilingLamp();
            setupUIListeners();
            initAccordions();
            selectCategory('point');
            updateThemeButton();
            setUiScale(document.documentElement.dataset.ui || null);
            setupTooltips();
            setupSheet();
            setupResponsive();
            setupClipboard();
            buildLabFrame();
            setupPen();
            setPanelTab('build');
            setupA11y();
            updateToggleButtons();

            const domEl = renderer.domElement;
            domEl.addEventListener('contextmenu', (e) => e.preventDefault());
            domEl.addEventListener('pointerdown', onPointerDown);
            domEl.addEventListener('pointermove', onPointerMove);
            domEl.addEventListener('pointerup', onPointerUp);

            window.addEventListener('keydown', (e) => {
                if (e.key === 'Shift') snapDisabled = true;
                if (penMode) { if (e.key === 'Escape') setPenMode(false); return; }
                if (e.key === 'Escape') activateDrawMode(null);
                if (e.code === 'BracketLeft') setDepth(depthPct - 5);
                if (e.code === 'BracketRight') setDepth(depthPct + 5);
                if (keyboardPanState.hasOwnProperty(e.key)) {
                    keyboardPanState[e.key] = true;
                    e.preventDefault();
                }
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                    if (e.shiftKey) redoAction();
                    else undoAction();
                    e.preventDefault();
                }
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                    redoAction();
                    e.preventDefault();
                }
            });

            window.addEventListener('keyup', (e) => {
                if (e.key === 'Shift') snapDisabled = false;
                if (keyboardPanState.hasOwnProperty(e.key)) {
                    keyboardPanState[e.key] = false;
                    e.preventDefault();
                }
            });
            
            window.addEventListener('blur', () => { snapDisabled = false; });
            window.addEventListener('resize', () => {
                const c = document.getElementById('canvas-container');
                camera.aspect = c.clientWidth / c.clientHeight;
                camera.updateProjectionMatrix();
                renderer.setSize(c.clientWidth, c.clientHeight);
            });

            addFlashlight(new THREE.Vector3(-2, 6, 2));
            addPoint(0, 3, 0);
            addSegment(new THREE.Vector3(-2, 2, -1), new THREE.Vector3(2, 5, 1));
            addPlane(new THREE.Vector3(-2, 1, -2), new THREE.Vector3(2, 2, -2), new THREE.Vector3(0, 6, 2));

            (function animate() {
                requestAnimationFrame(animate);
                
                const distToTarget = camera.position.distanceTo(controls.target);
                const keyPanSpeed = isInsideRoom ? 0.08 : 0.07 * Math.max(1, distToTarget / 10);
                
                const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
                const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);

                const framePanVector = new THREE.Vector3();

                if (keyboardPanState.ArrowLeft) framePanVector.addScaledVector(right, -keyPanSpeed);
                if (keyboardPanState.ArrowRight) framePanVector.addScaledVector(right, keyPanSpeed);
                if (keyboardPanState.ArrowUp) framePanVector.addScaledVector(up, keyPanSpeed);
                if (keyboardPanState.ArrowDown) framePanVector.addScaledVector(up, -keyPanSpeed);

                if (accumInputVelocity.lengthSq() > 0.000001) {
                    framePanVector.add(accumInputVelocity);
                    accumInputVelocity.set(0, 0, 0);
                }

                if (framePanVector.lengthSq() > 0.000001) {
                    const nextCamPos = camera.position.clone().add(framePanVector);

                    if (isInsideRoom) {
                        const margin = 0.5;
                        const minX = -HALF + margin;
                        const maxX = HALF - margin;
                        const minY = margin;
                        const maxY = ROOM_SIZE - margin;

                        const clampedX = THREE.MathUtils.clamp(nextCamPos.x, minX, maxX);
                        const clampedY = THREE.MathUtils.clamp(nextCamPos.y, minY, maxY);
                        const clampedZ = THREE.MathUtils.clamp(nextCamPos.z, minX, maxX);

                        const actualShift = new THREE.Vector3(
                            clampedX - camera.position.x,
                            clampedY - camera.position.y,
                            clampedZ - camera.position.z
                        );

                        camera.position.add(actualShift);
                        controls.target.add(actualShift);
                    } else {
                        camera.position.add(framePanVector);
                        controls.target.add(framePanVector);
                    }
                }

                snapCameraLevel();
                controls.update();
                updateLabels();
                renderer.render(scene, camera);
            })();
        };
