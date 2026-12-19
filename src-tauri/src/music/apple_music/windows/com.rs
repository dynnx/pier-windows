//! Late-bound calls into iTunes. It answers one caller at a time and refuses the others while a
//! message of its own is open, so a refusal is tried again for a moment before it counts.
use std::cell::RefCell;
use std::collections::HashMap;
use std::time::{Duration, Instant};
use windows::core::{BSTR, GUID, HRESULT, PCWSTR};
use windows::Win32::System::Com::{
    IDispatch, DISPATCH_FLAGS, DISPATCH_METHOD, DISPATCH_PROPERTYGET, DISPATCH_PROPERTYPUT,
    DISPPARAMS,
};
use windows::Win32::System::Ole::DISPID_PROPERTYPUT;
use windows::Win32::System::Variant::{VARIANT, VT_DATE};

const PATIENCE: Duration = Duration::from_millis(1500);
const USER_DEFAULT: u32 = 0x0400;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Fault {
    /// Someone has a menu, a dialog or a message open in iTunes.
    Busy,
    Closed,
    Gone,
    Failed(i32),
}

impl Fault {
    pub fn of(code: HRESULT) -> Self {
        match code.0 as u32 {
            0x8001_0001 | 0x8001_010A => Self::Busy,
            0x8001_0007 | 0x8001_0012 | 0x8001_0108 | 0x8007_06BA | 0x8007_06BE => Self::Closed,
            0xA004_0202 | 0xA004_0203 => Self::Gone,
            _ => Self::Failed(code.0),
        }
    }
}

impl From<windows::core::Error> for Fault {
    fn from(error: windows::core::Error) -> Self {
        Self::of(error.code())
    }
}

thread_local! {
    /// Looking a name up is a trip to iTunes as well, and a library asks for the same dozen names
    /// thousands of times.
    static NAMES: RefCell<HashMap<(u32, &'static str), i32>> = RefCell::default();
}

#[derive(Clone)]
pub struct Object {
    inner: IDispatch,
    /// Objects of one class share their numbers.
    class: u32,
}

impl Object {
    pub fn new(inner: IDispatch, class: u32) -> Self {
        Self { inner, class }
    }

    pub fn reclass(mut self, class: u32) -> Self {
        self.class = class;
        self
    }

    fn number(&self, name: &'static str) -> Result<i32, Fault> {
        if let Some(number) = NAMES.with_borrow(|names| names.get(&(self.class, name)).copied()) {
            return Ok(number);
        }
        let wide: Vec<u16> = name.encode_utf16().chain([0]).collect();
        let text = PCWSTR(wide.as_ptr());
        let mut number = 0;
        patiently(|| unsafe {
            self.inner
                .GetIDsOfNames(&GUID::zeroed(), &text, 1, USER_DEFAULT, &mut number)
        })?;
        NAMES.with_borrow_mut(|names| names.insert((self.class, name), number));
        Ok(number)
    }

    fn invoke(
        &self,
        name: &'static str,
        flags: DISPATCH_FLAGS,
        mut values: Vec<VARIANT>,
    ) -> Result<VARIANT, Fault> {
        let number = self.number(name)?;
        values.reverse();
        let mut put = DISPID_PROPERTYPUT;
        let mut parameters = DISPPARAMS {
            rgvarg: values.as_mut_ptr(),
            cArgs: values.len() as u32,
            ..Default::default()
        };
        if flags == DISPATCH_PROPERTYPUT {
            parameters.rgdispidNamedArgs = &mut put;
            parameters.cNamedArgs = 1;
        }
        let mut answer = VARIANT::default();
        patiently(|| unsafe {
            self.inner.Invoke(
                number,
                &GUID::zeroed(),
                USER_DEFAULT,
                flags,
                &parameters,
                Some(&mut answer),
                None,
                None,
            )
        })?;
        Ok(answer)
    }

    pub fn get(&self, name: &'static str) -> Result<VARIANT, Fault> {
        self.invoke(name, DISPATCH_PROPERTYGET, Vec::new())
    }

    pub fn get_with(&self, name: &'static str, values: Vec<VARIANT>) -> Result<VARIANT, Fault> {
        self.invoke(name, DISPATCH_PROPERTYGET, values)
    }

    pub fn set(&self, name: &'static str, value: impl Into<VARIANT>) -> Result<(), Fault> {
        self.invoke(name, DISPATCH_PROPERTYPUT, vec![value.into()])
            .map(|_| ())
    }

    pub fn call(&self, name: &'static str, values: Vec<VARIANT>) -> Result<(), Fault> {
        self.invoke(name, DISPATCH_METHOD, values).map(|_| ())
    }

    pub fn number_of(&self, name: &'static str) -> Result<i32, Fault> {
        Ok(i32::try_from(&self.get(name)?).unwrap_or(0))
    }

    /// Empty for anything this object does not have.
    pub fn text(&self, name: &'static str) -> Result<String, Fault> {
        match self.get(name) {
            Ok(value) if value.is_empty() => Ok(String::new()),
            Ok(value) => Ok(BSTR::try_from(&value)
                .map(|text| text.to_string())
                .unwrap_or_default()),
            Err(Fault::Failed(_)) => Ok(String::new()),
            Err(fault) => Err(fault),
        }
    }

    /// Days since the last one of 1899, which is how Windows automation counts time.
    pub fn date(&self, name: &'static str) -> Result<f64, Fault> {
        let value = self.get(name)?;
        Ok(if value.vt() == VT_DATE {
            unsafe { value.Anonymous.Anonymous.Anonymous.date }
        } else {
            0.0
        })
    }

    pub fn object(&self, name: &'static str, class: u32) -> Result<Option<Object>, Fault> {
        Ok(object_in(&self.get(name)?, class))
    }

    pub fn item(&self, index: i32, class: u32) -> Result<Option<Object>, Fault> {
        Ok(object_in(
            &self.get_with("Item", vec![index.into()])?,
            class,
        ))
    }

    pub fn as_value(&self) -> VARIANT {
        self.inner.clone().into()
    }
}

pub fn object_in(value: &VARIANT, class: u32) -> Option<Object> {
    IDispatch::try_from(value)
        .ok()
        .map(|inner| Object { inner, class })
}

fn patiently(mut ask: impl FnMut() -> windows::core::Result<()>) -> Result<(), Fault> {
    let started = Instant::now();
    loop {
        let fault = match ask() {
            Ok(()) => return Ok(()),
            Err(error) => Fault::from(error),
        };
        if fault != Fault::Busy || started.elapsed() > PATIENCE {
            return Err(fault);
        }
        std::thread::sleep(Duration::from_millis(40));
    }
}
