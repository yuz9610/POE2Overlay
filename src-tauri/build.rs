fn main() {
    tauri_build::build();
    // Ensure changes to secondary config files also trigger a rebuild.
    // The primary config (tauri.conf.json) is already watched by tauri_build::build().
    println!("cargo:rerun-if-changed=tauri.bd-manager.conf.json");
    println!("cargo:rerun-if-changed=tauri.catalog-dev.conf.json");
}
