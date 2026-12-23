//! ผลลัพธ์หนึ่งชุดต่อคำขอ การแทนที่ Resource จะตัดผลจากคำขอเก่าออกทันที
use crate::{api, app::background};
use eframe::egui::{Context, Ui};
use std::sync::mpsc::{Receiver, TryRecvError};

pub(super) struct Resource<T> {
    data: Option<api::Result<T>>,
    work: Option<Receiver<api::Result<T>>>,
}

impl<T> Default for Resource<T> {
    fn default() -> Self {
        Self {
            data: None,
            work: None,
        }
    }
}

impl<T: Send + 'static> Resource<T> {
    pub(super) fn request(
        &mut self,
        ctx: &Context,
        operation: impl FnOnce() -> api::Result<T> + Send + 'static,
    ) {
        self.work = Some(background(ctx, operation));
        self.data = None;
    }

    /// Refresh the badge in the background while keeping the previous result visible.
    pub(super) fn refresh(
        &mut self,
        ctx: &Context,
        operation: impl FnOnce() -> api::Result<T> + Send + 'static,
    ) {
        if !self.is_pending() {
            self.work = Some(background(ctx, operation));
        }
    }

    pub(super) fn cached(&self) -> Option<&api::Result<T>> {
        self.data.as_ref()
    }

    pub(super) fn value(&self) -> Option<&T> {
        self.cached().and_then(|result| result.as_ref().ok())
    }

    pub(super) fn ready(value: T) -> Self {
        Self {
            data: Some(Ok(value)),
            work: None,
        }
    }

    pub(super) fn take_result(&mut self) -> Option<api::Result<T>> {
        self.data();
        self.data.take()
    }

    pub(super) fn ensure(
        &mut self,
        ctx: &Context,
        operation: impl FnOnce() -> api::Result<T> + Send + 'static,
    ) {
        if self.work.is_none() && self.data.is_none() {
            self.request(ctx, operation);
        }
    }

    pub(super) fn data(&mut self) -> Option<&api::Result<T>> {
        if let Some(rx) = &self.work {
            match rx.try_recv() {
                Ok(result) => {
                    self.data = Some(result);
                    self.work = None;
                }
                Err(TryRecvError::Disconnected) => {
                    self.work = None;
                    self.data = Some(Err(api::Error::local(
                        "The operation stopped unexpectedly. Try again.",
                    )));
                }
                Err(TryRecvError::Empty) => {}
            }
        }
        self.data.as_ref()
    }

    pub(super) fn read(&mut self, ui: &mut Ui) -> Option<&T> {
        match self.data() {
            Some(Ok(value)) => Some(value),
            Some(Err(error)) => {
                ui.label(error.to_string());
                None
            }
            None => {
                ui.spinner();
                None
            }
        }
    }

    pub(super) fn expired(&self) -> bool {
        matches!(&self.data, Some(Err(error)) if error.status == Some(401))
    }
    pub(super) fn is_pending(&self) -> bool {
        self.work.is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn replaced_request_cannot_publish_a_stale_result() {
        let ctx = Context::default();
        let (tx, rx) = std::sync::mpsc::channel();
        let mut result = Resource {
            data: None,
            work: Some(rx),
        };
        result.request(&ctx, || Ok(2));
        assert!(tx.send(Ok(1)).is_err());
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(3);
        loop {
            if let Some(value) = result.take_result() {
                assert_eq!(value.unwrap(), 2);
                break;
            }
            assert!(std::time::Instant::now() < deadline);
            std::thread::yield_now();
        }
        assert!(result.take_result().is_none());
        assert!(!result.is_pending());
    }
}
