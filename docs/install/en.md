# Install SportWidgets on your iPhone

[Español](es.md) · [Latest version](https://github.com/MarcoGomezGutierrez/sportwidgets/releases/latest)

> 🧪 **Beta**: it may contain bugs. Some screenshots are in Spanish.

<img src="img/widget-weekly-km-medium-en.png" width="300"> <img src="img/widget-runpet-medium-b-en.png" width="300">

**You need:**
- An iPhone with **iOS 17 or later**
- A **Garmin Connect** account with your activities
- The free app **Scriptable**

No computer, no payment and no programming needed.

## 1. Install Scriptable

Get it from the App Store: **[Scriptable](https://apps.apple.com/app/scriptable/id1405459188)**. Open it once and close it.

<img src="img/01-app-store.png" width="220">

## 2. Download SportWidgets

On the iPhone, in **Safari**, tap this link and accept the download:

### 📲 [Download SportWidgets.scriptable](https://github.com/MarcoGomezGutierrez/sportwidgets/releases/latest/download/SportWidgets.scriptable)

It is **the only file you have to download**, whichever widget you want.

<img src="img/04-download.png" width="220">

## 3. Open it with Scriptable

1. Open the **Files** app > **Downloads** and tap `SportWidgets.scriptable`.
2. If it does not open by itself, long press it > **Share** > **Scriptable**.
3. Confirm to add it.

<img src="img/05-open-with.png" width="220"> <img src="img/06-import.png" width="220">

Not working? Use the [alternative method](#alternative-method).

## 4. Install the widgets

In Scriptable, tap **SportWidgets**. The installer opens: tap **Install**.

<img src="img/07-install.png" width="220">

## 5. Connect your Garmin data

The installer asks for your **personal key**. It is free and everyone uses their own.

1. Tap **Create my key**. [This Garmin Connect page](https://connect.garmin.com/app/settings/personalApiToken) opens: sign in.
2. Tap **Create Key** and accept the terms.
3. Choose the expiration: 30, 90 or 180 days, or one year. When it expires you will need a new one.
4. **Copy the key**: Garmin shows it only once. If you lose it, delete it and create another.
5. Close the page, paste the key into the installer and tap **Save**.

<img src="img/02-garmin-key-page.png" width="220"> <img src="img/03-garmin-key-options.png" width="220"> <img src="img/08-key.png" width="220">

> 🔒 **The key is like a password.** Never share it or show it in screenshots or issues. It is stored in the Keychain of your iPhone and only sent to Garmin.

## 6. Put the widget on the home screen

1. Long press an empty area of the home screen.
2. Tap **Edit** > **Add Widget** and look for **Scriptable**.
3. Choose the size and tap **Add Widget**.
4. Long press the new widget > **Edit Widget**.
5. In **Script**, choose `Weekly Km` or `RunPet`.

<img src="img/09-add-widget.png" width="220"> <img src="img/10-edit-widget.png" width="220"> <img src="img/11-home.png" width="220">

Done! iOS decides when it refreshes, usually every 15-30 minutes.

## Customize

Open **SportWidgets** > **Customize a widget** and choose the options. A text is copied: paste it in **Edit Widget** > **Parameter**.

| Widget | Format | Example |
|---|---|---|
| Weekly km | `style,athlete,pose` | `gameboy,f,3` |
| RunPet | `layout,colors,birth` | `b,paper,2026-01-01` |

In RunPet, the layout is `a` (big pet), `b` (effort bars) or `c` (km bars), and the colors `arcade`, `paper` or `retro`.

The first time you open **RunPet** inside Scriptable it asks whether to load your whole history. It takes one or two minutes: keep the app open. If the widget shows **LOADING**, there is still history to read.

## Hall of fame

In Scriptable, tap **RunPet Hall of Fame** to see all your pets, their levels and how they ended. Open RunPet at least once before.

## Did you use the older RunPet installer?

This one replaces it. Follow the steps: it updates your `RunPet` and `RunPet Hall of Fame` scripts and keeps your key, your pet and the widgets you already placed. Then you can delete the old installer script.

## Update

Open **SportWidgets** > **Install or update**. Your key and your pet are kept.

## Common problems

| What you see | What to do |
|---|---|
| "NO DATA", "No Garmin key" or a 401 error | SportWidgets > **Garmin key** > **Test the key**. If it has expired, create a new one and change it |
| "HTTP 429" or "Paused until..." | Garmin asked for a pause. Wait at least one hour without trying again |
| "LOADING" in RunPet | It is reading your history. Wait, or open the script in Scriptable to go faster |
| The widget says "This is the installer" | In **Edit Widget** > **Script**, choose `RunPet` or `Weekly Km` |
| The widget does not change | iOS controls the refresh. Run the script in Scriptable to check that it works |

Still failing? [Open an issue](https://github.com/MarcoGomezGutierrez/sportwidgets/issues) with a screenshot of the error, **without your key**.

## Alternative method

If the file does not open with Scriptable:

1. Copy this text:

```js
const url = "https://github.com/MarcoGomezGutierrez/sportwidgets/releases/latest/download/SportWidgets.js";
const req = new Request(url), data = await req.load();
if (req.response.statusCode !== 200) throw new Error("HTTP " + req.response.statusCode);
const self = module.filename;
let fm = FileManager.local();
try { if (FileManager.iCloud().isFileStoredIniCloud(self)) fm = FileManager.iCloud(); } catch (e) {}
fm.write(self.slice(0, self.lastIndexOf("/")) + "/SportWidgets.js", data);
const a = new Alert(); a.title = "OK"; a.message = "SportWidgets"; await a.present();
```

2. In Scriptable, tap **+**, paste the text and tap ▶.
3. Go back to the list: **SportWidgets** appears. Continue with [step 4](#4-install-the-widgets). You can delete the script you pasted.

## Uninstall

1. SportWidgets > **Garmin key** > **Delete the key from this iPhone**.
2. Remove the widgets from the home screen and delete the scripts `SportWidgets`, `RunPet`, `RunPet Hall of Fame` and `Weekly Km` in Scriptable.
3. Delete the key in [Garmin Connect](https://connect.garmin.com/app/settings/personalApiToken) too, to revoke it.

---
Independent project, not affiliated with Garmin or Scriptable. For personal use with your own data.
