import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { buildPhoneBackup } from "@/lib/backup";

export type BackupDesk = { url: string; close: () => void };

type Words = {
  language: string;
  direction: "ltr" | "rtl";
  title: string;
  save: string;
  restore: string;
  sending: string;
  sent: string;
  failed: string;
};

const escaped = (text: string) =>
  text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);

/** The whole page the phone sees. It has no other files, so it needs nothing from the internet. */
export function backupPage(words: Words): string {
  const w = Object.fromEntries(
    Object.entries(words).map(([key, value]) => [key, escaped(value)]),
  ) as Words;
  return `<!doctype html>
<html lang="${w.language}" dir="${w.direction}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${w.title}</title>
<style>
body{margin:0;padding:28px 22px;background:#0b0b0c;color:#f2f2f2;font:17px/1.45 system-ui,sans-serif}
h1{font-size:26px;margin:0 0 22px}
a,label{display:block;margin:0 0 12px;padding:16px 18px;border-radius:12px;background:#f2f2f2;color:#0b0b0c;font-weight:600;text-align:center;text-decoration:none}
label{background:#232325;color:#f2f2f2}
input{position:absolute;opacity:0;width:1px;height:1px}
input:focus-visible+span{text-decoration:underline}
p{min-height:1.5em;color:#b9b9bd}
</style>
<h1>${w.title}</h1>
<a id="save" download>${w.save}</a>
<label><input id="file" type="file" accept=".json,.harbx,application/json"><span>${w.restore}</span></label>
<p id="say" role="status" data-sending="${w.sending}" data-sent="${w.sent}" data-failed="${w.failed}"></p>
<script>
var here=location.pathname.replace(/\\/$/,"");
document.getElementById("save").href=here+"/file";
var file=document.getElementById("file"),say=document.getElementById("say");
file.onchange=function(){
  if(!file.files[0])return;
  say.textContent=say.dataset.sending;
  fetch(here,{method:"POST",headers:{"Content-Type":"text/plain"},body:file.files[0]})
    .then(function(r){say.textContent=r.ok?say.dataset.sent:say.dataset.failed})
    .catch(function(){say.textContent=say.dataset.failed})
    .then(function(){file.value=""});
};
</script>
</html>`;
}

export function backupFileName(now = new Date()): string {
  return `pier-tv-${now.toISOString().slice(0, 10)}.json`;
}

/** Opens the page for a phone on the same Wi-Fi, until `close`. */
export async function openBackupDesk(
  words: Words,
  onFile: (text: string) => void,
): Promise<BackupDesk> {
  const [backup, ip] = await Promise.all([buildPhoneBackup(), invoke<string | null>("lan_ip")]);
  if (!ip) throw new Error("no address");
  const stop = await listen<string>("backup-desk://file", (event) => onFile(event.payload));
  try {
    const desk = await invoke<{ port: number; word: string }>("backup_desk_open", {
      offer: {
        page: backupPage(words),
        file: JSON.stringify(backup),
        fileName: backupFileName(),
      },
    });
    const close = () => {
      stop();
      void invoke("backup_desk_close", { word: desk.word }).catch(() => undefined);
    };
    return { url: `http://${ip}:${desk.port}/${desk.word}`, close };
  } catch (error) {
    stop();
    throw error;
  }
}
