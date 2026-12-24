use super::Movement;
use eframe::egui::Context;
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    io::ErrorKind,
    net::{TcpStream, ToSocketAddrs},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{Receiver, SyncSender},
        Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};
use tungstenite::{client::IntoClientRequest, protocol::WebSocketConfig, Message};

const HOST: &str = "api.tonnam.online";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Event {
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default)]
    pub sender_id: String,
    #[serde(default)]
    pub data: Value,
}

pub(super) enum Incoming {
    Event(Event),
    Disconnected,
}

pub(super) fn start(
    game_id: String,
    token: Option<String>,
    ctx: Context,
    movement: Arc<Mutex<Option<Movement>>>,
    commands: Receiver<Value>,
    events: SyncSender<Incoming>,
    stop: Arc<AtomicBool>,
) {
    thread::spawn(move || {
        let _ = run(
            &game_id,
            token.as_deref(),
            &movement,
            commands,
            &events,
            &stop,
            &ctx,
        );
        let _ = events.try_send(Incoming::Disconnected);
        ctx.request_repaint();
    });
}

fn run(
    game: &str,
    token: Option<&str>,
    movement: &Mutex<Option<Movement>>,
    commands: Receiver<Value>,
    events: &SyncSender<Incoming>,
    stop: &AtomicBool,
    ctx: &Context,
) -> Option<()> {
    if game.is_empty()
        || !game
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-_".contains(&b))
    {
        return None;
    }
    // The first-party edge route selects a room shard and validates the account.
    // The token is carried in the header and this connection follows no redirects.
    let mut request = format!("wss://{HOST}/api/v1/rooms/room_{game}/ws?gameId={game}")
        .into_client_request()
        .ok()?;
    if let Some(token) = token {
        let mut value: tungstenite::http::HeaderValue = format!("Bearer {token}").parse().ok()?;
        value.set_sensitive(true);
        request
            .headers_mut()
            .insert(tungstenite::http::header::AUTHORIZATION, value);
    }
    let connect_limit = Instant::now() + Duration::from_secs(5);
    let stream = (HOST, 443).to_socket_addrs().ok()?.find_map(|address| {
        let remaining = connect_limit.checked_duration_since(Instant::now())?;
        TcpStream::connect_timeout(&address, remaining.min(Duration::from_secs(2))).ok()
    })?;
    stream.set_read_timeout(Some(Duration::from_secs(5))).ok()?;
    stream
        .set_write_timeout(Some(Duration::from_secs(2)))
        .ok()?;
    stream.set_nodelay(true).ok()?;
    let config = WebSocketConfig::default()
        .max_message_size(Some(256 * 1024))
        .max_frame_size(Some(256 * 1024));
    let (mut socket, _) =
        tungstenite::client_tls_with_config(request, stream, Some(config), None).ok()?;
    match socket.get_ref() {
        tungstenite::stream::MaybeTlsStream::Rustls(tls) => tls
            .get_ref()
            .set_read_timeout(Some(Duration::from_millis(35)))
            .ok()?,
        _ => return None,
    }
    let mut pulse = Instant::now();
    let mut last_rx = Instant::now();
    let mut previous_respawn = None;
    while !stop.load(Ordering::Relaxed) && last_rx.elapsed() < Duration::from_secs(40) {
        let pending = movement.lock().ok()?.take();
        if let Some(m) = pending {
            let kind = if previous_respawn != Some(m.respawn) {
                "player_respawn"
            } else {
                "player_state"
            };
            socket.send(Message::text(json!({
                "type":kind, "data":{"x":m.position.x,"y":m.position.y,"z":m.position.z,"rotation":m.yaw}
            }).to_string())).ok()?;
            previous_respawn = Some(m.respawn);
        }
        for command in commands.try_iter().take(8) {
            socket.send(Message::text(command.to_string())).ok()?;
        }
        if pulse.elapsed() > Duration::from_secs(10) {
            socket.send(Message::text(r#"{"type":"ping"}"#)).ok()?;
            pulse = Instant::now();
        }
        match socket.read() {
            Ok(Message::Text(text)) => {
                last_rx = Instant::now();
                if let Ok(event) = serde_json::from_str(&text) {
                    match events.try_send(Incoming::Event(event)) {
                        Ok(()) => ctx.request_repaint(),
                        Err(std::sync::mpsc::TrySendError::Full(_)) => {}
                        Err(std::sync::mpsc::TrySendError::Disconnected(_)) => break,
                    }
                }
            }
            Ok(Message::Close(_)) => break,
            Ok(_) => last_rx = Instant::now(),
            Err(tungstenite::Error::Io(e))
                if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => {}
            Err(_) => break,
        }
    }
    let _ = socket.close(None);
    Some(())
}
