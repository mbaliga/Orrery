//! Orrery on the desktop: one window, the page in it, and the few things a page cannot do by itself. The page is the whole
//! interface (web/); this file lends it a place for secrets, a save dialog, a copy of the workspace on disk and a way to open
//! a link in the browser. The calls are the same in every shell and are described in native/README.md.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod shell;

use shell::{Shell, Told};
use std::borrow::Cow;
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    window::{Icon, WindowBuilder},
};
use wry::{
    http::{header, Request, Response},
    NewWindowResponse, WebContext, WebViewBuilder,
};

static PAGE: &[u8] = include_bytes!("../../web/dist/index.html");
static ICON: &[u8] = include_bytes!("../icons/orrery-64.rgba");
static CHECK: &str = include_str!("../../native/check.js");

/// Put in the page before any of its own code runs: a promise for each call, settled when the answer comes back.
const BRIDGE: &str = r#"(function(){if(window.OrreryNative)return;var n=0,w={};
window.OrreryNative={platform:'%PLATFORM%',
call:function(m,p){return new Promise(function(y,x){var i=++n;w[i]=[y,x];window.ipc.postMessage(JSON.stringify({id:i,method:m,params:p||{}}))})},
answer:function(i,ok,v){var c=w[i];if(!c)return;delete w[i];if(ok)c[0](v);else c[1](new Error(v))}}})();"#;

enum Msg {
    Call(String),
}

fn platform() -> &'static str {
    if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(windows) {
        "windows"
    } else {
        "linux"
    }
}

/// The page's own address. Windows serves a custom scheme over http(s) under a name of its own.
fn ours(url: &str) -> bool {
    url.starts_with("orrery://localhost") || url.starts_with("https://orrery.localhost") || url.starts_with("http://orrery.localhost") || url == "about:blank"
}

fn page(req: Request<Vec<u8>>) -> Response<Cow<'static, [u8]>> {
    let b = Response::builder().header(header::CACHE_CONTROL, "no-store");
    match req.uri().path() {
        "/" | "" | "/index.html" => b.header(header::CONTENT_TYPE, "text/html; charset=utf-8").body(Cow::Borrowed(PAGE)),
        _ => b.status(404).body(Cow::Borrowed(&b""[..])),
    }
    .expect("a response made of constants")
}

fn main() {
    let check = std::env::args().skip_while(|a| a != "--check").nth(1);
    let shell = Shell::new(check.clone());

    #[cfg(target_os = "macos")]
    let _menu = menu();

    let events = EventLoopBuilder::<Msg>::with_user_event().build();
    let (w, h, max) = shell.window();
    let mut builder = WindowBuilder::new()
        .with_title("Orrery")
        .with_inner_size(LogicalSize::new(w, h))
        .with_min_inner_size(LogicalSize::new(340.0, 480.0))
        .with_maximized(max)
        .with_background_color((0, 0, 0, 255));
    if let Ok(i) = Icon::from_rgba(ICON.to_vec(), 64, 64) {
        builder = builder.with_window_icon(Some(i));
    }
    let window = builder.build(&events).expect("a window");

    let proxy = events.create_proxy();
    let mut context = WebContext::new(Some(shell.web_dir()));
    let mut view = WebViewBuilder::new_with_web_context(&mut context)
        .with_background_color((0, 0, 0, 255))
        .with_initialization_script(BRIDGE.replace("%PLATFORM%", platform()))
        .with_custom_protocol("orrery".into(), |_id, req| page(req))
        .with_ipc_handler(move |m: Request<String>| {
            if ours(&m.uri().to_string()) {
                let _ = proxy.send_event(Msg::Call(m.into_body()));
            }
        })
        // the window shows the page and nothing else; a link to anywhere else opens in the browser
        .with_navigation_handler(|url| {
            if ours(&url) {
                return true;
            }
            shell::open_link(&url);
            false
        })
        .with_new_window_req_handler(|url, _| {
            shell::open_link(&url);
            NewWindowResponse::Deny
        });
    if check.is_some() {
        view = view.with_initialization_script(CHECK);
    }
    let view = view.with_url("orrery://localhost/");

    #[cfg(not(target_os = "linux"))]
    let view = view.build(&window);
    #[cfg(target_os = "linux")]
    let view = {
        use tao::platform::unix::WindowExtUnix;
        use wry::WebViewBuilderExtUnix;
        view.build_gtk(window.default_vbox().expect("the window's box"))
    };
    let view = match view {
        Ok(v) => v,
        Err(e) => {
            shell.no_web_view(&e.to_string());
            std::process::exit(2);
        }
    };

    let mut shell = shell;
    let started = std::time::Instant::now();
    events.run(move |event, _, flow| {
        *flow = if shell.checking() {
            ControlFlow::WaitUntil(std::time::Instant::now() + std::time::Duration::from_secs(1))
        } else {
            ControlFlow::Wait
        };
        if shell.checking() && started.elapsed().as_secs() > 150 {
            shell.report(false, "FAIL the page never finished its check\n");
            *flow = ControlFlow::ExitWithCode(1);
            return;
        }
        match event {
            Event::UserEvent(Msg::Call(text)) => match shell.call(&text, &window) {
                Told::Answer(id, ok, value) => {
                    let _ = view.evaluate_script(&format!("OrreryNative.answer({id},{ok},{value})"));
                }
                Told::Finished(code) => *flow = ControlFlow::ExitWithCode(code),
                Told::Nothing => {}
            },
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                let size = window.inner_size().to_logical::<f64>(window.scale_factor());
                shell.remember_window(size.width, size.height, window.is_maximized());
                *flow = ControlFlow::Exit;
            }
            _ => {}
        }
    });
}

/// Without an Edit menu a Mac gives a web view no copy and paste keys.
#[cfg(target_os = "macos")]
fn menu() -> muda::Menu {
    use muda::{Menu, PredefinedMenuItem as P, Submenu};
    let bar = Menu::new();
    let app = Submenu::new("Orrery", true);
    let edit = Submenu::new("Edit", true);
    let win = Submenu::new("Window", true);
    let _ = app.append_items(&[
        &P::about(None, None),
        &P::separator(),
        &P::hide(None),
        &P::hide_others(None),
        &P::show_all(None),
        &P::separator(),
        &P::quit(None),
    ]);
    let _ = edit.append_items(&[
        &P::undo(None),
        &P::redo(None),
        &P::separator(),
        &P::cut(None),
        &P::copy(None),
        &P::paste(None),
        &P::select_all(None),
    ]);
    let _ = win.append_items(&[&P::minimize(None), &P::fullscreen(None), &P::close_window(None)]);
    let _ = bar.append_items(&[&app, &edit, &win]);
    bar.init_for_nsapp();
    bar
}
