use std::fs;
use std::path::PathBuf;

use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

/// Name of the file holding all of NuzDiary's data, inside the app's data folder.
/// On macOS: ~/Library/Application Support/com.duesette.nuzdiary/nuzdiary.json
const DATA_FILE: &str = "nuzdiary.json";

/// Works out where the data file lives, creating the app's data folder if needed.
fn data_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(DATA_FILE))
}

/// Returns the saved data as a JSON string, or `None` if nothing has been saved yet.
/// Called from TypeScript with `invoke("load_data")`.
#[tauri::command]
fn load_data(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let path = data_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(&path).map(Some).map_err(|e| e.to_string())
}

/// Saves the given JSON string as the app's data.
/// Called from TypeScript with `invoke("save_data", { contents })`.
#[tauri::command]
fn save_data(app: tauri::AppHandle, contents: String) -> Result<(), String> {
    // Refuse anything that isn't valid JSON, so a bug can't write a corrupt file.
    serde_json::from_str::<serde_json::Value>(&contents)
        .map_err(|e| format!("refusing to save invalid JSON: {e}"))?;

    // Write to a temporary file first, then swap it in. If the app crashes mid-write,
    // the previous data file is still intact.
    let path = data_path(&app)?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, contents).map_err(|e| e.to_string())?;
    fs::rename(&tmp_path, &path).map_err(|e| e.to_string())
}

/// Downloaded artwork (sprites, box art, item icons) cached as PNGs in the data folder:
/// <data folder>/<kind>/<name>.png, e.g. sprites/25.png or boxart/emerald.png. The frontend
/// downloads each image the first time it's shown and saves it here, so it works offline
/// afterwards and none of it goes into the repository.
const IMAGE_KINDS: [&str; 4] = ["sprites", "boxart", "items", "artwork"];

fn image_path(app: &tauri::AppHandle, kind: &str, name: &str) -> Result<PathBuf, String> {
    // Both become part of a file path, so only known kinds and simple names like "oran-berry".
    if !IMAGE_KINDS.contains(&kind) {
        return Err(format!("unknown image kind: {kind}"));
    }
    if name.is_empty() || name.len() > 64 || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err(format!("invalid image name: {name}"));
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join(kind);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(format!("{name}.png")))
}

/// Returns a cached image's PNG bytes, or no bytes when it isn't cached yet.
/// `tauri::ipc::Response` sends the bytes as-is (an ArrayBuffer in JavaScript) instead of
/// turning them into a JSON array of numbers.
#[tauri::command]
fn load_image(app: tauri::AppHandle, kind: String, name: String) -> Result<tauri::ipc::Response, String> {
    let path = image_path(&app, &kind, &name)?;
    let bytes = if path.exists() { fs::read(&path).map_err(|e| e.to_string())? } else { Vec::new() };
    Ok(tauri::ipc::Response::new(bytes))
}

/// Saves a downloaded image. The same trick in the other direction: the frontend sends the raw
/// bytes as the request body (not JSON), with the kind and name in headers.
#[tauri::command]
fn save_image(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw bytes".into());
    };
    let header = |key: &str| {
        request
            .headers()
            .get(key)
            .and_then(|value| value.to_str().ok())
            .ok_or(format!("missing {key} header"))
    };
    // Only PNG files up to 4 MB: every PNG starts with these 8 bytes.
    const PNG_SIGNATURE: [u8; 8] = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
    if bytes.len() > 4 * 1024 * 1024 || !bytes.starts_with(&PNG_SIGNATURE) {
        return Err("not a PNG image".into());
    }
    fs::write(image_path(&app, header("image-kind")?, header("image-name")?)?, bytes).map_err(|e| e.to_string())
}

/// Asks where to save an exported run, then writes it there. Returns false if the player cancels.
/// The dialog is opened here rather than from the page, so the page can't pick the path itself.
/// `async` keeps it off the main thread, which the dialog needs.
#[tauri::command]
async fn export_run(app: tauri::AppHandle, file_name: String, contents: String) -> Result<bool, String> {
    serde_json::from_str::<serde_json::Value>(&contents)
        .map_err(|e| format!("refusing to export invalid JSON: {e}"))?;
    let picked = app
        .dialog()
        .file()
        .set_file_name(file_name)
        .add_filter("NuzDiary run", &["json"])
        .blocking_save_file();
    let Some(picked) = picked else {
        return Ok(false);
    };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    fs::write(&path, contents).map_err(|e| e.to_string())?;
    Ok(true)
}

/// In-game saves are at most 512 KB plus an emulator footer; this leaves room without reading
/// something huge by mistake.
const MAX_SAVE_SIZE: u64 = 2 * 1024 * 1024;

/// Reads an in-game save the player picked (its path comes from the file dialog), as raw bytes.
#[tauri::command]
fn read_save(path: String) -> Result<tauri::ipc::Response, String> {
    let meta = fs::metadata(&path).map_err(|e| format!("Couldn't open the save: {e}"))?;
    if !meta.is_file() {
        return Err("That's a folder, not a save file.".into());
    }
    if meta.len() > MAX_SAVE_SIZE {
        return Err("That file is too big to be an in-game save.".into());
    }
    fs::read(&path).map(tauri::ipc::Response::new).map_err(|e| format!("Couldn't read the save: {e}"))
}

/// When a save last changed, in milliseconds since 1970, or `None` if it's gone (moved, deleted,
/// or on a card that isn't plugged in). The run page polls this to notice in-game saves.
#[tauri::command]
fn save_modified(path: String) -> Option<u64> {
    let modified = fs::metadata(&path).ok()?.modified().ok()?;
    let since = modified.duration_since(std::time::UNIX_EPOCH).ok()?;
    Some(since.as_millis() as u64)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            load_data,
            save_data,
            load_image,
            save_image,
            export_run,
            read_save,
            save_modified
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
