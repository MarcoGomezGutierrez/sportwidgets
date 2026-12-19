// Prueba de la Personal API de Garmin (Scriptable)
// - "Probar token": pide un token con tu clave y muestra el tipo de respuesta y cuando caduca.
// - "Probar endpoint": hace un GET a la ruta que escribas y muestra SOLO la ESTRUCTURA
//   de la respuesta (nombres de campos y tamanos), no los valores.
// La clave se guarda en el llavero (Keychain) del iPhone, nunca en el codigo.
// Nunca muestra ni copia la clave ni el token.

const KEY_NAME = "garmin_personal_api_key";
const BASE = "https://personal.connectapi.garmin.com";
const TOKEN_URL = BASE + "/personalapitoken-service/personal-api/personal-api-key/token";

async function info(title, message) {
  const a = new Alert();
  a.title = title;
  a.message = message;
  a.addAction("Aceptar");
  await a.present();
}

async function askText(title, message, placeholder, secure) {
  const a = new Alert();
  a.title = title;
  a.message = message;
  if (secure) a.addSecureTextField(placeholder);
  else a.addTextField(placeholder, "");
  a.addAction("Aceptar");
  a.addCancelAction("Cancelar");
  const i = await a.present();
  if (i === -1) return null;
  return a.textFieldValue(0).trim();
}

async function getKey() {
  if (Keychain.contains(KEY_NAME)) return Keychain.get(KEY_NAME);
  const k = await askText("Clave de Garmin", "Pega tu Personal API Key (se guarda en el llavero del iPhone).", "clave", true);
  if (!k) return null;
  Keychain.set(KEY_NAME, k);
  return k;
}

// Devuelve el token (texto plano o JSON) o null
async function fetchToken(key) {
  const req = new Request(TOKEN_URL);
  req.method = "POST";
  req.headers = { "Authorization": "ApiKey " + key };
  const body = (await req.loadString()).trim();
  const status = req.response.statusCode;
  let token = null;
  if (body.startsWith("{")) {
    try {
      const j = JSON.parse(body);
      token = j.access_token || j.token || j.accessToken || null;
    } catch (e) {}
  } else if (body.split(".").length === 3) {
    token = body;
  }
  return { status: status, token: token, length: body.length, json: body.startsWith("{") };
}

function jwtExp(token) {
  try {
    let p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    while (p.length % 4) p += "=";
    const payload = JSON.parse(Data.fromBase64String(p).toRawString());
    return payload.exp ? new Date(payload.exp * 1000) : null;
  } catch (e) {
    return null;
  }
}

function shape(v, depth) {
  if (Array.isArray(v)) {
    const first = v.length ? shape(v[0], depth + 1) : "";
    return "lista de " + v.length + (first ? " elementos; el primero: " + first : "");
  }
  if (v && typeof v === "object") {
    const keys = Object.keys(v);
    if (depth >= 2) return "{" + keys.join(", ") + "}";
    return "{" + keys.map(k => {
      const x = v[k];
      return (Array.isArray(x) || (x && typeof x === "object")) ? k + ": " + shape(x, depth + 1) : k;
    }).join(", ") + "}";
  }
  return typeof v;
}

const a = new Alert();
a.title = "Garmin: pruebas";
a.addAction("Probar token");
a.addAction("Probar endpoint (GET)");
a.addAction("Resumen de la semana (copiar)");
a.addDestructiveAction("Borrar clave guardada");
a.addCancelAction("Salir");
const choice = await a.present();

if (choice === 3) {
  if (Keychain.contains(KEY_NAME)) Keychain.remove(KEY_NAME);
  await info("Listo", "Clave borrada del llavero.");
} else if (choice === 0 || choice === 1 || choice === 2) {
  const key = await getKey();
  if (key) {
    try {
      const t = await fetchToken(key);
      if (!t.token) {
        await info("Token", "HTTP " + t.status + ". No he podido sacar el token de la respuesta (" + (t.json ? "JSON" : "texto") + ", " + t.length + " caracteres).");
      } else if (choice === 0) {
        const exp = jwtExp(t.token);
        await info("Token", "HTTP " + t.status + ". Token obtenido (" + (t.json ? "JSON" : "texto plano") + ", " + t.length + " caracteres)." + (exp ? "\nCaduca: " + exp.toLocaleString() : ""));
      } else if (choice === 2) {
        const pad = n => String(n).padStart(2, "0");
        const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
        const now = new Date();
        const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
        const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
        const url = BASE + "/activitylist-service/activities/search/activities?activityType=running&startDate=" + ymd(monday) + "&endDate=" + ymd(sunday) + "&limit=99";
        const r = new Request(url);
        r.method = "GET";
        r.headers = { "Authorization": "Bearer " + t.token, "Accept": "application/json" };
        const text = await r.loadString();
        const st = r.response.statusCode;
        let j = null;
        try { j = JSON.parse(text); } catch (e) {}
        if (!Array.isArray(j)) {
          await info("HTTP " + st, "La respuesta no es una lista. Estructura: " + (j ? shape(j, 0) : "no es JSON (" + text.length + " caracteres)"));
        } else {
          const out = j.map(x => ({
            inicio: x.startTimeLocal,
            tipo: x.activityType ? x.activityType.typeKey : null,
            distancia_m: x.distance,
            km: typeof x.distance === "number" ? Math.round(x.distance / 10) / 100 : null
          }));
          const total = out.reduce((s, x) => s + (x.distancia_m || 0), 0) / 1000;
          Pasteboard.copyString(JSON.stringify({ desde: ymd(monday), hasta: ymd(sunday), actividades: out }, null, 1));
          await info("HTTP " + st, j.length + " actividades, total " + total.toFixed(1) + " km.\nResumen copiado al portapapeles (solo fechas, tipo y distancia). Pegalo en el chat.");
        }
      } else {
        const path = await askText("Endpoint", "Ruta a probar (empieza por /). Base: " + BASE, "/ruta?parametros", false);
        if (path) {
          const r = new Request(BASE + path);
          r.method = "GET";
          r.headers = { "Authorization": "Bearer " + t.token, "Accept": "application/json" };
          const text = await r.loadString();
          const st = r.response.statusCode;
          let desc;
          try {
            desc = shape(JSON.parse(text), 0);
          } catch (e) {
            desc = "no es JSON (" + text.length + " caracteres)";
          }
          if (desc.length > 900) desc = desc.slice(0, 900) + "...";
          await info("HTTP " + st, desc);
        }
      }
    } catch (e) {
      await info("Error", e.message);
    }
  }
}
Script.complete();
