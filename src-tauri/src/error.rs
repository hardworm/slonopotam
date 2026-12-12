use serde::Serialize;

/// Typed application error, serialized to the frontend as `{ code, message }`.
/// Structured error: the frontend switches on `code`
/// (e.g. `http_401` -> re-authentication dialog).
#[derive(Debug, thiserror::Error)]
#[error("{message}")]
pub struct AppError {
    pub code: &'static str,
    pub message: String,
}

impl AppError {
    pub fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self { code, message: message.into() }
    }

    pub fn http(status: u16, body: &str) -> Self {
        let code = match status {
            401 => "http_401",
            403 => "http_403",
            404 => "http_404",
            410 => "http_410",
            422 => "http_422",
            429 => "http_429",
            500..=599 => "http_5xx",
            _ => "http_error",
        };
        let body = body.trim();
        let body = if body.len() > 300 { &body[..300] } else { body };
        Self::new(code, format!("HTTP {status}: {body}"))
    }

    pub fn oauth(message: impl Into<String>) -> Self {
        Self::new("oauth", message)
    }

    pub fn storage(message: impl std::fmt::Display) -> Self {
        Self::new("storage", message.to_string())
    }
}

impl Serialize for AppError {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeStruct;
        let mut s = serializer.serialize_struct("AppError", 2)?;
        s.serialize_field("code", &self.code)?;
        s.serialize_field("message", &self.message)?;
        s.end()
    }
}

impl From<reqwest::Error> for AppError {
    fn from(e: reqwest::Error) -> Self {
        Self::new("network", e.to_string())
    }
}

impl From<serde_json::Error> for AppError {
    fn from(e: serde_json::Error) -> Self {
        Self::new("bad_json", e.to_string())
    }
}

impl From<std::io::Error> for AppError {
    fn from(e: std::io::Error) -> Self {
        Self::storage(e)
    }
}

impl From<keyring::Error> for AppError {
    fn from(e: keyring::Error) -> Self {
        Self::storage(e)
    }
}

pub type AppResult<T> = Result<T, AppError>;
