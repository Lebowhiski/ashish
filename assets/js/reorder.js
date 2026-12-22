// Visual CMS Reorder, Creator, Archive & Publish Engine for Ashish NR Portfolio

document.addEventListener("DOMContentLoaded", () => {
    let allProjects = [];
    let archivedProjects = [];
    let isChanged = false;
    let selectedSlug = null;
    let activeView = "active"; // "active" | "archived"

    // DOM Elements
    const buckets = [
        document.getElementById("drag-col-1"),
        document.getElementById("drag-col-2"),
        document.getElementById("drag-col-3"),
        document.getElementById("drag-col-4"),
    ];

    const saveBtn = document.getElementById("save-btn");
    const publishBtn = document.getElementById("publish-btn");
    const statusIndicator = document.getElementById("save-status");

    const tabActive = document.getElementById("tab-active");
    const tabArchived = document.getElementById("tab-archived");
    const activeCountEl = document.getElementById("active-count");
    const archivedCountEl = document.getElementById("archived-count");
    const activeViewEl = document.getElementById("active-view");
    const archivedViewEl = document.getElementById("archived-view");
    const archivedGridEl = document.getElementById("archived-grid");
    const selectionBarEl = document.getElementById("selection-bar");

    // Form DOM Elements & State
    const form = document.getElementById("cms-form");
    const titleInput = document.getElementById("p-title");
    const slugInput = document.getElementById("p-slug");
    const categorySelect = document.getElementById("p-category");
    const metadataFields = document.getElementById("metadata-fields");
    const feedbackBox = document.getElementById("feedback-box");
    const feedbackMsg = document.getElementById("feedback-message");
    const createBtn = document.getElementById("create-btn");

    // Dropzone Elements & State
    const dropzone = document.getElementById("image-dropzone");
    const fileInput = document.getElementById("p-image-files");
    const filesList = document.getElementById("dropped-files-list");
    let uploadedFiles = []; // { name, base64, fileObject }

    // Click dropzone to trigger hidden file selector
    dropzone.addEventListener("click", () => fileInput.click());

    fileInput.addEventListener("change", (e) => {
        handleSelectedFiles(e.target.files);
        fileInput.value = "";
    });

    dropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropzone.classList.add("drag-over");
    });

    dropzone.addEventListener("dragleave", () => {
        dropzone.classList.remove("drag-over");
    });

    dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropzone.classList.remove("drag-over");
        handleSelectedFiles(e.dataTransfer.files);
    });

    function handleSelectedFiles(files) {
        const imageFiles = [...files].filter((f) => f.type.startsWith("image/"));

        imageFiles.forEach((file) => {
            if (uploadedFiles.some((existing) => existing.name === file.name)) {
                return;
            }

            const reader = new FileReader();
            reader.onload = (e) => {
                uploadedFiles.push({
                    name: file.name,
                    base64: e.target.result,
                    fileObject: file,
                });
                renderDroppedFiles();
            };
            reader.readAsDataURL(file);
        });
    }

    function renderDroppedFiles() {
        filesList.innerHTML = "";

        uploadedFiles.forEach((file, index) => {
            const row = document.createElement("div");
            row.className = "dropped-file-row";

            row.innerHTML = `
                <div class="dropped-file-info">
                    <img class="dropped-file-preview" src="${file.base64}" alt="${file.name}">
                    <span class="dropped-file-name" title="${file.name}">${file.name}</span>
                </div>
                <button type="button" class="remove-file-btn" data-index="${index}">&times;</button>
            `;

            row.querySelector(".remove-file-btn").addEventListener("click", (e) => {
                e.stopPropagation();
                const idx = parseInt(e.target.getAttribute("data-index"), 10);
                uploadedFiles.splice(idx, 1);
                renderDroppedFiles();
            });

            filesList.appendChild(row);
        });
    }

    // Real-time Title Slugifier
    titleInput.addEventListener("input", () => {
        slugInput.value = titleInput.value
            .toLowerCase()
            .replace(/[^a-z0-9\s-]/g, "")
            .replace(/\s+/g, "-")
            .replace(/-+/g, "-")
            .trim();
    });

    categorySelect.addEventListener("change", () => {
        metadataFields.style.display = categorySelect.value === "art" ? "none" : "block";
    });

    // Unified Project Creator Submission
    form.addEventListener("submit", async (e) => {
        e.preventDefault();

        const title = titleInput.value.trim();
        const slug = slugInput.value.trim();
        const category = categorySelect.value;
        const column = parseInt(document.getElementById("p-column").value, 10);
        const position = parseInt(document.getElementById("p-position").value, 10);
        const desc = document.getElementById("p-description").value.trim();

        if (uploadedFiles.length === 0) {
            feedbackBox.style.display = "block";
            feedbackBox.className = "feedback-box error";
            feedbackMsg.innerHTML = "<strong>Validation Error:</strong> Please drag and drop or select at least one project image.";
            feedbackBox.scrollIntoView({ behavior: "smooth" });
            return;
        }

        const imagesPayload = uploadedFiles.map((file) => ({
            name: file.name,
            content: file.base64,
        }));

        const date = category === "design" ? (document.getElementById("p-date").value.trim() || "2025") : "2025";
        const timeline = category === "design" ? (document.getElementById("p-timeline").value.trim() || "N/A") : "N/A";
        const role = category === "design" ? (document.getElementById("p-role").value.trim() || "Designer") : "Illustration";
        const collaborators = category === "design" ? (document.getElementById("p-collaborators").value.trim() || "None") : "None";

        const newProjectPayload = {
            title,
            slug,
            category,
            column,
            position,
            date,
            timeline,
            role,
            collaborators,
            description: desc || (category === "art" ? "An original digital illustration by Ashish N Remesh." : ""),
            images: imagesPayload,
        };

        try {
            feedbackBox.style.display = "block";
            feedbackBox.className = "feedback-box";
            feedbackMsg.innerHTML = "Uploading files and creating project directories...";

            createBtn.disabled = true;
            createBtn.textContent = "CREATING...";

            const response = await fetch("/api/create-project", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(newProjectPayload),
            });

            createBtn.disabled = false;
            createBtn.textContent = "CREATE & ADD TO GRID";

            if (!response.ok) {
                throw new Error("HTTP error creating project");
            }

            const result = await response.json();

            feedbackBox.className = "feedback-box success";
            feedbackMsg.innerHTML = `
                <strong>Project created successfully!</strong><br>
                <span style="color:#ffffff;">Directory:</span> <code>projects/${result.slug}/</code><br>
                <span style="color:#ffffff;">Uploaded:</span> <code>${imagesPayload.length} images saved directly on disk.</code><br>
                <span style="color:#ffffff;">Success:</span> Your images are saved and card thumbnail has been added to the grid!
            `;

            form.reset();
            uploadedFiles = [];
            renderDroppedFiles();
            metadataFields.style.display = "block";

            await loadWorkspace();
        } catch (error) {
            console.error("Error creating project:", error);
            feedbackBox.className = "feedback-box error";
            feedbackMsg.innerHTML = "<strong>Error:</strong> Failed to create project. Make sure server.py is running.";
            createBtn.disabled = false;
            createBtn.textContent = "CREATE & ADD TO GRID";
        }
    });

    async function fetchMetadataList(slugs) {
        const fetchPromises = slugs.map(async (slug) => {
            try {
                const metaResponse = await fetch(`projects/${slug}/metadata.json`);
                if (!metaResponse.ok) return null;
                const metadata = await metaResponse.json();
                return { slug, ...metadata };
            } catch (e) {
                console.error(`Failed to fetch metadata for: ${slug}`, e);
                return null;
            }
        });

        const loaded = await Promise.all(fetchPromises);
        return loaded.filter((p) => p !== null);
    }

    // Retrieve active and archived portfolio databases
    async function loadWorkspace() {
        try {
            statusIndicator.textContent = "LOADING DATABASE...";

            const [activeRes, archivedRes] = await Promise.all([
                fetch("projects.json"),
                fetch("archived.json").catch(() => null),
            ]);

            const activeSlugs = activeRes.ok ? await activeRes.json() : [];
            const archivedSlugs = archivedRes && archivedRes.ok ? await archivedRes.json() : [];

            const [loadedActive, loadedArchived] = await Promise.all([
                fetchMetadataList(activeSlugs),
                fetchMetadataList(archivedSlugs),
            ]);

            allProjects = loadedActive.filter((p) => !p.archived);
            archivedProjects = [
                ...loadedActive.filter((p) => p.archived),
                ...loadedArchived,
            ];

            if (
                selectedSlug &&
                !allProjects.some((p) => p.slug === selectedSlug) &&
                !archivedProjects.some((p) => p.slug === selectedSlug)
            ) {
                selectedSlug = null;
            }

            renderWorkspace();
            renderArchivedView();
            updateCountsAndSelectionBar();
            markAsSaved(true);
        } catch (e) {
            console.error("Error building workspace:", e);
            statusIndicator.textContent = "FAILED TO LOAD DATABASE";
        }
    }

    function updateCountsAndSelectionBar() {
        activeCountEl.textContent = String(allProjects.length);
        archivedCountEl.textContent = String(archivedProjects.length);

        const activePool = activeView === "active" ? allProjects : archivedProjects;
        const selected = activePool.find((p) => p.slug === selectedSlug);

        if (!selected) {
            selectionBarEl.innerHTML = `<span class="selection-hint">${
                activeView === "active"
                    ? "CLICK A CARD TO SELECT / DRAG TO REORDER"
                    : "CLICK AN ARCHIVED CARD TO SELECT OR RESTORE"
            }</span>`;
            return;
        }

        const typeTag = selected.category === "art" ? "ART" : "DESIGN";
        const actionLabel = activeView === "active" ? "ARCHIVE" : "RESTORE";
        const actionClass = activeView === "active" ? "action-alert" : "action-active";

        selectionBarEl.innerHTML = `
            <span class="selection-summary">SELECTED: ${selected.title} (${typeTag} / COL ${selected.column || 1} / POS ${selected.position || 1})</span>
            <button type="button" id="selected-toggle-archive-btn" class="text-action ${actionClass}">${actionLabel}</button>
            <button type="button" id="selected-clear-btn" class="text-action action-muted" title="Clear selection">×</button>
        `;

        document.getElementById("selected-toggle-archive-btn").addEventListener("click", () => {
            toggleArchiveState(selected.slug, activeView === "active" ? "archive" : "restore");
        });

        document.getElementById("selected-clear-btn").addEventListener("click", () => {
            selectProject(null);
        });
    }

    function selectProject(slug) {
        selectedSlug = slug === selectedSlug ? null : slug;
        document.querySelectorAll(".drag-card-item, .archived-card").forEach((el) => {
            el.classList.toggle("selected", el.getAttribute("data-slug") === selectedSlug);
        });
        updateCountsAndSelectionBar();
    }

    function setActiveView(view) {
        activeView = view;
        selectedSlug = null;
        tabActive.setAttribute("aria-pressed", String(view === "active"));
        tabArchived.setAttribute("aria-pressed", String(view === "archived"));
        activeViewEl.hidden = view !== "active";
        archivedViewEl.hidden = view !== "archived";
        document.querySelectorAll(".drag-card-item, .archived-card").forEach((el) => el.classList.remove("selected"));
        updateCountsAndSelectionBar();
    }

    tabActive.addEventListener("click", () => setActiveView("active"));
    tabArchived.addEventListener("click", () => setActiveView("archived"));

    function buildThumbHtml(project) {
        const hasImages = project.images && project.images.length > 0;
        const imagePath = hasImages ? `projects/${project.slug}/${project.images[0]}` : "";
        if (!imagePath) {
            return `<div class="drag-card-thumb" style="background:#1a1a1a; display:flex; align-items:center; justify-content:center; font-size:8px; color:#555; text-align:center;">NO IMG</div>`;
        }
        return `<img class="drag-card-thumb" src="${imagePath}" alt="${project.title}" onerror="this.outerHTML='<div class=\\'drag-card-thumb\\' style=\\'background:#1a1a1a; display:flex; align-items:center; justify-content:center; font-size:8px; color:#555; text-align:center;\\'>NO IMG</div>';">`;
    }

    function renderWorkspace() {
        buckets.forEach((b) => {
            b.innerHTML = "";
        });

        const colLists = [[], [], [], []];

        allProjects.forEach((project) => {
            let col = parseInt(project.column, 10);
            if (isNaN(col) || col < 1 || col > 4) {
                col = 1;
            }
            colLists[col - 1].push(project);
        });

        const sortByPosition = (a, b) => {
            const posA = a.position !== undefined ? parseInt(a.position, 10) : 999;
            const posB = b.position !== undefined ? parseInt(b.position, 10) : 999;
            return posA - posB;
        };

        colLists.forEach((list, idx) => {
            list.sort(sortByPosition);
            list.forEach((p) => renderCard(p, buckets[idx]));
        });

        setupDragAndDrop();
    }

    function renderCard(project, bucketElement) {
        const card = document.createElement("div");
        card.className = "drag-card-item";
        if (project.slug === selectedSlug) {
            card.classList.add("selected");
        }
        card.setAttribute("draggable", "true");
        card.setAttribute("data-slug", project.slug);

        const typeTag = project.category === "art" ? "ART" : "DESIGN";

        card.innerHTML = `
            <div class="drag-card-main">
                ${buildThumbHtml(project)}
                <div class="drag-card-details">
                    <div class="drag-card-title">${project.title}</div>
                    <div class="drag-card-meta">${typeTag} / COL ${project.column} / POS ${project.position || 0}</div>
                </div>
            </div>
            <button type="button" class="text-action action-alert card-inline-action" draggable="false" title="Archive project">ARCHIVE</button>
        `;

        card.addEventListener("click", () => {
            selectProject(project.slug);
        });

        const archiveBtn = card.querySelector(".card-inline-action");
        archiveBtn.addEventListener("mousedown", (e) => e.stopPropagation());
        archiveBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            toggleArchiveState(project.slug, "archive");
        });

        bucketElement.appendChild(card);
    }

    function renderArchivedView() {
        archivedGridEl.innerHTML = "";

        if (archivedProjects.length === 0) {
            archivedGridEl.innerHTML = `<div class="archived-empty">NO ARCHIVED PROJECTS</div>`;
            return;
        }

        archivedProjects.forEach((project) => {
            const card = document.createElement("div");
            card.className = "archived-card";
            if (project.slug === selectedSlug) {
                card.classList.add("selected");
            }
            card.setAttribute("data-slug", project.slug);

            const typeTag = project.category === "art" ? "ART" : "DESIGN";
            card.innerHTML = `
                <div class="drag-card-main">
                    ${buildThumbHtml(project)}
                    <div class="drag-card-details">
                        <div class="drag-card-title">${project.title}</div>
                        <div class="drag-card-meta">${typeTag} / COL ${project.column || 1} / POS ${project.position || 1}</div>
                    </div>
                </div>
                <button type="button" class="text-action action-active card-inline-action" title="Restore to active grid">RESTORE</button>
            `;

            card.addEventListener("click", () => {
                selectProject(project.slug);
            });

            const restoreBtn = card.querySelector(".card-inline-action");
            restoreBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                toggleArchiveState(project.slug, "restore");
            });

            archivedGridEl.appendChild(card);
        });
    }

    // HTML5 Drag and Drop Handlers
    function setupDragAndDrop() {
        const cards = document.querySelectorAll(".drag-card-item");

        cards.forEach((card) => {
            card.addEventListener("dragstart", handleDragStart);
            card.addEventListener("dragend", handleDragEnd);
        });

        buckets.forEach((bucket) => {
            bucket.addEventListener("dragover", handleDragOver);
            bucket.addEventListener("dragenter", handleDragEnter);
            bucket.addEventListener("dragleave", handleDragLeave);
            bucket.addEventListener("drop", handleDrop);
        });
    }

    function handleDragStart(e) {
        this.classList.add("dragging");
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", this.getAttribute("data-slug"));
    }

    function handleDragEnd() {
        this.classList.remove("dragging");
        updateCardsVisualMetadata();
    }

    function handleDragEnter(e) {
        e.preventDefault();
        this.classList.add("drag-over");
    }

    function handleDragLeave() {
        this.classList.remove("drag-over");
    }

    function handleDragOver(e) {
        e.preventDefault();
        const draggingCard = document.querySelector(".dragging");
        if (!draggingCard) return;

        const afterElement = getDragAfterElement(this, e.clientY);
        if (afterElement == null) {
            this.appendChild(draggingCard);
        } else {
            this.insertBefore(draggingCard, afterElement);
        }

        markAsSaved(false);
    }

    function handleDrop(e) {
        e.preventDefault();
        this.classList.remove("drag-over");
        updateCardsVisualMetadata();
    }

    function getDragAfterElement(container, y) {
        const draggableElements = [...container.querySelectorAll(".drag-card-item:not(.dragging)")];

        return draggableElements.reduce(
            (closest, child) => {
                const box = child.getBoundingClientRect();
                const offset = y - box.top - box.height / 2;

                if (offset < 0 && offset > closest.offset) {
                    return { offset: offset, element: child };
                }
                return closest;
            },
            { offset: Number.NEGATIVE_INFINITY }
        ).element;
    }

    function buildLayoutPayload() {
        const payload = [];
        buckets.forEach((bucket, index) => {
            const colNum = index + 1;
            const cards = bucket.querySelectorAll(".drag-card-item");
            cards.forEach((card, posIndex) => {
                payload.push({
                    slug: card.getAttribute("data-slug"),
                    column: colNum,
                    position: posIndex + 1,
                });
            });
        });
        return payload;
    }

    function updateCardsVisualMetadata() {
        buckets.forEach((bucket, index) => {
            const colNum = index + 1;
            const cards = bucket.querySelectorAll(".drag-card-item");

            cards.forEach((card, posIndex) => {
                const slug = card.getAttribute("data-slug");
                const project = allProjects.find((p) => p.slug === slug);
                if (project) {
                    project.column = colNum;
                    project.position = posIndex + 1;
                }
                const typeTag = project ? (project.category === "art" ? "ART" : "DESIGN") : "ART";
                const metaEl = card.querySelector(".drag-card-meta");
                if (metaEl) {
                    metaEl.textContent = `${typeTag} / COL ${colNum} / POS ${posIndex + 1}`;
                }
            });
        });
        updateCountsAndSelectionBar();
    }

    function markAsSaved(saved) {
        isChanged = !saved;
        if (isChanged) {
            statusIndicator.textContent = "UNSAVED CHANGES*";
            statusIndicator.classList.add("unsaved");
        } else {
            statusIndicator.textContent = "ALL CHANGES SAVED";
            statusIndicator.classList.remove("unsaved");
        }
    }

    async function toggleArchiveState(slug, action) {
        try {
            statusIndicator.textContent = action === "archive" ? "ARCHIVING..." : "RESTORING...";
            const layout = isChanged ? buildLayoutPayload() : null;

            const response = await fetch("/api/archive-project", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ slug, action, layout }),
            });

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Failed to update archive state");
            }

            if (selectedSlug === slug) {
                selectedSlug = null;
            }

            await loadWorkspace();
            statusIndicator.textContent = (data.message || "UPDATED").toUpperCase();
        } catch (e) {
            console.error("Archive/restore failed:", e);
            statusIndicator.textContent = "ARCHIVE ERROR (CHECK SERVER)";
            statusIndicator.classList.add("unsaved");
        }
    }

    async function saveLayout() {
        if (saveBtn.classList.contains("saving")) return false;

        saveBtn.disabled = true;
        saveBtn.classList.add("saving");
        saveBtn.textContent = "SAVING...";

        const payload = buildLayoutPayload();

        try {
            const response = await fetch("/api/save-layout", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                throw new Error("HTTP error saving layout");
            }

            await response.json();
            saveBtn.disabled = false;
            saveBtn.classList.remove("saving");
            saveBtn.classList.add("success");
            saveBtn.textContent = "SAVED";
            markAsSaved(true);

            setTimeout(() => {
                saveBtn.classList.remove("success");
                saveBtn.textContent = "SAVE LAYOUT";
            }, 2000);
            return true;
        } catch (e) {
            console.error("Failed to save layout:", e);
            saveBtn.disabled = false;
            saveBtn.classList.remove("saving");
            saveBtn.classList.add("error");
            saveBtn.textContent = "SAVE ERROR";
            statusIndicator.textContent = "SAVE FAILED (CHECK SERVER)";

            setTimeout(() => {
                saveBtn.classList.remove("error");
                saveBtn.textContent = "SAVE LAYOUT";
            }, 3000);
            return false;
        }
    }

    async function publishLive() {
        if (publishBtn.classList.contains("saving")) return;

        if (window.location.hostname.endsWith("github.io") || window.location.protocol === "file:") {
            statusIndicator.textContent = "USE LOCALHOST:8080/REORDER.HTML TO PUBLISH";
            statusIndicator.classList.add("unsaved");
            return;
        }

        if (isChanged) {
            const savedOk = await saveLayout();
            if (!savedOk) return;
        }

        publishBtn.disabled = true;
        publishBtn.classList.add("saving");
        publishBtn.textContent = "PUBLISHING...";
        statusIndicator.textContent = "PUSHING TO GITHUB...";

        try {
            const response = await fetch("/api/publish", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({}),
            });

            const rawText = await response.text();
            let data = {};
            try {
                data = rawText ? JSON.parse(rawText) : {};
            } catch (_) {
                throw new Error("Run reorder.html on http://localhost:8080/reorder.html to publish");
            }
            if (!response.ok) {
                throw new Error(data.message || "Publish failed");
            }

            publishBtn.disabled = false;
            publishBtn.classList.remove("saving");
            publishBtn.classList.add("success");
            publishBtn.textContent = "PUBLISHED";
            statusIndicator.textContent = "LIVE ON GITHUB PAGES";
            statusIndicator.classList.remove("unsaved");

            setTimeout(() => {
                publishBtn.classList.remove("success");
                publishBtn.textContent = "PUBLISH LIVE";
            }, 3000);
        } catch (e) {
            console.error("Publish failed:", e);
            publishBtn.disabled = false;
            publishBtn.classList.remove("saving");
            publishBtn.classList.add("error");
            publishBtn.textContent = "PUBLISH ERROR";
            statusIndicator.textContent = `PUBLISH FAILED: ${e.message}`.toUpperCase();

            setTimeout(() => {
                publishBtn.classList.remove("error");
                publishBtn.textContent = "PUBLISH LIVE";
            }, 4000);
        }
    }

    saveBtn.addEventListener("click", saveLayout);
    publishBtn.addEventListener("click", publishLive);

    loadWorkspace();
});
