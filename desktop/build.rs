use std::path::Path;

fn main() {
    // the page is built first (web/build.py) and carried inside the program
    let page = Path::new(env!("CARGO_MANIFEST_DIR")).join("../web/dist/index.html");
    if !page.exists() {
        panic!("build the page first: cd web && ORRERY_PUBLIC=1 python3 build.py");
    }
    let version = Path::new(env!("CARGO_MANIFEST_DIR")).join("../web/VERSION");
    let page_version = std::fs::read_to_string(&version).expect("web/VERSION");
    assert_eq!(
        page_version.trim(),
        env!("CARGO_PKG_VERSION"),
        "Cargo.toml and web/VERSION name different versions"
    );
    println!("cargo:rerun-if-changed={}", version.display());
    println!("cargo:rerun-if-changed={}", page.display());
    #[cfg(windows)]
    {
        let mut r = winresource::WindowsResource::new();
        r.set_icon("icons/orrery.ico").set("ProductName", "Orrery").set("FileDescription", "Orrery");
        r.compile().expect("the icon and version of the program");
    }
}
