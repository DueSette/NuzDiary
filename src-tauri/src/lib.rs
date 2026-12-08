use std::fs;
use std::path::PathBuf;

use tauri::Manager;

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

/// Where a game's background artwork is stored: <data folder>/art/<game id>.txt
/// The file holds the image as a data URL (text), exactly as the frontend uses it.
fn art_path(app: &tauri::AppHandle, game_id: &str) -> Result<PathBuf, String> {
    // The id becomes part of a file path, so only allow simple ids like "emerald".
    // Anything else (e.g. "../../something") is rejected.
    if game_id.is_empty() || !game_id.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err(format!("invalid game id: {game_id}"));
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("art");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(format!("{game_id}.txt")))
}

#[tauri::command]
fn load_art(app: tauri::AppHandle, game_id: String) -> Result<Option<String>, String> {
    let path = art_path(&app, &game_id)?;
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(&path).map(Some).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_art(app: tauri::AppHandle, game_id: String, data_url: String) -> Result<(), String> {
    if !data_url.starts_with("data:image/") {
        return Err("not an image".into());
    }
    fs::write(art_path(&app, &game_id)?, data_url).map_err(|e| e.to_string())
}

#[tauri::command]
fn remove_art(app: tauri::AppHandle, game_id: String) -> Result<(), String> {
    let path = art_path(&app, &game_id)?;
    if path.exists() {
        fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Where a cached sprite is stored: <data folder>/sprites/<national dex number>.png
/// Sprites are downloaded by the frontend the first time they're shown and kept here, so they
/// work offline afterwards and never go into the repository.
fn sprite_path(app: &tauri::AppHandle, dex: u16) -> Result<PathBuf, String> {
    if !(1..=1025).contains(&dex) {
        return Err(format!("invalid Pokédex number: {dex}"));
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("sprites");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(format!("{dex}.png")))
}

/// Returns a cached sprite's PNG bytes, or no bytes when it isn't cached yet.
/// `tauri::ipc::Response` sends the bytes as-is (an ArrayBuffer in JavaScript) instead of
/// turning them into a JSON array of numbers.
#[tauri::command]
fn load_sprite(app: tauri::AppHandle, dex: u16) -> Result<tauri::ipc::Response, String> {
    let path = sprite_path(&app, dex)?;
    let bytes = if path.exists() { fs::read(&path).map_err(|e| e.to_string())? } else { Vec::new() };
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
fn save_sprite(app: tauri::AppHandle, dex: u16, bytes: Vec<u8>) -> Result<(), String> {
    // Only small PNG files: every PNG starts with these 8 bytes.
    const PNG_SIGNATURE: [u8; 8] = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
    if bytes.len() > 256 * 1024 || !bytes.starts_with(&PNG_SIGNATURE) {
        return Err("not a sprite PNG".into());
    }
    fs::write(sprite_path(&app, dex)?, bytes).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            load_data,
            save_data,
            load_art,
            save_art,
            remove_art,
            load_sprite,
            save_sprite
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
