        function updateAllProjections() {
            subElementInteractives = [];
            hoveredSubElement = null;

            elements.forEach(elem => {
                while (elem.projGroup.children.length > 0) {
                    const child = elem.projGroup.children[0];
                    elem.projGroup.remove(child);
                    disposeObject(child);
                }
                if (!elem.visible) return;

                if (isCeilingLampOn) {
                    drawOrthogonalProjectionOnWall(elem, 'floor', elem.projGroup);
                }

                const activeFlashlights = flashlights.filter(f => f.active && f.visible);
                activeFlashlights.forEach(fl => {
                    const bulb = fl.meshGroup.getObjectByName('flashlight_bulb');
                    const worldBulbPos = new THREE.Vector3();
                    if (bulb) bulb.getWorldPosition(worldBulbPos);
                    else worldBulbPos.copy(fl.meshGroup.position);
                    drawFlashlightShadowOptimal(elem, worldBulbPos, elem.projGroup);
                });
            });

            computeAndRenderIntersections();

            // Після перебудови проєкцій знаходимо виділену проєкцію заново (старі меші вже знищені)
            if (selectedSubElement) {
                const s = selectedSubElement;
                const match = [...subElementInteractives, ...labFrameObjs].find(o => {
                    const u = o.userData;
                    return u.isSubElement && u.subType === s.type && u.elemId === s.elemId &&
                        u.p1.distanceTo(s.p1) < 1e-3 &&
                        (!u.p2 || !s.p2 || u.p2.distanceTo(s.p2) < 1e-3);
                });
                if (match) selectedSubElement.mesh = match;
                else selectedSubElement = null;
            }
            applyLabFrameSize();
            computeIntersectionPoints();
            applyHighlightStyles();
        }

