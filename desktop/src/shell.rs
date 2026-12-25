//! The answers to the page's calls.

use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use std::{
    fs, io,
    path::{Path, PathBuf},
};

pub enum Told {
    /// to the call with this id: did it work, and the answer as JSON
    Answer(u64, bool, String),
    Finished(i32),
    Nothing,
}

/// Kept only while the program checks itself (`--check <report>`): how often the page started, and what it has seen so far.
struct Check {
    report: PathBuf,
    starts: u64,
    log: Value,
    bad: Value,
}

pub struct Shell {
    dir: PathBuf,
    service: &'static str,
    check: Option<Check>,
}

/// Beside the program when a folder named orrery-data lies there (a stick that carries both), else where the system keeps such things.
fn data_dir() -> PathBuf {
    if let Some(beside) = std::env::current_exe().ok().and_then(|e| e.parent().map(|p| p.join("orrery-data"))) {
        if beside.is_dir() {
            return beside;
        }
    }
    let name = if cfg!(target_os = "linux") {
        "orrery"
    } else if cfg!(windows) {
        "Orrery"
    } else {
        "com.asoc.orrery"
    };
    dirs::data_local_dir().unwrap_or_else(std::env::temp_dir).join(name)
}

/// Whole or not at all: a file is written beside the old one and takes its place in one step.
fn write_whole(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let tmp = path.with_extension("new");
    {
        use io::Write;
        let mut f = fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
    }
    fs::rename(&tmp, path)
}

/// A link leaves the window for the browser, and only as a web address.
pub fn open_link(url: &str) {
    if !(url.starts_with("https://") || url.starts_with("http://")) || url.chars().any(|c| c.is_control() || c == '"') {
        return;
    }
    #[cfg(target_os = "linux")]
    let run = std::process::Command::new("xdg-open").arg(url).spawn();
    #[cfg(target_os = "macos")]
    let run = std::process::Command::new("open").arg(url).spawn();
    #[cfg(windows)]
    let run = std::process::Command::new("rundll32").arg("url.dll,FileProtocolHandler").arg(url).spawn();
    if let Ok(mut child) = run {
        std::thread::spawn(move || {
            let _ = child.wait();
        });
    }
}

/// The system's own save dialog. On Linux it is GTK's, asked on the thread the window lives on (rfd would start a second GTK).
#[cfg(target_os = "linux")]
fn ask_where(window: &tao::window::Window, name: &str) -> Option<PathBuf> {
    use gtk::prelude::*;
    use tao::platform::unix::WindowExtUnix;
    let d = gtk::FileChooserNative::new(Some("Save"), Some(window.gtk_window()), gtk::FileChooserAction::Save, None, None);
    d.set_do_overwrite_confirmation(true);
    d.set_current_name(name);
    if d.run() == gtk::ResponseType::Accept {
        d.filename()
    } else {
        None
    }
}

#[cfg(not(target_os = "linux"))]
fn ask_where(window: &tao::window::Window, name: &str) -> Option<PathBuf> {
    rfd::FileDialog::new().set_parent(window).set_file_name(name).save_file()
}

#[cfg(target_os = "linux")]
fn say(text: &str) {
    use gtk::prelude::*;
    let d = gtk::MessageDialog::new(
        None::<&gtk::Window>,
        gtk::DialogFlags::MODAL,
        gtk::MessageType::Error,
        gtk::ButtonsType::Close,
        text,
    );
    d.run();
}

#[cfg(not(target_os = "linux"))]
fn say(text: &str) {
    rfd::MessageDialog::new().set_title("Orrery").set_description(text).show();
}

impl Shell {
    pub fn new(check: Option<String>) -> Self {
        let dir = match &check {
            Some(_) => std::env::temp_dir().join(format!("orrery-check-{}", std::process::id())),
            None => data_dir(),
        };
        let _ = fs::create_dir_all(&dir);
        Shell {
            dir,
            service: if check.is_some() { "com.asoc.orrery.check" } else { "com.asoc.orrery" },
            check: check.map(|r| Check {
                report: r.into(),
                starts: 0,
                log: json!([]),
                bad: json!(0),
            }),
        }
    }

    pub fn checking(&self) -> bool {
        self.check.is_some()
    }

    pub fn web_dir(&self) -> PathBuf {
        self.dir.join("web")
    }

    /// The window as it was left: width, height, filling the screen.
    pub fn window(&self) -> (f64, f64, bool) {
        let v: Value = fs::read(self.dir.join("window.json"))
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or(Value::Null);
        let side = |k: &str, d: f64| v[k].as_f64().filter(|n| (300.0..10000.0).contains(n)).unwrap_or(d);
        (side("w", 1280.0), side("h", 820.0), v["max"].as_bool().unwrap_or(false))
    }

    pub fn remember_window(&self, w: f64, h: f64, max: bool) {
        if self.check.is_none() {
            let _ = write_whole(&self.dir.join("window.json"), json!({ "w": w, "h": h, "max": max }).to_string().as_bytes());
        }
    }

