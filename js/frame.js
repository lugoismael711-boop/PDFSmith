/* The app's frame, laid out the way Bluebeam users know it: menus along the top, a strip of panels on the left, a strip of
 * tools on the right (js/bars.js: dragged to where they're wanted). One catalog (T) names every tool and command, so each
 * reads the same wherever it sits. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});

  // id -> [icon, label, tooltip]; ids are tool names, or "action:<name>" for commands
  const T = {
    select: ['select', 'Select', 'Select (V) — Shift-click adds more, Ctrl+A selects the whole page'],
    selectbox: ['selectmulti', 'Select Multiple', 'Select multiple markups (or spaces): drag a box around them or tap each one — then move, restyle, delete or flatten them together'],
    'action:unflatten': ['unflatten', 'Unflatten', 'Unflatten: bring back markups flattened with "Keep them in the PDF" — even after the PDF was saved and opened again'],
    'action:copy': ['copy', 'Copy', 'Copy the selected markups (Ctrl+C): a stamp, a cloud, a space… — then tap where they go, on this sheet or any other'],
    'action:paste': ['paste', 'Paste', 'Paste what you copied: tap where it goes, on this sheet or any other (Ctrl+V: at the pointer)'],
    'action:flatten': ['flatten', 'Flatten', 'Flatten: burn markups into the drawing so they can\'t be moved or edited — the selected ones, this page or all pages (Undo brings them back)'],
    pan: ['hand', 'Pan', 'Pan (H, or hold Space)'],
    pen: ['pen', 'Pen', 'Pen (P) — pressure-sensitive with a smart pen'],
    write: ['write', 'Write', 'Write (W) — tap where the note goes: write big on a pad and it\'s placed small and neat, or turned into text'],
    seltext: ['seltext', 'Select Text', 'Select Text (Shift+T): drag over words on the sheet, or tap one, then Copy (Ctrl+C)'],
    texthl: ['texthl', 'Highlight Text', 'Highlight Text (Shift+H): drag over words and they\'re highlighted, line by line, or tap one word'],
    highlight: ['highlight', 'Highlighter', 'Highlighter (I): freehand, over anything'],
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
    'action:auto-sheets': ['autosheets', 'Auto Sheets', 'Auto Sheets: scanned sheets are read first, then every sheet\'s number and name from its title block, and every detail, section and callout that names another sheet — then a review to check and fix the index and the links before the page labels, bookmarks and links are made'],
    'action:read-scans': ['readscans', 'Read Scans', 'Read scanned sheets: a sheet with no text of its own (a scan, lettering drawn as lines) is read on this device, so Find, Auto Sheets and schedules work on it. The words are saved in the PDF; the drawing looks the same'],
    'action:sheet-report': ['indexreport', 'Index Report', 'Index Report: the record of what Auto Sheets indexed — every sheet\'s number and name (and what was read on its title block), every hyperlink, what isn\'t linked, and when it was indexed and by whom. Export it to Excel or PDF'],
    'action:sheets-view': ['sheetsdisc', 'Sheets', 'Sheets by discipline (A Architectural, E Electrical, P Plumbing…) or by floor, in the left panel — tap one to go to it'],
    'action:floor-tabs': ['floortabs', 'Floor Tabs', 'Floor tabs: on a floor plan, tabs at the top for the other disciplines\' sheets of the same floor — one tap goes there, at the same spot'],
    link: ['link', 'Link', 'Link: drag a box over a callout or a note and pick the sheet it goes to — or tap a link to move, resize or re-aim it. Saved as a PDF link Bluebeam follows'],
    'action:show-links': ['showlinks', 'Show Links', 'Show or hide the links on the drawing (a faint blue box) — hidden, a tap on a callout still goes to its sheet'],
    'action:schedules': ['schedules', 'Schedules', 'Schedules and keynotes: a sheet\'s lighting fixture schedule, its keynotes, doors, equipment… — read from the drawing or typed in. Then hover a tag on the plans (tap it on iPad) to see its row'],
    'action:read-schedule': ['readschedule', 'Read Schedule', 'Read a schedule from the drawing: drag a box around its table — its headings and rows are read for you, to check'],
    'action:find': ['search', 'Find', 'Find (Ctrl+F): words on the drawings, your notes and spaces, on every sheet — Enter goes to the next one'],
    'action:build-toolbox': ['toolbox', 'Build Toolbox', 'Build Toolbox: a tool in the Tool Chest for each item on a schedule (each fixture, door or finish) — pick one, then count it or measure it on the drawing'],
    'action:fix-takeoff': ['count', 'Fix Takeoff', 'Fix the takeoff on the drawing: tap a wrong one to take it out, a missed one to add it'],
    'action:takeoff': ['count', 'Takeoff', 'Takeoff: pick a schedule and the sheets, then count its tags on them — how many of each, sheet by sheet'],
    'action:show-tags': ['showtags', 'Show Tags', 'Outline the tags a schedule has (A, B, 3E…) on the sheets — hover one (tap it on iPad) to see its row'],
    'action:completion': ['matrix', 'Completion', "Completion matrix: every space and what's in it (grab bars, cabinets…) — check things off as they're done"],
    'action:studio': ['studio', 'Scheduling', 'Scheduling Studio: who gives access and when. Apartments by building and floor, the days you have open, and a record of every change with its reason'],
    'action:subs': ['team', 'Subcontractors', 'Subcontractor Studio: the team, their scope and their schedules, their SOV and their reqs, and the G703 for the owner made from it'],
    'action:obs-matrix': ['matrix', 'Observations to Matrix', "What your photos show, in the Completion matrix: each observation to check off in its room, under its trade"],
    'action:export-completion': ['excel', 'Matrix Excel', "The completion matrix as an Excel workbook: every space, what's in it, how much and what's done"],
    'action:open-report': ['printer', 'Open Items', "Open items report: what's still open on the completion list, with its photos and descriptions — a photo log, or a sheet for each trade"],
    'action:complete-report': ['report', 'Completion Report', "Completion report: everything on the list, done or still open, with its notes and action items, space by space. The signed pages are at the end"],
    'action:picture-report': ['camera', 'Picture Report', 'Picture report: the same items with their pictures, two across, space by space'],
    'action:sign-off': ['sign', 'Sign Off', 'The owner or the super signs for a room, an apartment or a floor, here on the screen. The signed page goes in the Completion Report'],
    'action:before-after': ['beforeafter', 'Before & After', 'Finished work: each completed item with its photo before and after, side by side, to print or send'],
    'action:week': ['progress', 'Weekly Progress', 'How far along each floor and trade is, and what got done this week: a page to print or send'],
    'action:room-page': ['matrix', 'Room Page', "One room on one screen: what's to do in it, its photos, notes and products"],
    'action:room-lists': ['checklist', 'Room Checklists', "What's to be done in every kitchen, every bathroom, every apartment: written once, on the list of each one"],
    'action:con-lists': ['sendlists', 'Contractor Lists', "One list per contractor: everything still open that's theirs, with photos and due dates, in a PDF each — ready to send"],
    'action:punch-list': ['checklist', 'Punch List', 'The punch list: every item with its photo, status and trade'],
    'action:export-punch': ['excel', 'Punch Excel', 'Export the punch list with photos to Excel'],
    'action:punch-pdf': ['printer', 'Punch PDF', 'Punch list as a PDF report with photos — print preview first'],
    'action:print-preview': ['printer', 'Print / PDF', 'Print preview of the drawing with its markups, then print or save as PDF'],
    'action:add-photo': ['cameraplus', 'Attach Photo', 'Attach photos to the selected markup (they open in Bluebeam too)'],
    'action:attachments': ['clip', 'Attachments', 'Photos and files attached to this PDF and its markups'],
    'action:typ-floors': ['floors', 'Typical Floors', 'Typical floors: a sheet that covers several floors (4th–10th Floor Plan) gets a page for each of them, numbered A-104.00-5F, -6F…'],
    'action:new-revisions': ['swap', 'New Revisions', 'New revisions: swap in the architect\'s newer sheets (one, or a whole set). Your markups stay, and the old sheets are kept'],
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
    'action:split': ['split', 'Split', 'Split screen: another sheet beside this one'],
    'action:prev-page': ['chevleft', 'Previous', 'Previous page (Page Up)'],
    'action:next-page': ['chevright', 'Next', 'Next page (Page Down)'],
    'action:toggle-markups': ['list', 'Markups List', 'Show/hide the markups list'],
    'action:snap-markup': ['snapmarkup', 'Snap Markup', 'Snap to markups: points jump to corners, ends and edges of existing markups'],
    'action:snap-drawing': ['snapdrawing', 'Snap Drawing', 'Snap to drawing: points jump to line ends and edges in the PDF (hold Alt to pause)'],
    'action:repeat-tool': ['repeat', 'Repeat Tool', 'Repeat tool: keep the tool after placing a markup (off = back to Select)'],
    'action:bars': ['bars', 'Arrange Toolbars', 'Every tool and command, to drag onto the toolbar you want: top, bottom, left or right'],
    'action:labels': ['labels', 'Tool Names', 'Show the names under the tools and panels, or icons only'],
    'action:theme': ['theme', 'Dark', 'Dark or light'],
    'action:export-excel': ['excel', 'Excel', 'Export markup summary to Excel'],
    'action:export-csv': ['csv', 'CSV', 'Export markup summary to CSV'],
    'action:fingers': ['hand', 'Fingers', 'Touch: what one finger does'],
  };

  /* ---- the menus: every command has its place in one. A row: '-' a line; [id, text, keys]; '#Heading' (the Tools menu).
     Ids as in T; a command that isn't in T has no icon. `off`: not shown until the app says so ---- */
  const MENUS = [
    ['app', 'PDFSmith', [
      ['action:author', 'Author name…'], ['action:full-keyboard', 'Full keyboard in every box', '', 'off'], ['action:ask-photo-desc', 'Ask for photo descriptions'],
      ['action:ask-scale', 'Ask for the scale when measuring'], ['action:fingers', 'Fingers'], '-',
      ['action:cloud-setup', 'OneDrive and SharePoint setup…'], ['action:cloud-signout', 'Sign out of Microsoft'], ['action:set-default', 'Set as default PDF app…', '', 'off'],
      ['action:install', 'Install app', '', 'off'], ['action:check-updates', 'Check for updates…', '', 'off'],
    ]],
    ['file', 'File', [
      ['action:home', 'Projects'], ['action:new', 'New blank document'], ['action:open', 'Open…', 'Ctrl+O'], ['action:cloud-open', 'Open from OneDrive or SharePoint…'], '-',
      ['action:save', 'Save', 'Ctrl+S'], ['action:save-as', 'Save As…', 'Ctrl+Shift+S'], ['action:autosave', 'Autosave into the file'], ['action:save-flat', 'Save flattened copy'], ['action:close-doc', 'Close this drawing'], '-',
      ['action:share', 'Share PDF…'], ['action:print-preview', 'Print / PDF…'], ['action:export-excel', 'Markups to Excel'], ['action:export-csv', 'Markups to CSV'],
      ['action:export-json', 'Export markups (.json)'], ['action:import-json', 'Import markups (.json)'], '-',
      ['action:backup-all', 'Back up everything on this device…'], ['action:restore-backup', 'Restore a backup…'],
    ]],
    ['edit', 'Edit', [
      ['action:undo', 'Undo', 'Ctrl+Z'], ['action:redo', 'Redo', 'Ctrl+Y'], '-',
      ['action:copy', 'Copy', 'Ctrl+C'], ['action:paste', 'Paste', 'Ctrl+V'], ['seltext', 'Select Text', 'Shift+T'], ['selectbox', 'Select Multiple'], ['action:select-all-page', 'Select all on this sheet', 'Ctrl+A'], ['action:find', 'Find…', 'Ctrl+F'], '-',
      ['action:flatten', 'Flatten…'], ['action:unflatten', 'Unflatten…'], ['action:clear-markups', 'Delete all markups…'],
    ]],
    ['view', 'View', [
      ['action:view-single', 'One sheet at a time'], ['action:view-continuous', 'Continuous'], ['action:split', 'Split screen'], ['action:new-window', 'Open in a new window', '', 'off'], ['action:fit-page', 'Fit page'], ['action:fit-width', 'Fit width', 'Ctrl+0'], '-',
      ['action:toggle-markups', 'Markups list'], ['action:bars', 'Arrange toolbars…'], ['action:labels', 'Tool names'], ['action:theme', 'Dark'], '-',
      ['action:show-spaces', 'Spaces on the drawing'], ['action:show-materials', 'Materials on the drawing'], ['action:show-here', "What's Here"], ['action:show-links', 'Links'], ['action:floor-tabs', 'Floor tabs'], ['action:show-tags', 'Schedule tags'], '-',
      ['action:snap-markup', 'Snap to markups'], ['action:snap-drawing', 'Snap to the drawing'], ['action:repeat-tool', 'Repeat the tool'],
    ]],
    ['document', 'Document', [
      ['action:read-scans', 'Read scanned sheets…'], ['action:auto-sheets', 'Auto Sheets…'], ['action:sheet-report', 'Index Report…'], ['action:page-labels', 'Page labels…'], ['action:typ-floors', 'Typical floors…'], ['action:new-revisions', 'New revisions…'], ['action:compare', 'Compare revisions…'], '-',
      ['action:pick-sheets', 'Select sheets…'], ['action:paste-sheets', 'Paste copied sheets after this one'], ['action:append-pdf', 'Add pages from a PDF…'], ['action:insert-blank', 'Insert blank page after this one'], ['action:rotate-ccw', 'Rotate left'], ['action:rotate-cw', 'Rotate right'], ['action:delete-page', 'Delete page'], '-',
      ['action:attachments', 'Attachments'], ['action:file-trades', 'Trades in this file…'], ['action:file-cons', 'Contractors in this file…'], ['action:reload-markups', 'Reload markups from the PDF…'], ['action:lengths-to-dimensions', 'Lengths into dimensions…'],
    ]],
    ['tools', 'Tools', [
      '#Draw', ['pen'], ['write'], ['texthl'], ['highlight'], ['eraser'],
      '#Shapes and clouds', ['line'], ['arrow'], ['rect'], ['ellipse'], ['polyline'], ['polygon'], ['cloud'], ['polycloud'],
      '#Text', ['text'], ['callout'], ['stamp'], ['legend'],
      '#Measure', ['length'], ['polylength'], ['dimension'], ['perimeter'], ['area'], ['arearect'], ['volume'], ['count'], ['diameter'], ['angle'], ['calibrate'], ['viewport'],
      '#Photos, punch, spaces and links', ['photopin'], ['image'], ['action:add-photo'], ['punch'], ['space'], ['spacerect'], ['link'],
    ]],
    ['schedules', 'Schedules', [
      ['action:schedules', 'Schedules…'], ['action:read-schedule', 'Read a schedule from the drawing'], ['action:takeoff', 'Takeoff…'], ['action:fix-takeoff', 'Fix the takeoff'], ['action:build-toolbox', 'Build Toolbox'], ['action:show-tags', 'Show tags'],
    ]],
    ['spaces', 'Spaces', [
      ['space', 'Draw a space'], ['spacerect', 'Draw a rectangle'], ['action:space-sheet', 'Whole sheet as a space'], ['action:space-from', 'From the selected markup'], ['action:space-to-sheets', 'Add to other sheets…'], '-',
      ['action:spaces', 'Space list'], ['action:room-page', 'Room page'], ['action:space-levels', 'Levels…'],
    ]],
    ['completion', 'Completion', [
      ['action:completion', 'Completion matrix…'], ['action:studio', 'Scheduling Studio…'], ['action:subs', 'Subcontractor Studio…'], ['action:room-lists', 'Room checklists…'], ['action:obs-matrix', 'Photo observations to the matrix…'], '-', ['action:complete-report', 'Completion report…'], ['action:picture-report', 'Picture report…'], ['action:sign-off', 'Sign off a space…'], '-', ['action:open-report', 'Open items report…'], ['action:con-lists', 'One list per contractor…'], ['action:before-after', 'Before and after photos…'], ['action:week', 'Weekly progress…'], ['action:export-completion', 'Matrix to Excel'], '-',
      ['punch', 'New punch item'], ['action:punch-list', 'Punch list'], ['action:export-punch', 'Punch list to Excel'], ['action:punch-pdf', 'Punch list PDF…'],
    ]],
    ['help', 'Help', [['action:shortcuts', 'Keyboard shortcuts'], ['action:copy-link', 'Copy link to this app'], '@app-version']],
  ];
  const ICONS = { 'action:autosave': 'save', 'action:view-single': 'singlepage', 'action:view-continuous': 'continuous', 'action:split': 'split', 'action:new-window': 'newwindow', 'action:pick-sheets': 'selectmulti', 'action:paste-sheets': 'paste', 'action:append-pdf': 'plus', 'action:insert-blank': 'file', 'action:rotate-ccw': 'rotl', 'action:rotate-cw': 'rotr', 'action:delete-page': 'trash', 'action:clear-markups': 'trash', 'action:shortcuts': 'keyboard', 'action:full-keyboard': 'keyboard', 'action:fingers': 'hand' };

  // the strip on the left: a panel each (its name is the panel's data-body in index.html)
  const PANELS = [
    ['files', 'folder', 'Files'], ['pages', 'grid', 'Pages'], ['bookmarks', 'bookmark', 'Bookmarks'], ['sheets', 'sheetsdisc', 'Sheets'], ['layers', 'layerset', 'Layers'], ['spaces', 'spacetree', 'Spaces'],
    ['props', 'gear', 'Properties'], ['chest', 'toolbox', 'Tool Chest'], ['schedules', 'schedules', 'Schedules'], ['punch', 'checklist', 'Punch'], ['attach', 'clip', 'Photos'], ['search', 'search', 'Search'],
  ];
  // the strip on the right: a button for each kind of tool — the one used last; its corner says there are more (null: a line)
  const GROUPS = [
    ['text'], ['pen', 'write', 'eraser'], ['texthl', 'highlight'], ['callout'], ['cloud', 'polycloud'], ['rect', 'ellipse', 'line', 'arrow', 'polyline', 'polygon'], ['stamp'], ['photopin', 'image', 'action:add-photo'], ['punch'], null,
    ['length', 'polylength', 'dimension', 'perimeter'], ['area', 'arearect', 'volume'], ['count', 'legend'], ['angle', 'diameter'], ['calibrate', 'viewport'], null,
    ['space', 'spacerect'],
  ];

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const isAction = (id) => id.startsWith('action:');
  const attr = (id) => (isAction(id) ? `data-action="${id.slice(7)}"` : `data-tool="${id}"`);
  const icon = (n) => (n ? `<i data-icon="${n}"></i>` : '<i></i>');
  function read(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v == null ? d : JSON.parse(v);
    } catch (e) {
      return d;
    }
  }
  function write(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* not kept */ }
  }

  function rowHTML(row) {
    if (row === '-') return '<hr />';
    if (row[0] === '#') return `<h3>${esc(row.slice(1))}</h3>`;
    if (row[0] === '@') return `<hr /><div class="menu-label" id="${row.slice(1)}"></div>`;
    const [id, text, keys, off] = row, t = T[id];
    return `<button type="button" role="menuitem"${isAction(id) ? '' : ' class="tool"'} ${attr(id)}${t ? ` title="${esc(t[2])}"` : ''}${off ? ' hidden' : ''}>` +
      `${icon(ICONS[id] || (t && t[0]))}<span class="mt">${esc(text || t[1])}</span>${keys ? `<kbd>${keys}</kbd>` : ''}</button>`;
  }

  /* ---- the tools' strip ---- */
  let last = {}; // the tool each button shows: the one of its kind used last
  const shown = (k) => (GROUPS[k].includes(last[k]) ? last[k] : GROUPS[k][0]);
  function fill(b, id) {
    const [ic, label, tip] = T[id];
    b.dataset.tool = id;
    b.title = tip;
    b.setAttribute('aria-label', label);
    b.innerHTML = `${icon(ic)}<span class="nm">${esc(label)}</span>`;
    PE.icons.hydrate(b);
  }
  /** A tool is picked (here, in a menu, with its key): its button shows it. */
  function use(tool) {
    const k = GROUPS.findIndex((g) => g && g.includes(tool));
    if (k < 0 || shown(k) === tool || (PE.bars && PE.bars.has(tool))) return; // (one with a button of its own lights that one)
    last[k] = tool;
    write('pe:strip', last);
    fill(document.querySelector(`[data-group="${k}"]`), tool);
  }
  /** What's under a button of a toolbar (its group, or that tool alone), to pick from: false when it's just that one. */
  function flyout(k) {
    const g = GROUPS[k] || [k];
    if (g.length < 2 && !hasMore(k)) return false;
    $('menu-fly').innerHTML = g.map((id) => rowHTML([id])).join('');
    PE.icons.hydrate($('menu-fly'));
    return true;
  }

  /** Tools with something to pick under a button of their own: the highlighters' colors and thicknesses. */
  const hasMore = (id) => id === 'texthl' || id === 'highlight';
  /** Everything in the menus that has a picture, for a toolbar: [heading, [{ id, icon, name, tip }]], the tools first. */
  function commands() {
    const out = [], seen = new Set(['action:bars']);
    for (const [id, name, rows] of [...MENUS].sort((a, b) => (b[0] === 'tools') - (a[0] === 'tools'))) {
      let list = [];
      if (id !== 'tools') out.push([name, list]);
      for (const row of rows) {
        if (typeof row === 'string') {
          if (row[0] === '#') out.push([row.slice(1), (list = [])]);
          continue;
        }
        const [c, text] = row, t = T[c], ic = ICONS[c] || (t && t[0]);
        if (!ic || seen.has(c)) continue;
        seen.add(c);
        list.push({ id: c, icon: ic, name: t ? t[1] : text.replace('…', ''), tip: t ? t[2] : text.replace('…', '') });
      }
    }
    return out.filter(([, list]) => list.length);
  }

  function setNames(on) {
    PE.frame.names = !!on;
    write('pe:names', !!on);
    $('app').classList.toggle('names', !!on);
    if (PE.bars) PE.bars.fit();
  }

  function build() {
    last = read('pe:strip', {}) || {};
    $('menus').innerHTML = MENUS.map(([id, name]) => `<button type="button" class="mb" data-menu="${id}" aria-haspopup="menu">${name}</button>`).join('');
    $('menu-box').innerHTML = MENUS.map(([id, name, rows]) => `<div class="menu bar-menu${id === 'tools' ? ' grid' : ''}" id="menu-${id}" role="menu" aria-label="${name}" hidden>${rows.map(rowHTML).join('')}</div>`).join('') +
      '<div class="menu bar-menu fly" id="menu-fly" role="menu" hidden></div>';
    $('strip-l').innerHTML = PANELS.map(([id, ic, name]) => `<button type="button" class="tb tab" data-bar="panel:${id}" data-tab="${id}" title="${name}" aria-label="${name}" aria-pressed="false">${icon(ic)}<span class="nm">${name}</span></button>`).join('');
    $('strip-r').innerHTML = GROUPS.map((g, k) => (g ? `<button type="button" class="tb tool${g.length > 1 ? ' more' : ''}" data-bar="g:${g[0]}" data-group="${k}"></button>` : '<hr />')).join('');
    GROUPS.forEach((g, k) => g && fill(document.querySelector(`[data-group="${k}"]`), shown(k)));
    setNames(read('pe:names', false));
    PE.icons.hydrate($('menu-box'));
    PE.icons.hydrate($('strip-l'));
  }

  PE.frame = { use, flyout, setNames, names: false, parts: { T, GROUPS, PANELS }, commands, hasMore, toolName: (t) => (T[t] ? T[t][1] : ''), panelName: (id) => (PANELS.find((p) => p[0] === id) || [])[2] || '' };
  build(); // (before js/app.js, which finds its buttons there)
})();
