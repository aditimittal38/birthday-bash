# 🎀 Birthday Thank-You Site

A cute static site in pink and lavender. It needs no build step.

## Customise
Everything lives in **`messages.json`**:
- `welcome`: the first message, plus `photo`
- `quiz`: the "Did you have fun today?" gate. The **No** button escapes `noEscapes` times (spin, teleport, zig-zag), then gives up and turns into a Yes 😌. `photo` shows on the question, `gaveUpPhoto` replaces it once No gives up
- `common`: the message for everyone, plus `photos`
- `gallery`: the 📸 Memories page and the photo strip that scrolls on the home page. Each photo is `{ "file": "x.png", "caption": "..." }` (a plain `"x.png"` string also works). Photos and their captions shuffle together on load; the gallery reshuffles each time you open it. Leave the list empty to hide the gallery
- `personal`: the intro and `photo` on the secret-code page
- `friends`: one entry per friend with `name`, `code` (not case-sensitive), `message`, and 1–2 `photos`
- `surprises`: before each message a **random** mini-game plays, and the same person gets a different one next time. `pool` lists the games used: `gift` (boxes inside boxes), `balloons` (only one balloon is right, a wrong pop makes you wait `penaltySeconds`), `candles` (tap, or blow into the mic), `pinata`, `mole` (bonk the hamster) and `scratch` (scratch card). The hint lines for each game are here too. To force one game, add `"surprise": "mole"` to a friend or to `common` (`"none"` skips the game)
- `music`: the 🎵 button. It plays a YouTube video (`youtubeId`, from second `start`), or set `file` to an mp3 in the repo instead
- `reply`: a "write back to Aditi" box under each message. Get a free access key at [web3forms.com](https://web3forms.com) (just enter your email), then paste it into `web3formsKey`. Replies arrive in your inbox. The box stays hidden while the key is empty
- `fun`: the extras. Talking stickers, joke replies for silly code words (`codeJokes`), the pout photo for a wrong code (`wrongCodePhoto`), and the hug button (`hug`). First tap gets an "ittu sa hug" reaction (`earlyPhoto`); then hold for 1.5 seconds to receive the hug (`donePhoto`). Keyboard users activate it twice instead.

**Microphone candles:** choose **Enable mic to blow**, then **Allow** in the browser permission prompt. Blow towards the microphone. Microphone access requires HTTPS (GitHub Pages) or localhost. If access is denied or unavailable, tapping the candles still works. Funny prompts are in `surprises.candles.hints`.

**Videos:** you can add a clip to `gallery.photos`. Use MP4 (H.264), 720p, under ~10 MB:
```
ffmpeg -i in.mov -vf scale=-2:720 -c:v libx264 -crf 26 -preset slow -c:a aac -b:a 96k -movflags +faststart out.mp4
```

Photos are **file names inside `photos/`**, e.g. `"tanvi_hari.jpeg"`. The same photo can be listed for more than one friend.
⚠️ GitHub Pages filenames are case-sensitive (`Hari.JPG` ≠ `hari.jpg`).
Use `\n` for a new line inside a message, and keep the JSON valid (commas, quotes).

**Thumbnails (optional, for faster loading):** the gallery and home strip use small copies from `photos/thumbs/`. After adding photos, run `pip install pillow` then `python make_thumbs.py`. If a thumbnail is missing, the site uses the full photo instead.

## Preview locally
Opening `index.html` by double-clicking **won't work**, because browsers block loading JSON from `file://`. Run a local server instead:
```
python -m http.server
```
Then open http://localhost:8000.

## Host on GitHub Pages
1. Push these files to a GitHub repo.
2. Go to **Settings → Pages → Deploy from a branch → `main` / root**.
3. The site goes live at `https://<username>.github.io/<repo>/`.

> Note: the codes and messages are in plain sight in `messages.json`. They keep out casual visitors only, so don't put anything truly private there.
> Moving codes into `.env` does not make them private on GitHub Pages: static pages cannot read server-side environment variables, and any values bundled into browser JavaScript remain visible. Never publish a `.env` containing real secrets. Private code verification and private messages require a backend that returns only the authorised message.
