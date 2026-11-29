        function toggleInsideRoomView() {
            isInsideRoom = !isInsideRoom;
            const btn = document.getElementById('btn-inside-view');
            const btnText = document.getElementById('btn-inside-text');
            
            if (isInsideRoom) {
                btn.className = "ml-2 px-2.5 py-1.5 bg-[color:var(--fill-terracotta)] text-[color:var(--text-on-terracotta)] font-bold text-[11px] rounded-lg transition shadow flex items-center gap-1";
                btnText.innerText = "Вийти з лабораторії";
                controls.rotateSpeed = -1.0;
                document.getElementById('camera-zoom').value = 50;
                document.getElementById('zoom-val').innerText = '50%';
                // Вхід завжди в той самий верхній кут, погляд до центру кімнати (далі камеру можна зсувати стрілками та мишею)
                const entry = new THREE.Vector3(HALF - 0.4, ROOM_SIZE - 0.4, HALF - 0.4);
                const look = entry.clone().add(new THREE.Vector3(0, HALF, 0).sub(entry).normalize().multiplyScalar(0.01));
                gsapCameraTransition(entry, look, 45);
            } else {
                btn.className = "ml-2 px-2.5 py-1.5 bg-[color:var(--fill-green-light)] hover:bg-[color:var(--hover-sage)] text-[color:var(--text-main)] text-[11px] font-semibold rounded-lg transition shadow flex items-center gap-1";
                btnText.innerText = "В лабораторію";
                controls.rotateSpeed = 1.0;
                document.getElementById('camera-zoom').value = 50;
                document.getElementById('zoom-val').innerText = '50%';
                gsapCameraTransition(new THREE.Vector3(11, 10, 15), new THREE.Vector3(0, HALF / 2, 0), 45);
            }
        }

        function gsapCameraTransition(targetCamPos, targetLookAt, targetFov) {
            const startPos = camera.position.clone();
            const startTarget = controls.target.clone();
            const startFov = camera.fov;
            let progress = 0;
            const duration = 800;
            const startTime = performance.now();

            function animateTransition(now) {
                const elapsed = now - startTime;
                progress = Math.min(elapsed / duration, 1);
                const ease = 1 - Math.pow(1 - progress, 3);

                camera.position.lerpVectors(startPos, targetCamPos, ease);
                controls.target.lerpVectors(startTarget, targetLookAt, ease);
                camera.fov = startFov + (targetFov - startFov) * ease;
                camera.updateProjectionMatrix();
                controls.update();

                if (progress < 1) {
                    requestAnimationFrame(animateTransition);
                }
            }
            requestAnimationFrame(animateTransition);
        }

