        // ---- Вікно «Керування»: миша, клавіатура та дотик ----
        function closeHelp() { const m = document.getElementById('help-modal'); if (m) m.remove(); }
        function openHelp() {
            closeHelp();
            const sec = (title, rows) => `<div><h4 class="text-[11px] font-bold uppercase tracking-wider text-[color:var(--text-accent)] mb-1.5">${title}</h4><ul class="space-y-1.5 text-xs">${rows.map(([k, v]) => `<li class="flex gap-2"><span class="shrink-0 w-36 font-semibold text-[color:var(--text-soft)]">${k}</span><span class="text-[color:var(--text-main)]">${v}</span></li>`).join('')}</ul></div>`;
            const w = document.createElement('div');
            w.id = 'help-modal';
            w.className = 'fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/40';
            w.innerHTML = `<div class="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-[color:var(--bg-modal)] border border-[color:var(--border-deep)] text-[color:var(--text-main)] p-4 shadow-2xl space-y-4">
                <div class="flex items-center justify-between"><h3 class="text-sm font-bold">Керування</h3><button type="button" id="help-x" class="w-9 h-9 rounded-lg bg-[color:var(--btn-bg-plain)] hover:bg-[color:var(--btn-bg-hover)]"><i class="fa-solid fa-xmark"></i></button></div>
                ${sec('Миша й клавіатура', [
                    ['Порожнє місце', 'обертання сцени'],
                    ['Shift + обертання', 'камера рівно до стінок'],
                    ['Колесо, два пальці на тачпаді', 'переміщення камери'],
                    ['Shift + колесо, щипок на тачпаді', 'масштаб'],
                    ['Клік', 'виділити елемент'],
                    ['Подвійний клік', 'назва й координати'],
                    ['Shift під час побудови', 'вимкнути магніт'],
                    ['[ і ]', 'віддалення у просторі'],
                    ['Esc', 'скасувати побудову']])}
                ${sec('Запис на екрані (клавіша P)', [
                    ['B, E, V', 'перо, гумка, виділення'],
                    ['1–4, [ і ]', 'колір і товщина (змінюють і виділене)'],
                    ['Клік, рамка, Shift', 'виділити штрихи'],
                    ['Перетягування', 'перенести; кутові квадратики масштабують'],
                    ['Ctrl/Cmd + Z, Shift+Z', 'скасувати, повторити'],
                    ['Ctrl/Cmd + C, V, X', 'копіювати, вставити, вирізати'],
                    ['Delete, стрілки', 'видалити, зсунути виділене'],
                    ['P або Esc', 'вийти із запису']])}
                ${sec('Дотик', [
                    ['Один палець', 'обертання; перетягування точок'],
                    ['Щипок', 'масштаб'],
                    ['Два пальці', 'переміщення сцени'],
                    ['Довгий дотик', 'підказка до кнопки чи поля'],
                    ['Магніт, Мультивибір', 'кнопки в панелі замінюють Shift'],
                    ['Ручка панелі', 'потягніть угору чи вниз, щоб змінити висоту']])}
            </div>`;
            document.body.appendChild(w);
            w.addEventListener('mousedown', e => { if (e.target === w) closeHelp(); });
            w.querySelector('#help-x').onclick = closeHelp;
            w.tabIndex = -1;
            w.addEventListener('keydown', e => { if (e.key === 'Escape') closeHelp(); });
            w.focus();
        }

        function setFileStatus(msg, bad) {
            const el = document.getElementById('file-status');
            el.textContent = msg;
            el.style.color = bad ? 'var(--status-error)' : 'var(--status-ok)';
        }

        function saveBlob(name, text, mime) {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([text], { type: mime }));
            a.download = name;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }

        function downloadProject() {
            saveBlob('laboratoriya.json', JSON.stringify(captureScene(), null, 1), 'application/json');
            setFileStatus('Проєкт збережено (.json). Його можна відкрити тут і редагувати далі.');
        }

        // Стандартний .obj; у коментарі «# LARION» лежить опис сцени, за яким файл відкривається для редагування
        function exportOBJ() {
            const out = ['# Лабораторія проєкцій: експорт геометрії', '# LARION ' + JSON.stringify(captureScene())];
            let off = 1;
            const addGeo = (name, geo) => {
                if (!geo) return;
                const p = geo.attributes.position, idx = geo.index;
                out.push('o ' + name);
                for (let i = 0; i < p.count; i++) out.push(`v ${p.getX(i).toFixed(5)} ${p.getY(i).toFixed(5)} ${p.getZ(i).toFixed(5)}`);
                const n = idx ? idx.count : p.count;
                for (let i = 0; i < n; i += 3) {
                    const f = k => off + (idx ? idx.getX(i + k) : i + k);
                    out.push(`f ${f(0)} ${f(1)} ${f(2)}`);
                }
                off += p.count;
                geo.dispose();
            };
            const tube = (a, b, r) => {
                const len = a.distanceTo(b);
                if (len < 1e-4) return null;
                const g = new THREE.CylinderGeometry(r, r, len, 6, 1, false);
                const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
                g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
                return g;
            };
            const ball = (P, r) => { const g = new THREE.SphereGeometry(r, 10, 8); g.translate(P.x, P.y, P.z); return g; };

            elements.forEach((el, i) => {
                if (!el.visible) return;
                const name = `${elementBaseName(el)}_${i + 1}`;
                if (el.type === 'point') addGeo(name, ball(el.pos, 0.11));
                else if (el.type === 'dihedral') addGeo(name, tube(el.p1, el.p2, 0.04));
                else if (el.type === 'angle') { addGeo(name + '_A', tube(el.p1, el.p2, 0.04)); addGeo(name + '_B', tube(el.p2, el.p3, 0.04)); }
                else if (el.type === 'plane') {
                    const poly = computePlanePolygon(el.p1, el.p2, el.p3, el.isInfinite);
                    if (poly.length < 3) return;
                    const g = new THREE.BufferGeometry().setFromPoints(poly);
                    const fan = [];
                    for (let k = 1; k < poly.length - 1; k++) fan.push(0, k, k + 1);
                    g.setIndex(fan);
                    addGeo(name, g);
                } else {
                    const s = spanForElement(el);
                    addGeo(name, tube(s[0], s[1], 0.04));
                }
            });
            flashlights.forEach((f, i) => addGeo(`Lihtarik_${i + 1}`, ball(f.meshGroup.position, 0.3)));
            subElementInteractives.forEach((o, i) => {
                const u = o.userData;
                if (!u.isSubElement || !u.p1) return;
                addGeo(`Proektsiya_${i + 1}`, u.p2 ? tube(u.p1, u.p2, 0.02) : ball(u.p1, 0.05));
            });

            saveBlob('laboratoriya.obj', out.join('\n'), 'text/plain');
            setFileStatus('Геометрію експортовано в .obj. Цей файл можна відкрити й тут для редагування.');
        }

        // Окрема сторінка без інтерфейсу редагування: сцену можна лише крутити й наближати
        function downloadViewer() {
            const data = JSON.stringify(scene.toJSON()).replace(/</g, '\\u003c');
            const cp = camera.position, ct = controls.target;
            const html = `<!DOCTYPE html>
<html lang="uk"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Лабораторія проєкцій: перегляд</title>
<style>canvas{display:block;touch-action:none}html,body{margin:0;height:100%;overflow:hidden;background:${THEME.bgCss}}#hint{position:fixed;top:12px;left:12px;color:#FFF5EA;background:rgba(58,83,66,.92);padding:8px 14px;border-radius:14px;font:13px sans-serif}</style>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"><\/script>
<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"><\/script>
</head><body><div id="hint">Лише перегляд: обертайте мишею, наближайте коліщатком</div>
<script>
const scene = new THREE.ObjectLoader().parse(${data});
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);
const cam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 200);
cam.position.set(${cp.x}, ${cp.y}, ${cp.z});
const ctl = new THREE.OrbitControls(cam, renderer.domElement);
ctl.enableDamping = true;
ctl.target.set(${ct.x}, ${ct.y}, ${ct.z});
addEventListener('resize', () => { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
(function loop() { requestAnimationFrame(loop); ctl.update(); renderer.render(scene, cam); })();
<\/script></body></html>`;
            saveBlob('laboratoriya-perehlyad.html', html, 'text/html');
            setFileStatus('Збережено сторінку «лише перегляд». Їй потрібен інтернет для завантаження Three.js.');
        }

        function onImportFile(e) {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                try {
                    const text = String(reader.result);
                    const line = text.split(/\r?\n/).find(l => l.startsWith('# LARION {'));
                    const json = line ? line.slice(9) : (text.trim().startsWith('{') ? text : null);
                    const data = json && JSON.parse(json);
                    if (!data || data.kind !== 'larion-lab') throw new Error('format');
                    saveState();
                    clearAllElements(false);
                    applySceneData(data, true);
                    setFileStatus('Відкрито: ' + file.name);
                } catch (err) {
                    setFileStatus('Не вдалося відкрити: потрібен .json або .obj, збережений у цій лабораторії.', true);
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        }

