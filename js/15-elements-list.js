        function renderFlashlightsListUI() {
            const listEl = document.getElementById('flashlights-list');
            if (flashlights.length === 0) {
                listEl.innerHTML = `<span class="text-[11px] text-[color:var(--text-soft)] italic">Немає ліхтариків. Натисніть "+ Ліхтарик"</span>`;
                return;
            }
            listEl.innerHTML = flashlights.map((fl, idx) => `
                <div onclick="selectFlashlightRow('${fl.id}', event)" ondblclick="openEditElement('${fl.id}')" class="flex items-center justify-between p-2 rounded-xl bg-[color:var(--bg-card)] border border-[color:var(--border-terracotta-40)] text-xs cursor-pointer">
                    <span class="flex items-center gap-2">
                        <i class="fa-solid fa-flashlight ${fl.active && fl.visible ? 'text-[color:var(--text-accent)]' : 'text-[color:var(--text-wine)]'}"></i>
                        <span>Ліхтарик${fl.name ? ' ' + fmtName(fl.name) : ''}</span>
                    </span>
                    <div class="flex items-center gap-2" onclick="event.stopPropagation()">
                        <button onclick="openEditElement('${fl.id}')" data-tip="Назва та координати" class="p-1 px-2 rounded-lg bg-[color:var(--tint-green-40)] text-[color:var(--text-main)]"><i class="fa-solid fa-pen text-[10px]"></i></button>
                        <label class="relative inline-flex items-center cursor-pointer">
                            <input type="checkbox" ${fl.active ? 'checked' : ''} onchange="toggleFlashlightLight('${fl.id}')" class="sr-only peer">
                            <div class="w-8 h-4 bg-[color:var(--fill-green)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-[color:var(--toggle-knob)] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[color:var(--toggle-knob)] after:border-[color:var(--toggle-knob-border)] after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-[color:var(--fill-wine)]"></div>
                        </label>
                        <button onclick="toggleFlashlightVisibility('${fl.id}')" class="p-1 px-2 rounded-lg ${fl.visible ? 'bg-[color:var(--tint-green-40)] text-[color:var(--text-main)]' : 'bg-[color:var(--bg-secondary)] text-[color:var(--text-soft)]'} hover:text-[color:var(--text-main)] transition" data-tip="Видимість">
                            <i class="fa-solid ${fl.visible ? 'fa-eye' : 'fa-eye-slash'}"></i>
                        </button>
                        <button onclick="deleteFlashlight('${fl.id}')" class="p-1 px-2 rounded-lg bg-[color:var(--danger-soft)] text-[color:var(--text-accent)] hover:bg-[color:var(--danger-soft-hover)] transition">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </div>
            `).join('');
        }

        function selectFlashlightRow(id, event) {
            const fl = flashlights.find(f => f.id === id);
            const bulb = fl && fl.meshGroup.getObjectByName('flashlight_bulb');
            if (!bulb || activeDrawTool === 'perp') return;
            const isMulti = event.shiftKey || event.ctrlKey || event.metaKey || multiSelectMode;
            if (isMulti) { if (selectedObjects.has(bulb)) selectedObjects.delete(bulb); else selectedObjects.add(bulb); }
            else { selectedObjects.clear(); selectedObjects.add(bulb); }
            selectedSubElement = null;
            applyHighlightStyles();
            renderElementsListUI();
        }

        function toggleListElementSelection(id, event) {
            if (activeDrawTool === 'perp') { handlePerpFromList(id); return; }
            const elem = elements.find(e => e.id === id);
            if (!elem) return;
            const isMulti = event.shiftKey || event.ctrlKey || event.metaKey || multiSelectMode;
            if (isMulti) {
                if (selectedObjects.has(elem.meshGroup)) {
                    selectedObjects.delete(elem.meshGroup);
                } else {
                    selectedObjects.add(elem.meshGroup);
                }
            } else {
                selectedObjects.clear();
                selectedObjects.add(elem.meshGroup);
            }
            selectedSubElement = null;
            
            applyHighlightStyles();
            renderElementsListUI();
        }

        function renderElementsListUI() {
            const listEl = document.getElementById('elements-list');
            if (elements.length === 0) {
                listEl.innerHTML = `<span class="text-[11px] text-[color:var(--text-soft)] italic">Сцена порожня. Додайте елемент вище.</span>`;
                return;
            }
            listEl.innerHTML = elements.map(elem => {
                const isSelected = selectedObjects.has(elem.meshGroup);
                const borderClass = isSelected ? 'border-[color:var(--border-active)] bg-[color:var(--fill-wine-deep-80)] shadow-lg ring-1 ring-[color:var(--border-active)]' : 'border-[color:var(--border-soft-30)] bg-[color:var(--bg-card)]';
                
                let defaultBaseName = elementBaseName(elem);
                let displayName = elem.customName ? `${defaultBaseName} ${fmtName(elem.customName)}` : defaultBaseName;

                let infinityBtnHTML = '';
                if (elem.type === 'plane' || elem.type === 'line' || elem.type === 'ray') {
                    infinityBtnHTML = `
                        <button type="button" onclick="event.stopPropagation(); togglePlaneInfinity('${elem.id}')" data-tip="Нескінченність: продовжити за межі лабораторії" class="px-1.5 py-0.5 rounded ${elem.isInfinite ? 'bg-[color:var(--fill-terracotta)] text-[color:var(--text-on-terracotta)] font-bold' : 'bg-[color:var(--fill-green-light)] text-[color:var(--text-main)] hover:bg-[color:var(--hover-sage)]'} text-[10px] font-mono transition">∞</button>
                    `;
                }

                return `
                <div onclick="toggleListElementSelection('${elem.id}', event)" ondblclick="openEditElement('${elem.id}')" class="flex flex-col p-2.5 rounded-xl ${borderClass} cursor-pointer transition text-xs">
                    <div class="flex items-center justify-between">
                        <span class="flex items-center gap-2 truncate max-w-[170px]">
                            <i class="fa-solid ${elemIcon(elem.type)}${elem.type === 'point' ? ' text-[color:var(--text-sage)]' : ''}" ${elem.type === 'point' ? '' : `style="color:${elemColorCss(elem.type)}"`}></i>
                            <span class="truncate text-[11px] ${isSelected ? 'font-bold text-[color:var(--text-main)]' : ''}">${displayName}</span>
                        </span>
                        <div class="flex items-center gap-1">
                            <button type="button" onclick="event.stopPropagation(); openEditElement('${elem.id}')" data-tip="Назва та координати" class="p-1 px-2 rounded-lg bg-[color:var(--tint-green-40)] text-[color:var(--text-main)]"><i class="fa-solid fa-pen text-[10px]"></i></button>
                            ${infinityBtnHTML}
                            <button type="button" onclick="event.stopPropagation(); toggleElementVisibility('${elem.id}')" class="p-1 px-2 rounded-lg ${elem.visible ? 'bg-[color:var(--tint-green-40)] text-[color:var(--text-main)]' : 'bg-[color:var(--bg-secondary)] text-[color:var(--text-soft)]'}"><i class="fa-solid ${elem.visible ? 'fa-eye' : 'fa-eye-slash'}"></i></button>
                            <button type="button" onclick="event.stopPropagation(); deleteElement('${elem.id}')" class="p-1 px-2 rounded-lg bg-[color:var(--danger-soft)] text-[color:var(--text-accent)]"><i class="fa-solid fa-trash"></i></button>
                        </div>
                    </div>
                </div>
                `;
            }).join('');
        }

        function toggleElementVisibility(id) {
            const elem = elements.find(e => e.id === id);
            if (!elem) return;
            elem.visible = !elem.visible;
            elem.meshGroup.visible = elem.visible;
            elem.projGroup.visible = elem.visible;
            renderElementsListUI();
            updateAllProjections();
        }

