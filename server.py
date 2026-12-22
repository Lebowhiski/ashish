import base64
import http.server
import io
import json
import os
import socketserver
import subprocess
import sys

PORT = 8080
if len(sys.argv) > 1:
    try:
        PORT = int(sys.argv[1])
    except ValueError:
        pass

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECTS_DIR = os.path.join(BASE_DIR, "projects")
PROJECTS_JSON = os.path.join(BASE_DIR, "projects.json")
ARCHIVED_JSON = os.path.join(BASE_DIR, "archived.json")


def _read_json(path, default):
    if not os.path.exists(path):
        return default
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def _write_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


def _sanitize_slug(slug):
    cleaned = slug.strip().replace(" ", "-").replace("/", "").replace("\\", "")
    # Preserve case if an existing directory uses uppercase (e.g., MAYA, DTALE)
    exact_dir = os.path.join(PROJECTS_DIR, os.path.basename(cleaned))
    if os.path.isdir(exact_dir):
        return os.path.basename(cleaned)
    return os.path.basename(cleaned.lower())


def _apply_layout_updates(layout_items):
    """Persist projects.json order and column/position fields for each active item."""
    slugs_order = [item["slug"] for item in layout_items]
    _write_json(PROJECTS_JSON, slugs_order)

    updated_count = 0
    for item in layout_items:
        slug = item["slug"]
        col = item.get("column", 1)
        pos = item.get("position", 1)

        if col == "random":
            column_val = "random"
        else:
            try:
                column_val = int(col)
            except (ValueError, TypeError):
                column_val = 1

        try:
            position_val = int(pos)
        except (ValueError, TypeError):
            position_val = 1

        meta_path = os.path.join(PROJECTS_DIR, slug, "metadata.json")
        if os.path.exists(meta_path):
            meta = _read_json(meta_path, {})
            meta["column"] = column_val
            meta["position"] = position_val
            _write_json(meta_path, meta)
            updated_count += 1
        else:
            print(f"⚠ Warning: Metadata not found for slug: {slug}")

    return updated_count


class CMSHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        # Override to make sure files are served from the directory containing server.py
        path = super().translate_path(path)
        rel_path = os.path.relpath(path, os.getcwd())
        return os.path.join(BASE_DIR, rel_path)

    def end_headers(self):
        # Prevent caching for dynamic CMS files so layout/code changes reflect immediately
        clean_path = self.path.split("?", 1)[0]
        if clean_path.endswith((".json", ".js", ".css", ".html")) or clean_path == "/":
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
            self.send_header("Pragma", "no-cache")
            self.send_header("Expires", "0")
        super().end_headers()

    def _read_body_json(self):
        content_length = int(self.headers.get("Content-Length", 0))
        post_data = self.rfile.read(content_length)
        return json.loads(post_data.decode("utf-8"))

    def _send_json(self, status_code, payload):
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(json.dumps(payload).encode("utf-8"))

    def do_POST(self):
        if self.path == "/api/save-layout":
            self.handle_save_layout()
        elif self.path == "/api/create-project":
            self.handle_create_project()
        elif self.path == "/api/archive-project":
            self.handle_archive_project()
        elif self.path == "/api/publish":
            self.handle_publish()
        else:
            self.send_error(404, "Endpoint not found")

    def handle_save_layout(self):
        try:
            payload = self._read_body_json()
            print(f"\n--- Saving Visual Layout (Received {len(payload)} items) ---")
            updated_count = _apply_layout_updates(payload)
            print(f"✔ Updated projects.json and {updated_count} metadata.json files.")
            print("--------------------------------------------------\n")
            self._send_json(200, {
                "status": "success",
                "message": f"Layout saved! Updated projects.json and {updated_count} metadata files successfully.",
            })
        except Exception as e:
            print(f"❌ Error saving layout details: {e}")
            self._send_json(500, {
                "status": "error",
                "message": f"Server failed to write files: {str(e)}",
            })

    def handle_archive_project(self):
        try:
            payload = self._read_body_json()
            raw_slug = payload.get("slug", "")
            action = payload.get("action", "archive").strip().lower()
            layout_items = payload.get("layout")

            if not raw_slug:
                raise ValueError("Project slug is required")
            if action not in ("archive", "restore"):
                raise ValueError("Invalid action; expected 'archive' or 'restore'")

            slug = _sanitize_slug(raw_slug)
            meta_path = os.path.join(PROJECTS_DIR, slug, "metadata.json")
            if not os.path.exists(meta_path):
                raise FileNotFoundError(f"Metadata not found for project '{slug}'")

            # Persist active grid layout first if provided so unsaved drag positions aren't lost
            if isinstance(layout_items, list):
                filtered_layout = [item for item in layout_items if item.get("slug") != slug]
                _apply_layout_updates(filtered_layout)

            active_list = _read_json(PROJECTS_JSON, [])
            archived_list = _read_json(ARCHIVED_JSON, [])
            meta = _read_json(meta_path, {})

            if action == "archive":
                prev_index = active_list.index(slug) if slug in active_list else len(active_list)
                meta["archived"] = True
                meta["archivedFromIndex"] = prev_index
                _write_json(meta_path, meta)
                active_list = [s for s in active_list if s != slug]
                if slug not in archived_list:
                    archived_list.insert(0, slug)
                _write_json(PROJECTS_JSON, active_list)
                _write_json(ARCHIVED_JSON, archived_list)
                print(f"✔ Archived project '{slug}'")
                msg = f"Archived '{meta.get('title', slug)}'."
            else:
                meta.pop("archived", None)
                prev_index = meta.pop("archivedFromIndex", None)
                _write_json(meta_path, meta)
                archived_list = [s for s in archived_list if s != slug]
                if slug not in active_list:
                    if isinstance(prev_index, int) and 0 <= prev_index <= len(active_list):
                        active_list.insert(prev_index, slug)
                    else:
                        active_list.append(slug)
                _write_json(PROJECTS_JSON, active_list)
                _write_json(ARCHIVED_JSON, archived_list)
                print(f"✔ Restored project '{slug}'")
                msg = f"Restored '{meta.get('title', slug)}' to grid."

            self._send_json(200, {
                "status": "success",
                "action": action,
                "slug": slug,
                "message": msg,
            })
        except Exception as e:
            print(f"❌ Error archiving/restoring project: {e}")
            self._send_json(500, {
                "status": "error",
                "message": f"Failed to update archive state: {str(e)}",
            })

    def handle_create_project(self):
        try:
            payload = self._read_body_json()

            title = payload.get("title", "Untitled").strip()
            slug = payload.get("slug", "").strip()
            category = payload.get("category", "design").strip()
            column = payload.get("column", 1)
            position = payload.get("position", 1)
            date = payload.get("date", "2025").strip()
            timeline = payload.get("timeline", "N/A").strip()
            role = payload.get("role", "Designer").strip()
            collaborators = payload.get("collaborators", "None").strip()
            description = payload.get("description", "").strip()
            raw_images = payload.get("images", [])

            if not slug:
                raise ValueError("Project slug is required")

            slug = os.path.basename(slug.lower().replace(" ", "-").replace("/", "").replace("\\", ""))
            project_dir = os.path.join(PROJECTS_DIR, slug)
            os.makedirs(project_dir, exist_ok=True)
            print(f"✔ Created project directory: {project_dir}")

            images_list = []
            for img in raw_images:
                if isinstance(img, dict) and "name" in img and "content" in img:
                    img_name = img["name"]
                    img_content = img["content"]

                    if "," in img_content:
                        _, base64_data = img_content.split(",", 1)
                    else:
                        base64_data = img_content

                    from PIL import Image, ImageOps
                    try:
                        file_bytes = base64.b64decode(base64_data)
                        base, ext = os.path.splitext(img_name)

                        if ext.lower() in [".jpg", ".jpeg", ".png"]:
                            webp_name = base + ".webp"
                            img_path = os.path.join(project_dir, webp_name)
                            try:
                                with Image.open(io.BytesIO(file_bytes)) as img_obj:
                                    img_obj = ImageOps.exif_transpose(img_obj)
                                    img_obj.save(img_path, "WEBP", quality=80)
                                print(f"✔ Converted and saved WebP image: {img_path}")
                                images_list.append(webp_name)
                            except Exception as pil_err:
                                print(f"⚠ PIL processing failed, falling back to original save: {pil_err}")
                                img_path = os.path.join(project_dir, img_name)
                                with open(img_path, "wb") as img_f:
                                    img_f.write(file_bytes)
                                images_list.append(img_name)
                        else:
                            img_path = os.path.join(project_dir, img_name)
                            with open(img_path, "wb") as img_f:
                                img_f.write(file_bytes)
                            print(f"✔ Saved non-image file: {img_path}")
                            images_list.append(img_name)
                    except Exception as img_err:
                        print(f"❌ Failed to decode/save image {img_name}: {img_err}")
                elif isinstance(img, str):
                    images_list.append(img)

            metadata = {
                "title": title,
                "category": category,
                "column": column,
                "position": position,
                "date": date,
                "timeline": timeline,
                "role": role,
                "collaborators": collaborators,
                "description": description,
                "images": images_list,
            }

            meta_path = os.path.join(project_dir, "metadata.json")
            _write_json(meta_path, metadata)
            print(f"✔ Wrote metadata.json at: {meta_path}")

            index_list = _read_json(PROJECTS_JSON, [])
            if slug not in index_list:
                index_list.append(slug)
                _write_json(PROJECTS_JSON, index_list)
                print(f"✔ Added slug '{slug}' to projects.json list.")

            self._send_json(200, {
                "status": "success",
                "message": "Project created successfully!",
                "projectDir": project_dir,
                "slug": slug,
            })
        except Exception as e:
            print(f"❌ Error creating project: {e}")
            self._send_json(500, {
                "status": "error",
                "message": f"Server failed to create project: {str(e)}",
            })

    def handle_publish(self):
        try:
            status_res = subprocess.run(
                ["git", "status", "--porcelain"],
                cwd=BASE_DIR,
                capture_output=True,
                text=True,
                timeout=15,
            )
            if status_res.returncode != 0:
                raise RuntimeError(status_res.stderr.strip() or "git status failed")

            has_changes = bool(status_res.stdout.strip())
            if has_changes:
                add_res = subprocess.run(["git", "add", "-A"], cwd=BASE_DIR, capture_output=True, text=True, timeout=15)
                if add_res.returncode != 0:
                    raise RuntimeError(add_res.stderr.strip() or "git add failed")

                commit_res = subprocess.run(
                    ["git", "commit", "-m", "Update portfolio via Visual CMS"],
                    cwd=BASE_DIR,
                    capture_output=True,
                    text=True,
                    timeout=15,
                )
                if commit_res.returncode != 0:
                    raise RuntimeError(commit_res.stderr.strip() or commit_res.stdout.strip() or "git commit failed")

            push_res = subprocess.run(
                ["git", "push", "origin", "main"],
                cwd=BASE_DIR,
                capture_output=True,
                text=True,
                timeout=45,
            )
            if push_res.returncode != 0:
                raise RuntimeError(push_res.stderr.strip() or push_res.stdout.strip() or "git push failed")

            msg = "Published changes to https://lebowhiski.github.io/ashish/!" if has_changes else "Synced with GitHub — https://lebowhiski.github.io/ashish/ is up to date."
            self._send_json(200, {
                "status": "success",
                "message": msg,
            })
        except Exception as e:
            print(f"❌ Error publishing to GitHub: {e}")
            self._send_json(500, {
                "status": "error",
                "message": f"Publish failed: {str(e)}",
            })


class ThreadingCMSServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    print(f"Visual CMS Server running at http://localhost:{PORT}")
    print("Press Ctrl+C to stop.")

    with ThreadingCMSServer(("", PORT), CMSHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nStopping Visual CMS Server...")
            httpd.server_close()
            sys.exit(0)
