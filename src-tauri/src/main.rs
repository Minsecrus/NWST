#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{http::HeaderValue, webview::NewWindowResponse, Manager, WebviewUrl, WebviewWindowBuilder};

/// 与 public/_headers 一致：开发者工具的网络面板里能看到的线索响应头
const CLUES: [(&str, &str, &str); 2] = [
    ("/api/jw/drop/", "x-legacy-course", "011400"),
    ("/api/learn/lab0/", "x-d04-observation-slot", "Group-A"),
];

fn main() {
    tauri::Builder::default()
        // 存档只有一份，不能同时开两个窗口
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .setup(|app| {
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("CS1000A.00")
                .inner_size(1440.0, 900.0)
                .min_inner_size(1100.0, 680.0)
                .center()
                .on_web_resource_request(|req, res| {
                    for (path, name, value) in CLUES {
                        if req.uri().path().contains(path) {
                            res.headers_mut().insert(name, HeaderValue::from_static(value));
                        }
                    }
                })
                // 课后页的外部链接交给系统浏览器
                .on_new_window(|url, _| {
                    if url.scheme() == "https" {
                        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
                    }
                    NewWindowResponse::Deny
                });
            // 游戏里的标签栏就是标题栏
            #[cfg(windows)]
            let window = window.decorations(false);
            window.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("启动失败");
}
