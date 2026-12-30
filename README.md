# PDFSmith

A Bluebeam-style PDF markup and takeoff app for drawings and documents. It runs entirely on your
computer: files are never uploaded. Use it in any modern browser, on an iPad, or as a Windows app.

## Run it

**In a browser (no install).** Open `index.html` in Chrome or Edge, or serve the folder:

```bash
python3 -m http.server 8000     # then visit http://localhost:8000
```

**Published link.** The app is live at <https://lugoismael711-boop.github.io/PDFSmith/>.
GitHub Pages publishes it straight from the `main` branch (Settings → Pages → Deploy from a
branch → `main` / root), so every push to `main` updates the site within a minute or two.

**Share it with your team.** You can also put this folder on any static web host (Vercel, Netlify,
GitHub Pages, an internal web server). Everyone opens the link, and in Chrome or Edge they can
click **Install app** to get a desktop app that works offline and opens PDFs from Explorer/Finder.
PDFs are never uploaded; they stay on each person's computer.

**Windows app.** PDFSmith as a Windows program: its own window and icon, PDFs opened by
double-click, saved straight back to the file, working offline. Download it from the
[Releases page](https://github.com/lugoismael711-boop/PDFSmith/releases/latest); see
[The Windows app](#the-windows-app).

## The Windows app

**Install it.** From the [Releases page](https://github.com/lugoismael711-boop/PDFSmith/releases/latest),
download **PDFSmith-Setup-<version>.exe** and open it: it installs for you alone (no administrator
needed), puts PDFSmith on the Start menu and the desktop, and opens it. **PDFSmith-<version>-portable.exe**
runs without installing anything (from a USB stick, or where installing isn't allowed).

- **Windows SmartScreen:** the program isn't signed with a paid code-signing certificate yet, so the first
  time Windows may say *Windows protected your PC*. Click **More info**, then **Run anyway**.
- **It always comes up:** if it was last on a monitor that's now unplugged, it opens on the screen you
  have; clicking it on the taskbar, or opening it again, brings its window to the front. The
  installer closes a PDFSmith that's still running when you click OK. If a downloaded update is damaged, it uses
  the pages it came with. After a start that crashed (a graphics driver can do that), the next one
  runs without the graphics card. If yours still doesn't open, run the newest installer over it:
  your drawings and settings stay.
- **Set as default PDF app:** so PDFs open in PDFSmith when you double-click them, use **PDFSmith › Set as
  default PDF app…**. Windows' Settings opens at PDFSmith: click
  the box under **.pdf**, choose **PDFSmith**, then **Set default** (on Windows 10: *Choose default apps by
  file type* › **.pdf** › **PDFSmith**), and click **Done** back in PDFSmith. Windows lets only you make
  that choice, programs can't; once it's made, the PDFSmith menu shows **✓ PDFSmith is your default PDF app**.
  The portable program is added to Windows' list of apps for PDFs when you do this. (A PDFSmith program
  from before 1.99.5 shows the same steps to take in Windows' Settings yourself; the newest one opens it.)
- **PDFs from Windows:** right-click a PDF › **Open with** › **PDFSmith** (tick *Always* to make it the
  default for PDFs), or drag PDFs onto its window. A PDF opened while PDFSmith is running goes to the
  window that's open.
- **Files:** **Open** and **Save As** are Windows' own dialogs. **Save** (Ctrl+S) writes the markups
  straight back into the PDF you opened (asked the first time), safely: a failed save never leaves half
  a file. The recent files on Home reopen from where they are, and save back there.
- **A PDF that's open somewhere else:** if the PDF is open in Bluebeam or Acrobat (or OneDrive is busy
  syncing it), Windows won't let it be written over. PDFSmith tries again for a few seconds (enough for
  OneDrive), then says so: close it there and click **Try again** — it saves into that same file, not
  somewhere new. **Not now** keeps your markups here, unsaved, for later. A PDF **marked read-only**
  (Outlook opens email attachments that way) is asked about: **Save into it** takes the read-only mark
  off. No `.tmp` files are left beside your PDFs; a `<name>.pdf.pdfsmith-<number>.tmp` left by an older
  version (from a save that couldn't finish) can be deleted, and goes by itself at the next save.
- **The menu:** press **Alt** for File (Open, Save, Save As, Print, Home, Set as default PDF app, Exit), Edit, View and Help
  (Check for updates, About). **View** has Zoom in, Zoom out and Fit width (**Ctrl + =**, **Ctrl + −**,
  **Ctrl + 0**: they zoom the drawing), Fit page, Next and Previous page (**Ctrl+→**, **Ctrl+←**),
  Single page / continuous, full screen, **bigger or smaller buttons and text** (the window's own size,
  with no keys, so Ctrl + = always zooms the drawing) and reload.
- **Trackpad and mouse:** a pinch on the laptop's trackpad zooms the drawing with your fingers; in
  single page view the mouse wheel and two fingers up and down zoom too, and two fingers sideways change the page (see [Mouse, trackpad and keys](#mouse-trackpad-and-keys)).
- **Updates:** it works offline from the start (the app is inside the program). When you're online it
  quietly fetches the newest PDFSmith from the website and asks: **Restart now** or **Later** (used the
  next time it opens). Unsaved changes are asked about first. Left open for hours or days, it looks again
  every hour: a bar says **A newer PDFSmith is out** — **Update** or **Not now**. **PDFSmith › Check
  for updates…** (it shows the version you have) does it now.
- **Your work:** markups, stamps, tool sets and settings are kept in Windows' app data for PDFSmith
  (separate from the browser's), and stay when you update or uninstall it.
- **Web links** in a PDF open in your browser.

**Build it** (Windows or Linux with Node.js 20+): in `desktop/`, `npm install`, then `npm start` to
run it, or `npm run dist` to make the installer and the portable program in `desktop/dist/`. The
installer is made by NSIS from `build/installer.nsi` (install NSIS on Windows, or `apt install nsis`
on Linux; no Wine needed). `npm run copy` puts the web app (this folder) into `desktop/app` and gives
the program its version.

**Published by GitHub:** when the app's version changes on `main`, the *Windows app* workflow
(`.github/workflows/windows.yml`) builds both programs the same way and publishes them as a release,
`v<version>`, on the Releases page. **Actions › Windows app › Run workflow** builds them again.

## Features

| Area | What you get |
| --- | --- |
| **Viewing** | **One sheet at a time** (how a drawing opens; **swipe left or right to change sheets**, with two fingers on a touchpad or a finger on the screen; ‹ ›, **Ctrl+← / →**, arrow keys and Page Up/Down do too; **two fingers up and down on a touchpad, and the mouse wheel, zoom** there, about the pointer, like Bluebeam) or continuous scrolling (**View › Continuous**). **Pinch on a trackpad** to zoom with your fingers; press the wheel and drag to pan, anywhere. Hide either side panel with the toolbar buttons at each end or the `[` and `]` keys; the drawing refits to the space. Page thumbnails, fit width/page, Ctrl+wheel zoom around the cursor, pan (Space/H/middle mouse), light and dark themes |
| **Markups** | Text boxes and callouts in **bold**, *italic*, and Helvetica, Times or Courier (Properties › Font, B, I; Bluebeam keeps them), aligned left, center or right. Lines, arrows, polylines and dimensions with the **ends** you pick (arrows, dots, ticks…), and markups **numbered** as you make them (1, 2, 3… or RFI-001…); see [Line ends, alignment and numbering](#line-ends-text-alignment-and-numbered-markups). Pen, **Write** (a pad to write notes big and place them small and neat, or turn handwriting into text; see [Writing notes by hand](#writing-notes-by-hand-write)), **Highlight Text** (drag over words; see [Highlighting text](#highlighting-text)), freehand highlighter, line, arrow, rectangle, ellipse, revision cloud, Cloud+ (polygon cloud), polyline, polygon, text box, callout, **stamps**: 20 standard ones (Approved, Approved as Noted, Revise and Resubmit, Rejected, Submittal Review with its checkboxes…) and your own, made in the **Stamp Studio** (see [Stamps](#stamps)). **Dimension** (Shift+D) draws a dimension line with arrows: when you lift the pen, a box opens to type its value (such as `8'-6"`) or leave it blank. Tap a selected dimension again to change the value |
| **Measurement** | Calibrate from a known dimension or pick a preset scale (architectural, engineering, metric), per page or all pages; measuring on a sheet with no scale asks for one, like Bluebeam. **Viewports** give a detail drawn at another scale its own scale (see [Viewports](#viewports-details-at-another-scale)), saved in the PDF for Bluebeam. Length, polylength, perimeter, area (polygon or rectangle), volume (area × depth, in cubic yards for imperial), diameter (with circle area), angle and count. Cutouts subtract openings from areas and volumes. Feet-inches output to 1/16" |
| **Editing** | Select, move, reshape with vertex handles, nudge with arrow keys, copy and paste where you tap (see [Moving, copying and pasting](#moving-copying-and-pasting)), duplicate, undo/redo, color, fill, line width, opacity, dash, font size. **Select several at once** (**Select Multiple**, Shift-click, Ctrl+A) to move, restyle, delete or flatten them together, **Lock** markups so they can't be moved or changed by accident, and **Flatten** markups into the drawing; see [Selecting several markups](#selecting-several-markups), [Locking markups](#locking-markups) and [Flatten](#flatten) |
| **Markups list** | Sortable and filterable table with subject, sheet/page label, label, measurement, author, date, status and comment, plus live totals. **Column filters** like Bluebeam's: tick the subjects, pages, colors, statuses… to show, and **Select all** selects every markup the list shows; see [Picking markups from the list](#picking-markups-from-the-list) |
| **Excel export** | **Export to Excel** builds a `.xlsx` workbook like Bluebeam's Markups Summary: a *Summary* sheet with quantities grouped by subject and label plus totals, a *By Page* sheet, and a *Markups* sheet with every markup's length, perimeter, area, depth, volume, count, scale, author, date, status, comments and trade. A *Photos* sheet has a row for each photo (its floor, apartment, trade and description), and a *By Trade* sheet a row for each space and trade, with its status and notes (each photo's description), every trade in the file listed for each apartment, like a trade status form. Each time, you tick the **sheets and columns** to export; your choice is ticked the next time. CSV is also available, with its columns chosen the same way |
| **Tool Chest** | Tool sets ready for takeoff and review: Markup, Review Stamps, Areas & Volumes (flooring, ceilings, concrete), Linear and Counts. Each tool remembers its color, settings, subject and label, so quantities group correctly in the summary. Save your own tools, then **Export** a set to a tool set file (`.json`) that teammates can **Import** |
| **Spaces** | Like Bluebeam's Spaces: name your levels (Floor › Apartment › Room › Closet…), draw the spaces, and every markup inside one shows where it is, e.g. *4th floor › 401 › Bedroom 2 › Closet right*. The path appears in Properties, the markups list, Excel (a column per level plus a **By Space** sheet), the punch list and its PDF. Every space tool is in the **Spaces** menu; see [Spaces](#spaces) |
| **Completion matrix** | Before the punch list (like a Studio Session for completion): every room down the side, under a bar that names its building and floor once (*Building A › Cellar › 45 Oak*), the things you track across the top (windows, light fixtures, appliances…), and how many of each are done. A tab for each **trade** shows only its list. Every item, room and product takes time-stamped **notes** and **action items**. Each item holds its specification, submittal and approval, RFI, and order and delivery dates, goes in a phase (sort and filter by phase), and takes its quantity (EA, SF, LF) from what you draw for it, room by room. **Room checklists** put a kitchen's tasks on every kitchen at once, and a **room page** has everything about one room on one screen. Tap a cell to check items off. It uses Bluebeam's own **Completed** status, so the office sees the same check-offs. **Excel** and **Punch** are one tap away; see [Completion matrix](#completion-matrix-before-the-punch-list) |
| **Punch list** | Tap the spot with the **Punch** tool, add a photo, description and trade, and a numbered pin goes on the drawing. Any markup can join the list too. The **Punch** panel tracks Open, Ready for review and Closed items, and **Export Excel** writes the list with a photo in every row; see [Punch list](#punch-list) |
| **Photos & attachments** | Put photos on the drawing with the **Photo** tool, attach photos to any markup, and attach photos or files (PDFs, spreadsheets…) to the whole PDF. All of it is saved inside the PDF where Bluebeam can open it; see [Photos and attachments](#photos-and-attachments) |
| **Legends** | Like Bluebeam's Legend (**Tools › Legend**, Shift+L): a table of the markups on the sheet (or every sheet), each kind with its symbol, how many and how much, that keeps up as you mark up; see [Legends](#legends) |
| **Compare** | Like Bluebeam's Overlay and Compare (**Document › Compare revisions…**): lay this sheet over an older revision (another PDF, or another page). What changed shows red and blue, and **☁ Cloud the changes** puts revision clouds round it; see [Comparing revisions](#comparing-revisions) |
| **Layers** | Like Bluebeam's Layers panel (**Layers**, on the left): show or hide the drawing's own layers (CAD layers in the PDF) and markup layers, make layers and put markups on them. Saved in the PDF, where Bluebeam and Acrobat show them; see [Layers](#layers) |
| **Schedules and keynotes** | **Schedules › Schedules…**: a sheet's lighting fixture schedule, keynotes, doors, equipment… — filed in a folder for each discipline, a line each with its details (items, sheet, marked, layer), a click for its page. **Read a schedule** reads one from the drawing (drag a box around its table, every part of it shown as on the drawing; a discipline's tables can be one schedule) — or pick its kind and type it in, its headings filled in. Then **hover a tag** on the plans (*A*, *3E*, *D101*) to see its row by it; on iPad, tap it. **Show tags** outlines them. **How many** of each type on each sheet, and **count markups** from them for the takeoff — one for each fixture, its row in Properties heading by heading, a Tool Chest set of its types. Edited in a grid, in Excel, kept in the PDF; see [Schedules and keynotes](#schedules-and-keynotes-what-the-tags-on-the-plans-mean) |
| **Auto Sheets** | One click (**Document › Auto Sheets…**) reads every sheet's number and name from its title block and every reference to another sheet. A **review** shows the index and the hyperlinks, with a picture of what was read, to check and fix. **Apply** then makes the **page labels** (*A-200.00 - North Elevation*), a **bookmark per sheet** named the same, and **links** from the details, sections, callouts, notes and the drawing index to their sheets. Tap a link to go there, **← Back** to come back. The links are the PDF's own, so Bluebeam follows them too. A record of each run is kept in the PDF: **Document › Index Report…** shows it, with Excel and PDF exports. Each sheet's **discipline** and **floor** are read too: the **Sheets** panel lists them by discipline, and **floor tabs** on a plan go to the other disciplines' sheets of the same floor at the same spot; see [Auto Sheets](#auto-sheets-labels-bookmarks-and-links-in-one-click) |
| **Tabs** | Several drawings open at once, a tab for each, as you left them. Copy markups from one to another. See [Several drawings open](#several-drawings-open) |
| **Pages** | The strip on the left has a button for each panel, one open at a time: **Files**, **Pages** (thumbnails), **Bookmarks**, **Sheets**, **Layers**, **Spaces**, **Properties**, **Tool Chest**, **Schedules**, **Punch**, **Photos** and **Search**; see [The layout](#the-layout). Rotate, delete, insert a blank page, append another PDF. **Page labels** (sheet numbers such as A-101 instead of 1, 2, 3) and **bookmarks**, like Bluebeam's, saved in the PDF; see [Page labels and bookmarks](#page-labels-and-bookmarks) |
| **Find** | **Ctrl+F** (or **Edit › Find…**): words on the drawings, your notes and spaces, on every sheet, lit up as you type. See [Find](#find) |
| **Saving** | **Ctrl+S** saves back into the PDF you opened, as Bluebeam does (Chrome and Edge; other browsers download a copy). **Ctrl+Shift+S** saves a copy elsewhere. Markups stay editable in Bluebeam Revu and Acrobat, with author, subject, comments, status and measurement scale. A dot next to the file name shows unsaved changes. Recent projects open with one tap from the start screen. **File › Share PDF…** sends the file through the system share menu, and **Save flattened copy** saves a copy with every markup burned into the page (to burn some of them into the drawing you're working on, use [Flatten](#flatten)). Work also auto-saves in the browser |
| **Bluebeam round trip** | Opening a PDF turns the markups already in it into editable markups, whether they came from this app, Bluebeam Revu or Acrobat. That covers clouds, shapes, lines and arrows, pen strokes, text boxes, callouts, and length, polylength, area and perimeter measurements. Replies become part of the comment, review status (Accepted, Rejected…) carries over, and the measurement scale is picked up. Markups saved from this app come back exactly as they were unless someone changed them elsewhere, in which case the changes are kept. Other programs' links (they work here too: tap one), form fields and markup types the app doesn't have stay in the PDF untouched |

## Working offline

PDFSmith works without a connection. The app, your projects and your markups are all on the
device, and your work is kept on it as you go — a moment after each change, and at once when you
switch to another app or close it — in the device's own database (room for big sets: a browser
storage full of other things doesn't stop it), and the browser is asked to keep it. Close the app
offline, open it again: it's all there. **With autosave off, nothing goes to the shared drive
(OneDrive, SharePoint) until you say** — Save, or Upload now for a save made offline. With
[autosave](#autosave-one-file-on-every-device) on, it goes there by itself. If the device ever can't keep your
latest changes (its storage full), PDFSmith says so and keeps trying with each change: save the PDF
then.

- **Save without a connection:** PDFSmith builds the marked-up PDF and keeps it on the device,
  even if you close the app. The bottom bar shows **⏳ save waiting** and an **Offline** badge, and
  the project's line in the list says *Save waiting for a connection*.
- **PDFs opened from OneDrive inside PDFSmith:** when the connection returns, a bar says the save
  is waiting — **Upload now** puts it in the same file, when you choose; with autosave off it never
  uploads by itself (not when the connection returns, not when you come back to the app). With
  autosave on, it goes into the file as soon as the connection returns. **Later** hides the bar;
  the save stays on the device. If someone changed the file meanwhile, their changes and yours are
  put together.
- **PDFs opened from the Files app:** when the connection returns, a bar appears. Tap **Save to
  Files** to finish; iPad needs that tap. Then swap the files as described above.
- **Details:** tap **⏳** to see what's waiting, upload it now, or discard it.

## Photos and attachments

- **Say it instead of typing it.** In a photo's description box, or a new punch item's, tap the
  microphone and talk. The words are typed after each pause; tap **■** when you're done. **Next ›**
  while you're talking puts the last words with their photo and goes on listening for the next one.
  Common jobsite words are spelled the way the trade does (*fire caulking*, *GFI*, *HVAC*,
  *apartment 401*). Always read it over: noise and names can come out wrong.
  - The first time on each device it downloads its speech model (50 MB, best on Wi-Fi). After that it
    works with no connection.
  - Once you use it, it gets ready by itself whenever a description is open, so it listens as soon as you tap. The microphone
    stays off until then.
  - What you say is turned into words on your device. No sound or text is sent anywhere, and there is
    nothing to pay. English only.
  - If the microphone is blocked: on Windows, **Settings › Privacy & security › Microphone**; on iPad
    and iPhone, allow it when PDFSmith asks.

- **Photo Pin: several photos at one spot.** Pick **Photo Pin** (the pin with a camera on the right, or the **Tools** menu) and tap the
  spot on the drawing. The camera opens and stays open: tap the round shutter for each photo, as many
  as you like, then **✓ Done**. They're all pinned there, on a blue camera pin that shows how many.
  - Each photo appears as a thumbnail along the bottom; its **✕** leaves it out. **Library** adds
    photos you've already taken (several at once), or takes one with the iPad's own camera. **Flip**
    switches to the front camera. **Cancel** asks first if you've taken any.
  - **Later:** tap the pin (with Select or with the Photo Pin tool) and its photos open full screen:
    swipe or use the arrows between them, give each its own description (**✎**), mark it up
    (**Markup**), or **Add photo** to open the camera and add more (as many as you like). With
    the pin selected, its photos are also listed at the top of Properties.
  - Drag a pin to move it: with a finger, Apple Pencil or the mouse, with **Select** or the **Photo
    Pin** tool. (A finger moves it even when fingers scroll the drawing.) **Font size** in Properties
    sets its size. Deleting a pin's last photo deletes the pin (**Undo** brings it back).
  - The first time, iPad asks to let PDFSmith use the camera. If the camera isn't allowed, or there
    isn't one, **Take or choose photos** picks them instead.
  - On a keyboard: **Space** takes a photo, **Enter** is Done, **Esc** cancels.
- **Photo on the drawing:** pick the **Photo** tool (**Tools › Photo**, or Shift+P) and tap where
  the photo goes. On iPad the camera opens and stays open, as for a Photo Pin: take as many photos as
  you like and tap **✓ Done** (its **Library** chooses ones you've already taken). On a computer you
  choose the photo files. Several photos are placed side by side around where you tapped. The new
  photo comes in selected, with a handle on each corner.
- **Resizing a photo:** drag any corner handle, with a finger or the pen. The photo keeps its
  proportions (hold Shift to stretch it). You can also use **Photo size − / +** in Properties.
  A photo stays on its sheet: a corner dragged — or the photo moved — past the sheet's edge stops
  there. A photo already hanging off its sheet (made with an earlier version) has its corner beyond
  the edge grabbed all the same: drag it back in. With a photo selected, a tap or a drag anywhere on
  it stays with the photo — a fixture's marker or another markup drawn over it isn't picked instead
  (tap off the photo first to pick what's on it).
- **Deleting a photo:** open it, and tap **Delete** at the top of the photo viewer.
  - A photo on the drawing comes off the drawing.
  - A photo attached to a markup or punch item comes off that markup or item, and the rest stay.
  - A file attached to the PDF is removed from it.
  - The app asks first, and **Undo** (on the note, or ↶) brings it back.
  Drag the photo itself to move it. This works with a finger even after a pen has been used,
  when one finger otherwise scrolls the drawing. Photos lie underneath your other markups, so
  clouds and arrows drawn over a photo stay visible.
- **Photos on a markup:** select any markup (a cloud, a count, a Bluebeam rectangle…) and tap
  **Add photo** in Properties, or **Tools › Attach Photo**. On iPad the camera opens, so you
  can take several in a row (its **Library** chooses ones already taken); on a computer you pick the
  files, several at once. A
  blue camera badge appears on the markup; tap it to see its photos. The **Photos** column of the
  markups list and the Excel/CSV export show how many photos each markup has, and their names.
- **Viewing:** photos open full screen. Pinch or double-tap to zoom in, drag to look around, and
  swipe or use ‹ › for the next photo. **Save / Share** sends the photo to Photos, Files, Mail or
  AirDrop. **Remove** takes it off the markup (Undo brings it back).
- **Descriptions, with the photo full screen:** after you take or add photos (at a pin, on a markup,
  on the drawing), each one opens as large as the screen allows, with the boxes for its description
  beside it (under it on an iPad held upright): *Rebar at grid B-3 before the pour*. Pinch or
  double-tap to zoom in on a detail while you write. **Next ›** goes to the next photo, **✓ Done**
  finishes; swiping works too. It's saved as you write, with nothing to tap; with the on-screen
  keyboard up, the photo and the boxes both stay above it. It is optional: leave the box empty to
  skip a photo (no trade is put on it either). Add or change a description later by tapping the text
  next to the photo in Properties, or **✎** under the photo in the full-screen view. For a photo on the drawing, the description is its comment.
  Files attached to the whole PDF have a description too. Descriptions show in the Photos
  panel and in the Excel/CSV export (*Photo Descriptions*). To stop the question, tick *Don't ask
  when I add photos*. To turn it back on, use **PDFSmith › Ask for photo descriptions**.
- **Observations, each for a trade:** a photo showing several trades' work (a broken GFI cover and
  caulking at the base) takes an observation for each: **＋ Another observation, for another trade**
  adds one, with its own trade; ✕ takes one off. Tap the photo again to change them. In Excel, all of a
  photo's observations stay in its one cell, a line each with its trade (*[A&R Elec.] GFI has a broken
  cover plate*), its **Trade** cell lists its trades, and on the **By Trade** sheet each observation
  goes under its own trade.
- **Trades:** under a photo's description, a **Trade** box (*A&R Elec.*, *Tindel*…) and the file's
  trades as buttons: tap one, or type it (the buttons narrow to what matches). The last trade you used is there already for the next photo. A trade typed for a photo is
  kept in the PDF itself, in the file's list of trades, so every photo (and punch item) in that file
  offers it, on any device that opens it. **Document › Trades in this file…** shows the list to add to,
  reorder or tidy, one per line. The trade shows with the photo's description, in the comment
  Bluebeam reads, and in Excel (a **Trade** column, the **Photos** sheet and the **By Trade** sheet).
- **Contractors:** under the trade, a **Contractor** box: who does the work. Type a name once and it's kept in the PDF
  itself, so every photo and punch item in that file offers it as a button, on any device that opens it (names from your other files
  come up as you type). Pick a trade and the contractor you gave it before comes with it; pick another one to change it.
  **Document › Contractors in this file…** shows the list to add to or tidy, and says who does each trade: everything of it
  that doesn't have a contractor yet is theirs, new items too. The contractor shows in the matrix, the open items and punch reports, Excel (a **Contractor**
  column) and Bluebeam (*[Electrical · A&R Elec.] GFI has a broken cover plate*).
- **If PDFSmith closes with the camera open** (a call, iPad clearing memory), the photos already taken
  aren't lost: open the drawing again and it offers to put them where you were taking them. It also
  says so when a photo couldn't be kept, or when the device's storage is full.
- **Files on the whole PDF:** the **Photos** panel on the left lists the files attached to the
  PDF itself (and every photo in it). **Add photo** and **Add file** attach more; the trash button
  removes one.

**In Bluebeam:**

- A photo placed on the drawing is an image markup: it shows on the sheet and can be moved,
  resized or deleted there.
- A Photo Pin is a stamp of the pin (its comment says how many photos it has). Each of its photos is a
  camera icon beside it that opens the photo, with the photo's description as its comment. It comes
  back into PDFSmith as the same pin with all its photos.
- Each photo attached to a markup is saved as a small camera icon right beside that markup. It
  is a standard PDF file attachment: double-click it in Bluebeam to open the photo. Its
  description is the icon's comment in Bluebeam's markups list, followed by a line such as
  *— Photo 1 of 2, Revision Cloud*. It is also the file's description in the **File Attachments**
  list. A description changed in Bluebeam comes back into PDFSmith.
- Files attached to the whole PDF are in Bluebeam's **File Attachments** panel too.
- When the PDF comes back to PDFSmith, the photos go back onto their markups. That works on
  another iPad as well, because the photos travel inside the PDF. Attachments added in Bluebeam
  open in PDFSmith as paperclip markups you can tap to view or share.

Photos are reduced to at most 2560 pixels on the long side (about 0.5–1 MB each) so drawings
stay a manageable size. A **flattened copy** burns placed photos into the page and keeps photos
from markups as attachments of the PDF.

## Spaces

- **The Spaces menu** has every space tool in one place: **Draw a space** (tap the corners), **Draw a rectangle**,
  **Whole sheet as a space**, **From the selected markup** (select a shape first), **Add to other sheets…**, the
  **Space list** (the list of spaces, on the left) and **Levels…**. The two drawing tools are at the bottom of the strip
  on the right too. The **View** menu shows and hides them: **Spaces on the drawing**, **Materials on the drawing** and
  **What's Here** (see [Marking up room by room](#marking-up-room-by-room)).
- **Levels:** in the space list on the left, tap **Edit** next to *Levels* (or **Spaces › Levels…**).
  Each level has a row, the top one first, with the spaces on it under its name. The default is Floor, Apartment,
  Room, Area; you could use, say, Floor, Building, Unit, Room, Closet (up to 12).
  - Tap a name to change it, **▲ ▼** to move it, **✕** to take it out, **＋ Add a level** for another.
  - **The spaces keep their level:** put *Project Building* above *Building*, and an apartment is still an Apartment and a
    room still a Room. It then asks which spaces go on the new level. A level taken out says where its spaces go. **Undo**
    takes it all back.
  - **Spaces one level too high?** Before 1.99.34, adding a level moved the spaces under it up a name (apartments on
    *Building*, rooms on *Apartment*). The Spaces list says so: **Fix levels…** shows what goes where and puts them back.
  - **Drawn the other way around?** With a project building drawn inside *Building A* but its level above *Building*, the
    list says so, and **Put Building above** changes the levels' places: *Building A › 34 Oak*, as on the drawing.
- **Location:** the spaces below the floor read as the location: *Room 401 › Bedroom › Closet*
  reads **Room 401 Bedroom Closet**. Punch items fill in their location from it, and every Excel
  export has a **Location** column. **Location starts at** (in the same Levels box) chooses the
  level it starts from.
- **Showing them:** spaces stay hidden until you tap **Spaces** (**View › Spaces on the drawing**, the matrix, or **Shown**
  over the list). They show on their own while you draw one, and a space you pick in the list shows while
  it's selected.
- **Drawing spaces:**
  - **Sheet** (over the list) makes the whole sheet a space, such as *4th floor*. List more pages to give
    them the same space, for example the architectural, electrical and plumbing plans of that
    floor (*4, 12, 20* or *12-14*, or sheet names).
  - **⬠ Draw (polyline)** (Shift+S): tap each corner of the apartment, room or closet, as with a
    polyline, with a finger or the Pencil. To finish, tap the first corner again (it's drawn
    larger), tap **✓ Done** on the bar at the bottom, or double-tap. **Undo point** (or
    Ctrl+Z) takes back the last corner. To take out an earlier one, tap it, then **Delete point**; the same goes for a
    polyline or an area being drawn. It snaps to the walls, and to square corners.
  - **▭ Rectangle:** drag one.
  - Or select a polyline (or a rectangle, polygon, area, cloud or pen outline) you already drew
    and tap **⬠ Make a space from this shape**.
- **The same space, again and again, until ✓ Done:** name *34 Oak* once and you stay in it. The bar at the bottom says
  *34 Oak: draw it again, on any sheet*, and each outline you draw next, on that sheet or another, is the same space: one
  name, one row in the list and the matrix, nothing asked.
  - Tap **✓ Done** on the bar (or press Enter or Esc) when that's all of it. The next one you draw is a new space, not
    connected to it: *60 Elm*.
  - An outline inside it is one of its rooms, so it asks for a name, and then that room is the one you're drawing.
  - Drew one that isn't it? **Make it a separate space** on the note, or Undo.
- **The same space on other disciplines' sheets:** draw it once, on the architectural plan, then add it to
  the plumbing, mechanical and electrical sheets.
  - Select the space and tap **＋ Add to other disciplines' sheets…** in Properties (or **Spaces › Add
    to other sheets…**, **Other sheets…** beside it on the iPad, or the note after drawing one).
  - Tick the sheets: those of the same floor are listed by discipline; any other sheet can be picked too.
    Only that space goes, unless you tick **With the spaces inside it**.
  - On each sheet, **drag it into place** from anywhere inside it (**−** and **＋** size it, its corners
    reshape it), or tap **Draw it instead** and tap its corners. Then **Next**, and **✓ Done** on the last. The
    next space you add to that sheet starts lined up like the one before.
  - It's **one space** from then on: what's marked up in it, on any of its sheets, counts together in the
    completion matrix, Excel, the punch list and the open items report, under the floor and apartment
    it's in on the first sheet. The list on the left shows it once, with its sheets.
  - Its name, level, color and finishes are the same on all of them. Its place and shape are each
    sheet's own. Deleting it on the drawing takes it off that sheet only; deleting it in the list takes
    it off all of them.
  - A space already drawn there under the same name is tied to it as it is. It's all saved in the PDF.
- **New or Demo:** a sheet with a demolition plan and a new work plan side by side shows the Boiler Room
  twice. It's still **one space**; each outline is New or Demo.
  - Draw the room on each plan and give both the same name. Every space is **New**, or **Demo** when its plan's
    title says so (*CELLAR FLOOR DEMOLITION PLAN*).
  - **To change one,** select it (tap its outline, or its row in the Space List; tap the row again for the other
    plan) and tap **New | Demo**, at the bottom of the drawing or at the top of Properties.
  - Or **copy** the outline: tap it, **Copy**, then tap where it goes on the other plan. It's the same space there, and
    Demo or New by that plan's title. **New** and **Demo** in the bar at the bottom put it onto that plan for you,
    selected so you can drag it into place. Both work on another sheet too.
  - Set a whole plan to Demo (say, the cellar's outline on the demolition plan), and the rooms inside it are too.
  - **Completion matrix:** one row for the room, and under it a line for its **Demo** and one for its **New**, each
    with its own check-offs and percentage. The totals of each are at the top.
  - **Excel, the punch list and the open items report** say Demo or New on every item: a **Demo / New** column in
    Excel, a colored mark in the reports. In Bluebeam, a punch item's comment has it (*Work: Demo*).
  - With no Demo in a file, nothing says New either.
  - A window or fixture that replaces an old one has a Demo and a New of its own, on one marker: see
    [Old ones to demo first](#old-ones-to-demo-first).
- **A new space like one you have: Duplicate.** Tap a space, then **Duplicate** (beside Copy; Ctrl+D, or right-click, on a
  computer), and tap where the new one goes, on this sheet or another. It has the same shape, size, level and color, and
  **no ties** to the first: its own row in the matrix, nothing checked off.
  - **It keeps its name, and nothing is asked.** Tap it down roughly and drag it where it goes: a *3rd Floor Stair* in the next
    address is a 3rd Floor Stair there, and *1L* on the 2nd floor's sheet is *2L*. While there are two of one name in the same
    place, the note says so; **Rename…** on it has the next name filled in, if that's what you want.
  - In the very same place on another sheet of the floor (the mechanical one), it's the same room: connected.
  - **Duplicate another** on the note puts down the next one. Only the outline you picked is duplicated, not the rooms drawn
    inside it (for those too: **Select** in the Spaces list, next).
- **Several at once: Select.** In the Spaces list tap **Select** and tick the spaces. Each one lights up on the drawing as you
  tick it (if it's on another sheet, the drawing goes there). **On the sheet too:** tap in a space to tick it, again to take it
  out; tap its name when rooms cover it. A box dragged round several with the Pencil or the mouse ticks them all (a finger
  moves the sheet). To start from the drawing, tap a space's name and then **Select more** (on a PC, Shift-click another), or
  use **Select Multiple**: with the list closed, the same buttons are in a bar over the drawing. **＋ 6 inside** on a ticked one ticks the ones in it too: an
  apartment with its rooms, or a whole floor. Then:
  - **Drag any of the highlighted ones** to move them all, with a finger, the Pencil or the mouse (or the arrow keys). They stay
    selected, so you can go on adjusting. One so big it fills the screen is dragged by its outline or its name.
  - **Drawn twice on a sheet** (1L on the front elevation and on the rear one): the one you tapped is the one that's moved,
    duplicated or copied. The other is lit lighter, and stays; tap it too to take it along. Picked in the list, it's the one
    you're looking at.
  - **Move** is for going further: pick the sheet in the bar, then tap where they go, or **Same place**. They're the same spaces
    there, with everything that's on them. Markups inside, spaces that aren't ticked and locked ones stay where they are. ✕
    leaves them where they were, and **Undo** takes a move back in one step.
  - **Delete** takes away what's lit, on every sheet it's on. The markups inside stay, and so do locked spaces. **Undo** brings
    them all back. (On an elevation an address is one outline for all its floors: it goes when it's ticked on all of them.)
  - **Duplicate** makes new spaces like them. Pick the sheet in the bar, then tap where they go, or **Same place** to put them
    where they are on their own sheet. They stay together, and are selected after, so a drag moves them all.
  - On another floor's sheet they get that floor's names: *1L* is *2L*, *401* is *501*, *1st Floor* is *2nd Floor*. On the
    same sheet they keep their names. A building or an address picked with them is still the same building, and what's drawn there
    already (the building, the floor) isn't drawn twice.
  - **Copy** puts the *same* spaces on the other sheet, connected and counted once: for the plumbing or mechanical sheet of the
    same floor.
  - **Undo** takes them all back in one step.
- **The name** of each space is on a tag inside its own outline, clear of the other names; smaller, or on two lines, in a
  small room. Tap it to select the space. **Font size** in Properties makes it bigger.
- **A copy is the same space.** Copy an outline and put it anywhere: on the other plan, on another sheet, round a detail or a
  flow diagram off to the side. It's one space, one row in the matrix, and everything marked up in any of its outlines
  counts there, under the floor and apartment the room is in. A space can have as many outlines as it needs. Put, or dragged
  right after, into another address or apartment on the sheet, it's that one's room, with the same name.
  - **On another page:** only the space you copied goes, not the ones inside it, and it stays connected: rename it once and it's
    renamed everywhere. For a new space like it, use **Duplicate** (or **Make it a separate space** on the note).
  - **Connected by itself, at every level:** the same name, in the same place, on another sheet is the same space. *Building A* on
    the architectural, mechanical and plumbing sheets is one Building A; so is *1st Floor A* in it, *34 Oak* on that floor, *1L* in
    34 Oak, and its *Kitchen*. What's marked up on any of those sheets counts there once. (*1L* in 34 Oak and *1L* in 60 Elm are
    two apartments. When a sheet has two of a name in one place, such as two closets, they're left for you.)
    - **Put in a space that has one of that name, it's that one.** *1R* drawn in *34 Oak* on an elevation, with no floors drawn
      there, is the *1R* 34 Oak has on its floor plan: one row, on its floor. The box that asks the name says so (**The same space
      as**); pick **A space of its own** if it isn't. The same for a copy or a duplicate put there. When 34 Oak has one on several
      floors (a *Lobby* on each), it can't be told which: draw the floors on the elevation, or use **Same space as…**.
    - Renaming a space in Properties connects it once you're done typing, not on the way (*Bedroom*, before *Bedroom 2*).
  - **Listed in the order of your levels:** *Building A › 1st Floor A › 34 Oak › 1L › Kitchen*. A building or an address on several
    floors is in each of them, with that floor's apartments and rooms, and it's still one space: rename it once and it's renamed
    everywhere.
    - **On an elevation or a section** the floors are bands *in* an address, the other way around from a floor plan. Draw *34 Oak*
      its full height, then *1st Floor* across it, and a window in that band is in *Building A › 1st Floor A › 34 Oak*: the same row
      as on the 1st floor's plan.
      - **Draw a floor all across:** one band over every address there, and every space and markup in it is on that floor, each
        under its own address. The box that asks its name has it filled in, from the level mark printed beside the elevation
        (*MEZZANINE*, *2ND FLOOR*) or the floor drawn under it; type over it if it's another. Then draw the next floor.
      - Across two buildings, it's the floor of each. A floor that isn't on any plan, such as a mezzanine, counts all the same.
      - A band counts all along the building at its height: drawn across one address, it's the 1st floor of the ones beside it too.
      - *1st Floor* there is the plan's *1st Floor A* (or *First Floor*), and takes its name.
      - A floor with no plan drawn yet has its row all the same, from the elevation. Where no band is drawn, there's no floor.
      - Name an outline *1st Floor*, *Cellar* or *Roof* and its level is Floor, whatever it's drawn in.
    - **On a site or plot plan** it isn't listed again: its sheet is on the rows it has, and what's marked up there counts for it,
      on no floor.
    - **A floor that isn't drawn:** when *Building B* is on the cellar's sheet with no floor round its spaces, the list has
      *Cellar B* there all the same. **＋ Add** draws it, the size of the building.
    - **A stair the outline goes round:** drawn beside an address whose outline steps around it, it's in that address.
    - **Its page** (› on its row) has what's to do on that floor. The buttons by its name go to its other floors, or **All floors**.
    - **Deleting it** from the list takes it off that floor; on one floor only, off every sheet.
    - Two buildings of one name in different buildings or projects stay two. If one on a site plan could be either's, it's left
      for you: **Same space as…**. **None: a space of its own** keeps one apart for good.
  - **Drawing one round a detail:** the box that asks its name lists the spaces you have, when it's drawn outside every
    floor and apartment. Pick the room, or type its name. **No, a new space** keeps it apart.
  - **One you've drawn already:** select it and tap **Same space as…** (in the bar at the bottom, or in Properties). The
    Spaces list opens: tap the one it is. The likeliest is a button over the list. The outlines it's connected to go along,
    but one that's plainly in another apartment stays as it is, so a *4L* connected to the wrong *4L* is put right in one tap.
    **None: a space of its own** takes it out again, and **Undo** is in the note.
  - **Listed on their own:** when a room is listed again with less of the building around it (its outline is off to the side,
    or on a sheet where only the cellar is drawn), or as a numbered copy (*Boiler Room 2*), the Spaces list and the matrix
    say so. **Join…** shows them all with the room each is part of, to join in one go. When it could be one of several (two
    buildings, each with a boiler room), you pick which.
  - While you choose where a copy goes, the sheet's other spaces show, even with spaces hidden.
- **The same name twice on a page:** a *Boiler Room* in *Building A* and one in *Building B* are two spaces, each with its own row.
  Draw it, duplicate it, or copy and paste it into the other building: the name stays, with no number added. The box for a new
  space says where the other one is. They can be on the same level as what they're in: a *Closet* in *Bedroom 1* and one in
  *Bedroom 2*, all of them rooms, are listed as *Bedroom 1 › Closet* and *Bedroom 2 › Closet*. A second one
  of that name right inside the same space is offered as the same space; for another room, give it another name.
- **Moving a space:** select it and drag it from anywhere inside. The markups in it stay where they are. The note has **Undo**.
- **Deleting a space:** in the Spaces list on the left, swipe its row to the left and tap
  **Delete**, as in Mail on the iPad. A long swipe deletes it at once. A mouse drag works too.
  The markups inside it stay. **Undo** on the note that appears (or ↶) brings the space back.
- **Naming:** each new space asks for its name and level. The level defaults to the one below the
  space it's drawn in, so a room drawn inside *401* is offered as a Room.
- **What it does:** every markup drawn inside a space takes all its levels, for example *4th floor ›
  401 › Bedroom 2 › Closet right*. Move the markup and that updates. You see it:
  - at the top of Properties and in the markups list's **Space** column (search it too);
  - in Excel: one column per level (blank where a markup has fewer levels), its **Location**, and
    a **By Space** sheet that counts and totals by space;
  - in the punch list: the form, the Punch panel, the Excel and the PDF report.
  Punch items also carry it into Bluebeam, in the line starting *Punch #…*.
- **Photos too:** a photo placed on the drawing takes the space it's in. A photo attached to a
  markup takes that markup's space. The space shows when you're asked to describe the photo,
  under the photo in the full-screen view, and in the files list (**Attachments**). In Bluebeam it's in the photo's
  comment (*Space: 4th floor › 401*) and in its camera icon's comment and file description.
- **While drawing:** the status bar shows the space under your pen or finger. After you place
  a markup, it says which space the markup went into.
- **Hiding child spaces:** in the Spaces list, tap the arrow **▾** of a floor, building or apartment to hide the spaces in it;
  it then says how many there are. **Children** over the list hides them all, and brings
  them back. It's only the list: the drawing, the matrix and Excel keep them all. Each drawing remembers it.
- **The tree:** the space list (**Space List**) shows the floors, the apartments in them, the rooms in those, and so
  on, with how many markups and punch items are in each. Tap one to go to it. Select a space (tap
  its outline or name) to rename it, change its level or color, or move its corners.
- **Changing a space's shape:** select it (tap its outline or name).
  - **A space of four corners** (square handles) is resized as a whole: drag a corner, and the one across from it stays
    while the two beside it follow. Dragged sideways, only its width changes; up or down, only its height. One tapped by
    hand a little off square is squared.
  - **It goes onto the walls:** each side you're moving catches the nearest line lying along it by itself, a wall or the
    side of another space that's shown, so you don't have to hit the corner. A dashed line shows what it caught.
  - **To move one corner by itself,** tap it, then **Move only this corner**, and drag it.
  - **With more corners,** drag any of them to move it. It lines up square with the corners beside it when it's close.
  - **To delete a point,** tap it, then **Delete point** beside it (or tap it twice, or press Delete).
  - **To add one,** tap the **+** in the middle of an edge, or drag it to pull the new corner where you want it.
  - Undo takes any of these back. Deleting and adding points works the same for polygons, areas, clouds and polylines.
  **View › Spaces on the drawing** hides or shows them on the drawing. Tapping inside a room never selects
  the room, so you can still pick what's drawn in it.
- Spaces are saved inside the PDF for PDFSmith, so they come back on any device. They aren't
  Bluebeam spaces, and Bluebeam doesn't show them.

## Completion matrix (before the punch list)

Use it to track what's installed in each space, such as grab bars in the bathrooms or cabinets in
the kitchens. When the work is nearly done, what's left becomes the punch list.

- **Set it up:** draw the spaces (see [Spaces](#spaces)), then mark up what you track and give it a
  **Subject**, as you would in Bluebeam's Tool Chest: a **Count** with the subject *Grab Bars* and a
  point on each grab bar, or a cloud or stamp with the subject *Cabinets* in each kitchen. Every
  point of a count is checked off on its own. Saving these as tools in the **Tool Chest** keeps the
  subjects the same everywhere.
- **Open it:** **Completion matrix** at the top of the space list on the left, or **Completion ›
  Completion matrix…**. **Completion › Matrix to Excel** saves the workbook without opening the matrix.
- **Open it at a markup:** tap the markup, then **Completion matrix** in the bar over it (on the PC, right-click it). The
  matrix opens on its trade, at its room, with its line lit up and ready to check off. With several selected, theirs are.
- **The order of the floors:** from the lowest up (Cellar, Ground, 2nd, 3rd… Roof). A floor whose name doesn't say where it is
  goes where its sheet is in the set: the *Mezzanine* of A-105 comes after the *4th Floor* of A-104. Each floor's
  apartments and rooms by name, whatever order you drew them in, with an upper level before a lower one beside it (a
  Project Building before a Building). **Order** on the strip (or tap the
  *Space* heading; also in the Spaces list) changes it: **Highest floor first**, **As on the sheets**, or
  **My own order** — drag a floor by ☰ (what's in it comes along) or use ▲ ▼; an apartment or room moves
  within its floor. The matrix, the Spaces list and Excel follow it. It's kept in the PDF, and Undo takes
  it back. A floor you rename keeps its place; one drawn later goes after the ones you put in order.
- **Reading it:** each place is named once, on a bar with its progress: *Building A › Cellar › 45 Oak  1/8 done · 13%*.
  Its rooms are under it, a row each, by their own names; an apartment's rooms are under the apartment. What the bar above
  says already is shown lighter, so each new floor or address stands out, and the bar stays at the top while you scroll its
  rooms. Tap any name (the building, the floor, the address, a room) for its page. A room on a demolition plan and a new
  one has two lines, **Demo** and **New**. Next to the spaces comes one column per subject (Type A, Cabinets, Grab Bars…), then
  **Done** with the row's percentage. Each cell shows *done / total*: green
  when all are done, amber when some are, red when none are. Totals are at the bottom and the
  overall count is at the top. Every room gets a row even with nothing in it yet, so nothing is
  missed. Markups that are in an apartment but not in one of its rooms are on a row *Not in a room* under it.
- **The line between the spaces and the items:** drag it left for more items on the screen, or right for longer room names
  (finger, Pencil or mouse; its grip is in the headings). It stays where you leave it on that device. Tap it twice to put
  it back.
- **One trade at a time:** a row of tabs over the matrix has a tab for each trade (**Windows 12/40**, **Light
  fixtures 3/356**, **Appliances**…). Tap one and only its items show, in only the rooms that have some; **… more
  spaces with nothing here** at the bottom shows the rest. **All trades** has them side by side, each under its name.
  - **Markups from a schedule sort themselves:** what you count from the Lighting Fixture Schedule is in *Light
    fixtures*, from the Window Schedule in *Windows*, from an Appliance Schedule in *Appliances*. A file made before
    is sorted when you open it.
  - **Everything else:** **Trades** lists each kind of item once. Tick them, tap
    their trade (or type one of your own), then **Save**. New markups with the same subject go in the same trade.
  - One item's trade can also be changed on its card (tap its column heading) or in Properties, for every one of
    that kind. With several markups selected, **Trade** in Properties changes just those.
  - A window *Type A* and a light *Type A* are two items, each with its own details, count and notes.
  - **Excel**, **Open items**, **Punch** and **Item** follow the tab you're on. The matrix opens on
    the tab you left. In Bluebeam, each markup's comment has its trade (*Trade: Windows*).
- **What your photos show (observations):** an observation written on a photo can be tracked too. Beside
  the photo, tap **Track in Completion matrix** under it. For many at once, tap **Observations** in the
  matrix (also **Completion › Photo observations to the matrix…** and the pin's Properties) and tick the ones
  to add, listed by apartment. Each goes in the room its pin is in, under its trade's column (marked with a camera),
  or a column you pick, such as *Cabinets*. A pin outside every space goes under *Not in a space* until
  you draw the space around it.
  - Check it off in the matrix or beside its photo; tap its picture in the matrix to see it full screen.
  - It stays on its photo: reword it or change its trade there, or in Bluebeam, and the matrix follows.
    **Take off** takes it out of the matrix and leaves it on the photo.
  - When everything on a pin is in the matrix and done, the pin is **Completed** in Bluebeam. Marking the
    pin Completed there checks off everything on it. Bluebeam shows one status for each pin, not for each observation.
  - **Punch open** makes a punch item with the observation's words, trade and photo. The matrix Excel lists
    each one, and the markup Excel's **Photos** and **By Trade** sheets show how many are completed.
- **Room finishes (floor, wall, base, ceiling):** off to start with. To track them, tick them at the end of **Columns…**;
  every room (a space with no spaces drawn inside it) then has one of each. (A file that already has some
  written in keeps those.) Tap the room to type each finish (for example *LVT-1*, *PT-1*, *4" rubber base*, *ACT-1*) and check
  it off when it's done. On iPad, type it or write it in the box with Apple Pencil (Scribble); it's saved
  when you leave the box or tap Return. Type a finish on the apartment and its rooms use it unless they have their
  own; it shows in italics. Type **N/A** when a room doesn't have one, and it's left out. The same
  boxes are in Properties when you select a space. In the matrix a finish shows red until it's
  checked off, and *—* means nothing has been typed yet.
- **Checking off:** tap a cell. A list of its items opens with a big check box each (a count's
  points show as *Grab Bars 1, 2…*, matching the numbers on the drawing), with its location. Tap a
  box to check it off, or use **✓ Check all** / **Clear**. Only the box checks it off: a tap on the item itself opens
  its own [notes and action items](#notes-and-action-items). Windows and fixtures marked one by one are numbered in their
  room, *Type A 1, Type A 2*, to tell them apart. Tap a room's name for [its page](#the-room-page-a-room-on-one-screen),
  or a column heading for that item in every room. **Undo** (or Ctrl+Z)
  takes back the last change. Each check-off records when it was made and who made it. On an iPad
  held upright, the list slides up from the bottom.
- **On the drawing:** done items get a green ✓; on a count, each checked point gets one. With a
  markup selected, Properties shows a **Completed** box to tap. For a count, it shows numbered
  buttons, one per point. **Show** in the list goes to the item on the drawing (a ring pulses on
  it), and **Back to Completion** returns you to the matrix.
- **Narrowing it:** **Find a space…** filters the rows. **Not done** / **Done** show only the spaces
  with work left, or only the finished ones. **Columns…** chooses which subjects (and room finishes) are
  tracked. Notes and measurements (Pen, Text Box, Length…) start hidden.
- **Excel:** **Excel** writes *<file>-completion.xlsx* with what's on screen. The **Completion**
  sheet has a column per level, the location, then the matrix
  with colored cells, done and total, and % complete. The **Items** sheet has every item, with a column
  per level, its trade, location, status, completed date, who checked it off, sheet and punch number, and
  its notes. **Notes & Actions** lists every note and action item. On a trade's tab, all of it is that
  trade's only (*<file>-completion-windows.xlsx*).
- **Starting the punch list:** **Punch** makes a punch item for everything shown
  that isn't done, at its spot on the drawing and with its location. It asks for a description (e.g.
  *Not installed*) and a trade. A point of a count gets its own numbered pin, and a room's floor,
  wall, base or ceiling gets a pin in the middle of the room; any other markup joins the list itself. Items already on the punch list are skipped, so you can run it again
  later. The cell list has **Punch** for just those items.

### Room checklists: written once, on every room

**Room checklists…** in the matrix (also **Completion › Room checklists…**) has what's to be done in each *kind* of
room. Pick **Kitchen**, write its tasks, and they're on the list of every kitchen, and of the ones drawn later.

- **The kinds** come from your spaces: **Every Apartment** (what's done once in each), then the rooms by their names
  (*Kitchen*, *Bathroom*, *Bedroom* with Bedroom 1 and 2 in it), then the floors and other levels.
- **Adding tasks:** type one and tap Return, or paste a list: a task for each line. **Common ones** to tap (or **Add
  all**) are under it. Each gets a **trade**, guessed from its words and changed beside it.
- **A room that doesn't have it:** the button with **All 24** lists the rooms to untick (then **23 of 24**), or tap
  **N/A** beside the task on the room's page. **Put back** there undoes it.
- **In the matrix** a task counts under its trade (marked with a box), beside what's marked up and what the photos show. Check it
  off in one room and only that room's is done, with the date and your name. It takes notes and action items, and it's in
  the punch list, the open items report, the contractor lists, weekly progress and Excel (*Checklist*) like the rest.
- **On the next job:** the window offers the checklists you wrote last (**Use them**).
- They're kept in the PDF. Changed on the iPad and the PC at once, the two are put together.

### The room page: a room on one screen

Tap a **room's name** in the matrix. Its page has everything about it:

- **To do:** its checklist, what's marked up in it, what its photos show and its finishes, with a big box to check off
  each. One you check off stays in place while you're there, in case it was a slip; after that it's folded into **✓ Done**.
- **Where it is:** the room on its sheet, with a dot on each item (orange: open, green: done). Tap it to go there.
- **Photos:** all of them, the latest first. **＋ Photo** takes some and pins them in the room.
- **Notes and action items**, and the **products** in it: how many or how much, approved or not, on site when, and
  **Details…**. **＋ Mark up something else here** has the other things you track, with their tools.
- **‹ ›** go to the room before it and the next one; **Esc** or **‹ Completion** goes back to the matrix.
- **A whole apartment, or a floor:** tap its name at the top of the page, in a room's row or over the floor's rows. It has
  everything in it, room by room, with how far along each is. Tap a room for its own page.
- **From the drawing:** select a space and tap **Open its page** in Properties, use **Spaces › Room page**, or tap **›**
  beside it in the Spaces list. **‹ Drawing** takes you back.

Tapping a cell or a column heading still opens its list beside the matrix.

### Notes and action items

Write what you need to remember or get done, right where it belongs. Each one is stamped with the date, the time and
your name.

- **On one item:** in the matrix, tap the item in a list (not its box). It opens with what's written on it and
  **＋ Note** and **＋ Action item** for that one only, so each window of a takeoff has its own.
- **On more than one:** tap a room, a cell or a column heading for **＋ Note** and
  **＋ Action item** on the room, on that item in the room, or on every one of that item. Select a markup or a space on
  the drawing and the same box is in Properties.
- **Note or Action item:** one switch. Type it, or tap the microphone and say it. An action item can have who does it
  and a due date.
- **Done:** tap the box beside an action item. It keeps when it was done and by whom; tap again to undo.
- **To change or delete one,** tap it. It keeps the time it was first written and says when it was changed.
- **In the matrix,** a number on a cell, a room or a column is how many action items are open there, red when one is
  overdue. A gray dot is a note.
- **Action items** lists all of them for the trade you're on: overdue first, then by due date. **Notes** is beside it.
  **Show** goes to the item.
- **Excel** has a **Notes & Actions** sheet, and each item's notes are in the last column of **Items**. The **Open items
  report** lists the action items still to do, and each item's notes under its description (**What to show** turns
  them off).
- They're saved in the PDF, so your other devices have them. Bluebeam doesn't show them. A copied markup starts
  with none.

### Completion report and picture report

Everything on the completion list, done or still open, for the owner, the architect or the next meeting. Open it with
**Report** in the matrix, or **Completion › Completion report…**. **Completion | Pictures** at the top
switches between the two; an item has the same number on both.

- **Completion report:** the first page says how many items are done and what's overdue or ready to check, lists the action
  items (the first due on top), and shows the progress by trade and by building (or by floor). Then come the items, space by
  space under a dark bar with how many are done: what it is, its contractor, how many of them are done (*5 of 6*), its status and
  its notes with their dates. In each space, what's open is first.
- **Picture report:** the same items with their pictures, two across, before and after side by side.
- **Status:** *Overdue* (an action item on it is past its day), *Ready to check* (its contractor says it's done), *Open* or
  *Complete*, always in words as well as color.
- **For** makes it for one trade or one contractor, with the same numbers. **Spaces** is the order of the floors, apartments
  and rooms, and **Logo and names…** is what's at the top.
- It has everything, whatever tab or search the matrix is on. What it leaves out (a column you hid, for example) is said above
  the pages.

#### Sign-off

The owner or the super signs for a room, an apartment or a floor, on the iPad:

1. Open its page and tap **Sign off…** (or **Completion › Sign off a space…**).
2. The list is on the left, with what's still open on top. Pick who's signing, type their name, and have them sign in the box
   with the Pencil, a finger or the mouse. Tap **Sign**.

- The **signed page** has what was on the list at that moment, the signature, the name and the time. It's at the end of the
  Completion Report; **Signed page…** on the room's page prints it alone. Two people who sign the same list are on one page.
- Work goes on after it's signed: the signed page stays as it was, and the room's page says when the list has changed since.
- **Remove** takes a signature off (it asks first, and Undo puts it back). A floor's page shows the rooms signed inside it.
- Signatures are saved in the PDF, so your other devices have them. It's a drawn signature with a name and a time, like one on
  paper; it isn't a certificate-based digital signature.

### Open items report

A printed report of what's still open on the completion list, with its photos and what you wrote about them. Open it with
**Open items** in the matrix, or **Completion › Open items report…**.
Finished items are left out.

- **Photo log:** a summary by trade and floor, then up to three items to a page: a large photo, what needs to be done, the
  room, the sheet, how long it's been open, and its spot on the plan. Each apartment is its own section, under a dark bar
  with its floor, its name and how many items it has open (*3rd Floor › 3F*); one that runs onto the next page starts
  there with *continued*. In another order, the sections are the trades, contractors or sheets.
- **By trade:** a sheet for each trade, with a box to check off, a date and initials for each item, and a line to sign.
  **For** picks one trade or one contractor, to send only theirs.
- **Order:** **Spaces, in your order** follows the matrix, the same as its Excel: the floors, apartments and rooms in the
  order you set. **Spaces** changes it right there (lowest first, highest first, as on the sheets, or your own order). Or choose
  **Trade**, **Contractor**, **Oldest first** or **Sheet**.
- **What to show:** tick what's printed: item number, trade, contractor, location, description, spot on the plan, sheet,
  date added, days open, punch number, the summary table and the names at the top; on the trade sheets, the check box, date
  and initials, and the signature lines. Kept on this device.
- **Logo and names…:** your logo and a line under it, the project's name and who it's from. Kept on this device.
- Photos are printed whole, with the markups you drew on them, and a long description is never cut short. If something
  open isn't in the report (it has no photo, it's hidden in the matrix, or its description isn't in the matrix yet), the
  preview says so. The matrix's search and phase apply here too: search for *4th* and it prints that floor.
- **Save PDF**, or **Print…** (on iPad and iPhone: **Share / Print…**).

#### One list per contractor

**Completion › One list per contractor…** (or **One per contractor…** on the report) makes a PDF for each contractor, with
everything still open that's theirs: the items with photos, the ones without (by room, with a box to tick), their open
punch items, and their action items with the days they're due. They can tick what's done on it and send it back (below).

- **Share** (iPad, iPhone) sends one straight to Mail or Messages; **Save PDF** on a computer. **Share all** sends them
  together. In the Windows app, **Save all…** asks for a folder once and puts them all in it; in a browser it's one zip.
- Tap a name to see its list first. The lists look the way the Open items report is set: its layout, logo and what shows.
- **Complete by:** a day you pick, printed at the top of every list. Leave it empty for none.
- **No contractor yet** is what nobody has. **Fill in…** asks who does each trade, once: everything of that trade that
  doesn't say goes on their list, new items too. A contractor written on an item itself always comes first.

#### Lists that come back

Every item on a contractor's list has a box to tick and a line for a note. They tick what's done right on the PDF, on their
phone or computer, in whatever they open PDFs with, save it and send it back. Drawing over the box works too.

- **Open the PDF they sent back** like any other, drop it on the window, or use **Open returned lists…** in One list per
  contractor (several at once). It doesn't open as a drawing: what they ticked goes on the items, in the drawing it's from.
  If that drawing isn't open, it offers to open it. **See the PDF** shows what they sent.
- **They say it's done; you decide.** The items stay open until you've looked. **To check** in the Completion matrix lists
  them by contractor, with their notes. Tap one to see it on the drawing, then **✓ Done** or **Not done**. For *Not done*,
  write what's left if you like: it's printed on their next list. **✓ All done** takes a contractor's whole list. **Undo**
  takes it back.
- Until then they're marked **?** on the drawing and in the matrix, *To check* in Excel and in the Open items report, and
  their punch items are *Ready for review*. They're left off that contractor's next list, which says how many are being checked.
- A note without a tick is kept as a note on the item. The same list opened twice adds nothing twice.
- A list they printed and ticked by hand, then scanned, has no boxes to read: check those off in the matrix. To send lists
  without the boxes, untick **Boxes to tick on the PDF and send back** under **What to show** on the report.

#### Before and after photos

- **On an item's photo:** the **After photo** button adds one of the finished work, at any time. If the item is still
  open, **✓ Mark it done** checks it off. Checking an item off doesn't ask for a photo. **Before | After** at the top of a photo says which it is, and changes it.
- **Completion › Before and after photos…** makes the report: each finished item with its two photos side by side, their
  days, and the day it was completed. Put it in order by space, trade, contractor, date or sheet, for everyone or for one
  trade or contractor. A finished item with no after photo is left out, and the bar says how many there are.
- After photos aren't printed in the Open items report. They're saved in the PDF with the others: in Bluebeam, the photo's
  note says *after the work*.

#### Weekly progress

**Completion › Weekly progress…** is a page to print or send: how much is complete, what got done this week, and a line of the
weeks before it. Then a bar for each floor and each trade (finished before, finished this week, still open), and a list of
what **hasn't had anything finished in two weeks or more**.

- Every item says when it was put on the list and when it was checked off, so the weeks before you had this are there too:
  pick one under **Week**. A week is Monday to Sunday.
- It counts everything in the Completion matrix, whatever the matrix is showing at the time, except its hidden columns.

### Item details: specification, submittal, approval, RFI, delivery

Every item you track can hold what you'd keep in a procurement log:

| Field | For example |
| --- | --- |
| Specification / description | *Merillat Classic, maple, Spice finish; soft-close hinges* |
| Submittal # and approval | *06 41 00-001* — Not submitted, Submitted, Approved, Approved as noted, Revise & resubmit or Rejected |
| RFI # | *045* |
| Ordered, arrived on site | dates (installed is the check-off) |
| Notes | supplier, lead time, delivery ticket… |

- **For every one of an item:** tap the item's column heading in the matrix (e.g. *Cabinets*). The
  card at the top shows its details: tap **Add details…** / **Edit details…**, or **Arrived
  today** when the delivery comes in. The heading then shows the approval (*As noted*,
  *Revise*…) and the delivery date (12/3) at a glance.
- **Just one that differs:** select it on the drawing; Properties shows its **Item details**.
  **Just this one…** sets only what differs (say, one apartment's cabinets arriving later, or their
  own RFI) and the rest comes from the item. **Arrived today** there marks just that one. The
  matrix list shows *This one: RFI 052 · On site 12/5* under it.
- **Room finishes too, if you track them:** a floor, wall, base or ceiling finish (*LVT-1*, *PT-1*, *ACT-1*…) can have the same details: tap
  the room, then **Add details for LVT-1…** under the finish, or tap the finish's column heading.
- **Excel:** the completion workbook adds an **Item Details** sheet (one row per item and finish,
  with its details, how many there are, how many are done, and % complete), and every row of the
  **Items** sheet has its details. The markup summary (**Export to Excel**) gets the same columns.
- **In Bluebeam:** the details are the last line of each markup's comment, for example
  *Spec: … · Submittal: 06 41 00-001 · Approval: Approved as noted · RFI: 045 · On site: 2026-12-03*,
  so they show in Bluebeam's markups list. Change that line in Bluebeam (a new approval, an
  arrival date) and PDFSmith reads it back for that markup. A markup drawn in Bluebeam whose
  comment ends with such a line, for example *Submittal: 99 · Approval: Rejected*, gets those
  details too.

### Phases: the order the work goes in

Put each item in a phase, such as *Rough-in, Drywall, Finishes, Trim-out* or *Phase 1, Phase 2*,
then sort the matrix by phase.

- **Set up the phases:** **Phase** on the matrix's strip → **Set up phases…** (later **Edit
  phases…**). Type one phase per line, in the order the work happens.
  - Typing over a phase in its place renames it for every item in it.
  - Changing the order of the lines reorders the columns.
  - Taking a phase off the list leaves its items with no phase.
- **Put an item in a phase:** tap the item's column heading. The **Phase** menu is at the top of
  its card; **＋ New phase…** adds one on the spot. **＋ Item** and **Edit details…** have a
  **Phase** box too: pick a phase or type a new one. Floor, wall, base and ceiling finishes can be
  in a phase too.
- **Sort by phase:** **By phase** groups the columns phase by phase, in the order of the list,
  with items that have no phase last. A row above the headings shows each phase with its
  progress (*Finishes 12/40 · 30%*), and a line marks where each phase starts. **A–Z** goes back
  to the usual order and shows each item's phase above its name. The matrix sorts by phase on its
  own once items have phases, and remembers your choice.
- **One phase at a time:** pick a phase in the **Phases** menu (or tap it in the row of phases;
  tap it again for all of them). Only its items show, and every room's progress counts just that
  phase. **No phase** shows the items not in one yet.
- **A room's Mark up list** goes phase by phase too.
- **Excel:** the Completion sheet has the phases above their columns, in the order you sorted, and
  its title names the phase you're showing. **Item Details**, **Items** and the markup summary get a
  **Phase** column, ready to sort or filter.
- **In the PDF and Bluebeam:** the phases are saved in the PDF with the item details, so another
  iPad gets them too. *Phase: Finishes* leads the line Bluebeam shows in each markup's comment. A
  markup drawn in Bluebeam whose comment ends with *Phase: Rough-in* puts its item in Rough-in,
  unless that item already has a phase.

### Quantities from the drawing (EA, SF, LF)

Each item can take its quantity from what you draw for it: a **count** (EA), an **area** (SF) or a
**length** (LF), measured at the sheet's scale.

- **Start in the matrix:** **＋ Item** adds a product (say *LVT-1*, *Wall tile WT-2*, *Grab Bars*)
  with how it's measured and its details; it becomes a column straight away. Its card (tap its
  column heading) has buttons for marking it up: **⬠ Area** (polygon) and **▭ Rectangle** for SF,
  **〰 Polylength** and **⟋ Length** for LF, **✚ Count** for EA. Tap one and the plan opens with that
  measuring tool, named after the item and in its color; from a room's list the room fills the screen.
  After each markup a note says what it added and the new total. The bar at the top shows the
  item, how much is drawn and the scale; **✓ Done** ends it and **Back to Completion** returns.
- **Or start with the markup:** draw an area, length or count and give it the item's name as its
  **Subject** (in Properties, or with a Tool Chest tool). It shows up in the matrix with its
  quantity.
- **Room finishes, if you track them:** in a room's list, each finish has **Measure**: an area for floors and ceilings, a
  polylength for base and walls. What you draw with the finish's name (*LVT-1*) shows in that room's
  finish cell, for example *LVT-1 · 120 SF*, instead of as a column of its own.
- **The scale first:** square and linear feet need the sheet's scale. If a sheet is still at actual
  size (1:1), you're asked to pick the scale printed on it or to calibrate on a dimension you know;
  after calibrating you go straight on to measuring.
- **Where quantities show:** the cells (*45 / 120 SF*, installed / drawn), the column headings and
  totals, the item's card (*1,250 SF drawn · 480 SF installed*), Properties (*This one: 120 SF ·
  LVT-1 in all: 1,250 SF*), and Excel: **Quantity**, **Unit** and **Installed** on the Item Details
  sheet, and **Quantity** and **Unit** on every row of the Items sheet. *Installed* counts what's
  been checked off: a room's finish, or each markup.
- **In Bluebeam:** they're ordinary Bluebeam measurements (Area, Polylength, Count) with the scale
  and the item's name as their subject, so Bluebeam's markups list and summary show the same
  quantities.

### Marking up room by room

- **The rooms show while you mark up:** while you mark up an item from the matrix, every space
  shows on the plan with its name, so you can see which room you're in. They hide again when you
  tap **✓ Done**.
- **Pick the room on the plan:** the bar at the top has **Pick room**. Tap it, then tap the
  room. The room gets an orange outline and fills the screen, and the bar shows its name and how
  much of the item is in it (*401 Kitchen · 120 SF*). Tap the room's name in the bar to pick
  another one. A tap outside the rooms picks the floor (the space there); **Esc** stops picking.
- **Or pick it in the matrix:** a room's page (tap the room's name) has its **Products**:
  each item you track that's in it, how much of it is drawn there, and its tools (⬠ Area, ▭ Rectangle,
  ✚ Count…). **＋ Mark up something else here** has the ones that aren't in it yet. An empty cell shows **＋**; tap it to open that item in that room and mark it up
  from there. Either way the plan opens on that room. **Show on plan** shows the room itself.
- **What's here:** **What's here** in the bar shows everything already marked up in the room,
  including materials that are hidden elsewhere, so you can see what you've done. The same switch
  is on the room's page (**Show what's marked up here**) and in Properties when a
  space is selected. It includes the spaces inside the room (a closet in a bedroom) and stays on
  until you turn it off; the **Materials** switch turns it off for every room at once.
- **View › What's Here** works any time, not only while marking up an item:
  - Tap it, then tap rooms on the plan. The rooms show while you pick. Each room you tap shows
    everything marked up in it and gets an orange outline; tap a room again to hide it.
  - The bar at the bottom counts the rooms shown. **Hide all** turns them all off; **✓ Done** (or
    **Esc**) stops picking, and what's shown stays shown.
  - With a space selected, it switches that space at once. The button stays lit while any room is
    shown.
- After each markup, the note says where it was counted: *LVT-1: +48 SF in 401 Kitchen — 1,250 SF
  in all*. Marking up an item keeps its tool until **✓ Done**, even with Repeat Tool off.

### A material's look, and showing or hiding materials and spaces

- **Style:** each material has one look: color, fill (on or off, its color and opacity), line
  weight, solid or dashed, and opacity. Set it in the matrix: tap the item's column heading, then
  **Style…**. Every markup of it changes, and so do the next ones you draw. While you mark an
  item up, Properties *is* that item's style, so changing a color or line weight there changes all
  of it. You can also style one markup in Properties and tap **Use this style for all** in its
  Item details. **＋ Item** asks for its color straight away. Undo works on all of these.
- **Hidden until you show them:** markups drawn for materials (counts, areas and lengths named
  after an item) and spaces stay hidden, so the plan stays clean. One tap shows them:
  **Materials** and **Spaces on the drawing** in the View menu, the same two switches at the
  top of the matrix, and **Shown** over the Spaces list. They also show on their own while you
  work with them: an item while you're marking it up, spaces while you draw one, and any markup
  or space while it's selected (picked in the markups list, the matrix or the Spaces list). Hidden
  markups can't be tapped by accident and nothing snaps to them.
- **One material, or one markup:** in the matrix, tap a material's column heading, then **Shown** or **Hidden** on its
  strip: it shows or hides just that material. In a list, tap a markup, then **Hide**, for just that one; Properties has
  **Hide this one** too.
- **Printing:** the print preview of the drawing prints what's shown. Saving and Bluebeam keep
  every markup; hiding is only how PDFSmith shows the plan.

**In Bluebeam:** a check-off is Bluebeam's **Completed** status, with its date and name, so the
Status column of Bluebeam's markups list shows the same thing. Each point of a count is its own
markup in Bluebeam with its own status. If someone sets a markup to *Completed* in Bluebeam, or
sets a count point back to *None*, PDFSmith shows that when the PDF comes back. The finishes are
saved inside the PDF with the spaces, for PDFSmith; Bluebeam doesn't show them.

## Scheduling Studio: who gives access, and when

**Completion › Scheduling Studio…** (or the button on the start screen) is a board of your buildings and apartments, the days you
have open, and a record of every change with its reason.

**It's linked to the drawing set that's open.** Open a set, then the studio: the apartments drawn as spaces are on the board
already, by address and floor, with nothing to start or bring in. It follows the drawing from then on: an apartment you draw later
comes in, one you rename is renamed, and one you delete goes, unless something was entered for it. Take one off the board and it
stays off (**Add places** brings it back). Nothing is kept until you enter something. If you have a schedule in a file of its own
with the same apartments, a line at the top offers to use it for this set; its file stays as it was. With no drawing open, it asks
which set first.

**Other ways to start**

- **Bring in an Excel schedule**: a tab for each building with its apartments in a grid (rows are floors), what each one says
  (`1B  Scheduled 3.1.27 - 8AM  212-555-0101`) and the colors of its legend. An *Available Dates* tab gives the open days. A plain
  list with headings (Building, Apartment, Status, Date, Time, Phone, Notes) works too. With a drawing open, its apartments are
  matched to the drawing's by building and name, and the ones it lacks are added.
- **Start a new one**: type the building, its floors (`1-6`) and its apartments (`A-F`).

**Board.** A tab for each building, a row for each floor. Tap an apartment, tap its day on the calendar and a time, **Save**. Open
days stand out in green, and a number says how many are in that day already; **Several days** takes the first and the last. The colors are:
not scheduled, asked super, scheduled, ongoing, complete, problem. *Done?* in red is a day that has passed. **Select several**
sets many at once, a whole floor or a whole building.

**When something already set changes, it asks why** (tenant asked to change, no one home, and so on, with a note). It can't be
saved without the reason. **Undo** takes back a slip.

**Checklist**, beside the day: what's to be done in that apartment, by trade, each with a box for **Done** and one for
**Approved**. The scopes are the apartment's items in the Completion tracker (its windows, light fixtures and so on, Demo and New
apart). Ticking one done ticks it in the tracker and on the drawing too, and the other way round. The trade's own boxes tick all of
it. Write who approves in **Approved by**; the name and the day are kept with each one, and taking an approval back asks why.
**Add a scope** puts in anything that isn't on the drawing, in every apartment or only that one. With **Select several**, a trade
can be approved in many apartments at once. On the board each apartment says how far along each trade is (✓ done, ✓✓ approved);
**Every trade** picks one trade to follow across the building.

**Days.** Every open day with its times and who is in each. Tap an apartment and then a time, or pull it there with the mouse.
**Open days** adds them, a week or a month at a time.

**Record.** Every change: what it was, what it is now, why, who gave the access, who changed it and when. Search it by apartment,
building or reason. Nothing in it is edited or taken out later (only **Undo**, right after a slip, takes its line back).

**Ask the super.** Pick the building: the message lists the apartments with no day yet and the times still open. Copy it, text it
or send it; they're then marked *Asked super*. When the super answers, put in the day each tenant gave.

**Phases.** Each phase has a board of its own: windows first, then the painting.

**Print** makes a page for each building, the days ahead for the crew, and the checklist and the record if you want them. **Excel** makes a file laid
out the same way, which can be brought back in. Both are named by the day, the project and what the schedule is for:
*2026.12.28 - 45 Oak - Window Replacement Schedule*. **Project** and **Schedule** are at the top of each window, with the name the
file gets; write them once and they're kept with the schedule.

**Where it's kept.** In the PDF that's open. Started with no drawing open, it gets a PDF of its own; save that in OneDrive to use it
on your tablet and your PC (changes from both are put together). Opening that file opens the studio.

> The schedule has tenants' phone numbers in it, so **anyone you send that PDF to has them too**. Flattened copies and printed
> reports of the drawing don't carry the schedule. **Print** in the studio has a box to leave the phone numbers out.

## Subcontractor Studio: the team, their scope, and what to pay them

**Completion › Subcontractor Studio…** (or the button on the start screen) keeps your subcontractors, what each one has to do, their
contract and their reqs (applications for payment), and makes your own G702 and G703 for the owner.

**It's linked to the drawing set that's open.** Open a set, then the studio: its team comes up, or a new one with the set's trades
and schedules is there to fill in (closed with nothing entered, nothing is left of it). What the Completion tracker shows is done on
the drawing goes to the team by itself, also when you open the subs' file on its own. If the set is part of a job you have already,
a line at the top puts it in that team. With no drawing open, it asks which set first.

**Team.** A card for each trade on the drawings. Tap one to pick its sub: the company, contact, contract amount and retainage. Or
**Bring in Excel**, a list with headings (Trade, Company, Contact, Phone, Email, Contract).

**Schedules.** Every schedule read from the drawings, and who has it. **Furnish**, **Install** and **Remove old** can each be a
different sub, or *Owner*, *Our own crew* or *Not needed*. What nobody has stands out until someone does.

**A sub** has three pages:

- **Scope**: sections and lines, each marked Y, N or N/A, with comments. **From the drawings** writes it from their schedules.
  **Bring in my SOW** reads a Scope of Work workbook, and **Make the SOW** makes one.
- **SOV**: their schedule of values, typed, brought in from Excel, or started **From schedules**. Each line can be tied to what the
  tracker counts (*Type A, install* to the Type A windows). *Billed before* is for a job that's under way.
- **Reqs**: **Bring in their req**, the PDF or Excel they sent. Its amounts go on their lines next to **what's actually done**. A
  line that bills for more than is done stands out and is cut to what's done; tap the count to see which apartments are left, or give
  what they asked. A scan can't be read: it's kept, and you type its amounts. **Send it back** makes a page for the sub: what was
  approved, and why. **Approve** keeps it as it is, **Mark paid** takes the check number.

**Sub reqs** is the pay list: what each one asks, what you pay, the retainage held, the papers that are missing (signed req, lien
waiver, insurance) and the day to pay by. **Ask for it** writes the message to a sub whose req isn't in.

**Our G703.** Your own schedule of values with the owner (from Excel, or **From the subs**), each line made of the subs' lines
under it. It bills the same share of your value as they have approved; until a sub's req is settled, its lines use the tracker.
Any amount can be typed over. **Print G703** makes the cover (G702 format) and the continuation sheet (G703 format); **Excel** has
them with their formulas. **Mark as sent** keeps it as it went out, and the next one starts from it.

> The layout is the usual one, but it isn't the AIA's own form. If your contract asks for that form, copy the amounts into it.
> The certification wording is yours to type in **The job**.

**Where it's kept.** In a PDF of its own, never in the drawing's, so sending a drawing never shows a contract or a payment. **Save**
it in OneDrive to use it on your tablet and your PC (changes from both are put together). Opening that file opens the studio.
The drawing keeps only the name of its team, so another device can tell: it says which file the subs are in, and once you've opened
that file there, they're linked on that device too. A flattened copy leaves the name out.

## Punch list

- **New item:** tap **Punch** (the pin on the right, or Shift+O), then tap the spot that needs
  fixing. A short form opens. Tap **Take or choose a photo** (add more if you like), type the
  description and the trade (optional), and tap **Add punch item**. The location fills in from the
  spaces, such as *Room 401 Bedroom Closet*. Change it if you like; left as it is, it follows the
  pin if you move it to another room. A
  numbered pin goes on the drawing, colored by status: red for Open, orange for Ready for
  review, green for Closed. The Punch tool stays on for the next item, as long as Repeat Tool is
  on.
- **Any markup on the list:** select a cloud, a photo or a dimension, for example, and tap
  **Add to punch list** in Properties. It gets the next number, shown on its corner.
- **Updating:** tap an item, on the drawing or in the **Punch** panel, and change its **Status**,
  **Trade** or **Location** in Properties. The description is the Description box. Closing an item
  records the date. To add photos later, tap **Add photo**.
- **Punch list** (**Punch** on the left, or **Completion › Punch list**): every item with its photo, number, status and trade, filtered by
  All, Open, Ready or Closed. Tap a row to go to the item, or its photo to view it.
- **While viewing a photo:** the panel under it shows the item's number, **Open / Ready for
  review / Closed**, trade, location and description. Change them right there, or tap **Add
  to punch list** for a markup that isn't on the list yet. **☰ Punch list** opens the whole list
  beside the photo; tap an item to see its photos. **Add photo** adds another photo to the
  item.
- **Marking up a photo:** in the full-screen view, tap **Markup**. Draw with the pen, arrow,
  circle, box or text tools, pick a color and line weight, and use **Undo** if needed. **Save** puts the
  marked-up photo everywhere the photo goes: the PDF and Bluebeam, the punch list, Excel and the
  PDF report. The original photo is kept on this iPad, so tapping **Markup** again lets you change
  or remove the markups. Removing all of them brings the original back.
- **Items on the completion list** have a report of their own: see [Open items report](#open-items-report).
- **PDF with print preview:** **PDF** in the Punch panel (or **Completion › Punch list PDF…**) opens a print
  preview of the punch list report. Each item shows its number, status, trade, location, sheet,
  description, dates, its photo(s) and a view of where it is on the drawing. Choose which statuses
  to include, all photos or only the first, and whether to show the location. Then **Save PDF**, or
  **Print…** (on iPad: **Share / Print…**, which also saves to Files or sends by Mail or Teams).
  **File › Print / PDF…** does the same for the drawing with its markups.
- **Export Excel:** builds *<file>-punch-list.xlsx*. The **Punch List** sheet has number, status
  (colored), description, trade, location, sheet, page, a **photo** in each row, number of photos,
  created date and author, closed date, photo files and photo descriptions. The **By Trade** sheet
  counts open, ready and closed items per trade. On iPad it opens the share sheet (Files,
  OneDrive, Mail, Teams).

**In Bluebeam:** pins are numbered markups that look the same as in PDFSmith. Each item's comment
starts with a line such as *Punch #12 · Open · Trade: Drywall · Contractor: Tindel · Location: Room 401 Bedroom Closet ·
Floor: 4th floor*, followed by the description, so the punch details show in Bluebeam's markups list. Photos are the camera icons
beside each item. If someone changes that first line in Bluebeam, for example *Open* to *Closed*,
PDFSmith picks up the change when the PDF comes back.

## Page labels and bookmarks

Both work as they do in Bluebeam and are saved in the PDF, so Bluebeam (and Acrobat) show the same
labels and bookmarks, and the ones a PDF already has show up in PDFSmith.

**Page labels** are sheet numbers such as *A-101* instead of 1, 2, 3. They show on the thumbnails,
next to the page box at the bottom (*Page 3 / 6 A-103*), above each page, and in the markups list,
the punch list and every export. Open them with **Labels…** in the Pages panel, or
**Document › Page labels…**:

- **A range of pages:** choose all pages, this page, or *From … to …*, then a numbering style
  (1, 2, 3 · i, ii, iii · I, II, III · a, b, c · A, B, C, or none), a prefix and the first number.
  *A-* from *101* labels the pages A-101, A-102, A-103…; the preview shows what you'll get.
- **From the title block:** tap **From the title block…** and drag a box around the sheet number
  on the page. PDFSmith reads the text in that box on every page, including text turned sideways,
  and lists what it found so you can check and fix it before applying. Scanned sheets are
  [read](#reading-scanned-sheets) first, by themselves.
- **Page by page:** every page in a list to type or fix (*COVER*, *A-101*…). An empty box goes back
  to the page number. **Reset to 1, 2, 3** removes the labels.
- Deleting, moving or inserting pages keeps each label with its sheet, and an appended PDF brings its own
  labels (and bookmarks). Undo works on labels.

**Bookmarks** have their own panel on the left, under Pages.
Tap one to go to its page (and the spot it was made at). Each shows its whole name, on as many lines
as it takes. Its page shows beside it (*A-101*), or under it when that's long
(*G-002.00 - ACCESSIBILITY NOTES & DIAGRAMS*), and isn't repeated when the name already starts with
it. The buttons along the top:

- **＋ Add bookmark** adds a bookmark for the page you're on, at the spot you're looking at, after the selected
  one. **✎** renames it or changes where it goes (another page, or the spot you're looking at now);
  double-clicking a bookmark does the same. **Delete** removes it, and asks first if there are
  bookmarks inside it.
- **↑ ↓** move it up and down. **⇥** puts it inside the one above (a group like *Architectural*),
  **⇤** takes it back out. **▸ / ▾** fold a group.
- **Create…** makes one bookmark per page, titled with its page label, or with the text in a box
  you draw on the title block (the sheet title), optionally after the label: *A-101 - FIRST FLOOR
  PLAN*. (**Auto Sheets** does both at once; see below.) They replace the bookmarks there are; Undo brings those back.
- Deleting a page removes its bookmark (any bookmarks inside it move up a level), and the others
  still go to their sheets.

Labels and bookmarks you change are kept with the drawing in the browser until you save, then
written into the PDF. If you don't change them, the PDF's own stay exactly as they were.

## Auto Sheets: labels, bookmarks and links in one click

**Document › Auto Sheets…** (also **Auto** in the Pages and Bookmarks panels)
does what Bluebeam takes three steps for: page labels from the title block, Create Bookmarks, and
Batch Link. It reads every sheet, then shows you **the review**: the index and the hyperlinks it
found, to check and fix. Nothing changes until you **Apply** (see
[The review](#the-review-check-the-index-and-the-links-before-anything-changes)). It makes:

- **Page labels.** Each sheet's number, then its name: *A-200.00 - North Elevation*. They show on
  the thumbnails, in the page box and above each page, and Bluebeam shows them too.
  - The number is the big *A-200.00* where the title block keeps it, in the same place on every
    sheet (beside *SHEET NO.* if there's one). A sheet number in the drawing index or in a note
    isn't taken for the sheet's own, nor a number on every sheet (the project's).
  - The name is the sheet title next to it in the title block, on two or three lines too. Text
    that's on every sheet (the firm, the project, the date) isn't taken for it.
  - Names written in capitals on the drawing (*NORTH ELEVATION*) come out in Title Case (*North
    Elevation*). Short words stay small (*Sections and Wall Types*), and acronyms, numbers and
    letters stay as they are (*MEP*, *RCP*, *1st*, *Stair A*, *Phase II*).
  - When most sheets are numbered with a *.00* (*A-200.00*) and one title block leaves it off
    (*A-200*), that sheet gets it too (*A-200.00*), so the whole set reads the same. The review
    says which (*A-200 → A-200.00*) and marks its box. The same goes for *.0* or *.000*.
  - A page with no number (a notes page, a scan) keeps the label it had.
- **Bookmarks.** One per sheet, named exactly like its label: *A-200.00 - North Elevation*. They
  replace the bookmarks there were.
- **Links.** Every place a drawing names another sheet of the set becomes a link to it:
  - a detail or section bubble (*3* over *A-501*; the link takes in the whole bubble);
  - a reference like *1/A-301*, *SIM. 2/A-501*, *DETAIL 3/A-501* or *SEE A-201*; a list of them (*A-403,A-803*) is a link
    for each sheet;
  - each sheet in the drawing index on the cover.

  A callout that leaves off the *.00* (*3/A-501*) still links to *A-501.00*, and *A501* to
  *A-501*. A sheet that isn't in the set (*M-101*) gets no link, and neither does a sheet's own
  number. Neither does a spot that already has a link in the PDF.

### The review: check the index and the links before anything changes

When Auto Sheets has read the set, the review opens over the drawing with three tabs.

**Index:** one row per page.

- What was read on its title block, as a picture: the number, and the name. Next to each, a box
  with it to fix.
- How its label and bookmark will read (*A-101 - First Floor Plan*), and *now labeled 2* when that
  changes. It updates as you type.
- What needs a look is flagged:
  - a page with no number read;
  - two pages with the same number;
  - a number given its *.00* to match the set.
- Above the rows:
  - **Page labels** as *number - name* or *number only* (the bookmarks always read *A-200.00 -
    North Elevation*);
  - **Bookmarks**, also **grouped by discipline** (*General, Architectural, Structural…*, from the
    sheet numbers' letters);
  - **Names in Title Case**, or as written on the drawing (*NORTH ELEVATION*). A name you typed
    stays as you typed it.

**Hyperlinks:** every link it found, grouped by the sheet it's on.

- Each row has:
  - a picture of the spot (the bubble, the callout, the note) with the link's box;
  - what's written there (*3/A-501*);
  - the sheet it goes to, which you can change;
  - a tick to keep it.
- **Tick all** and **Untick all** do every row. **Show** takes you to the spot on the drawing,
  zoomed in and lit up. **↩ Back to the Auto Sheets review** brings you back, as you left it.
- **Not in this set** lists the sheet numbers the drawings name that no page has (*M-101*). Pick a
  sheet to link one anyway. One you checked in the Index Report as not in this set says
  *✓ Checked*.
- The links go by the sheet numbers on the Index tab. Fix a number there, and the links to it
  follow; what you unticked or re-aimed stays as you left it.

**Disciplines:** each sheet's discipline and the floor it shows, to check and fix.

- The **discipline** comes from the sheet number's letters (*A* Architectural, *E* Electrical, *P*
  Plumbing, *M* Mechanical, *FP* or *SP* Fire Protection…). A title sheet, cover sheet or drawing
  list is *General*, whatever its letter (*T-001 Drawing List*).
- The **floor** comes from the sheet's name: *1st Floor Plans* and *FIRST FLOOR ELECTRICAL PLAN* are
  the 1st Floor; *Level 2* is the 2nd; also *Cellar*, *Basement*, *Mezzanine*, *Roof*, *Site*… A
  sheet whose name says no floor takes the floor of the same number in another discipline: *P-101
  Plumbing Plan* is on the 1st floor, as *A-101* is. It says so under it.
- **Sort** them **by discipline**, **by floor** (each floor with every discipline's sheet of it) or
  in **page order**.
- Type a discipline or a floor to fix it, or pick one from the list: *Low Voltage* for an *LV*
  sheet read as Landscape, or *1st* for the 1st Floor. Your own disciplines go after the set's. A
  discipline or floor you fixed stays yours the next time Auto Sheets runs.

**✓ Apply** makes the page labels, bookmarks and links exactly as the review shows them, in one
step. **Undo** puts it all back. A link you re-aimed or linked by hand there is yours: running Auto
Sheets again leaves it as it is. A link you unticked stays unticked the next time you run it, marked
*Left out last time*; tick it there to make it. **Cancel** (or Esc) changes nothing. If you fixed
something, it asks first. Bookmarks **grouped by discipline** go by the disciplines on the
Disciplines tab.

How you set the labels, bookmarks and capitals is remembered for next time. Running it again (after
adding sheets, say) reads the set again and shows the review with what it finds now. A page with no
number read keeps its label in the review, so what you typed before isn't lost. Links go by the
sheet number at the start of a label, so labels Bluebeam made the same way (*G-002.00 -
ACCESSIBILITY NOTES & DIAGRAMS*) link too.

### The Index Report: a record of what was indexed

Every time you apply the review, Auto Sheets keeps a record of it with the drawing and inside the
PDF itself. Whoever opens that PDF in PDFSmith next, on another iPad or computer, has it too. **Undo**
takes the record back with the indexing.

**Document › Index Report…** (also on the note when you apply) shows it,
what needs looking at first. **Tabs** at the top show one list at a time: **All**, **Could not be
indexed**, **Not linked**, **Not in this set**, **Left out**, **Sheets**, **Hyperlinks** and
**History**, each with how many. They stay at the top as you scroll, and a count (*12 not in this
set*) goes to its tab too. A list with nothing in it says so on its tab.

- **When and by whom** it was indexed, how the labels and bookmarks were set, and the count:
  *6 sheets · 5 numbered · 12 hyperlinks · 1 could not be indexed · 1 not in this set · 1 left
  out*.
- **Could not be indexed**, near the top: each sheet Auto Sheets couldn't index, with its status and
  why:
  - *No text on the page to read* (a scan, or lettering drawn as lines);
  - *No sheet number found on its title block*, or *numbered by hand in the review* when you
    typed it there (status *Indexed by hand*);
  - *Its number was read, but no name* (*Partly indexed*);
  - *The same number as page 3*, as links to it go to the first of them (*Check*);
  - *Added after the set was indexed*, for a page inserted since.

  When nothing's missing it says *Every sheet was indexed*.

  **Fix…** next to each opens that page's fix:
  - a picture of the page where the other sheets keep their title block, to read its number and
    name, on a scan too;
  - its sheet number and name to type, with how its label and bookmark will read, and a warning
    when another sheet already has that number;
  - **Link the references to it on the other sheets**: number a page *M-101* and the *DUCTWORK PER
    M-101* note links to it.

  **Save the fix** sets its label and bookmark and makes those links, in one step (Undo puts it
  back). The row then says *Fixed*, with **Edit…** to change it again. The count at the top says
  how many are still *to fix*.
- **Not linked:** every place the drawings name a sheet of this set with no hyperlink on it, read
  from the drawings when the report opens: the sheet it's on, what's written there (*3/A-501*), and
  the sheet it would go to. The PDF's own hyperlinks count, such as Bluebeam's, so a set linked in
  Bluebeam shows only what it missed. Tap one to see it on the drawing, lit up. **Link** makes that
  one; **Link them all** makes every one, in one step (Undo puts them back). They're yours, so
  running Auto Sheets again leaves them as they are. When every place has one it says so.
- **Not in this set:** each sheet number the drawings name that no page has (*M-101*), the sheet
  it's on, and its status: *Not linked*, or *Checked* (by whom, and when). It's read from the
  drawings when the report opens, as for **Not linked**, so it lists them all even when the review
  made no links.

  **Fix…** next to each shows a picture of the note it's in, with the number marked, and asks what
  it is:
  - **A sheet of this set**, numbered another way: link it to the sheet you pick. When one sheet has
    almost the same number (*A-102* for *A-101.00*), it's picked for you. **Every M-101 on the
    drawings** links them all at once. The links are yours, so running Auto Sheets again leaves them
    as they are.
  - **A page with no number yet**: give that page this number, written the way the set writes its
    numbers (*M-101.00*), and a name. Its label and bookmark are made, and the references link to
    it.
  - **Not in this set** (another set's sheet): leave it unlinked, as checked. Every place that names
    it is checked. It stays checked when Auto Sheets runs again, and the review shows *✓ Checked*.

  **Save the fix** does it in one step (Undo puts it back). A checked row has **Edit…**, to change
  it or take the check back (**Not checked yet**). The count at the top says how many are checked.
- **Left out in the review:** each link you unticked in the review, the sheet it would have gone
  to, and its status: *Left out*, or *Checked* (by whom, and when).

  **Fix…** next to each shows a picture of the note it's in and asks if it's a link:
  - **A link:** make it after all, to the sheet it would have gone to or another one you pick. It's
    yours, so running Auto Sheets again leaves it as it is.
  - **Not a link:** leave it out, as checked.

  **Save the fix** does it in one step (Undo puts it back). A checked row has **Edit…**. What's left
  out stays left out when Auto Sheets runs again: the review shows it unticked, marked *Left out
  last time* (or *✓ Checked: left out*), and you can tick it there to make it.
- **Sheets:** every page with its sheet number and name as they are now, its discipline and floor,
  what was read on its title
  block (*A-301 · BUILDING SECTIONS AND WALL TYPES*), how many links go from it and to it, and notes.
  The notes say what to look at:
  - *Given its .00 to match the set*;
  - *No number read on its title block*;
  - *Number fixed in the review*, *Name fixed in the review*;
  - *Label changed since it was indexed (was …)*.
- **Hyperlinks:** each one with the sheet it's on, what's written there (read from the drawing for
  the PDF's own too), where it goes, and who made it (*Auto Sheets*, *You*, or *In the PDF* for one
  that was already there, such as Bluebeam's).
- The **Indexing history**: each run, when and by whom.

**No repeats:** the lists show every place a sheet is named: *S-201* on A-101 and on A-201 is two rows.
Tick **No repeats** under **Written there** (in Not linked, Not in this set, Left out or Hyperlinks)
to see each sheet once instead:

- how many places it's written (*S-201 ×2*), and the sheets they're on (*A-101.00, A-201.00*, with
  *2 sheets* under them);
- the heading counts both: *Not in this set (3 sheets · 4 places)*, *Hyperlinks (4 sheets · 13
  links)*;
- written several ways (*A-501*, *2/A-501*, *SEE A-501*), it shows the shortest; the others are in its
  tip.

One box does every list, and it's remembered. Once each, **Fix…** fixes every place (*Every S-201 on the
drawings*), **Link (3)** makes all three links in one step, and a tap shows the first place on the
drawing. **Excel** (*On Sheets*, *Places*) and **PDF / Print…** go once each too. Untick it to see every
place again.

Tap a sheet to go to it, or a hyperlink (or a reference in any of the lists) to see its spot on the
drawing, lit up. **↩ Back to the
Index Report** brings you back. **Excel** saves the report as a workbook: *Sheet Index*, *Not
Indexed*, *Hyperlinks*, *Not Linked* (with each one's status) and *History*. **PDF / Print…**
opens it as a PDF in the print preview, to save, share or print and keep with the job's records.
Deleting or inserting pages keeps the record with its sheets.

**Following links:**

- With **Select** or **Pan**, a tap (or click) on a link goes to its sheet and shows the whole
  sheet. **← Back to A-101** at the bottom left goes back to where you were, at the same zoom and
  spot. **Alt+←** (⌘[ on a Mac) does the same, and it remembers several steps.
- On iPad, a finger tap does the same. Once you've used the Pencil (fingers scroll then), a finger
  tap follows a link even with the Pen or a shape tool picked. A drag that starts on a link just
  scrolls.
- Links show as a faint blue box. **View › Links** hides the boxes; the links still
  work. Links already in the PDF that go to a sheet, such as Bluebeam's hyperlinks, work the same way
  (shown dashed).
- **Web links already in the PDF aren't outlined.** CAD drawings often come with each fixture or
  appliance block linked to its maker's web page — a link on every part of it (the washer, the range
  and each of its burners, the sink). They'd cover a plan in boxes, so they aren't drawn, and they don't
  count as links to a sheet (Auto Sheets still links a sheet number under one). A tap on one, where
  there's no tag and nothing to let go of, says where it goes: **A web link: …** with **Open**. A tag
  under one (a fixture's *P-1*) still shows its schedule row first.

**The Link tool** (**Tools › Link**):

- Drag a box over a callout or a note, then pick the sheet it goes to. When the box covers a sheet
  number, that sheet is picked for you.
- With the tool, tap a link to select it. Drag it to move it, drag a corner to resize it, and change
  where it goes in Properties (**Goes to**, **→ Go there**, **Delete**).
- A link you drew, moved or re-aimed stays as it is when Auto Sheets runs again.

Links aren't markups: they aren't in the markups list, the exports, flatten or the legends. They're
saved as the PDF's own **Link** annotations (no border, *Link to A-501*), going to the whole sheet,
so Bluebeam and Acrobat follow them. A flattened copy keeps them as links. They come back as links
when the file is opened here again. Deleting or inserting pages keeps every link going to its sheet,
and a link to a deleted sheet goes with it.

Auto Sheets needs the text in the PDF. Scanned sheets, and CAD exports whose lettering is drawn as
lines (SHX fonts), have none: they're [read](#reading-scanned-sheets) first, then Auto Sheets goes on by itself. The bar at
the foot shows how far it is; **Skip** goes on right away without the ones not read yet.

### Disciplines and floors: the Sheets view and the floor tabs

**Sheets**, on the left, opens the **Sheets** panel (as
for Spaces). It lists the sheets **by discipline**: *General*, *Architectural*, *Plumbing*, *Electrical*… in the order sets put them, each
sheet with its floor. **By floor** lists each floor with every discipline's sheet of it. Tap a
sheet to go to it. Tap a heading to fold it.

Each sheet shows its whole number and name, *A-801.00 Window, Door & Hardware Schedules and
Details*: a long name goes on as many lines as it takes, beside the number, or under it when the
panel is narrow (an iPad held sideways), and is never cut off.

**Floor tabs:** on a floor plan, tabs in the row over the drawing show the sheets of the same floor,
one per discipline: *1st Floor · Architectural A-101 · Plumbing P-101 · Electrical E-101…* A tab
goes to that sheet at the same zoom, showing the same spot, so you can go from the architectural
plan to the electrical one and back over the same room. A range of floors (*2nd–4th Floor Plans*)
has a tab on each of them. On a phone they're a list to pick from. **View › Floor tabs** hides or
shows them.

They come from Auto Sheets, as you checked them in the review, and are kept in the PDF with its
record. On a set that hasn't been through Auto Sheets, they're worked out from the page labels.
The Index Report, its Excel and its PDF have each sheet's discipline and floor.

## Keeping Bluebeam's markups intact

When you save, Bluebeam markups you didn't change in PDFSmith are written back exactly as Bluebeam
saved them: same appearance, same Bluebeam data (dimension settings, custom columns), plus their
replies and notes. A Bluebeam markup you edit keeps all of Bluebeam's own data; only what you
changed (position, value, color) is updated. Deleted ones are removed. Bluebeam therefore keeps
recognizing its dimensions and measurements as its own.

## OneDrive & SharePoint (save straight back to the file)

Use **Open from OneDrive / SharePoint** (start screen, or **File**) to browse Recent,
My files, Shared with me and your SharePoint sites, or to search every PDF you can reach. When a
PDF is opened this way, **Save writes straight back into that same file**, on iPad too. OneDrive
and SharePoint keep earlier versions in Version history.

- If someone else saved the file after you opened it, their changes and yours are put together when
  you save (see [Autosave](#autosave-one-file-on-every-device)).
- Save as you work, and work on one file from the iPad and the PC: see
  [Autosave](#autosave-one-file-on-every-device).
- When you reopen the file from Recent projects and a newer version is online, PDFSmith offers to
  open the latest.

### One-time setup: register PDFSmith with Microsoft (free, about 5 minutes)

This takes a Microsoft 365 admin, or anyone allowed to register apps in your organization.

1. Go to <https://entra.microsoft.com>, then **Identity → Applications → App registrations →
   New registration**.
2. **Name:** `PDFSmith`. **Supported account types:** *Accounts in this organizational directory
   only*.
3. **Redirect URI:** platform **Single-page application (SPA)**, URI
   `https://lugoismael711-boop.github.io/PDFSmith/`. Then click **Register**.
4. In the new app, go to **Authentication** and also add `https://lugoismael711-boop.github.io/pdfsmith/`
   (lower case), in case people open the link that way.
5. Go to **API permissions → Add a permission → Microsoft Graph → Delegated permissions** and add
   **Files.ReadWrite.All** and **Sites.Read.All**. *User.Read* is already there. If your company
   requires it, click **Grant admin consent**.
6. Copy the **Application (client) ID** and **Directory (tenant) ID** from **Overview**. Put them
   in `js/config.js` so it works for everyone, or enter them in the app under
   **PDFSmith › OneDrive and SharePoint setup…** (this device only).

PDFSmith only gets access after a person signs in, and only to the files that person can already
open. Nothing is stored on a server, and the client ID is not a secret.

## Autosave: one file on every device

Keep the PDF in OneDrive (or SharePoint) and work on that same file on the iPad and the PC:

- **On the iPad or iPhone:** open it with the **OneDrive** button in PDFSmith. (iPad doesn't let web
  apps save back into a PDF opened from the Files app or an email.)
- **On the PC:** open it from your synced OneDrive folder, by double-click or **Open**.

The first time, PDFSmith asks whether to save as you work: **Turn on autosave**. From then on, on
that device, your markups go into the file a few seconds after you stop (a very large set: less
often). The bottom bar says **✓ Saved** with the time. Tap it, or **File › Autosave into the file**, to
turn autosave off or on. PDFs you only look at are not written to.

- **Changes from your other device open by themselves:** when you come back to PDFSmith, and every
  so often while it's open, on the same page and zoom. Not while you're typing or in the middle of
  a markup.
- **Changed on both before either had the other's:** the changes are put together by themselves,
  and it says how many came from each. A photo you added on the iPad and an item you closed on the PC
  are both kept, on the same item too: description, photos, notes, status, trade and place each count
  on their own, as do spaces, contractors, item details, schedules and sheet names.
  - **The same thing changed on both** (two descriptions for one item): it asks which to keep, or
    both. Everything else is already together. **Undo** takes your choice back.
  - **Deleted on one, changed on the other:** it's kept.
  - **Two new punch items with the same number:** the one on this device gets the next number, and it
    says so.
  - **When it can't tell** (sheets were added, removed or turned, or the markups were flattened): it
    asks, as before. Save yours as a copy next to it, open the newer file (yours stays in **Projects**,
    marked *not saved*), or overwrite it. A drawing last opened with a PDFSmith before 1.99.47 asks
    too, the first time.
- **No connection:** keep working. It goes into the file once you're back online.
- **When it needs you, the bottom bar says so:** *Sign in to save* (Microsoft asks again now and
  then), *Waiting for the file* (it's open in Bluebeam: close it there), *Combining changes…* (it goes on
  once you're back on the drawing), *File not found* (it was moved or renamed).
- **Closing the Windows app** right after a change: it saves first, then closes.
- **Off:** Save puts your markups into the file, as before. If another device changed the file,
  PDFSmith offers to open the newer one; if you've changed it here too, **Save** puts both together
  first.

## Recent projects

When you open the app, it lists your recent projects, a line each: the file's whole name, where it is (OneDrive, or its
folder on a PC), pages, markups, size and when you last opened it. Tap a heading to sort by it, again to turn the order
round; it's remembered. Tap a project to continue where you left off, markups included. Each PDF is
stored in the app's storage on your device, so this works on iPad too. Nothing is uploaded. The
**Projects** button (house icon) brings the list back at any time, and **×** removes a project from
the list without touching the file itself. The app keeps up to 15 projects (about 400 MB), dropping
the oldest first.

**Backing up everything, and moving to another device:**

- **File › Back up everything on this device…** puts all of PDFSmith's work on this device in one
  `.pdfsmith` file: the recent projects and their PDFs, each drawing's markups, the photos, saves
  still waiting to go to the shared drive, and your settings (Tool Chest, stamps, preferences). On
  iPad, save it to Files or OneDrive.
- **File › Restore a backup…** puts it all back: on another iPad, in PDFSmith at a new web address, or
  in Safari when you used the Home Screen app (each keeps its own storage). It first shows what's in
  the file. What's already there stays; where both have the same drawing, the newer work is kept.
  PDFSmith then opens again, with everything in **Projects**.
- If PDFSmith moves to another web address, the copy on your device still opens at the old one, with
  a bar that offers **Back up everything**: restore that file in PDFSmith at its new address.

## Several drawings open

Open another PDF and it gets a tab of its own, beside the one you have. Tap a tab to go to that drawing.

- **Each one as you left it:** its page and zoom, its markups, Undo, and changes not saved yet (the dot).
- **Open them** with **＋**, from **Projects** or OneDrive, or by dropping PDFs on the window. On a computer you can
  pick several at once. A PDF that's open already isn't opened twice: you go to its tab.
- **Copy from one to another:** select markups, **Copy**, go to the other tab, **Paste**. Their photos come along.
- **✕** closes a tab. Its markups are kept on this device; with changes not saved into the file, it asks first.
- **Autosave:** each drawing is saved into its own file, also when you've gone on to another.
- **Next time:** the tabs are still there when PDFSmith opens again. Each is read when you tap it.
- **Ctrl+Tab** goes to the next one, **Ctrl+Shift+Tab** to the one before (in the Windows app and in PDFSmith
  installed from the browser: in a browser tab, those keys are the browser's).
- An iPad has less memory than a PC, so a drawing you left a while ago may take a moment to come back.

## Several sheets at once

Take sheets out of a set, put them in another PDF, or delete them, several in one go.

- **Select** is at the top of the **Pages** list (and the **Sheets** list, and in **Document**). Tap it, then tap the sheets. In the
  Sheets list, the circle on a heading takes that whole discipline or floor. On the PC, **Ctrl** or **Shift** and a click does it
  without the button.
- **Export** saves them as a PDF of their own. The set stays as it is.
- **Copy**, then go to the other PDF's tab and tap **Paste** in its Pages list: they go in after the sheet you're on. (Ctrl+C and
  Ctrl+V work too.)
- **Delete** takes them out, with their markups. **Undo** brings them back.
- **Turn left** and **Turn right** turn the ones selected.
- **Drag** them: up or down the Pages list to put them in another place, or onto another PDF's tab to copy them there. On the iPad,
  hold a sheet for a moment, then drag. Held and let go, a menu comes up with the same choices.
- **Bring PDFs into the open one:** drag the files into the Pages list, and the line shows where they go. Over the drawing, you
  choose: **Open it** in a tab of its own, or **Add its pages** to the one that's open. **Add PDF** in the Pages list does it with a button.
  Another drawing's tab can be dragged into the list too: all its sheets come in.
- **What goes with a sheet:** its markups (Bluebeam's too), photos, punch items, spaces, scale, label, bookmarks, the schedules read
  from it, and the links between the sheets you took. In the other PDF, a punch number that's taken becomes the next free one.
- **What stays behind:** files attached to the drawing, the Scheduling Studio and the Subcontractor Studio. So an exported sheet can go to a sub.
- A protected PDF can't be changed: print it to a new PDF first.

## CAD drawings (.dwg, .dxf)

Open an AutoCAD drawing like any other: **Open**, drag it in, or double-click it (Windows: **Open with › PDFSmith**). It's
read on your device, with no internet and no CAD program.

- **Each layout is a sheet,** at its paper size and named as in the drawing (A-101, A-102…). With several, tick the ones
  you want. **Model** is everything as it was drawn, put on a sheet at the largest usual scale that fits.
- **It's ready to measure:** each sheet comes with its scale, and an enlarged detail with its own
  ([Viewports](#viewports-details-at-another-scale)).
- **From there it's a sheet like the rest:** markups, spaces, schedules, Find, Auto Sheets, split screen. The CAD layers are
  in **Layers** (**Layers in the drawing**); the ones that were off are off.
- **Save makes a PDF.** The .dwg is never changed. Open the same .dwg again and your markups are still on it.
- **If it uses other drawings** (xrefs: often the base plan), PDFSmith names them and you can **Add** them there. Without them,
  that part of the plan is missing.
- **Not drawn:** 3-D solids and pictures. Text is in the PDF's own letters, so its width can differ a little from AutoCAD's;
  letters of other alphabets show as “?”. It says so when a drawing has any of these.
- AutoCAD 2000 and newer, and .dxf of any age. For an exact print, ask for the PDF the office plotted.

## SketchUp models (.skp)

Open a SketchUp model like any other file. It opens in 3D over your sheets, read on your device, with no internet and no
SketchUp. The .skp is never changed.

- **Look around:** one finger (or the mouse) turns it, two fingers (or the wheel) zoom and move it. **Move** makes one finger
  move it instead. **Fit** shows all of it.
- **Views:** the model's own scenes, and **Plan, Front, Right, Back** and **Left**, drawn straight on as elevations are.
- **Tags** shows or hides its tags (layers): take the roof off, for example.
- **Cut** opens it up: **Plan** looks down into a floor, **Upright** makes a section. Slide to where you want it.
- **Measure** between two points: it takes the nearest corner or edge.
- **Add as a sheet** puts what's on screen on a sheet, **3D-1, 3D-2…**, in the drawing that's open or in a new PDF. A straight-on
  view comes at a usual scale (1/4" = 1'-0"…), ready to measure. Mark it up, draw spaces and take photos on it like any sheet.
- The model keeps **its own tab** beside the drawings, to go back to it for another view. A sheet is a picture of the model as it
  was then: open a newer model and add the view again to update it.
- **Left out:** SketchUp's styles, shadows and section planes. Files from old and new SketchUp open; it says so when part of a model
  couldn't be read.

## Markups that come without their drawing (.fdf, .xfdf)

Acrobat, Bluebeam and others can send just the markups, in a small **.fdf** (or **.xfdf**) file. Open it like any drawing:
**Open**, drag it in, or double-click it (Windows: **Open with › PDFSmith**).

- **If the PDF it was made on is open,** the markups go straight onto its sheets. If it isn't, PDFSmith says which one it's
  for: choose that PDF, put them on the drawing that's open, or look at them on blank sheets.
- **They're PDFSmith's own from then on:** edit them, reply, list them, and Save puts them in the PDF. Stamps made in other programs
  are put on as they are. Opening the same file twice doesn't add them twice, and Undo takes them off.
- **A form's answers** in an .fdf are filled into the PDF form they're for.

## Split screen

See up to four sheets at once (two on a phone): a plan beside its elevation, architectural beside plumbing, or a sheet of
another drawing.

- **Split** is on the bar at the bottom (or **View › Split screen**). Tap it and pick the other sheet from the list: this
  drawing's sheets, then those of the other drawings open. Tap it again to go back to one.
- **The one with the blue line is the one you're in:** the tools, the page number and the zoom are its. Tap another to go
  to it. With the mouse or the Pencil you can just start drawing in it.
- **The others stay live.** What you mark up on a sheet shows wherever that sheet is. A finger moves the sheet in one of
  them, two fingers (or the mouse wheel) zoom it, without leaving the one you're in.
- **Over each sheet:** its name (tap it for another sheet there), **＋** one more sheet, and **✕** to close it. The
  chain moves and zooms them all together, to compare the same spot on two floors or two trades. The button beside it puts them
  one over the other, or side by side. Drag the line between them to make one bigger.
- **From the Pages or Sheets list, or a tab:** on the PC, drag it onto the drawing; or right-click it, then **Open beside**. On
  the iPad, hold it for a moment, then **Open beside**.

## A sheet in its own window (second screen)

On the PC (the Windows program, or Chrome and Edge), pull a sheet out into a window of its own and put it on the other screen.

- **Pull it out:** drag its tab, its name in Split, or its picture in the Pages or Sheets list past the edge of the window. Or
  right-click it, then **Open in a new window** (also in **View**).
- **It's the same drawing in both.** Every tool works in both windows. What you mark up in one shows in the other a moment later, and
  each can be on a different sheet. Undo takes back what you did in that window, not what was done in the other one.
- **Save** in either saves the file from the main window. Your main window can be on another drawing meanwhile.
- **Put it back** closes the window and shows its sheet in the main one. Closing the main window closes the others.
- **On the iPad,** the app on the Home Screen can only have one window: use **Split** there.

## The layout

PDFSmith is laid out like the drawing programs you know, dark to start:

- **Menus along the top:** PDFSmith, File, Edit, View, Document, Tools, Schedules, Spaces, Completion and Help have
  everything the app does, each with its name (✓: it's on). Undo, Redo, Save and dark or light are beside them. On a
  phone, swipe the menus sideways for the rest.
- **A tab for each drawing** under them: its name (a dot: changes not saved yet), **✕** to close it, **＋** to open another;
  see [Several drawings open](#several-drawings-open). Beside them, on a floor plan, the other disciplines' sheets of
  the same floor.
- **Panels on the left:** Files, Pages, Bookmarks, Sheets, Layers, Spaces, Properties, Tool Chest, Schedules, Punch,
  Photos and Search. Tap one to open it, tap it again (or **✕**) to give the room back to the drawing. **[** closes and
  opens the last one, **]** Properties. The app remembers the one you left open. On a phone, the first button at the
  bottom brings them.
- **Make a panel wider:** drag its right edge by the small handle. Pages then stand side by side. The Markups list gets taller the
  same way, by its top edge. The size is kept on that device; tap the handle twice for the usual size.
- **Properties open when you ask:** select a markup and tap the gear beside it (or right-click › Properties). Left open,
  the panel follows what you select.
- **Tools on the right:** a small corner means there's more under it. Tap **Rectangle** and the ellipse, line, arrow,
  polyline and polygon come up beside it; the button keeps the one you picked last. **Tools** in the menus has them all.
- **Along the bottom:** the markups list, one sheet or all of them, fit page and width, Pan, Select, Select Multiple and
  Select Text, snapping, zoom, the sheet you're on, what the tool does, and the sheet's scale (tap it to change it).
- **The tools of a window** (Completion, the reports, Schedules, the panels on the left, a photo…) are one strip along its
  top: a small picture and a name for each. When there are more than fit, the strip fades at that end: slide it sideways
  (on the PC, turn the mouse wheel over it). A small number on a tool is how many it has waiting; a small arrow, a
  choice (*Phase*, *Trade*); a tool that's on is lit.
- **View › Tool names** puts a name under every button at the sides. **View › Dark** (or the moon at the top) changes to
  light and back.
- **Any tool can go on any side:** see below.

### Your own toolbars: drag the tools where you want them

- **Drag a tool** from its toolbar to another one, or along the same one: on the PC with the mouse; on the iPad and iPhone,
  **hold it a moment, then drag**. A line shows where it goes. All four sides take tools: left, right, bottom, and the top,
  which gets its toolbar when you drop the first one there. **Undo** is in the message that comes up.
- **From a menu too:** open **Edit**, **Tools**, **Completion**… and drag a command that has a picture onto a toolbar. A tool
  that's under another one's corner (Eraser, under Pen) can be dragged out the same way, for a button of its own.
- **A full toolbar grows:** another column at the sides, another row at the top and the bottom, so nothing is cut off. On an
  iPhone the top and bottom ones stay one row and slide sideways, or they'd cover too much of the sheet.
- **View › Arrange toolbars…** lists every tool and command. Drag them to any side (or tap one to put it at the top); drag one
  from a toolbar back into the list to take it off. **Usual toolbars** puts everything back the way it came. **Done** closes it.
- The zoom and the sheet number go along the top or the bottom only: they're too wide for the sides.
- It's kept on that device, so the iPad and the PC can each have their own.

### Snapping and repeat

- **Snap to Markup:** points you place jump to corners, endpoints and edges of existing markups.
- **Snap to Drawing:** points jump to the PDF's own lines, such as wall corners, grid lines and line
  ends, like Bluebeam's Snap to Content. Scanned drawings and photos have no lines to snap to.
- A small square means an endpoint and an × means a point on a line (green for the drawing, pink
  for a markup). Hold **Alt/Option** to place a point without snapping.
- **Repeat Tool:** on (the default), a tool stays active so you can place the same markup again and
  again. Off, the app goes back to Select after each markup and selects it, as in Bluebeam.

## Moving, copying and pasting

It works alike for markups, photos, stamps and spaces, with a finger, the Pencil or a mouse.

- **Move:** select it, then drag it from anywhere on it or inside it. Its corners (and the **+** on its edges) still
  reshape it. One that fills most of the screen is dragged by its outline, so that a finger inside it still scrolls.
- **Or press and hold** any markup for half a second and drag: it's picked up without selecting it first.
- At the edge of the screen the drawing scrolls along. It stays on its sheet. Two fingers still zoom and scroll.
- **Copy, then tap where it goes:** select it (or several), tap **Copy** (or **Cut**) beside it, and tap the drawing. It lands
  with its middle there, selected, ready to drag. You can scroll, zoom and go to another sheet first. Each tap
  pastes once; **Paste another** is on the note. **Same place** in the bar puts it where it sits on its own sheet (for a space: **New** or **Demo**, onto that plan).
  **✕** or Esc ends it.
- **Or press and hold empty paper** (right-click with a mouse) and tap **Paste**: it goes right there.
- **Keys:** Ctrl+C, then **Ctrl+V** pastes at the pointer. **Ctrl+Shift+V** pastes in the same place.
- A copy of a finished item starts as not done. What's cut keeps everything, its comments and status too.
- To another sheet: **Cut** it, go there, and tap. Locked markups stay put.

## Selecting several markups

- **Select Multiple** (next to **Select** at the bottom, or **Edit › Select Multiple**): drag a box
  around the markups you want, with the Pencil, a finger or the mouse. Markups wholly inside the box
  are selected. Tap a markup to add it, and tap it again to take it out. Each box adds to what's
  already selected. A tap on empty paper starts over. With fingers set to scroll, a finger still
  taps markups in and out, and the Pencil draws the box.
- **With Select:** Shift-click (or Ctrl/⌘-click) adds a markup or takes it out. Shift-drag on empty
  paper draws a box. **Ctrl+A** selects every markup on the page. In the markups list, Ctrl-click or
  Shift-click rows.
- **On the drawing:** a dashed box round each selected markup and a line round all of them.
- **Move them:** drag any one of them and they all move. The arrow keys nudge them all (Shift for 10).
  It's one Undo step.
- **Change them all:** Properties shows *N markups selected*. Color, fill, line width, opacity,
  dashed line, font size and font change each markup they apply to (a fill colour goes to the
  shapes that can be filled). Below that are the **Subject** and **Status** for all of them;
  *Completed* records the date on each.
- **Do things with them:** **Duplicate**, **Flatten…** and **Delete** are in the panel. Copy and
  paste (Ctrl+C, Ctrl+V) and Delete work too. The Delete message has **Undo**. Esc clears the
  selection.
- Spaces and viewports aren't picked with the others. Select them one at a time.

### Picking markups from the list

The markups list (at the bottom) picks markups by what they are, like Bluebeam's Markups List
filters.

- **Column filters:** each column (Subject, Page, Space, Label, Measurement, Color, Author, Date,
  Status, Photos) has a funnel at the right of its heading. Tap it for that column's values, each
  with how many markups have it, and tick the ones you want. **(Select all)** ticks or unticks them
  all, and **Find…** narrows a long list.
  - **Show** shows only those in the list.
  - **Select them** also selects them on the drawing, ready to move, restyle, delete or flatten.
  - **Clear filter** shows the whole column again.
- **Filters add up:** filter Subject to *Cloud*, then Color shows only the clouds' colors. A
  lit funnel marks a column that's filtering, and the bar says *Showing 3 of 12 — filtered by
  Subject, Color* with **Clear filters**.
- **Select all** (on the strip, with how many) selects every markup the list shows, with its
  filters, the search box and **This page**. With a keyboard, **Ctrl+A** in the list does the
  same, and Ctrl+A on the drawing selects the page's markups.
- Selected markups can be on several pages. Properties says so (*3 markups selected — on 2 pages*),
  and if none is on the page you're on, the drawing goes to the first.
- Tap a column's name to sort by it, as before.
- **Export:** with a filter on, **Excel** and **CSV** ask whether to export only the
  markups the list shows or every markup. A filtered export's file name ends in *-filtered*, and its
  Summary title says *4 of 12 markups, as filtered*.

## Flatten

Flattening burns markups into the drawing. They become part of the page like its linework, and
can't be selected, moved or edited any more, here, in Bluebeam or in Acrobat. Flatten a set of
stamps, notes or clouds that should stay as they are.

- **Flatten** is in the Edit menu (**Edit › Flatten…**) and in Properties next to Delete (for the selected markup or markups).
- **What to flatten:** the selected markups, this page, all pages, or **These pages…** (such as
  `1-3, 5` or a sheet number such as `A-101`). Hidden markups (materials you've hidden) aren't
  flattened unless you selected them.
- **Undo** brings them back as markups, and the drawing as it was, while the drawing is open. The
  message after flattening has **Undo** too.
- **Unflatten later** (Bluebeam's *Allow Unflatten*): with **Keep them in the PDF** ticked (the
  default), the flattened markups are kept inside the PDF. **Edit › Unflatten…**
  brings them back later, even after the PDF was saved, closed and opened again,
  here or on another device. It lists each flatten (when, by whom, how many of what, on which pages);
  tick the ones to undo. Their drawing comes off the page and they're markups again, as they were.
  A drawing another program has rewritten since can't be unflattened. A photo placed on the drawing
  comes back only where the photo is stored (the device it was taken on).
- **Bluebeam's markups:** a markup that came from Bluebeam is drawn into the page and removed from the
  PDF's markups, so Bluebeam shows it as part of the drawing and not twice.
- **Photos and files** on a flattened markup can't be opened from the page any more. They stay
  attached to the PDF (the **Attachments** list here, *File Attachments* in Bluebeam), described as
  *Photo 1 of 2 – Cloud, page 3*.
- Spaces and viewports are never flattened. **File › Save flattened copy** still saves a separate copy
  with everything flattened, leaving your drawing as it is.
- Locked markups aren't flattened. Unlock them first.

## Legends

Like Bluebeam's **Legend**: a table on the sheet of what's marked up on it, that keeps up by itself.

- **Place one:** **Tools › Legend** (or **Shift+L**), then tap where its
  top-left corner goes. Drag it to move it.
- **What it lists:** the markups on its page, or on every page (**Properties › It lists**), grouped
  by subject and label and by look. Each row has a small symbol in that markup's colour and style,
  **how many** (for counts, the items counted) and the **quantity** measured (length, area, volume,
  in the sheet's scale). Hidden markups (a hidden layer, hidden materials) aren't listed.
- **It keeps up** as you add, change, delete, hide or show markups.
- **Properties:** its **title**, what it lists, the **Count** and **Quantity** columns, and its
  font size and colours.
- **In the PDF:** a stamp drawn as the table, so Bluebeam and Acrobat show it as it was when saved.
  Its text, which Bluebeam's markups list shows, is the list. It opens here as a legend that keeps up
  again.

## Typical floors

A set often has one sheet for several floors: *1st–3rd Floor Plan*, *4th–10th Floor Plan*. Give each
of those floors a page of its own, so every floor can be tracked.

- **Document › Typical floors…**, or the button in the **Sheets** panel when a sheet's name says it
  covers more than one floor. (Run **Auto Sheets** first, so the sheets have numbers and names.)
- Each typical sheet is a row with its **Floors**, filled in from its name: type to change them
  (*4-10*, or *4-6, 8*), and tap a floor to leave it out. A floor that has a sheet of its own in the
  set is left out already. **Another sheet…** adds one whose name doesn't say.
- Architectural is ticked to start. Tick **Plumbing** or another discipline and its typical sheets
  get their floors too.
- **Make … pages** puts each new page right after its sheet, in floor order. **Undo** takes them all
  back in one go.
- **Its number has the floor:** A-104.00 (4th–10th) gets **A-104.00-5F**, *5th Floor Plan*, then
  -6F, -7F…, in the Sheets list, the Markups list, Completion, Excel, the reports and the page labels
  Bluebeam shows. **The original sheet isn't marked**: it stays A-104.00, and is its first floor (the
  4th).
- **On the drawing**, the title block of a new page has -5F next to the number, *5TH FLOOR PLAN* in
  place of the old title, and a bar saying **ADDED PAGE - NOT AN ORIGINAL SHEET**, in blue so nobody
  takes it for the architect's. The Sheets list tags it **Added**. (On a scan that hasn't been read,
  they go on an empty spot by the title block: run **Read scanned sheets…** first to cover the old
  title.)
- **Spaces come along**, named for the floor: 4A is 5A, 401 is 501, *4th Floor* is *5th Floor*.
  The building stays one building. **Fixtures and products** come too, as not done (untick it to
  leave them). Punch items, photos and notes stay on the floor they were made on.
- **References** go to the same floor's page of the other sheet when it has one.
- **New revisions…** puts a new A-104.00 on all of its floors, and each floor keeps its markups.
- The drawing is in the file once, whatever the number of floors, so the PDF hardly grows. A
  protected PDF can't have pages added: print it to a new PDF first.

## New revisions

The architect sends an addendum: swap its sheets in, and keep the markups you have.

- **Document › New revisions…**, then pick their PDF: one sheet, or a whole set (or several PDFs).
  Each sheet is matched to yours by its **sheet number**, and the list says what changed on it:
  *3 places changed*, *Only the title block changed*, *Same as yours* (left alone), *New sheet*
  (it goes in after its neighbour). A sheet with no number it can read asks which one it is.
- Untick what you don't want, give the revision a **name** (it's filled in from the file's), and
  tap **Put in … sheets**. Undo takes it all back in one go.
- **Your markups stay**: punches, photos, measurements, spaces, scales, links and bookmarks. If the
  whole plan sits somewhere else on the new sheet, they move with it. A half-size set, or one
  lying sideways, goes in the way yours is. Markups you flattened (and could unflatten) come back
  as markups on the new sheet.
- **Cloud what changed** puts a revision cloud round each place. It compares how the sheets look
  and their words, so one digit of a dimension counts too.
- **To check:** a card goes through just the markups where the drawing changed. **It's right**,
  drag it if it moved, or **Delete it**. **Later** leaves them marked **Check** in the Punch and
  Markups lists; tap one there to pick up again.
- **New · Old · Changes**, in the row over a replaced sheet (on a phone, under it): the old sheet with your markups faint
  over it, or the two together (red: only on the old one; blue: only on the new one). On **Old**,
  **Put it back** undoes just that sheet, any time later.
- The old sheets are kept in the PDF itself, as an attached PDF (*Old sheets - Addendum 2.pdf*):
  Bluebeam and Acrobat show it under Attachments. Deleting the sheets lets go of it.
- Schedules read from a sheet that changed stay as they were read: read them again if they changed.
  A protected PDF's sheets can't be copied: print it to a new PDF first.

## Comparing revisions

Like Bluebeam's **Overlay Pages** and **Compare Documents**: lay this sheet over another revision
and see what changed.

- **Document › Compare revisions…**. Pick **another PDF**, the older
  set, and which of its pages (the same sheet label by default), or **another page of this PDF**.
- **The colours:** what's only on the other one is **red**, what's only on this page is **blue**,
  and what's on both is **black**. **This page** or **The other** shows just one; **Swap colours**
  swaps red and blue.
- **Line up:** if one is shifted, nudge the other with the arrows (or the arrow keys; Shift moves
  5×), in ½, 2 or 10 pt steps. **− Fit ＋** zooms.
- **☁ Cloud the changes** puts a revision cloud round each place that changed, on this page. Each
  has subject *Revision Cloud*, label *Change* and comment *Changed since …*, and nearby changes share
  a cloud. One Undo takes them all away. If the two are identical, it says nothing changed.
- It compares the drawings themselves, not their markups. Scanned sheets can show scanning noise as
  small changes.

## Stamps

**Stamp** (on the right, or S) opens the **Stamps** list: tap a stamp, then tap the drawing
where it goes, with the Pencil or a finger. Tap **Stamp** again for another one. To put the same
stamp on other sheets: select it, **Copy** (beside it, **Edit › Copy**, or Properties), go to the
sheet and tap where it goes, or tap **Same place** in the bar at the bottom.

- **Standard stamps,** like Bluebeam's: *Approved, Approved as Noted, Revise and Resubmit,
  Rejected, Not Approved, Reviewed, Submittal Review, For Construction, Not for Construction, For
  Information Only, Field Verify, As Built, Received, Checked, Completed, Preliminary, Draft, Void,
  Superseded, Confidential*. Each shows your name, the date and the time, filled in as you place
  it (your name is **PDFSmith › Author name…**).
- **Submittal Review** has checkboxes (*No Exceptions Taken, Make Corrections Noted, Revise and
  Resubmit, Rejected*): placing it asks which apply.
- **Selected,** a stamp's lines and checkboxes can be changed in Properties. **Font size** makes
  it bigger or smaller around its middle (so do its handles). **Fill** gives it a background, white
  for instance, to read it over busy linework. **Change stamp…** turns it into another stamp, where
  it is and at its size.

### The Stamp Studio: your own stamps

**＋ Create stamp** in the Stamps list (or **✎** on any stamp, to start from it) opens the **Stamp
Studio**: the stamp as it'll look, and what to make it with.

- **What it says:** as many lines as you like, each **XL** to **XS**, **B**old or *I*talic, moved
  up or down. **＋ Checkbox** adds a checkbox line, ticked (or not) as you place the stamp.
- **Fields,** filled in as it's placed: **Date**, **Time**, **Name**, **Sheet** (the sheet number),
  **Page**, **File**. **Ask when placing…** adds one you type each time, such as *Submittal No.*
  (your last answer is filled in for you).
- **Look:** its color, a fill (none, a tint of its color, or white), the shape (rectangle, rounded
  or oval), the border (double, single, bold or none) and the font (Helvetica, Times, Courier).
- **Logo or picture:** your company's logo or a signature, beside the words or above them (made
  small, a PNG keeping its see-through background).
- **✓ Save stamp** keeps it in **My stamps**, at the top of the Stamps list, and makes it the
  stamp you put down next. **✎** on it edits it again; **Duplicate** and **Delete** are there too.
  A standard stamp stays as it is: customizing one makes your own copy.
- **Another iPad or computer:** **Export my stamps…** makes a stamps file (`.json`); **Import
  stamps…** adds the stamps in one (none twice). The Tool Chest keeps a stamp with its tool too.
- **Save to My stamps…** (Properties, a stamp selected) makes one of yours from a stamp on the
  drawing, its fields as they were made.

**In the PDF,** each is a stamp markup with its own look (logo and all), so Bluebeam and Acrobat
show it exactly as here. What it says (its checkboxes as `[X]` or `[ ]`) is its comment, which
Bluebeam's markups list shows; its name is its subject. Opened here again, it's as it was: its
lines and checkboxes still to change. Flattened, it's part of the drawing.

## Schedules and keynotes: what the tags on the plans mean

A plan tags each light fixture with its type (*A*, *B*, *3E*…), each door with its mark, each keyed note
with its number. The schedule that says what each one is sits on another sheet. **Schedules › Schedules…**
keeps those schedules with the drawing, and the plans show them: **hover a tag** with the mouse and its
row shows by it — the fixture's manufacturer and catalog number, its description, location, lamp,
dimming and wattage. On iPad, **tap the tag** (with Select or Pan); the card stays until you tap
somewhere else, with **Open the schedule**. A click with the mouse keeps it the same way. The sheets named in its row
(*2/A-402*; *A-403,A-803*) are links there: tap one to go to its details, and **← Back** comes back.

**Highlight all** on that card lights up every one of the same kind, like a highlighter: all the *7.1.3*s. Tap one on the plans,
or its tag in the legend itself.

- The bar at the bottom says how many are on this sheet and how many on all of them. **‹** and **›** go to the sheets that have
  some, and they stay lit up.
- Tap another tag and **Highlight all** to switch to that one. **Done** (or Esc) turns it off.
- It's only on the screen: no markups are made, and nothing is added to the PDF.
- The ones lit up are the ones the takeoff counts, with those you added and without those you took out.

**Read a schedule from the drawing** (the quick way): **Schedules › Read a schedule from the drawing** (or **Read
from the drawing…** in the window), then drag a box around the schedule on its sheet — its whole table,
with its title and headings. On iPad, draw the box with a finger or the Pencil. PDFSmith reads its ruled
lines and its words:

- **its title** gives its name (*Lighting Fixture Schedule*) and its kind;
- **its headings** become its columns, in Title Case, even written in two or three lines
  (*MANUFACTURER/ CATALOGUE NUMBER*, *INPUT WATTAG E* cut by its cell's edge);
- **its rows**, cell by cell, each cell's lines joined: a part number cut in two at the cell's edge
  (*FV0511VFL1/FV051* + *1VFL1K*) back in one piece, a *)* or */WT* on its own line put back, the other
  lines with a space;
- **the next part of it** beside it (rows *K*–*N* with no headings of their own): put both in the same
  box and they're read as one schedule, each table on its own (*its 2 tables side by side read as one*),
  its first row (*K*) a line item under the first table's headings, its notes at its foot kept as notes;
  or read it by itself afterwards and it asks **Add to Lighting Fixture Schedule?** — added, the rows it
  already had left out. Another table in the box, with headings of its own (the water heaters beside the
  plumbing fixtures), becomes **another table of the same schedule** (see *Several tables in one
  schedule*, below);
- **a keynote list** (*1. PROVIDE…*, *2. …*, *3E. …*, no lines): a Key and a Note for each, its lines
  joined;
- **column names written up the page** — turned on their side, as a lighting control narrative's devices
  are (*LOCAL MANUAL 'ON/OFF' CONTROL*, *OCCUPANCY SENSOR*…): read as its headings, line by line, with what's
  under them (*TAG*, *AREA*…) and a title over some of its columns as its name;
- **a dot in a cell** (●) — the narrative's devices for each area — and a ring (○): read as its value;
- **the shape its tags are drawn in** — a hexagon, a circle, a pill (round ends), a diamond…: on the plans, only the
  words drawn in that shape are its tags (a *2* in a hexagon, not every *2*; a *4.1.1* in its pill, not the one in a
  note). Its page says it (**Tags drawn in**); pick *Any shape* to count every word that's one. A pill is found when its
  outline is drawn in pieces too (two lines and two arcs), and with the drawing's lines running through it. The takeoff
  says how many it left out for having no such shape round them; **Count them too** counts them.

The window opens on what was read, with **As on the drawing** open — that part of the sheet, sharp —
above its grid, to check it against: **every part of it** (*Part 1 of 2*, *Part 2 of 2*: the table and
its next part, read in one box or one after the other), each as it is on its sheet. Type in any box to
fix it. (Opened another time, it's shut: a click on **As on the drawing** shows it.)

**Or make one and type it in:** **New schedule…** and pick its kind. Its headings are filled in:

| Kind | Headings |
| --- | --- |
| Lighting Fixture | Type, Manufacturer / Catalog No., Description, Location, Lamp, Dimming, Input Wattage, Voltage, Mounting, Notes |
| Keynotes | Key, Note |
| Plumbing Fixture | Mark, Fixture, Manufacturer / Model, Mounting, CW, HW, Waste, Vent, Remarks |
| Door | Mark, Width, Height, Thickness, Door Type, Material, Finish, Frame, Hardware Set, Fire Rating, Remarks |
| Window | Mark, Width, Height, Type, Material, Glazing, Remarks |
| Finish | Code, Material, Manufacturer, Product / Color, Size, Location, Remarks |
| Electrical Equipment | Tag, Description, Voltage, Amps, Phase, Mounting, Fed From, Remarks |
| Mechanical Equipment | Tag, Equipment, Manufacturer / Model, Capacity, Airflow (CFM), Electrical (V/Ph/Hz), Weight, Remarks |
| Other | your own headings |

**The window opens on all of them, filed in folders** (**All schedules**): a folder for each discipline
— *Architectural*, *Plumbing*, *Electrical*… (the discipline of the sheet it was read from, else of its
kind: a door schedule typed in goes in Architectural) — and in it **a line for each schedule**, by name,
with its details as in a file list:

| Column | What it says |
| --- | --- |
| Name | the schedule (*Plumbing Fixture Schedule* · *3 tables*) |
| Kind | Lighting Fixture, Keynotes, Door… |
| Items | its rows (all its tables') |
| Read from | the sheets it was read from (*E-003.00*), or *Typed in* |
| Tags shown on | *Electrical sheets*, its own sheet (*E-101.00*), or *Every sheet* |
| Marked | how many of its fixtures are marked on the drawings (its count markups) |
| Layer | the layer its fixtures are on |

A click on a folder shuts it (it stays shut till you open it again); a click on a line opens **the
schedule's page**. On an iPad the lines are big enough to tap, and the narrower screen keeps Name, Items,
Read from, Marked and Layer. **⋯ › Move to folder…** files a schedule in another folder: a discipline's,
or **a new folder** of your own (*Sheet Notes*).

**A schedule's page:** where you are along its top — **All schedules › Electrical › Lighting Fixture
Schedule** (a click on *All schedules*, or on its folder, goes back) — then its name as its title (type
to rename it), **Show on the drawing**, and **⋯** for what's done less often:

- its details: its **Kind**; **Tags in** (the column with the tags: Type, Mark, Key…); **Tags shown on**
  — **its sheet** (keynotes: a sheet's keyed notes are its own), **the Electrical sheets** (its
  discipline, as Auto Sheets or the sheet numbers tell it: a fixture schedule's *A* isn't the
  architect's *A*) or **every sheet**; where it was **Read from**; its **Layer**;
- every heading and box to type in; **+ Row**, **+ Column**, **✕** to take one out. **Undo** puts back
  any of it;
- **⋯ › Headings are a row**: when a table's first row was taken as its headings (a schedule's next
  part, *K* on top), it goes down into its rows, under the headings of the schedule with as many
  columns; **⋯ › Join to another schedule…** then asks which, and puts its rows with that one's, as more
  of its rows — and this one goes;
- **⋯ › Delete this schedule…** (asked first; Undo brings it back);
- **its notes** (*1. All lamps to be 3000 K…*, read at its foot) under its grid — notes, not rows — and
  in its Excel;
- **Show on the drawing**: where it was read — every part of it — lit up (**↩ Back to Schedules**);
  parts on more than one sheet: again for the next sheet's;
- **Excel** (along the window's top): every schedule as a sheet of a workbook.

**Several tables in one schedule:** a discipline's tables — the plumbing fixtures, the gas fired water
heaters, the boilers — can be one schedule: one line (*Plumbing Fixture Schedule · 3 tables*), each table
under its own name, kind and headings (*Table 2 of 3*), one under another. To put them together:

- draw **one box round them all** on their sheet: one schedule, its tables;
- **+ A table from the drawing…** (under the schedule's tables): drag a box round another table, on any
  sheet — read in as the schedule's next table (its rows added to one of its tables instead when it's
  more of that table: no headings of its own, or the same headings);
- **⋯ › Put in another schedule…** on a schedule that's on its own: it asks which, and it goes in that
  one as a table of it (a schedule with tables: all of them). **⋯ › Take out** makes a table a schedule
  of its own again, in the same folder.

Their tags are counted together — **Takeoff** lists each table's under its name, **Make count markups**
marks all of them — their tools are one **Tool Chest** set, **Tags shown on** is one for the schedule,
and **Excel** has one sheet for it (its tables one under another, each with its name and headings) and
one count sheet (each tag with its table). **⋯ › Delete this table…** takes just that one; its other tables
stay (the next one heads the schedule). Kept in the PDF, as the schedules are.

**Takeoff: how many of each, on the sheets you pick.** **Takeoff** on a schedule's page (or **Schedules ›
Takeoff…**, or in the Schedules panel: pick the schedule at the top) lists the sheets by discipline. At first the
ones its tags are shown on are ticked; tick the ones you want — a whole discipline by its box, all of them by
the top one — and leave out an enlarged plan that shows the same fixtures again. **Count on 6 sheets** then counts
each of the schedule's tags on those sheets — a column for each sheet that has some, a total for each type and for
all, and which of the ones you picked have none. Scanned sheets among them are [read](#reading-scanned-sheets) first, then it
counts by itself. **Sheets…**
changes them; **Count again** counts the same ones. What you pick is kept with the schedule, in the PDF, and follows
its sheets when others go in or out; its Excel and its count markups are for those sheets, and a sheet you picked
in another discipline shows the tags' rows too. (The card on the drawing says how many are on its sheet: *3 on this
sheet*.) The schedule's own table isn't counted (nor
a keynote list's own numbers), nor is a section's, an elevation's or a detail's number — the *1* in a callout
bubble, over the number of a sheet in the set (*A-302*) — nor the letter of a note (*A. COORDINATE ALL
SHUTDOWNS…*). The same legend drawn again on other sheets isn't counted either: its tags down a column, each with its own
description beside it.

### Old ones to demo first

Replacing windows, fixtures or doors? Tick **Old ones to demo first** when you pick the sheets for the takeoff, or in the
schedule's **Takeoff** section at any time. The count markups already made get it too.

- Each one is checked off twice: **Demo** when the old one is out, then **New** when the new one is in. It stays one marker
  on the drawing, and the count is still the number of new ones.
- **In the Completion matrix** each room has a **Demo** line and a **New** line, and the totals at the top count them apart.
  Excel, the punch list and the reports say **Demo of old Type C**.
- **On the drawing** a red **✓ Demo** under the marker means the old one is out and the new one isn't in yet. The green ✓ is
  the new one in. Checking off New takes the old one as out.
- **The takeoff** shows how far along it is: *Demo 12 of 179, New 3 of 179*.
- **A new opening with nothing to demo?** Tap it, and untick **Old one to demo first** in Properties. Select several to do
  them together. It works on any markup you track, not only a schedule's.
- In Bluebeam, **Completed** means the new one is in. Bluebeam doesn't show the Demo check; it's kept in the PDF for PDFSmith.

**Something wrong counted? Take it out on the schedule's page.** Tap a number in the takeoff's table, or a tag on the drawing and
then **Take out of the takeoff…**: the schedule opens with a picture of every one of that type, sheet by sheet.

- Tick the ones that don't belong (the one you tapped on the drawing is ticked already), a whole sheet by its box, or **All**.
- **Take out** takes them out of the count, their count markups too. **Undo** puts them back, all in one step.
- Those taken out stay in the list, grey: tick one and **Count again**.
- **See on the drawing** goes to them on that sheet.

**Something missed? Add to count**, in the toolbar at the top of the schedule. The drawing opens with everything that's counted
lit up:

- **Tap each one that was missed.** A tag is added as its own type; anywhere else asks which type, once, and the next taps add the
  same one (**Adding A ▾** changes it). With a type's list open, that type is picked already.
- Tapped by mistake? Tap it again and it's gone. A tap on one that's counted changes nothing; one you took out is counted again.
- On a sheet that isn't in the takeoff, a tap offers **Add the sheet**.
- **Done** goes back to the schedule, with them in the count. Each has its count markup on the drawing.

**Fix on the drawing** in the takeoff (or **Schedules › Fix the takeoff**) does both on the sheet, adding and taking out:

- **Tap a missed one: it's added.** A tag that wasn't counted is added as its own type; anywhere else asks which type,
  once — the next taps add the same one (**Adding A ▾** changes it). Tap an added one to take it off.
- **Tap a wrong one: it's taken out** (grey, struck through; its count markup goes too). Tap it again to count it again.
- **Take out several:** drag a box around the wrong ones (a finger, the Pencil or the mouse).
- Red, dashed: a count markup where there's no tag (from an earlier run). Tap it, and it's gone.

It works on each sheet of the takeoff: turn the pages as usual. **Done** goes back to the table, which counts as you
left it (a *−2* by the number for those taken out; **Count them all again** puts them back), as do the count
markups and the Excel; it's kept in the PDF, and Undo puts any of it back. A count markup you delete is out of the takeoff too, and a copy of one adds one. When the
count markups on the drawing don't match the count, the takeoff says so: **Update them**. To begin again,
**⋯ › Start the takeoff over…**

**Make count
markups** puts a count markup at each tag — **one for each fixture**, each its own (no dashed box joining
all the A's): *Type A*, with its catalog number as its label — so they're in the markups list, its
totals and its Excel, like a Bluebeam count; made again, they're made over (not twice; older markups
that joined a type's fixtures into one are replaced by one for each; fixtures you marked with its tools
stay), and Undo takes them off. Markups made before on a sheet that's no longer in the takeoff stay too, unless you
tick **Take off…** when it asks for the layer. A drawing with fixtures marked that older way (one markup for each
type, a dashed box across the sheet round its fixtures when picked) gets one markup for each fixture
when it's opened — each keeping its completion, the row lumped into its comment cleared (it shows in
Properties); counts you made yourself stay as they are.
**Excel** has the counts too, a sheet for each schedule. It counts tags: one tag that names several
fixtures (*TYP*, a leader to each) counts once, and a fixture with no tag isn't counted.

**On a layer of their own:** **Make count markups** first asks which layer the fixtures go on — a
new layer named for the schedule (*Lighting Fixtures*), one of your layers, or none; the one picked
last is offered first. All the schedule's fixtures go there (those made before and those marked by
hand too), and the fixtures its Tool Chest tools mark go there as well (used before any were made,
a tool asks the first time). Show or hide them together in the **Layers** panel — in Bluebeam too, as
the PDF's layers.

**A fixture's row, heading by heading:** click (or tap) a fixture's markup and **Properties** shows its
row at the top — *Manufacturer/Catalogue Number*, *Description*, *Location*, *Lamp*, *Dimming Type*,
*Input Wattage*… each under its heading, not lumped into the comment — with **Open the schedule**. It's
the schedule's row itself: edit the schedule and every fixture of that type shows the change. The markups
**Excel** has the schedule's headings as columns of their own too, each fixture's values in its row.

**Its tools in the Tool Chest:** reading a schedule makes a **Tool Chest** set named for it — a tool for
each type (*Type A*, *Type B*…), its catalog number under its name and its color the color its count
markups get. Pick one and each tap on the drawing marks **one fixture** of that type (its row in
Properties while the tool is on) — for fixtures with no tag, or ones it missed; a wrong one is deleted
like any markup. Right-click a tool to rename it or change the subject or label it gives, as with any
tool. The set keeps up with the schedule (a row added, a catalog number changed: its tool too), keeping
what you changed on a tool; join a schedule to another or delete it, and its set goes.

**Build Toolbox:** make a toolbox from any schedule — read from the drawing or typed in — and choose what's in
it. **Build toolbox…** on the schedule's page, **Build from a schedule…** in the Tool Chest, or **Schedules › Build
Toolbox**. Every item is listed and ticked, with its color and how it's marked up: **Count** (tap each one),
**Area** (tap its corners) or **Length** (tap along it). Finishes start as what they are — carpet, tile and paint
by area, base and trim by length — and everything else is counted; **Mark all by** changes them together. Pick
the layer they go on, then **Build toolbox**: the Tool Chest opens on it, a tool for each item, and what you mark
is linked to its row (Properties, Excel, the Completion matrix and its trade). No schedule yet? It has you drag
a box around one first. The pencil on the toolbox (or **Edit toolbox…** on the schedule's page) opens the list
again. A toolbox is kept in the PDF with its schedule, so it's there on your other devices; this drawing's
toolboxes come first in the Tool Chest, and those of other drawings are folded away at the bottom.

**What counts as a tag:** a word on the sheet that is one of its schedules' tags, standing alone or with
just its circuit, *TYP* or *(E)* by it — the *A* under a fixture, the *3E* in a hexagon. The *A* in
*SHALL BE TYPE A UNLESS NOTED* isn't one. **Schedules › Show tags** outlines every tag on the
sheet, so you see which have a row. The schedules are kept in the PDF itself: open it on the iPad or the
computer and they're there. Inserting or deleting pages keeps each with its sheets.

A schedule on a scan, or with its lettering drawn as lines (SHX fonts), has no text yet: PDFSmith [reads the
sheet](#reading-scanned-sheets) first, then the schedule. Or make it and type
it in instead.

## Line ends, text alignment and numbered markups

**Line ends.** A line, arrow, polyline or dimension has a start and an end: **Properties › Ends**.
Each can be *None, Open arrow, Closed arrow, Circle, Dot, Square, Diamond, Slash (tick)* or *Bar*;
**⇄** swaps them. An arrow starts with a closed arrowhead at its end and a dimension with one at
each end, as before; slashes give a dimension architectural ticks. Set on the tool, they're the ends
of the next ones; with several selected, they change all of them. In the PDF they're the line's own
line endings, so Bluebeam shows and keeps them, and a Bluebeam line's ends open here as it had them.

**Text alignment.** A text box or callout is aligned **left**, **center** or **right**:
**Properties › Align**. Bluebeam keeps it (and a Bluebeam text box opens aligned as it was).

**Numbered markups.** **Properties › Number them** (with the tool picked: clouds, rectangles,
callouts, text, lines, measurements…) numbers each new one as you make it.

- **Format:** `#` is the number: `#` gives 1, 2, 3; `RFI-###` gives RFI-001, RFI-002; `C-##`
  gives C-01. **Start at** sets the first one.
- **Tag:** the number is shown in a **circle**, **delta** (a revision triangle), **hexagon**
  (a keynote) or **box**, in the markup's color, at its top-left corner (a line's: at its start).
- **The next number** is one after the highest of that format in the set, so an undo or a delete
  doesn't leave a gap, and a copy (Duplicate, Paste) gets the next number.
- **Selected,** its **Number** can be typed over (RFI-001A), taken off (**✕**) or given
  (**＃ Number it**).
- **Several selected:** **＃ Number them…** numbers them in turn, across each sheet from the top (or
  as they were made), in the format and tag you pick. One undo takes them all back.
- The number is in the markups list's **Label** column (and Excel), and drawn in the markup in the
  PDF, so Bluebeam shows it. The Tool Chest keeps a tool's numbering.

## Layers

Like Bluebeam's **Layers** panel. A layer is a group of things you show or hide together. That can
be the drawing's own layers (walls, furniture, electrical, when the PDF came from CAD with layers)
or layers you put markups on.

- **Open it:** **Layers**, on the left.
- **What's listed:** your layers: the ones you made, and any layer markups are on (Bluebeam's too).
  The drawing's own layers, the CAD layers the architect's file was drawn on (*0, A-WALL,
  A-ANNO…*), aren't listed one by one: they're folded into one row, **Layers in the drawing**, with
  how many there are (and how many you've hidden). Tap it to open them; it stays open or closed as
  you left it.
- **The eye** shows or hides a layer: its markups, and whatever the drawing itself has on it.
  Hidden layers are struck through. **Show all** and **Hide all** do all of your layers at once;
  the drawing's layers have their own, once opened.
- **＋ New layer** makes one, such as *Electrical* or *Field notes*. Leave *Put new markups on it*
  ticked and everything you draw next goes on it. **✎** on a row does the same for any layer; tap it
  again to stop.
- **Put markups on a layer:** **Properties › Layer** for the selected markup, or for a whole
  selection: your layers (not the drawing's own). **＋ New layer…** is at the end of that list.
- **⋯ (or tap the name):** rename the layer, select all its markups, or delete it. Its markups
  stay, on no layer. A layer the drawing itself draws on can be renamed but not deleted.
- The **markups list** has a **Layer** column, with a filter like the others.
- Hidden layers aren't printed, flattened or put in a flattened copy.
- **In the PDF:** layers are the PDF's *optional content groups*. Markups carry their layer (`/OC`),
  and the file opens with the layers you hid hidden, in Bluebeam and Acrobat too. Markups on a
  layer in Bluebeam open on that layer here.

## Locking markups

Like Bluebeam's **Lock**: a locked markup stays exactly where it is.

- **Lock it:** **Lock** in Properties (next to Delete), **Lock all** with several selected, or
  tap the faint padlock in a row of the markups list (its **Lock** column). Tap again to unlock.
- **What it does:** a locked markup can still be selected, but it can't be moved, reshaped,
  restyled, renamed (subject, label, text), erased, deleted or flattened. Its **comment** and
  **status** can still change, so a review goes on. Its selection shows a padlock and no handles.
- **With others:** dragging a group moves the unlocked ones and says how many locked ones stayed.
  Delete removes the unlocked ones. **Delete all markups** leaves locked markups too.
- Copies of a locked markup (Duplicate, copy and paste) start unlocked.
- The **Lock** column filters like the others: *Locked* or *Not locked*.
- **In the PDF:** it's the annotation's *Locked* flag, the one Bluebeam and Acrobat use. A markup
  locked in Bluebeam opens locked here, and a markup locked here opens locked in Bluebeam.

## Bold, italic and fonts for text

Select a text box or callout, and **Properties** has **Font** (Helvetica, Times or Courier), **B** for
bold and **I** for italic, next to Font size. The box resizes to fit its text in the new look. With
the **Text Box** or **Callout** tool picked and nothing selected, the same settings apply to the next
ones you draw. Each click is one **Undo** step.

- **In Bluebeam:** they're saved with the PDF's own Helvetica, Times and Courier, so nothing is
  embedded. Bluebeam also gets the text box's style and rich text, so the look stays when you edit
  the text there.
- **Coming back:** bold, italic, Times and Courier set in Bluebeam come back into PDFSmith.

## Copying text off a sheet

**Select Text** (the **A** with a cursor, on the bar at the bottom beside Select; **Edit › Select Text**; Shift+T) picks words off the
drawing to copy them:

- **Drag over the words**, down the lines too, or **tap one word**. Nothing is drawn on the sheet.
- **Copy** is beside them (or Ctrl+C). Paste them in any app, or in a comment or note here. A note's lines run on as one paragraph;
  a heading or the next numbered note starts a new line. Copy a row of a table and its cells go into their own columns in Excel.
- **Put it on the drawing** (in the message after Copy), or Ctrl+V over a sheet, pastes them there as a text box.
- **Highlight**, beside Copy, highlights the same words.
- Tap beside the words, or Esc, to let go of them. A scanned sheet has to be [read](#reading-scanned-sheets) first.

## Highlighting text

**Highlight Text** (the **A** with a band behind it, on the tools' strip at the right; **Tools › Highlight Text**; Shift+H)
highlights the words themselves:

- **Drag over the words**, with a finger, the Pencil or the mouse. Whole words are taken, line by line as they read, and the next
  column of notes stays out of it. Started in the margin, it takes the line from its first word. Turned lettering works too.
- **Tap a word** for just that one.
- The tool stays on for the next.
- **Colors and thickness** are under its button: eleven colors and any other, and thin (along the letters' foot), medium, thick
  or extra thick. They're kept for the next ones, and the freehand Highlighter uses the same. To change one that's there, select it: they're in
  Properties too.
- The same words again: *Highlighted already*, with **Take it off**. More of the line over a highlight takes its place.
- The words are in the **Markups list** (Label), in Properties and in the Excel export, so what you highlighted can be read as a list.
- A **scanned sheet** is a picture: its words have to be [read](#reading-scanned-sheets) first, and the message that says so has the
  button.

The PDF gets a text highlight of its own kind, as Bluebeam's and Acrobat's are, and text highlights made there can be changed here.
The freehand **Highlighter** (I) is under the button on the right (tap it again), for anything that isn't words.

## Writing notes by hand: Write

Writing small on a plan with a finger or the Pencil comes out hard to read. **Write** (under **Pen**
on the right, or **W**) gives you a pad to write on instead:

1. Tap the drawing where the note goes. A pad with ruled lines opens at the bottom of the
   screen, and a blue mark shows the spot. Tap elsewhere on the drawing to move it.
2. **Handwriting:** write big and comfortably on the lines. The drawing shows a live preview of
   how it will look there.
   - **Undo** takes back a stroke and **Clear** starts over.
   - The page gives you new lines as you go: it grows a line under what you've written, and when
     you've written the last line in view to its end and rest the Pencil a moment, it scrolls on (a
     pause mid-line leaves it where it is, so your next word goes where you write it). **Enter** goes
     to the next line at once. With Apple Pencil, a finger scrolls the page.
   - **Tidy** (on unless you turn it off; remembered): on the drawing, each word is set straight on
     its line, its size is evened a little with the others', the spaces between words are evened and
     the lines start at one margin. The letters are still your own; only where they sit changes. The
     preview on the drawing shows it as you write; turn Tidy off to place it just as written.
   - **Size** is the font size on the sheet, 6 to 72 pt (**A−** / **A+** step through them). Handwriting
     is placed as if written in that size, and the color is yours to pick.
   - Once you've used Apple Pencil, a hand resting on the pad doesn't write — and never stops the
     Pencil: if the hand touched first, the Pencil still writes and the hand is let go. A hand resting
     on the pad while you write doesn't scroll the page under the Pencil either (move a finger on
     purpose, with the Pencil up, to scroll). Every stroke is kept: a quick dot (an *i*, a period) the
     iPad cuts short, and a stroke whose lift it never reported. Writing never selects words on the
     screen, so the iPad's Copy / Look Up menu stays away (from version 1.42: see the bottom of the
     **Help** menu).
3. **✓ Place** puts it on the drawing, small and neat. The strokes are smoothed and drawn with an
   even line, in proportion to their size. The note is one markup: select it, move it or delete it
   as a whole. In the PDF it's one Bluebeam pen markup holding all its strokes.

**Turning handwriting into text:**

- **Aa Text** on the pad: write in the box with **Apple Pencil**, and iPad turns your handwriting
  into typed text as you write. This is iPad's Scribble, which is on unless it was turned off in
  Settings › Apple Pencil. You can also type, or dictate with the keyboard's microphone. **✓ Place** puts
  it on the drawing as a text box sized to it, in the font size you picked.
  - A blue blinking cursor is always in the box, even when the box isn't active, so you can see
    where you are. It's the height of the letters and sits on the line, like the letters do. Tap the
    box to move it. **Keyboard** shows the on-screen keyboard and a second tap hides it; the pad
    remembers your choice for next time. To start with it's on for a phone or tablet where no Apple
    Pencil has been used, and off once a Pencil has been.
  - Keys for when there's no keyboard, all working where the cursor is: **⌫** deletes the
    character before the cursor (hold it to keep deleting; a whole indent goes at once), **Tab**
    indents and **Enter** starts a new line.
  - The lined page scrolls on as you go down, always with a blank line under the cursor.
  - On a keyboard, Tab indents in the box and Shift+Tab takes it back.
  - The indent stays on the drawing and in Bluebeam.
  - **Font**, **B** (bold) and **I** (italic) set the look, and the box shows it as you write. The pad
    remembers the look.
  - **Lists, like Word:** **Bullets** and **Numbering** (on the second row) turn the line, or the
    selected lines, into a list.
    - **Enter** gives the next item. Enter on an empty item backs out a level, then ends the list.
    - **Tab** makes an item a child of the one above, and **⇤** (or Shift+Tab) backs it out.
    - Each level has its own marker: bullets **•**, **–**, **›** and numbers **1.**, **a.**, **i.**.
    - Numbers follow every change: add, remove or move an item and the rest renumber.
    - **⌫** right after a marker takes it off.
    - Tapping Bullets or Numbering again turns the lines back to plain text.
    - The markers are part of the text, so the list looks the same on the drawing and in Bluebeam.
- **Editing a text box:** what you place stays an editable text box. With **Write** still on, tap
  it. With **Select**, tap it twice or double-tap it. It opens on the pad with its text, size, color
  and look, and Scribble, the keys and lists all work there. **✓ Done** updates it in place, and
  one **Undo** takes the change back.
- **A note already on the drawing:** select it and tap **Aa Convert to text…** in Properties. The
  pad opens in Text, with the handwriting shown above the box. Write it again with the Pencil or
  type it. **✓ Place** replaces the handwriting with the text, in the same spot and color. One
  **Undo** brings the handwriting back. This works for any pen markup.

**Tidying what you write with the Pen:** you can also write straight on the drawing with the
**Pen**, then let **Tidy** set it straight, as the pad does: each line's words are set level on the
line (where its first word stands), their sizes and the spaces between them are evened, and the
lines start at one margin. The letters are still your own; only where they sit changes.

- **Tidy what I wrote** in the Pen's Properties tidies everything written since you picked the
  Pen.
- **Tidy writing** tidies what's selected: one note (beside **Aa Convert to text…**), or the strokes
  picked with **Select Multiple**. Among them, a shape that isn't writing (a circle round the note, an
  arrow) stays as you drew it, and locked markups stay as they are.
- There are no ruled lines on the drawing, so the lines and the size of the writing are worked out
  from the writing itself, even when a line runs uphill. One **Undo** puts it back as written.

PDFSmith can't read handwriting that's already on the drawing by itself: that needs a
recognition service the app doesn't have. The text is read as you write, by iPad.

On a keyboard: **Esc** closes the pad, **Ctrl+Z** takes back a stroke, **Ctrl+Enter** places it.
With Repeat Tool on, Write stays on for the next note.

## Smart pens & touch screens

Works with Apple Pencil (iPad), Surface Pen, Wacom and other styluses in Chrome, Edge and Safari.

- **Natural ink:** the Pen tool follows pen pressure, so lines get thicker as you press harder.
  Every pen sample is captured, so fast writing stays smooth. To turn pressure off, uncheck
  **Properties → Pressure-sensitive**.
- **Palm rejection:** after you first use a pen, fingers scroll and pinch to zoom instead of
  drawing, and touches are ignored while the pen is on the screen. A hand resting on the screen
  while you write, or just after, doesn't scroll, zoom, tap or undo: two fingers of it lifting
  aren't a two-finger tap. To scroll, move a finger on purpose with the pen up. To change this, use
  **PDFSmith › Fingers:** (auto / scroll & zoom only / draw like a pen).
- **Every stroke kept:** a quick dot, a stroke the iPad cancels, and a stroke whose lift the iPad
  never reports are all kept. The next stroke, or the Pencil hovering above the screen, places it.
- **Erasing:** flip the pen to its eraser end to erase markups with any tool selected. Pens without
  an eraser end, such as Apple Pencil, use the **Eraser** tool (X). Undo brings markups back.
- **Barrel button:** hold it and drag to pan.
- **Two fingers:** pinch to zoom and drag to scroll, on any device. Only the drawing zooms: a pinch or a
  double tap on the toolbar, the Markups bar or a panel does nothing, so the app always fills the screen.
- **Full keyboard:** tapped with Apple Pencil, a box gets only the iPad's small bar at the bottom (or its
  small floating keyboard), and with a keyboard case, a Bluetooth keyboard or a Mac nearby (Universal
  Control) its keyboard stays hidden. Tap **⌨ Full keyboard**, just above that bar, or turn on **PDFSmith › Full
  keyboard in every box**: PDFSmith's own keyboard comes up, as wide as the screen, in every box from
  then on. It's laid out like Apple's, on the iPad and on the iPhone, and works the same way:
  - **Swipe down** on a key for the gray character above its letter (*1* on Q, *"* on L). **.?123** has the numbers and signs,
    **#+=** more of them; a space after a number goes back to the letters.
  - **Hold** a key for the characters like it: accents, and on **1** the fractions (½ ¼ ¾ ⅛).
  - **Hold space** and slide to move the cursor. **Space twice** ends the sentence with a period. **⇧ twice** keeps capitals on.
  - **The microphone**, in a box you can talk to, starts and stops listening.
  - The row above the keys: undo, redo, the cursor left and right, **Select all**, **Cut**, **Copy**, **Paste**, **Delete** (for what's
    selected), and on the iPad ½ ¼ ¾ ° ×.
  - The key in the corner with a small keyboard on it puts it away, and the iPad's own doesn't come up instead. Tap the box to
    have it back. **The globe** goes back to the iPad's own. The writing pad's **Keyboard** key brings it up too.
- **Swipe to turn the page:** a quick flick to the left for the next page, to the right for the one before, with one finger or
  two, in single page and continuous view. Up and down never turns it. A slower drag moves the sheet instead. Zoomed in, flick
  from the sheet's side. Once a Pencil has been used, it works with any tool.
- **Moving around a sheet** keeps going for as long as your fingers do, and it doesn't stop at the sheet's edges: there's empty
  space all around, like in Bluebeam, so you can bring any side or corner to the middle of the screen, at any zoom. A drag on the empty space moves the sheet too,
  with a finger, the Pencil or a mouse, whatever tool is on. **Fit page**
  or **Fit width** puts the sheet back. It keeps going with the Pencil still in your hand, and after you lift one of two fingers.
  A hand resting while you write doesn't move it.
- **A markup selected** has **Cut**, **Copy** and **Delete** beside it (tablets and phones); a deleted one
  comes back with **Undo**. After Copy or Cut, tap where it goes. A finger drags what's selected, even once a Pencil
  has been used; anywhere else it scrolls.

## Dimensions vs. measurements

- **Dimension (Shift+D)** is for photos and anything without a reliable scale. You draw the line
  and type whatever value you want, or nothing. It never calculates anything.
- **Length (M)** calculates the distance from the sheet's scale, so it's for scaled drawings.
- **Pull a dimension out:** with **Select**, drag a length or dimension. Its line moves out parallel,
  with extension lines back to the points you measured, and those points stay pinned where they are,
  so the value doesn't change. Pull it to either side. Drag back close to what you measured and it
  snaps back onto it, or use **Back onto the line** in Properties. Drag an end to measure again. Undo
  works. It's saved as the PDF line's leader lines (`/LL`), which Bluebeam draws the same way, and
  lengths pulled out in Bluebeam open pulled out here.
- **Move the text along the line:** grab a length's or dimension's text and drag along the line. The
  text slides, even a little past either end (the line runs on to it), which helps on short
  dimensions. Dragging the text across the line pulls the line out instead, whichever way the drag
  starts. Grabbing the line away from the text only pulls. Drag the text back near the middle and it
  snaps there, or use **Text to the middle**. It's saved as the line's caption offset (`/CO`), which
  Bluebeam reads.
- To turn length measurements you've already drawn into blank dimensions, use
  **Document › Lengths into dimensions…**. For a single one, select it and click
  **Make it a dimension** in Properties.

## Measuring tips

1. Choose the sheet's scale in **Properties → Measurement scale**, such as `1/4" = 1'-0"`.
   Presets assume the PDF is at true sheet size, which is normal for CAD-exported sets. Pick a
   measuring tool on a sheet that has no scale yet and you're asked for it (once per sheet): a scale
   from the list, **Calibrate on the drawing…**, or **Viewports** for details at other scales.
   **Not now** measures at paper size; **PDFSmith › Ask for the scale when measuring** turns the question
   off or on.
2. If the scale is unknown or the PDF was resized, use **Calibrate (K)**. Drag along a known
   dimension and enter its real length.
3. Use **Length (M)**, **Area (Shift+R)**, **Volume (Shift+V)** or **Count (O)**, or pick a
   ready-made tool from the **Tool Chest**. Click points, then double-click or press Enter to
   finish. Hold **Shift** to snap lines to 45°.
4. For an opening inside an area (a shaft or column), select the area and click **+ Cutout**.
5. Set a volume's depth in **Properties → Depth**, such as `0'-4"`.
6. Click **Export to Excel** for the quantity summary.

## Viewports: details at another scale

A sheet often has details drawn at other scales than the plan: an enlarged plan at 1/2" = 1'-0", a
wall section at 3/4", a stair at 1". A **viewport** is a box around one of them with its own scale,
like Bluebeam's.

- **Measure → Viewport (Shift+K):** drag a box around the detail, then give it a name (*Detail 3*,
  *Enlarged plan*) and its scale, or **Calibrate on a dimension inside it…**.
- **What uses it:** a measurement uses the scale of the viewport it starts in. Everywhere else on
  the sheet uses the sheet's scale. A viewport drawn inside another (a detail within a detail) wins
  inside it. Lengths, areas and volumes show their values in the right scale in the markups list,
  Excel, the completion matrix and Bluebeam.
- **On the drawing:** a dashed frame with a tab showing its name and scale. It isn't printed or
  flattened, and isn't a markup in the lists. The status bar shows which viewport the pointer is in.
- **Change it:** select it by its frame or its tab. Properties has its name, how many measurements
  use it, and **Calibrate in this viewport…**. The **Measurement scale** box sets its scale. Drag a
  corner to resize it, drag it to move it, or delete it. Selecting a measurement inside a viewport
  shows the viewport's scale in the scale box, and changing it changes the viewport's.
- **The page's viewports** are listed under Measurement scale (tap one to go to it), with
  **＋ Viewport**.
- **In the PDF:** viewports are saved in each page's viewport list (`/VP`, with a name, box and
  scale), where Bluebeam and Acrobat read them. Viewports in a PDF from Bluebeam open here as
  viewports, and one covering the whole page sets that page's scale. Each measurement also carries
  its own scale. **Delete all markups** leaves viewports and spaces alone.

## Find

**Ctrl+F** (⌘F on a Mac or an iPad keyboard), or **Edit › Find…**, opens a bar over the drawing. Type, and
everything that matches lights up, starting with the sheet you're on.

- **Enter** goes to the next one and **Shift+Enter** to the one before (**F3** / **Shift+F3** too, or **‹ ›**). The drawing goes there,
  and zooms in when the lettering is too small to read.
- It finds words on the drawings, sideways ones too, and a name on two or three lines (BOILER over ROOM). It also finds what you've
  written: text boxes, notes, labels, photo descriptions and spaces' names. Capitals don't matter.
- **The list button** opens the **Search** panel on the left with every one, sheet by sheet. Tap one to go to it.
- **Esc** or **✕** closes it and clears the highlights. In the Completion matrix, Ctrl+F goes to its own **Find a space**.
- A scanned sheet, or one whose lettering is drawn as lines, has no text to find: the bar says how many of those there are, and
  offers to read them.

## Reading scanned sheets

A scanned drawing is only a picture of its words. **Document › Read scanned sheets…** reads them, on your device, and
puts each word into the PDF where it is on the sheet, unseen. From then on **Find**, **Auto Sheets** (numbers, names,
links) and **schedules** (Read from the drawing, Build Toolbox, tags on the plans) work on that sheet as on any other, here,
on your other devices, and in Bluebeam's own search. The drawing looks just the same.

- **It starts by itself when it's needed:** **Auto Sheets**, a schedule's box and a **Takeoff** read the scanned sheets first,
  then go on by themselves. The bar at the foot says what's next (*Reading scanned page 3 (3 of 12)… Next: Auto Sheets*);
  **Skip** goes on right away, without the sheets not read yet. **Find** offers it.
- It finds the sheets with no text: scans (one with only an approval stamp's words over it too), and CAD sheets whose lettering
  is drawn as lines (SHX fonts). From the menu, read all of them or only the one you're on. A sheet is read once: the PDF
  remembers it.
- It takes about 20 seconds a sheet, and you can keep working. **Stop** keeps what's been read. If PDFSmith closes halfway, it
  goes on from there the next time.
- Nothing is sent anywhere. The reader (4 MB) is downloaded the first time and stays on the device; after that it works offline.
- A clean scan comes out nearly whole. Small, faint or sideways lettering can be missed or misread, dimensions most of all, so
  check a dimension on the drawing itself. Handwriting isn't read.
- A protected PDF can't be changed, so words can't be put in it: print it to a new PDF first.

## Keyboard shortcuts

On iPad, **tap with two fingers to undo** and with three fingers to redo, on the drawing and when
marking up a photo. **Help › Keyboard shortcuts** has the full list. The common ones are V select,
P pen, Shift+T select text, Shift+H highlight text, W write (the handwriting pad), C cloud, T text, Q callout, S stamp, M length, Shift+R area,
O count, Ctrl+F find, Ctrl+Z undo and Ctrl+S save. With a shape half drawn (a space, an area, a polyline…), **Ctrl+Z**
takes back its last point and **Ctrl+Y** puts it back. Shift-click adds a markup to the selection, and Ctrl+A selects
every markup on the page. Shift+L places a legend. **Ctrl+← / Ctrl+→** go to the previous / next page,
in either view. **Alt+←** goes back after following a link to another sheet.

### Mouse, trackpad and keys

- **Pinch on a trackpad** (a Windows laptop's, a Mac's, or an iPad keyboard case's) to zoom the
  drawing: it follows your fingers, about the spot between them. **Ctrl + the wheel** zooms a step a
  notch, in either view. **Ctrl + = / −** zoom in and out, **Ctrl + 0** fits the width.
- **One sheet at a time** is how a drawing opens.
  - **Two fingers up and down on a touchpad** zoom in and out about the pointer, as the mouse wheel does. Out, they
    stop at the whole sheet.
  - **Two fingers left or right** change the page, one sheet a swipe: to the left for the next one, to the right for the one
    before. It works on a touchpad and on the iPad's screen (a quick flick there: slower, they move the sheet; spread or pinched,
    they zoom). Zoomed in on a touchpad, they move across the sheet first; swiped again at its side, it turns. A sheet doesn't
    turn while a shape is half drawn on it.
  - **To move around,** press and drag on empty paper, or press the wheel and drag. The sheet goes past the screen's edges, so
    its bottom or a corner can sit in the middle of the screen.
  - **View › Continuous** scrolls all the sheets instead; the app keeps the view you pick.
- **The mouse wheel in this view** zooms in and out about the pointer, like Bluebeam, out to the whole sheet (**Ctrl + −** goes smaller). In continuous
  scrolling the wheel (and two fingers up and down) scrolls the pages.
- **Press the wheel and drag** (the middle button) to pan, on the page or beside it, whatever tool is
  on: nothing is drawn.
- **Ctrl+← / Ctrl+→** (⌘ on a Mac or an iPad keyboard) go to the previous / next page in either view,
  with a markup selected too (it isn't moved; the arrows alone still nudge it). In a box they move the
  cursor by a word, as usual. **Page Up / Page Down**, **Home / End** and **‹ ›** work as before.

## Limitations

- Bluebeam keeps a count as its own grouped object. Counts saved from here open as separate
  numbered circles, each with "Count n of N" in its comment.
- Bluebeam sticky notes, its own image stamps, underlined and struck-out text and its own count markups
  open as view-only. They stay in the PDF and are saved back unchanged.
- Photos and files added in Bluebeam open in PDFSmith when they are file attachments in the PDF.
  Images placed with Bluebeam's own tools are view-only here (see above).
- Replies made in Bluebeam are merged into the markup's comment, so they go back to Bluebeam as
  part of the comment rather than as separate replies.
- Find and **Auto Sheets** need text in the PDF: a scanned sheet has to be [read](#reading-scanned-sheets) first.
- Markup text uses Helvetica in the saved PDF, which supports Latin characters only.

## Tests

`tests/` opens the app in a real browser, as a PC, an iPad and a phone, and uses it the way you would: draws, saves, opens the
PDF again and looks at what's in it. Every name in them is made up. Run them all before each release:

```
node tests/run.js            every one (about a minute and a half)
node tests/run.js spaces     only those with that in their name
```

They need Node and Playwright (`npm install playwright`). The Windows app's need Electron too: `npm ci` in `desktop/`, and
`xvfb-run` on Linux.

## Libraries

[pdf.js](https://mozilla.github.io/pdf.js/) (Apache-2.0) for rendering and
[pdf-lib](https://pdf-lib.js.org/) (MIT) for writing PDFs. Both are vendored in `vendor/`
so the app works offline.

[acad-ts](https://github.com/node-projects/acad-ts) (MIT, from ACadSharp) reads the .dwg and .dxf files.

[openskp](https://github.com/iamahsanmehmood/openskp) (MIT) reads the .skp files, with earcut (ISC) and fflate (MIT)
(`vendor/LICENSE-openskp.txt`).

[Tesseract](https://github.com/tesseract-ocr/tesseract), compiled for the web by
[tesseract.js-core](https://github.com/naptha/tesseract.js-core) (both Apache-2.0), reads scanned sheets
(`scan/NOTICE.txt`).