    pub fn no_web_view(&self, why: &str) {
        self.report(false, &format!("FAIL no web view: {why}\n"));
        let what = if cfg!(windows) {
            "Orrery needs Microsoft Edge WebView2, which Windows 11 has and Windows 10 can install."
        } else {
            "Orrery could not start its web view."
        };
        if self.check.is_none() {
            say(&format!("{what}\n\n{why}"));
        }
    }

    pub fn report(&self, ok: bool, text: &str) {
        if let Some(c) = &self.check {
            let _ = fs::write(&c.report, format!("{text}{}\n", if ok { "check ok" } else { "check FAILED" }));
            print!("{text}");
        }
    }

    pub fn call(&mut self, text: &str, window: &tao::window::Window) -> Told {
        let Ok(m) = serde_json::from_str::<Value>(text) else { return Told::Nothing };
        let (Some(id), Some(method)) = (m["id"].as_u64(), m["method"].as_str()) else {
            return Told::Nothing;
        };
        let p = &m["params"];
        if method == "checked" && self.check.is_some() {
            let ok = p["ok"].as_bool().unwrap_or(false);
            let lines: String = p["log"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|l| l.as_str())
                .map(|l| format!("{l}\n"))
                .collect();
            self.report(ok, &lines);
            let _ = fs::remove_dir_all(&self.dir);
            return Told::Finished(if ok { 0 } else { 1 });
        }
        match self.answer(method, p, window) {
            Ok(v) => Told::Answer(id, true, v.to_string()),
            Err(e) => Told::Answer(id, false, Value::String(e).to_string()),
        }
    }

    fn answer(&mut self, method: &str, p: &Value, window: &tao::window::Window) -> Result<Value, String> {
        let s = |k: &str| p[k].as_str().unwrap_or("");
        let secret = || keyring::Entry::new(self.service, s("key")).map_err(|_| "there is no keyring on this computer".to_string());
        match method {
            "info" => Ok(json!({ "version": env!("CARGO_PKG_VERSION"), "fontScale": 1 })),
            "backState" => Ok(Value::Null),
            "secretSet" => secret()?
                .set_password(s("value"))
                .map(|_| Value::Null)
                .map_err(|_| "the keyring is locked or missing".into()),
            "secretGet" => Ok(json!({ "value": secret().ok().and_then(|e| e.get_password().ok()) })),
            "secretRemove" => match secret()?.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => Ok(Value::Null),
                Err(_) => Err("the keyring is locked or missing".into()),
            },
            "mirrorWrite" => {
                let f = self.dir.join("workspace.json");
                let r = if s("text").is_empty() {
                    match fs::remove_file(&f) {
                        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
                        _ => Ok(()),
                    }
                } else {
                    write_whole(&f, s("text").as_bytes())
                };
                r.map(|_| Value::Null).map_err(|e| format!("the copy could not be written ({e})"))
            }
            "mirrorRead" => Ok(json!({ "text": fs::read_to_string(self.dir.join("workspace.json")).unwrap_or_default() })),
            "saveFile" => {
                let bytes = STANDARD.decode(s("base64")).map_err(|_| "it could not be prepared".to_string())?;
                let to = if self.check.is_some() {
                    Some(self.dir.join("saved"))
                } else {
                    // only the name: a page never says where on the disk
                    let name = Path::new(s("name")).file_name().and_then(|n| n.to_str()).unwrap_or("orrery");
                    ask_where(window, name)
                };
                match to {
                    None => Ok(json!({ "saved": false })),
                    Some(f) => write_whole(&f, &bytes)
                        .map(|_| json!({ "saved": true }))
                        .map_err(|e| format!("the place you chose did not take it ({e})")),
                }
            }
            "phase" => {
                let c = self.check.as_mut().ok_or("no such call")?;
                if p.get("log").is_some() {
                    c.log = p["log"].clone();
                    c.bad = p["bad"].clone();
                    return Ok(Value::Null);
                }
                c.starts += 1;
                Ok(json!({ "n": c.starts - 1, "log": c.log, "bad": c.bad }))
            }
            _ => Err("no such call".into()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_is_replaced_whole() {
        let d = std::env::temp_dir().join(format!("orrery-test-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        let f = d.join("workspace.json");
        write_whole(&f, b"one").unwrap();
        write_whole(&f, b"two").unwrap();
        assert_eq!(fs::read(&f).unwrap(), b"two");
        assert_eq!(fs::read_dir(&d).unwrap().count(), 1, "nothing is left beside it");
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn a_window_that_makes_no_sense_is_not_restored() {
        let s = Shell::new(Some("unused".into()));
        fs::write(s.dir.join("window.json"), br#"{"w":-4,"h":900,"max":true}"#).unwrap();
        assert_eq!(s.window(), (1280.0, 900.0, true));
        fs::write(s.dir.join("window.json"), b"not json").unwrap();
        assert_eq!(s.window(), (1280.0, 820.0, false));
        fs::remove_dir_all(&s.dir).unwrap();
    }
}
