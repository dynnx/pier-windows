//! Threads that talk to iTunes. A question iTunes never answers (it can sit behind a message for
//! hours) costs its thread, and the next question gets a new one.
use super::com::{Fault, Object};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use windows::core::{implement, interface, Interface, GUID, PCWSTR};
use windows::Win32::Foundation::E_NOTIMPL;
use windows::Win32::System::Com::{
    CLSIDFromProgID, CoCreateInstance, CoInitializeEx, IConnectionPoint, IConnectionPointContainer,
    IDispatch, IDispatch_Impl, IDispatch_Vtbl, ITypeInfo, CLSCTX_LOCAL_SERVER,
    COINIT_MULTITHREADED, DISPATCH_FLAGS, DISPPARAMS, EXCEPINFO,
};
use windows::Win32::System::Variant::VARIANT;

pub const APP: u32 = 1;
const QUITTING: i32 = 8;
const ABOUT_TO_ASK_ABOUT_QUITTING: i32 = 9;
/// How long iTunes may take to go away once someone closes it. Connecting again in that time would
/// open it right back up.
const LEAVING_MS: u64 = 20_000;

static LEAVING_UNTIL: AtomicU64 = AtomicU64::new(0);

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|time| time.as_millis() as u64)
        .unwrap_or(0)
}

pub fn leaving() -> bool {
    now_ms() < LEAVING_UNTIL.load(Ordering::SeqCst)
}

pub fn program() -> Option<GUID> {
    unsafe { CLSIDFromProgID(windows::core::w!("iTunes.Application")) }.ok()
}

pub fn running() -> bool {
    let running = super::processes(|name| name.eq_ignore_ascii_case("iTunes.exe"));
    if running.is_empty() {
        LEAVING_UNTIL.store(0, Ordering::SeqCst);
    }
    !running.is_empty()
}

type Job = Box<dyn FnOnce(&mut Link) -> bool + Send>;

#[interface("5846EB78-317E-4B6F-B0C3-11EE8C8FEEF2")]
unsafe trait IiTunesEvents: IDispatch {}

/// iTunes asks its listeners to let go before it closes, and warns the user about them if they
/// do not.
#[implement(IiTunesEvents)]
struct Listener {
    worker: Mutex<mpsc::Sender<Job>>,
}

impl IiTunesEvents_Impl for Listener_Impl {}

impl IDispatch_Impl for Listener_Impl {
    fn GetTypeInfoCount(&self) -> windows::core::Result<u32> {
        Ok(0)
    }

    fn GetTypeInfo(&self, _: u32, _: u32) -> windows::core::Result<ITypeInfo> {
        Err(E_NOTIMPL.into())
    }

    fn GetIDsOfNames(
        &self,
        _: *const GUID,
        _: *const PCWSTR,
        _: u32,
        _: u32,
        _: *mut i32,
    ) -> windows::core::Result<()> {
        Err(E_NOTIMPL.into())
    }

    fn Invoke(
        &self,
        event: i32,
        _: *const GUID,
        _: u32,
        _: DISPATCH_FLAGS,
        _: *const DISPPARAMS,
        _: *mut VARIANT,
        _: *mut EXCEPINFO,
        _: *mut u32,
    ) -> windows::core::Result<()> {
        if matches!(event, QUITTING | ABOUT_TO_ASK_ABOUT_QUITTING) {
            LEAVING_UNTIL.store(now_ms() + LEAVING_MS, Ordering::SeqCst);
            if let Ok(worker) = self.worker.lock() {
                let _ = worker.send(Box::new(|link| {
                    link.release();
                    true
                }));
            }
        }
        Ok(())
    }
}

struct Held {
    app: Object,
    listening: Option<(IConnectionPoint, u32)>,
}

impl Drop for Held {
    fn drop(&mut self) {
        if let Some((point, cookie)) = self.listening.take() {
            let _ = unsafe { point.Unadvise(cookie) };
        }
    }
}

struct Link {
    held: Option<Held>,
    worker: mpsc::Sender<Job>,
}

impl Link {
    fn release(&mut self) {
        self.held = None;
    }

