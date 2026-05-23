use std::path::PathBuf;

pub fn pick_json_file() -> Option<PathBuf> {
    rfd::FileDialog::new()
        .add_filter("JSON", &["json"])
        .pick_file()
}

pub fn pick_client_txt_file() -> Option<PathBuf> {
    rfd::FileDialog::new()
        .add_filter("Text log", &["txt"])
        .set_file_name("Client.txt")
        .pick_file()
}
