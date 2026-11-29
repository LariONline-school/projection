        const ROOM_SIZE = 8;
        const HALF = ROOM_SIZE / 2;

        let pointSizeScale = 0.5;
        let segmentThicknessScale = 0.4;
        let lineThicknessScale = 0.4;
        let projectionThicknessScale = 0.35;

        let infiniteWalls = { floor: false, ceiling: false, back: false, front: false, left: false, right: false };

        const ROOM_PLANES = {
            floor:   { name: 'Підлога', plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), normal: new THREE.Vector3(0, 1, 0) },
            ceiling: { name: 'Стеля',   plane: new THREE.Plane(new THREE.Vector3(0, -1, 0), ROOM_SIZE), normal: new THREE.Vector3(0, -1, 0) },
            back:    { name: 'Задня',   plane: new THREE.Plane(new THREE.Vector3(0, 0, 1), HALF), normal: new THREE.Vector3(0, 0, 1) },
            front:   { name: 'Передня', plane: new THREE.Plane(new THREE.Vector3(0, 0, -1), HALF), normal: new THREE.Vector3(0, 0, -1) },
            left:    { name: 'Ліва',    plane: new THREE.Plane(new THREE.Vector3(1, 0, 0), HALF), normal: new THREE.Vector3(1, 0, 0) },
            right:   { name: 'Права',   plane: new THREE.Plane(new THREE.Vector3(-1, 0, 0), HALF), normal: new THREE.Vector3(-1, 0, 0) }
        };

        let scene, camera, renderer, controls;
        let roomGroup, gridsGroup, wallMeshes = {}, gridMeshes = {};
        let ceilingLampGroup, ceilingLampLight;
        let isCeilingLampOn = false;

        let flashlights = [];
        let elements = [];
        let draggableObjects = [];
        let subElementInteractives = [];

        let activeCategory = 'point'; // point, segment, line, plane
        let activeDrawTool = null;
        let isCoordsPanelOpen = false;
        let clickPoints = [];
        let isDraggingToDraw = false;
        let dragStartPoint = null;
        let tempPreviewMesh = null;

        let activeDraggedObject = null;
        let moveState = null; // перенесення всього елемента (захоплено лінію чи площину, а не ручку)
        let dragPlane = new THREE.Plane();
        let raycaster = new THREE.Raycaster();
        let mouse = new THREE.Vector2();

        let undoStack = [];
        let redoStack = [];

        let selectedObjects = new Set();
        let selectedSubElement = null; // { type: 'projection_part'|'intersection', p1: Vector3, p2: Vector3, elemId: string, mesh: THREE.Mesh }
        let hoveredSubElement = null;
        let perpPhase = null;
        let perpStartPoint = null;
        let perpStartLabel = '';
        let referenceGroup = null;
        let elementSeq = 1;

        let isInsideRoom = false;
        let keyboardPanState = { ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false };
        let accumInputVelocity = new THREE.Vector3(0, 0, 0);

