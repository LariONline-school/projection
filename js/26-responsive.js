        // Shift під час обертання: камера притягується до рівних положень (прямо на стінку, горизонтально, зверху/знизу)
        const _camSph = new THREE.Spherical(), _camOff = new THREE.Vector3();
        function snapCameraLevel() {
            if (!snapDisabled || activePointers.size === 0 || activeDraggedObject || isDraggingToDraw || activeDrawTool) return;
            _camOff.copy(camera.position).sub(controls.target);
            if (_camOff.lengthSq() < 1e-8) return;
            _camSph.setFromVector3(_camOff);
            const T = THREE.MathUtils.degToRad(10), q = Math.PI / 2;
            const nt = Math.round(_camSph.theta / q) * q;
            if (Math.abs(_camSph.theta - nt) < T) _camSph.theta = nt;
            if (Math.abs(_camSph.phi - q) < T) _camSph.phi = q;
            else if (_camSph.phi < T) _camSph.phi = 1e-4;
            else if (_camSph.phi > Math.PI - T) _camSph.phi = Math.PI - 1e-4;
            _camOff.setFromSpherical(_camSph);
            camera.position.copy(controls.target).add(_camOff);
        }

        // ---- Адаптивність і сенсорне керування ----
        let lastPointerType = 'mouse', multiSelectMode = false, snapOff = false, sheetState = 'mid', lastFlashHint = 0;
        const activePointers = new Map();
        const TOGGLE_BASE = 'flex-1 min-w-[96px] h-8 justify-center text-[color:var(--text-main)] border border-[color:var(--border-main)] px-2 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ';

        function updateToggleButtons() {
            [['btn-magnet', !snapOff], ['btn-multi', multiSelectMode]].forEach(([id, on]) => {
                const b = document.getElementById(id);
                if (b) b.className = TOGGLE_BASE + (on ? 'bg-[color:var(--fill-green)] hover:bg-[color:var(--hover-green-light)]' : 'bg-[color:var(--btn-bg)] hover:bg-[color:var(--btn-bg-hover)]');
            });
        }
        function toggleMagnet() { snapOff = !snapOff; updateToggleButtons(); }
        function toggleMulti() { multiSelectMode = !multiSelectMode; updateToggleButtons(); }

        function setSheet(st) {
            sheetState = st;
            document.body.dataset.sheet = st;
            const i = document.getElementById('sheet-icon');
            if (i) i.className = 'fa-solid text-xs text-[color:var(--text-soft)] ' + (st === 'max' ? 'fa-chevron-down' : 'fa-chevron-up');
        }

        function setupSheet() {
            setSheet(window.innerHeight < 560 ? 'min' : 'mid');
            const h = document.getElementById('sheet-handle');
            let y0 = null;
            h.addEventListener('pointerdown', e => { y0 = e.clientY; });
            h.addEventListener('pointerup', e => {
                if (y0 === null || e.target.closest('button')) { y0 = null; return; }
                const dy = e.clientY - y0;
                y0 = null;
                const order = ['min', 'mid', 'max'];
                let i = order.indexOf(sheetState);
                if (Math.abs(dy) > 24) i += dy < 0 ? 1 : -1; else i = (i + 1) % 3;
                setSheet(order[Math.max(0, Math.min(2, i))]);
            });
        }

        function cancelGesture() {
            pendingClick = null;
            activeDraggedObject = null;
            moveState = null;
            if (isDraggingToDraw) {
                isDraggingToDraw = false;
                if (tempPreviewMesh) { scene.remove(tempPreviewMesh); tempPreviewMesh = null; }
            }
            controls.enabled = true;
        }

        function pinchZoom(k) {
            const off = camera.position.clone().sub(controls.target);
            const dist = THREE.MathUtils.clamp(off.length() * k, 8, 35);
            camera.position.copy(controls.target).add(off.setLength(dist));
            const v = Math.round((35 - dist) / 27 * 100);
            document.getElementById('camera-zoom').value = v;
            document.getElementById('zoom-val').innerText = v + '%';
        }

        function setupResponsive() {
            const c = document.getElementById('canvas-container'), dom = renderer.domElement;
            // Розмір полотна стежить за контейнером (поворот екрана, висування шторки, зміна вікна)
            new ResizeObserver(() => {
                if (!c.clientWidth || !c.clientHeight) return;
                camera.aspect = c.clientWidth / c.clientHeight;
                camera.updateProjectionMatrix();
                renderer.setSize(c.clientWidth, c.clientHeight);
                if (typeof penResize === 'function') penResize();
            }).observe(c);
            // Два пальці: щипок масштабує, панорамування робить OrbitControls; жест скасовує початі дії одним пальцем
            let pinch = 0;
            const dist2 = () => { const [a, b] = [...activePointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
            dom.addEventListener('pointerdown', e => {
                activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
                if (activePointers.size > 1) { cancelGesture(); pinch = dist2(); }
            }, true);
            dom.addEventListener('pointermove', e => {
                if (!activePointers.has(e.pointerId)) return;
                activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
                if (activePointers.size === 2 && !isInsideRoom) {
                    const d = dist2();
                    if (pinch > 0 && d > 0) pinchZoom(pinch / d);
                    pinch = d;
                }
            }, true);
            dom.addEventListener('dblclick', e => {
                if (activeDrawTool) return;
                updateMouseCoordinates(e);
                raycaster.setFromCamera(mouse, camera);
                const o = nearestGrabbable() || (raycaster.intersectObjects(draggableObjects, true)[0] || {}).object;
                const eid = o && (o.userData.elemId || o.userData.flashlightId);
                if (eid) openEditElement(eid);
            });
            ['pointerup', 'pointercancel'].forEach(t => dom.addEventListener(t, e => {
                activePointers.delete(e.pointerId);
                if (activePointers.size < 2) pinch = 0;
            }, true));
        }

        // Власні спливаючі підказки: наведення мишею або довгий дотик (елементи з data-tip)
        function setupTooltips() {
            const tip = document.createElement('div');
            tip.className = 'fixed z-50 hidden max-w-[260px] whitespace-pre-line px-3 py-2 rounded-xl bg-[color:var(--fill-green)] border border-[color:var(--border-main)] text-[color:var(--text-main)] text-xs leading-snug shadow-lg pointer-events-none';
            tip.id = 'ui-tip';
            document.body.appendChild(tip);
            let current = null, hideTimer = null, pressTimer = null, swallowClick = false;
            const show = el => {
                current = el;
                tip.textContent = el.getAttribute('data-tip');
                tip.classList.remove('hidden');
                const r = el.getBoundingClientRect(), tr = tip.getBoundingClientRect(), w = tr.width, h = tr.height;
                let top = r.top - h - 8;
                if (top < 8) top = r.bottom + 8;
                tip.style.top = (top / uiZoom) + 'px';
                tip.style.left = (Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) / uiZoom) + 'px';
            };
            const hide = () => { current = null; tip.classList.add('hidden'); clearTimeout(hideTimer); };
            document.addEventListener('mouseover', (e) => {
                if (lastPointerType === 'touch') return; // на дотик підказка з'являється лише по довгому натисканню
                const el = e.target.closest ? e.target.closest('[data-tip]') : null;
                if (el === current) return;
                if (!el) { hide(); return; }
                show(el);
            });
            // Довгий дотик (0,5 с) показує підказку на 4 с; клік, що йде слідом, не спрацьовує
            document.addEventListener('pointerdown', (e) => {
                clearTimeout(pressTimer);
                if (e.pointerType !== 'touch') return;
                hide();
                const el = e.target.closest ? e.target.closest('[data-tip]') : null;
                if (!el) return;
                pressTimer = setTimeout(() => {
                    show(el);
                    swallowClick = true;
                    hideTimer = setTimeout(hide, 4000);
                }, 500);
            }, true);
            ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => {
                clearTimeout(pressTimer);
                setTimeout(() => { swallowClick = false; }, 400);
            }, true));
            document.addEventListener('click', (e) => {
                if (swallowClick) { swallowClick = false; e.stopPropagation(); e.preventDefault(); }
            }, true);
            // підказка зникає, якщо блок перемальовано (наприклад, змінили режим)
            new MutationObserver(() => { if (current && !document.body.contains(current)) hide(); })
                .observe(document.body, { childList: true, subtree: true });
        }

