pub mod account;
pub mod avatar;
pub mod commerce;
pub mod community;
pub mod games;
pub mod payments;
pub mod social;

use serde::de::DeserializeOwned;
use serde_json::Value;
use std::{fmt, sync::OnceLock, time::Duration};
use ureq::http::{Method, Request};

#[cfg(not(test))]
const API: &str = "https://api.tonnam.online/api/v1";

#[derive(Clone, Debug)]
pub struct Error {
    pub status: Option<u16>,
    message: String,
}

impl Error {
    pub(crate) fn local(message: &str) -> Self {
        Self {
            status: None,
            message: message.into(),
        }
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.message)
    }
}

pub type Result<T> = std::result::Result<T, Error>;

fn agent() -> &'static ureq::Agent {
    static AGENT: OnceLock<ureq::Agent> = OnceLock::new();
    AGENT.get_or_init(|| {
        ureq::Agent::config_builder()
            .timeout_global(Some(Duration::from_secs(15)))
            .max_redirects(0)
            .http_status_as_error(false)
            .build()
            .new_agent()
    })
}

fn request<T: DeserializeOwned>(
    method: Method,
    path: &str,
    token: Option<&str>,
    data: Option<Value>,
) -> Result<T> {
    #[cfg(test)]
    let test_base = {
        let port = std::env::var("TONNAM_TEST_PORT")
            .ok()
            .and_then(|s| s.parse::<u16>().ok())
            .expect("Run the API contract test through mochi-cloud");
        format!("http://127.0.0.1:{port}/api/v1")
    };
    #[cfg(test)]
    let base = &test_base;
    #[cfg(not(test))]
    let base = API;
    let mut request = Request::builder()
        .method(method)
        .uri(format!("{base}{path}"))
        .header("Accept", "application/json")
        .header("User-Agent", "TONNAM-Native-Player");
    if let Some(token) = token {
        request = request.header("Authorization", format!("Bearer {token}"));
    }
    let payload = data.map(|data| data.to_string()).unwrap_or_default();
    if !payload.is_empty() {
        request = request.header("Content-Type", "application/json");
    }
    let request = request
        .body(payload.as_bytes())
        .map_err(|_| Error::local("Invalid API request."))?;
    let mut response = agent().run(request).map_err(|_| {
        Error::local("Could not reach TONNAM. Check your connection and try again.")
    })?;
    let status = response.status().as_u16();
    if !response.status().is_success() {
        let message = match status {
            400 | 403 | 404 | 409 | 422 | 429 => response
                .body_mut()
                .with_config()
                .limit(8192)
                .read_json::<Value>()
                .ok()
                .and_then(|value| {
                    value.get("error").and_then(Value::as_str).map(|s| {
                        s.chars()
                            .filter(|ch| !ch.is_control())
                            .take(220)
                            .collect::<String>()
                    })
                })
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "The request was declined. Please check your details.".into()),
            401 if token.is_some() => "Your session has expired. Sign in again.".into(),
            401 => "The username, email or password was not accepted.".into(),
            _ => format!("TONNAM could not complete the request ({status})."),
        };
        return Err(Error {
            status: Some(status),
            message,
        });
    }
    response
        .body_mut()
        .with_config()
        .limit(8 * 1024 * 1024)
        .read_json()
        .map_err(|_| Error::local("TONNAM returned an unexpected result."))
}

fn get<T: DeserializeOwned>(path: &str, token: Option<&str>) -> Result<T> {
    request(Method::GET, path, token, None)
}

fn post<T: DeserializeOwned>(path: &str, token: Option<&str>, data: Value) -> Result<T> {
    request(Method::POST, path, token, Some(data))
}

pub fn segment(value: &str) -> String {
    use std::fmt::Write;
    let mut encoded = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'~') {
            encoded.push(byte as char);
        } else {
            let _ = write!(encoded, "%{byte:02X}");
        }
    }
    encoded
}
