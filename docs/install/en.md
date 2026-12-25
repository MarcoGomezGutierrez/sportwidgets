# Install SportWidgets on your iPhone

[Español](es.md) · [Latest version](https://github.com/MarcoGomezGutierrez/sportwidgets/releases/latest)

> 🧪 **Beta**: it may contain bugs. The screenshots are in Spanish, but the buttons are in the same place.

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

<img src="img/02-download.png" width="220">

## 3. Open it with Scriptable

1. Open the **Files** app > **Downloads** and find `SportWidgets.scriptable`.
2. Long press it > **Share** > **Scriptable**.
3. Tap **Add to My Scripts**. You will see code: this is normal, you do not have to touch anything.

<img src="img/03-file.png" width="220"> <img src="img/04-share.png" width="220"> <img src="img/05-import.png" width="220">

Not working? Use the [alternative method](#alternative-method).

## 4. Install the widgets

1. Tap ▶ at the bottom right. If you closed that screen, open Scriptable and tap the **SportWidgets** card.
2. Tap **Install** and wait for **Installed**.

<img src="img/06-run.png" width="220"> <img src="img/07-install.png" width="220"> <img src="img/08-installed.png" width="220">

## 5. Connect your Garmin data

The installer asks for your **personal key**. It is free and everyone uses their own.

### Open the key screen

It appears by itself after the installation. If you closed it, open Scriptable, tap **SportWidgets** and choose **Garmin key**.

<img src="img/09-menu.png" width="220"> <img src="img/10-key-start.png" width="220">

### Create the key on Garmin

1. Tap **Create my key**. [This Garmin Connect page](https://connect.garmin.com/app/settings/personalApiToken) opens: sign in.
2. Tap **Create Key** and accept the terms.
3. Choose the expiration: 30, 90 or 180 days, or one year. When it expires you will need a new one. Tap **Create**.
4. Tap the copy button and then **Done**. Garmin shows the key only once.

<img src="img/11-garmin-key-create.png" width="220"> <img src="img/12-garmin-key-options.png" width="220"> <img src="img/13-garmin-key-copy.png" width="220">

### Paste it into the installer

1. Close the Garmin page: you will be back in Scriptable.
2. Paste the key into the installer and tap **Save**. You should see **The key works**.

<img src="img/14-key-paste.png" width="220"> <img src="img/15-key-ok.png" width="220">

<details>
<summary><b>Does Garmin say you already have an active key?</b></summary>

Garmin allows only **one key at a time** and never shows it again.

- If you saved it, use it: tap **I already have a key**.
- If you lost it, delete it on that page and create another. The old one will stop working in any other app where you use it.
- To replace the one already stored on the iPhone: **SportWidgets** > **Garmin key** > **Change the key**.

<img src="img/21-garmin-key-existing.png" width="220"> <img src="img/22-key-change.png" width="220">

</details>

> 🔒 **The key is like a password.** Never share it or show it in screenshots or issues. It is stored in the Keychain of your iPhone and only sent to Garmin.

## 6. Put the widget on the home screen

1. Long press an empty area of the home screen and tap **Edit** > **Add Widget**.
2. Look for **Scriptable**.
3. Swipe to choose the size and tap **Add Widget**.

<img src="img/16-add-widget-menu.png" width="220"> <img src="img/17-search-scriptable.png" width="220"> <img src="img/18-choose-size.png" width="220">

4. Long press the new widget > **Edit Widget**.
5. In **Script**, choose `RunPet` or `Weekly Km`. Leave **Parameter** empty or [customize it](#customize).

<img src="img/19-edit-widget.png" width="220"> <img src="img/20-home.png" width="220">

Done! iOS decides when it refreshes, usually every 15-30 minutes.

## Customize

Colors, layout and other options are written in the **Parameter** field of the widget. If you leave it empty, the default values are used.

1. Get the text in one of these two ways:
   - **With help:** open **SportWidgets** > **Customize a widget** and choose the options. The text is copied for you.
   - **By hand:** look it up in the table below.
2. On the home screen, long press the widget > **Edit Widget**.
3. Paste or type the text in **Parameter**, the field marked in red, and tap outside to close.

<img src="img/09-menu.png" width="220"> <img src="img/23-parameter.png" width="220">

| Widget | Script | Format | Example | All the options |
|---|---|---|---|---|
| Weekly km | `Weekly Km` | `style,athlete,pose` | `gameboy,f,3` | [See parameters](../widgets/en/weekly-km.md) |
| RunPet | `RunPet` | `layout,colors,birth` | `b,paper,2026-01-01` | [See parameters](../widgets/en/runpet.md) |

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
