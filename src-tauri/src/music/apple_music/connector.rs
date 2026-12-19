use super::super::connector::{ConnectorHealth, HealthCell, MusicConnector};
use super::super::{
    MusicAlbumRef, MusicArtistRef, MusicCatalogRow, MusicConnection, MusicPlaylistRef,
    MusicSearchResults, MusicStream, MusicTrack,
};
use super::library::{Library, Song, ID};
use super::{bridge, AppleMusic};
use async_trait::async_trait;
use std::collections::HashMap;
use std::sync::Arc;

/// Covers waited for when a page opens; about a second's worth.
const PAGE_COVERS: usize = 40;

pub struct AppleMusicConnector {
    state: Arc<AppleMusic>,
    health: HealthCell,
}

impl AppleMusicConnector {
    pub fn new(state: Arc<AppleMusic>) -> Self {
        Self {
            state,
            health: HealthCell::new(),
        }
    }

    fn record<T>(&self, result: &Result<T, String>) {
        self.health.set(match result {
            Ok(_) => ConnectorHealth::Healthy,
            Err(_) => ConnectorHealth::Degraded,
        });
    }

    async fn tracks(
        &self,
        app: &tauri::AppHandle,
        pick: impl Fn(&Library) -> Vec<Song>,
    ) -> Result<Vec<MusicTrack>, String> {
        let library = self.state.library();
        let songs = pick(&library);
        if songs.is_empty() {
            return Err(if self.state.connected() {
                bridge::GONE
            } else {
                bridge::NOT_CONNECTED
            }
            .to_string());
        }
        self.state
            .fetch_covers(app, songs.clone(), PAGE_COVERS)
            .await;
        Ok(self.state.shelf(&library, |shelf| {
            songs.iter().map(|song| shelf.track(song)).collect()
        }))
    }
}

fn owned(songs: Vec<&Song>) -> Vec<Song> {
    songs.into_iter().cloned().collect()
}

#[async_trait]
impl MusicConnector for AppleMusicConnector {
    fn id(&self) -> &str {
        ID
    }

    fn name(&self) -> &str {
        "Apple Music"
    }

    fn set_health(&self, health: ConnectorHealth) {
        self.health.set(health);
    }

    fn health(&self) -> ConnectorHealth {
        if self.state.connected() {
            match self.health.get() {
                ConnectorHealth::Unknown => ConnectorHealth::Healthy,
                health => health,
            }
        } else {
            ConnectorHealth::Unknown
        }
    }

    fn searchable(&self) -> bool {
        self.state.connected()
    }

    fn playable(&self) -> bool {
        self.state.connected()
    }

    fn browsable(&self) -> bool {
        self.state.connected()
    }

    async fn search(
        &self,
        app: &tauri::AppHandle,
        query: &str,
        limit: usize,
    ) -> Result<Vec<MusicTrack>, String> {
        Ok(self.search_typed(app, query, limit).await?.tracks)
    }

    async fn search_typed(
        &self,
        app: &tauri::AppHandle,
        query: &str,
        limit: usize,
    ) -> Result<MusicSearchResults, String> {
        let library = self.state.library();
        let found = self
            .state
            .shelf(&library, |shelf| owned(shelf.matching(query, limit)));
        self.state.fetch_covers(app, found, 0).await;
        Ok(self
            .state
            .shelf(&library, |shelf| shelf.search(query, limit)))
    }

    async fn resolve(
        &self,
        _app: &tauri::AppHandle,
        _track: &MusicTrack,
    ) -> Result<MusicStream, String> {
        Err(bridge::OUTSIDE.to_string())
    }

    async fn browse_home(&self, _app: &tauri::AppHandle) -> Result<Vec<MusicCatalogRow>, String> {
        if !self.state.connected() {
            return Ok(Vec::new());
        }
        Ok(self
            .state
            .shelf(&self.state.library(), |shelf| shelf.home_rows()))
    }

    async fn library_rows(&self, app: &tauri::AppHandle) -> Result<Vec<MusicCatalogRow>, String> {
        if !self.state.connected() {
            return Err(bridge::NOT_CONNECTED.to_string());
        }
        let library = self.state.current(app).await;
        self.record(&library);
        let library = library?;
        self.state
            .fetch_covers(app, super::shown_first(&library), PAGE_COVERS)
            .await;
        Ok(self.state.shelf(&library, |shelf| shelf.library_rows()))
    }

    async fn album_tracks(
        &self,
        app: &tauri::AppHandle,
        album: &MusicAlbumRef,
    ) -> Result<Vec<MusicTrack>, String> {
        self.tracks(app, |library| owned(library.album_songs(&album.id)))
            .await
    }

    async fn artist_top(
        &self,
        app: &tauri::AppHandle,
        artist: &MusicArtistRef,
    ) -> Result<Vec<MusicTrack>, String> {
        self.tracks(app, |library| owned(library.artist_songs(&artist.id)))
            .await
    }

    async fn artist_rows(
        &self,
        _app: &tauri::AppHandle,
        artist: &MusicArtistRef,
    ) -> Result<Vec<MusicCatalogRow>, String> {
        Ok(self
            .state
            .shelf(&self.state.library(), |shelf| shelf.artist_rows(&artist.id)))
    }

    async fn playlist_tracks(
        &self,
        app: &tauri::AppHandle,
        playlist: &MusicPlaylistRef,
    ) -> Result<Vec<MusicTrack>, String> {
        self.tracks(app, |library| {
            library
                .playlist_songs(&playlist.id)
                .map(owned)
                .unwrap_or_default()
        })
        .await
    }

    async fn connect(
        &self,
        app: &tauri::AppHandle,
        _fields: &HashMap<String, String>,
    ) -> Result<MusicConnection, String> {
        let result = self.state.connect(app).await;
        self.record(&result);
        result.map(|()| self.connection())
    }

    async fn disconnect(&self, _app: &tauri::AppHandle) -> Result<(), String> {
        self.health.set(ConnectorHealth::Unknown);
        self.state.disconnect()
    }

    fn connection(&self) -> MusicConnection {
        let status = if !bridge::installed() {
            "unavailable"
        } else if self.state.connected() {
            "connected"
        } else {
            "disconnected"
        };
        let mut connection = MusicConnection::new(
            ID,
            self.name(),
            "streaming",
            status,
            &["search", "browse", "play"],
        );
        if status == "unavailable" {
            connection.detail = Some(bridge::missing().to_string());
        }
        connection
    }
}