    fn app(&mut self, launch: bool) -> Result<Object, Fault> {
        let running = running();
        if !running {
            self.release();
        }
        if leaving() || (!running && !launch) {
            self.release();
            return Err(Fault::Closed);
        }
        if let Some(held) = &self.held {
            return Ok(held.app.clone());
        }
        let class = program().ok_or(Fault::Closed)?;
        let found: IDispatch = unsafe { CoCreateInstance(&class, None, CLSCTX_LOCAL_SERVER) }?;
        let listening = self.listen(&found).ok();
        let app = Object::new(found, APP);
        if !running {
            // Opened for Pier, so it should not cover Pier.
            if let Ok(Some(window)) = app.object("BrowserWindow", super::itunes::WINDOW) {
                let _ = window.set("Minimized", true);
            }
        }
        self.held = Some(Held {
            app: app.clone(),
            listening,
        });
        Ok(app)
    }

    fn listen(&self, app: &IDispatch) -> windows::core::Result<(IConnectionPoint, u32)> {
        let container: IConnectionPointContainer = app.cast()?;
        let listener: IiTunesEvents = Listener {
            worker: Mutex::new(self.worker.clone()),
        }
        .into();
        unsafe {
            let point = container.FindConnectionPoint(&IiTunesEvents::IID)?;
            let cookie = point.Advise(&listener.cast::<windows::core::IUnknown>()?)?;
            Ok((point, cookie))
        }
    }
}

pub struct Worker {
    name: &'static str,
    sender: Mutex<Option<mpsc::Sender<Job>>>,
}

impl Worker {
    pub const fn new(name: &'static str) -> Self {
        Self {
            name,
            sender: Mutex::new(None),
        }
    }

    fn send(&self, mut job: Job) -> Result<(), &'static str> {
        let mut sender = self.sender.lock().map_err(|_| super::FAILED)?;
        for _ in 0..2 {
            let worker = match sender.as_ref() {
                Some(worker) => worker.clone(),
                None => sender.insert(self.start()?).clone(),
            };
            match worker.send(job) {
                Ok(()) => return Ok(()),
                Err(refused) => {
                    job = refused.0;
                    *sender = None;
                }
            }
        }
        Err(super::FAILED)
    }

    fn start(&self) -> Result<mpsc::Sender<Job>, &'static str> {
        let (sender, jobs) = mpsc::channel::<Job>();
        let worker = sender.clone();
        std::thread::Builder::new()
            .name(self.name.to_string())
            .spawn(move || {
                let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
                let mut link = Link { held: None, worker };
                while let Ok(job) = jobs.recv() {
                    if !job(&mut link) {
                        break;
                    }
                }
            })
            .map_err(|_| super::FAILED)?;
        Ok(sender)
    }

    /// Runs `work` against iTunes, opening it first when `launch` is set. `work` should look at the
    /// flag it is given now and then: once it is set nobody is waiting any more.
    pub fn post<T: Send + 'static>(
        &self,
        launch: bool,
        given_up: Arc<AtomicBool>,
        work: impl FnOnce(&Object, &AtomicBool) -> Result<T, Fault> + Send + 'static,
        answer: impl FnOnce(Result<T, Fault>) + Send + 'static,
    ) -> Result<(), &'static str> {
        self.send(Box::new(move |link| {
            if given_up.load(Ordering::SeqCst) {
                return false;
            }
            let result = link.app(launch).and_then(|app| work(&app, &given_up));
            let deaf = link
                .held
                .as_ref()
                .is_some_and(|held| held.listening.is_none());
            if deaf || leaving() || matches!(result, Err(Fault::Closed)) {
                link.release();
            }
            answer(result);
            !given_up.load(Ordering::SeqCst)
        }))
    }

    pub async fn ask<T: Send + 'static>(
        &self,
        limit: Duration,
        launch: bool,
        work: impl FnOnce(&Object, &AtomicBool) -> Result<T, Fault> + Send + 'static,
    ) -> Result<Result<T, Fault>, &'static str> {
        let given_up = Arc::new(AtomicBool::new(false));
        let (sender, answer) = tokio::sync::oneshot::channel();
        self.post(launch, given_up.clone(), work, move |result| {
            let _ = sender.send(result);
        })?;
        match tokio::time::timeout(limit, answer).await {
            Ok(Ok(result)) => Ok(result),
            Ok(Err(_)) => Err(super::FAILED),
            Err(_) => {
                given_up.store(true, Ordering::SeqCst);
                if let Ok(mut sender) = self.sender.lock() {
                    *sender = None;
                }
                Err(super::TIMEOUT)
            }
        }
    }
}
