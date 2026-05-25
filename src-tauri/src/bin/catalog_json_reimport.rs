use std::env;

use poe2_area_overlay_lib::catalog_json_reimport;

fn main() {
    let mut domains: Vec<String> = Vec::new();
    let mut staging_dir: Option<std::path::PathBuf> = None;
    let mut catalog_db_path: Option<std::path::PathBuf> = None;
    let args: Vec<String> = env::args().collect();
    let mut index = 1;
    while index < args.len() {
        if args[index] == "--domains" {
            index += 1;
            while index < args.len() && !args[index].starts_with("--") {
                domains.push(args[index].clone());
                index += 1;
            }
            continue;
        }
        if args[index] == "--staging-dir" && index + 1 < args.len() {
            staging_dir = Some(std::path::PathBuf::from(&args[index + 1]));
            index += 2;
            continue;
        }
        if args[index] == "--catalog-db" && index + 1 < args.len() {
            catalog_db_path = Some(std::path::PathBuf::from(&args[index + 1]));
            index += 2;
            continue;
        }
        if args[index] == "--smoke" {
            domains = vec![
                "areas".to_string(),
                "skills".to_string(),
                "item-bases".to_string(),
                "modifiers".to_string(),
            ];
        }
        index += 1;
    }

    if domains.is_empty() {
        domains = vec![
            "areas".to_string(),
            "skills".to_string(),
            "item-bases".to_string(),
            "modifiers".to_string(),
        ];
    }

    match catalog_json_reimport::reimport_catalog_domains(
        &domains,
        staging_dir.as_ref(),
        catalog_db_path.as_deref(),
    ) {
        Ok(summary) => {
            for domain in summary.domains {
                println!(
                    "Reimported {}: resources={} rows={:?}",
                    domain.domain,
                    domain.resources.join(","),
                    domain.row_counts
                );
            }
        }
        Err(message) => {
            eprintln!("{message}");
            std::process::exit(1);
        }
    }
}
