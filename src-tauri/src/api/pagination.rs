//! Mastodon pagination via the RFC 5988 `Link` header.

use serde::Serialize;

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Page {
    pub next: Option<String>,
    pub prev: Option<String>,
}

pub fn parse_link(header: Option<&str>) -> Page {
    let mut page = Page::default();
    let Some(header) = header else { return page };
    for part in header.split(',') {
        let (url, rel) = match part.split_once(';') {
            Some(x) => x,
            None => continue,
        };
        let url = url.trim().trim_matches('<').trim_matches('>');
        let rel = rel.trim();
        if rel.contains("rel=\"next\"") || rel.contains("rel=next") {
            page.next = Some(url.to_string());
        } else if rel.contains("rel=\"prev\"") || rel.contains("rel=prev") {
            page.prev = Some(url.to_string());
        }
    }
    page
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_mastodon_link_header() {
        let h = r#"<https://mastodon.social/api/v1/timelines/home?max_id=100>; rel="next", <https://mastodon.social/api/v1/timelines/home?min_id=200>; rel="prev""#;
        let p = parse_link(Some(h));
        assert_eq!(p.next.as_deref(), Some("https://mastodon.social/api/v1/timelines/home?max_id=100"));
        assert_eq!(p.prev.as_deref(), Some("https://mastodon.social/api/v1/timelines/home?min_id=200"));
    }

    #[test]
    fn handles_missing_header() {
        let p = parse_link(None);
        assert!(p.next.is_none() && p.prev.is_none());
    }
}
