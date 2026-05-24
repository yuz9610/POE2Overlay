use std::path::PathBuf;

use poe2_area_overlay_lib::catalog_baseline_export;

fn main() {
    if let Err(message) = catalog_baseline_export::init_catalog_paths() {
        eprintln!("{message}");
        std::process::exit(1);
    }

    let mut output = catalog_baseline_export::default_baseline_snapshot_path();
    let args: Vec<String> = std::env::args().collect();
    let mut index = 1;
    while index < args.len() {
        if args[index] == "--output" {
            index += 1;
            if index >= args.len() {
                eprintln!("--output requires a path");
                std::process::exit(1);
            }
            output = PathBuf::from(&args[index]);
        }
        index += 1;
    }

    match catalog_baseline_export::export_catalog_baseline_to_file(&output) {
        Ok(snapshot) => {
            println!(
                "Baseline snapshot written to: {}",
                output.display()
            );
            println!(
                "areas: {} maps, skills: {} gems, item-bases: {} bases, modifiers: {} families / {} tiers",
                snapshot.domains.areas.maps.len(),
                snapshot.domains.skills.gems.len(),
                snapshot.domains.item_bases.bases.len(),
                snapshot.domains.modifiers.families.len(),
                snapshot.domains.modifiers.tiers.len()
            );
        }
        Err(message) => {
            eprintln!("{message}");
            std::process::exit(1);
        }
    }
}
