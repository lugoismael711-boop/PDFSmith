/* Ribbon toolbar: Office-style tabs with labeled tools, or a compact
 * icons-only bar. Built from one catalog so both layouts stay in sync. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});

  // id -> [icon, label, tooltip]; ids are tool names, or "action:<name>" for commands
  const T = {
    select: ['select', 'Select', 'Select (V) — Shift-click adds more, Ctrl+A selects the whole page'],
    selectbox: ['selectmulti', 'Select Multiple', 'Select multiple markups: drag a box around them or tap each one — then move, restyle, delete or flatten them together'],
    'action:unflatten': ['unflatten', 'Unflatten', 'Unflatten: bring back markups flattened with "Keep them in the PDF" — even after the PDF was saved and opened again'],
    'action:copy': ['copy', 'Copy', 'Copy the selected markups (Ctrl+C): a stamp, a cloud, a space… — then tap where they go, on this sheet or any other'],
    'action:paste': ['paste', 'Paste', 'Paste what you copied: tap where it goes, on this sheet or any other (Ctrl+V: at the pointer)'],
    'action:flatten': ['flatten', 'Flatten', 'Flatten: burn markups into the drawing so they can\'t be moved or edited — the selected ones, this page or all pages (Undo brings them back)'],
    pan: ['hand', 'Pan', 'Pan (H, or hold Space)'],
    pen: ['pen', 'Pen', 'Pen (P) — pressure-sensitive with a smart pen'],
    write: ['write', 'Write', 'Write (W) — tap where the note goes: write big on a pad and it\'s placed small and neat, or turned into text'],
    highlight: ['highlight', 'Highlight', 'Highlighter (I)'],
    eraser: ['eraser', 'Eraser', "Eraser (X) — drag over markups; a pen's eraser end works anytime"],
    line: ['line', 'Line', 'Line (L) — Shift snaps 45°'],
    arrow: ['arrow', 'Arrow', 'Arrow (A)'],
    rect: ['rect', 'Rectangle', 'Rectangle (R) — Shift for square'],
    ellipse: ['ellipse', 'Ellipse', 'Ellipse (E)'],
    cloud: ['cloud', 'Cloud', 'Revision cloud (C)'],
    polycloud: ['polycloud', 'Cloud+', 'Cloud+ polygon (Shift+C) — click points, double-click to finish'],
    polyline: ['polyline', 'Polyline', 'Polyline (N) — click points, double-click to finish'],
    polygon: ['polygon', 'Polygon', 'Polygon (G) — click points, double-click to finish'],
    text: ['text', 'Text Box', 'Text box (T)'],
    callout: ['callout', 'Callout', 'Callout (Q) — drag from arrow tip to box'],
    stamp: ['stamp', 'Stamp', 'Stamp (S) — standard stamps and your own; Create stamp opens the Stamp Studio'],
    photopin: ['camerapin', 'Photo Pin', 'Photo Pin — tap a spot, take as many photos as you like, ✓ Done: they\'re pinned there (tap a pin to add more)'],
    image: ['camera', 'Photo', 'Photo (Shift+P) — tap the drawing, then take a photo or choose one'],
    punch: ['pin', 'Punch', 'Punch item (Shift+O) — tap the spot, then take a photo and describe it'],
    space: ['space', 'Space', 'Space (Shift+S) — tap the corners of a floor, apartment, room or closet; markups inside take its name'],
    spacerect: ['spacerect', 'Space Rect', 'Space — drag a rectangle over the room'],
    'action:space-sheet': ['spacesheet', 'Sheet Space', 'The whole sheet as a space (a floor) — on one or more sheets'],
    'action:space-from': ['spacefrom', 'From Markup', 'Make a space from the selected shape — a rectangle, polygon, area, cloud, polyline or pen outline'],
    'action:space-to-sheets': ['spacesheets', 'Other Sheets', "Add the selected space to another discipline's sheet (plumbing, mechanical, electrical…) — it stays one space in the matrix, Excel and the reports"],
    'action:spaces': ['spacetree', 'Space List', 'Spaces: the levels (Floor › Apartment › Room…) and every space — tap one to go to it'],
    'action:space-levels': ['levels', 'Levels', 'Name the levels: Floor, Apartment, Room, Closet… and where a location starts'],
    'action:show-here': ['roomeye', "What's Here", "Everything already marked up in a room, even materials hidden elsewhere: tap here, then tap rooms on the plan (or select a space first)"],
    'action:show-spaces': ['eye', 'Spaces', 'Show or hide the spaces on the drawing (one tap) — they also show while you draw or select one'],
    'action:show-materials': ['layers', 'Materials', 'Show or hide the markups drawn for materials (counts, areas, lengths named after an item) — one tap; single materials in the Completion matrix'],
    'action:page-labels': ['tag', 'Page Labels', 'Page labels: sheet numbers (A-101, A-102…) instead of 1, 2, 3 — by range, from the title block, or page by page. Saved in the PDF for Bluebeam'],
    'action:bookmarks': ['bookmark', 'Bookmarks', 'Bookmarks: add, rename, nest and reorder them, or create one per sheet. Saved in the PDF for Bluebeam'],
    'action:auto-sheets': ['autosheets', 'Auto Sheets', 'Auto Sheets: every sheet\'s number and name read from its title block, and every detail, section and callout that names another sheet — then a review to check and fix the index and the links before the page labels, bookmarks and links are made'],
    'action:sheet-report': ['indexreport', 'Index Report', 'Index Report: the record of what Auto Sheets indexed — every sheet\'s number and name (and what was read on its title block), every hyperlink, what isn\'t linked, and when it was indexed and by whom. Export it to Excel or PDF'],
    'action:sheets-view': ['sheetsdisc', 'Sheets', 'Sheets by discipline (A Architectural, E Electrical, P Plumbing…) or by floor, in the left panel — tap one to go to it'],
    'action:floor-tabs': ['floortabs', 'Floor Tabs', 'Floor tabs: on a floor plan, tabs at the top for the other disciplines\' sheets of the same floor — one tap goes there, at the same spot'],
    link: ['link', 'Link', 'Link: drag a box over a callout or a note and pick the sheet it goes to — or tap a link to move, resize or re-aim it. Saved as a PDF link Bluebeam follows'],
    'action:show-links': ['showlinks', 'Show Links', 'Show or hide the links on the drawing (a faint blue box) — hidden, a tap on a callout still goes to its sheet'],
    'action:schedules': ['schedules', 'Schedules', 'Schedules and keynotes: a sheet\'s lighting fixture schedule, its keynotes, doors, equipment… — read from the drawing or typed in. Then hover a tag on the plans (tap it on iPad) to see its row'],
    'action:read-schedule': ['readschedule', 'Read Schedule', 'Read a schedule from the drawing: drag a box around its table — its headings and rows are read for you, to check'],
    'action:find': ['search', 'Find', 'Find (Ctrl+F): words on the drawings, your notes and spaces, on every sheet — Enter goes to the next one'],
    'action:build-toolbox': ['toolbox', 'Build Toolbox', 'Build Toolbox: a tool in the Tool Chest for each item on a schedule (each fixture, door or finish) — pick one, then count it or measure it on the drawing'],
    'action:show-tags': ['showtags', 'Show Tags', 'Outline the tags a schedule has (A, B, 3E…) on the sheets — hover one (tap it on iPad) to see its row'],
    'action:completion': ['matrix', 'Completion', "Completion matrix: every space and what's in it (grab bars, cabinets…) — check things off as they're done"],
    'action:obs-matrix': ['matrix', 'Observations to Matrix', "What your photos show, in the Completion matrix: each observation to check off in its room, under its trade"],
    'action:export-completion': ['excel', 'Matrix Excel', "The completion matrix as an Excel workbook: every space, what's in it, how much and what's done"],
    'action:open-report': ['printer', 'Open Items', "Open items report: what's still open on the completion list, with its photos and descriptions — a photo log, or a sheet for each trade"],
    'action:punch-list': ['checklist', 'Punch List', 'The punch list: every item with its photo, status and trade'],
    'action:export-punch': ['excel', 'Punch Excel', 'Export the punch list with photos to Excel'],
    'action:punch-pdf': ['printer', 'Punch PDF', 'Punch list as a PDF report with photos — print preview first'],
    'action:print-preview': ['printer', 'Print / PDF', 'Print preview of the drawing with its markups, then print or save as PDF'],
    'action:add-photo': ['cameraplus', 'Attach Photo', 'Attach photos to the selected markup (they open in Bluebeam too)'],
    'action:attachments': ['clip', 'Attachments', 'Photos and files attached to this PDF and its markups'],
    'action:compare': ['compare', 'Compare', 'Compare revisions: lay this page over another (an older revision): what changed shows red and blue — then cloud the changes'],
    'action:layers': ['layerset', 'Layers', "Layers: show or hide the drawing's own layers (from CAD) and your markup layers; make layers and put markups on them, like Bluebeam's Layers panel"],
    dimension: ['dimension', 'Dimension', 'Dimension (Shift+D) — draw the line, then type its value or leave it blank'],
    calibrate: ['calibrate', 'Calibrate', 'Calibrate scale (K)'],
    legend: ['legend', 'Legend', 'Legend (Shift+L) — a table of the markups on this sheet (or every sheet): each kind with its symbol, how many and how much, kept up to date'],
    viewport: ['viewport', 'Viewport', 'Viewport (Shift+K) — a box around a detail drawn at its own scale: measurements inside it use that scale'],
    length: ['length', 'Length', 'Length (M)'],
    polylength: ['polylength', 'Polylength', 'Polylength (Shift+M)'],
    perimeter: ['perimeter', 'Perimeter', 'Perimeter (Shift+A)'],
    area: ['area', 'Area', 'Area – polygon (Shift+R)'],
    arearect: ['arearect', 'Area Rect', 'Area – rectangle (Shift+E)'],
    volume: ['volume', 'Volume', 'Volume – area × depth (Shift+V)'],
    diameter: ['diameter', 'Diameter', 'Diameter / circle area (D)'],
    angle: ['angle', 'Angle', 'Angle – click 3 points (U)'],
    count: ['count', 'Count', 'Count (O) — click each item, Enter to finish'],
    'action:home': ['home', 'Projects', 'Recent projects (start screen)'],
    'action:new': ['file', 'New', 'New blank document'],
    'action:cloud-open': ['cloudfile', 'OneDrive', 'Open from OneDrive or SharePoint — Save writes back to the same file'],
    'action:open': ['open', 'Open', 'Open PDF (Ctrl+O)'],
    'action:save': ['save', 'Save', 'Save (Ctrl+S) — markups stay editable in Bluebeam/Acrobat'],
    'action:save-as': ['saveas', 'Save As', 'Save a copy (Ctrl+Shift+S)'],
    'action:share': ['share', 'Share', 'Share the marked-up PDF (email, Teams, AirDrop)'],
    'action:undo': ['undo', 'Undo', 'Undo (Ctrl+Z)'],
    'action:redo': ['redo', 'Redo', 'Redo (Ctrl+Y)'],
    'action:zoom-out': ['minus', 'Zoom Out', 'Zoom out (Ctrl -)'],
    'action:zoom-in': ['plus', 'Zoom In', 'Zoom in (Ctrl +)'],
    'action:fit-width': ['fitwidth', 'Fit Width', 'Fit page width (Ctrl+0)'],
    'action:fit-page': ['fitpage', 'Fit Page', 'Fit whole page'],
    'action:view-mode': ['singlepage', 'Single Page', 'Single page / continuous scrolling'],
    'action:prev-page': ['chevleft', 'Previous', 'Previous page (Page Up)'],
    'action:next-page': ['chevright', 'Next', 'Next page (Page Down)'],
    'action:toggle-left': ['panelleft', 'Left Panel', 'Show/hide the Pages & Search panel ( [ )'],
    'action:toggle-right': ['panelright', 'Right Panel', 'Show/hide the Properties & Tool Chest panel ( ] )'],
    'action:toggle-markups': ['list', 'Markups List', 'Show/hide the markups list'],
    'action:snap-markup': ['snapmarkup', 'Snap Markup', 'Snap to markups: points jump to corners, ends and edges of existing markups'],
    'action:snap-drawing': ['snapdrawing', 'Snap Drawing', 'Snap to drawing: points jump to line ends and edges in the PDF (hold Alt to pause)'],
    'action:repeat-tool': ['repeat', 'Repeat Tool', 'Repeat tool: keep the tool after placing a markup (off = back to Select)'],
    'action:labels': ['labels', 'Labels', 'Show tool names in the ribbon, or icons only'],
    'action:theme': ['theme', 'Dark Mode', 'Toggle light/dark'],
    'action:export-excel': ['excel', 'Excel', 'Export markup summary to Excel'],
    'action:export-csv': ['csv', 'CSV', 'Export markup summary to CSV'],
    'action:fingers': ['hand', 'Fingers', 'Touch: what one finger does'],
    zoom: null, // zoom drop-down
  };

  const G = (caption, items, opts) => ({ caption, items, ...(opts || {}) });
  // each tool on its own tab: measuring and counting only on Measure (the legend on Markup too), spaces only on
  // Spaces, photos and the punch list on Photos & Punch
  const TABS = {
    home: [
      G('File', ['action:home', 'action:open', 'action:cloud-open', 'action:save']),
      G('Select', ['select', 'selectbox', 'pan', 'action:copy', 'action:paste', 'action:flatten']),
      G('Markup', ['pen', 'write', 'highlight', 'eraser', 'text', 'callout', 'cloud', 'stamp']),
      G('Snap', ['action:snap-markup', 'action:snap-drawing', 'action:repeat-tool']),
      G('Find', ['action:find']),
    ],
    markup: [
      G('Select', ['select', 'selectbox', 'pan', 'action:copy', 'action:paste', 'action:flatten', 'action:unflatten']),
      G('Draw', ['pen', 'write', 'highlight', 'eraser']),
      G('Shapes', ['line', 'arrow', 'rect', 'ellipse', 'polyline', 'polygon']),
      G('Clouds', ['cloud', 'polycloud']),
      G('Text', ['text', 'callout', 'stamp', 'legend']),
      G('Snap', ['action:snap-markup', 'action:snap-drawing', 'action:repeat-tool']),
    ],
    measure: [
      G('Select', ['select', 'selectbox', 'pan']),
      G('Scale', ['calibrate', 'viewport']),
      G('Linear', ['dimension', 'length', 'polylength', 'perimeter']),
      G('Area & Volume', ['area', 'arearect', 'volume']),
      G('Other', ['diameter', 'angle', 'count']),
      G('Snap', ['action:snap-markup', 'action:snap-drawing', 'action:repeat-tool']),
      G('Report', ['legend', 'action:export-excel', 'action:export-csv']),
    ],
    // floors, apartments, rooms… and what's marked up in them
    spaces: [
      G('Select', ['select', 'pan']),
      G('Draw', ['space', 'spacerect', 'action:space-sheet', 'action:space-from', 'action:space-to-sheets']),
      G('Organize', ['action:spaces', 'action:space-levels']),
      G('Show', ['action:show-spaces', 'action:show-materials', 'action:show-here']),
      G('Completion', ['action:completion', 'action:export-completion']),
      G('Snap', ['action:snap-markup', 'action:snap-drawing', 'action:repeat-tool']),
    ],
    // photos on the drawing and on markups, attachments, and the punch list
    photos: [
      G('Select', ['select', 'selectbox', 'pan']),
      G('Photos', ['photopin', 'image', 'action:add-photo', 'action:attachments']),
      G('Completion', ['action:obs-matrix', 'action:completion', 'action:open-report']),
      G('Punch', ['punch', 'action:punch-list', 'action:export-punch', 'action:punch-pdf']),
    ],
    view: [
      G('Panels', ['action:toggle-left', 'action:toggle-right', 'action:toggle-markups', 'action:layers']),
      G('Pages', ['action:view-mode', 'action:prev-page', 'action:next-page']),
      G('Sheets', ['action:auto-sheets', 'action:sheet-report', 'action:sheets-view', 'action:floor-tabs', 'action:page-labels', 'action:bookmarks', 'link', 'action:show-links']),
      G('Schedules', ['action:schedules', 'action:read-schedule', 'action:build-toolbox', 'action:show-tags']),
      G('Zoom', ['action:zoom-out', 'zoom', 'action:zoom-in', 'action:fit-width', 'action:fit-page']),
      G('Snap & Tools', ['action:snap-markup', 'action:snap-drawing', 'action:repeat-tool']),
      G('Compare', ['action:compare']),
      G('Print', ['action:print-preview']),
      G('Display', ['action:labels', 'action:theme']),
    ],
  };
  const TAB_NAMES = { home: 'Home', markup: 'Markup', measure: 'Measure', spaces: 'Spaces', photos: 'Photos & Punch', view: 'View' };

  // compact (icons only) bar: every tool once, like the classic toolbar
  const COMPACT = [
    G('', ['select', 'selectbox', 'pan']),
    G('', ['pen', 'write', 'highlight', 'eraser', 'line', 'arrow', 'rect', 'ellipse', 'cloud', 'polycloud', 'polyline', 'polygon', 'text', 'callout', 'stamp', 'legend', 'photopin', 'image', 'action:add-photo', 'punch', 'space', 'link', 'action:flatten']),
    G('', ['dimension', 'calibrate', 'viewport', 'length', 'polylength', 'perimeter', 'area', 'arearect', 'volume', 'diameter', 'angle', 'count']),
    G('', ['action:snap-markup', 'action:snap-drawing', 'action:repeat-tool']),
    G('', ['action:auto-sheets', 'action:view-mode', 'action:zoom-out', 'zoom', 'action:zoom-in']),
  ];

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  function zoomSelectHTML() {
    const opts = [['fit-width', 'Fit width'], ['fit-page', 'Fit page'], ['0.5', '50%'], ['0.75', '75%'], ['1', '100%'], ['1.5', '150%'], ['2', '200%'], ['3', '300%'], ['4', '400%']];
    return `<select class="zoom-select" title="Zoom">${opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}<option value="custom" hidden>—</option></select>`;
  }

  function buttonHTML(id, small) {
    if (id === 'zoom') return zoomSelectHTML();
    const [icon, label, title] = T[id];
    const isAction = id.startsWith('action:');
    const attr = isAction ? `data-action="${id.slice(7)}"` : `data-tool="${id}"`;
    return `<button class="tb${isAction ? '' : ' tool'}" ${attr} title="${esc(title)}" aria-label="${esc(label)}"><i data-icon="${icon}"></i>${small ? '' : `<span class="lbl">${esc(label)}</span>`}</button>`;
  }

  function groupHTML(g) {
    return `<div class="rb-group"><div class="rb-items">${g.items.map((id) => buttonHTML(id)).join('')}</div>${g.caption ? `<div class="rb-cap">${esc(g.caption)}</div>` : ''}</div>`;
  }

  const state = { labels: true, tab: 'home' };
  function read(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v == null ? d : JSON.parse(v);
    } catch (e) {
      return d;
    }
  }
  function write(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ }
  }

  /** (Re)build the ribbon body. Returns nothing; the app re-applies button states via PE.ribbon.onBuild. */
  function build() {
    const rb = document.getElementById('ribbon');
    rb.classList.toggle('compact', !state.labels);
    document.getElementById('rb-tabs').innerHTML = Object.entries(TAB_NAMES)
      .map(([k, n]) => `<button class="rb-tab${k === state.tab ? ' active' : ''}" data-rtab="${k}">${n}</button>`)
      .join('');
    const groups = state.labels ? TABS[state.tab] : COMPACT;
    document.getElementById('rb-body').innerHTML = groups.map(groupHTML).join('');
    if (PE.icons) PE.icons.hydrate(rb);
    if (PE.ribbon.onBuild) PE.ribbon.onBuild();
  }

  function setLabels(on) {
    state.labels = !!on;
    write('pe:ribbonLabels', state.labels);
    build();
  }
  function setTab(t) {
    if (!TABS[t]) return;
    state.tab = t;
    write('pe:ribbonTab', t);
    build();
  }

  function init() {
    state.labels = read('pe:ribbonLabels', true);
    state.tab = read('pe:ribbonTab', 'home');
    if (!TABS[state.tab]) state.tab = 'home';
    document.getElementById('rb-quick').innerHTML = ['action:home', 'action:open', 'action:save', 'action:undo', 'action:redo'].map((id) => buttonHTML(id, true)).join('');
    document.getElementById('rb-right-tools').innerHTML = ['action:labels', 'action:theme', 'action:toggle-right'].map((id) => buttonHTML(id, true)).join('');
    document.getElementById('rb-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-rtab]');
      if (b) setTab(b.dataset.rtab);
    });
    build();
  }

  PE.ribbon = { init, build, setLabels, setTab, get labels() { return state.labels; }, onBuild: null };
})();
