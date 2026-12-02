(async () => {
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const PHOTO_DIR = "photos/";
  const isVideo = (file) => /\.(mp4|webm|m4v|mov)$/i.test(file || "");
  let surpriseToken = 0;
  function shuffled(items) {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  let cfg;
  try {
    const res = await fetch("messages.json", { cache: "no-cache" });
    cfg = await res.json();
  } catch (err) {
    document.querySelector("main").innerHTML =
      '<div class="card"><h2>Oops 🥺</h2><p class="message">Couldn\'t load messages.json.<br>If you opened index.html directly, run a local server instead (see README).</p></div>';
    console.error(err);
    return;
  }

  // ---------- Fill in text ----------
  $("welcome-title").textContent = cfg.welcome.title;
  $("welcome-message").textContent = cfg.welcome.message;
  $("btn-start").textContent = cfg.welcome.button;
  $("quiz-question").textContent = cfg.quiz.question;
  $("btn-yes").textContent = cfg.quiz.yes;
  $("common-title").textContent = cfg.common.title;
  $("common-message").textContent = cfg.common.message;
  $("personal-intro").textContent = (cfg.personal && cfg.personal.intro) || "";

  function setHeroPhoto(img, file) {
    if (!file) return;
    img.src = PHOTO_DIR + file;
    img.onload = () => (img.parentElement.hidden = false);
    img.addEventListener("click", () => openLightbox(PHOTO_DIR + file, img.alt));
  }
  setHeroPhoto($("welcome-photo"), cfg.welcome.photo);
  setHeroPhoto($("personal-photo"), cfg.personal && cfg.personal.photo);

  // Quiz photo: swaps to a "happy" photo when the No button gives up
  const quizImg = $("quiz-photo");
  function setQuizPhoto(file, caption) {
    if (!file) return;
    quizImg.src = PHOTO_DIR + file;
    quizImg.dataset.file = file;
    $("quiz-photo-caption").textContent = caption || "";
  }
  if (cfg.quiz.photo) {
    quizImg.onload = () => {
      quizImg.parentElement.classList.toggle("portrait", quizImg.naturalHeight > quizImg.naturalWidth);
      quizImg.parentElement.hidden = false;
      $("quiz-emoji").hidden = true;
    };
    quizImg.addEventListener("click", () =>
      openLightbox(quizImg.src, quizImg.alt, $("quiz-photo-caption").textContent)
    );
    setQuizPhoto(cfg.quiz.photo, cfg.quiz.photoCaption);
    if (cfg.quiz.gaveUpPhoto) new Image().src = PHOTO_DIR + cfg.quiz.gaveUpPhoto;
  }

  // ---------- Navigation ----------
  function show(pageId) {
    // Leaving the unwrap game cancels it, so it can't jump to a message later
    if (pageId !== "page-surprise") surpriseToken++;
    document.querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === pageId));
    $("music-hint").hidden = pageId !== "page-welcome" || $("music-btn").hidden;
    if (pageId === "page-quiz") resetNoButton();
    else hideNoButton();
    if (pageId === "page-code") {
      $("code-input").value = "";
      $("code-error").textContent = "";
      showWrongCodePhoto(false);
    }
    const page = $(pageId);
    if (pageId === "page-gallery") {
      shuffled(Array.from($("gallery-grid").children)).forEach((item) => $("gallery-grid").appendChild(item));
    }
    page.querySelectorAll(".hug-btn").forEach((b) => b._reset && b._reset());
    page.querySelectorAll(".reply-box").forEach((b) => b._reset && b._reset());
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.querySelectorAll("[data-go]").forEach((el) =>
    el.addEventListener("click", () => show(el.dataset.go))
  );
  let musicStarted = false;
  $("btn-start").addEventListener("click", () => {
    if (!musicStarted && cfg.music && cfg.music.autoplay) {
      musicStarted = true;
      playMusic();
    }
    show("page-choice");
  });

  // ---------- Photos ----------
  const PLACEHOLDER =
    "data:image/svg+xml," +
    encodeURIComponent(
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 500'><rect width='400' height='500' fill='#ffd6e7'/><text x='50%' y='50%' font-size='120' text-anchor='middle' dominant-baseline='middle'>📸</text></svg>"
    );

  // Loads photos/thumbs/<name>.jpg when `thumb` is set, falling back to the original, then a placeholder
  function makeImg(file, alt, thumb) {
    const img = document.createElement("img");
    const full = PHOTO_DIR + file;
    const sources = thumb ? [PHOTO_DIR + "thumbs/" + file.replace(/\.[^.]+$/, "") + ".jpg", full] : [full];
    sources.push(PLACEHOLDER);
    let i = 0;
    img.src = sources[i];
    img.onerror = () => { if (i < sources.length - 1) img.src = sources[++i]; };
    img.alt = alt;
    img.loading = "lazy";
    img.decoding = "async";
    return img;
  }

  function renderPhotos(container, photos, altName, stack) {
    container.innerHTML = "";
    const list = (photos || []).slice(0, 2);
    container.classList.toggle("two", list.length === 2 && !stack);
    container.classList.toggle("stack", !!stack);
    list.forEach((file, i) => {
      const fig = document.createElement("figure");
      fig.className = "photo";
      const img = makeImg(file, `${altName} photo ${i + 1}`, false);
      fig.appendChild(img);
      fig.addEventListener("click", () => openLightbox(PHOTO_DIR + file, img.alt));
      container.appendChild(fig);
    });
  }

  // Group shots are wide, so stack them instead of cropping side by side
  renderPhotos($("common-photos"), cfg.common.photos, "Everyone", true);

  // ---------- Gallery: scrolling strip on the home page + full gallery page ----------
  const gallery = cfg.gallery || { photos: [] };
  const galleryPhotos = shuffled((gallery.photos || []).map((p) => (typeof p === "string" ? { file: p, caption: "" } : p)));

  // Videos (mp4/webm) show their first frame (or a `poster` photo) with a ▶ badge
  function makeVideoThumb(p, alt) {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "metadata";
    v.src = PHOTO_DIR + p.file + "#t=0.1";
    if (p.poster) v.poster = PHOTO_DIR + p.poster;
    v.setAttribute("aria-label", alt);
    return v;
  }

  function polaroid(p, idx, className) {
    const fig = document.createElement("figure");
    fig.className = className;
    const alt = p.caption || `Memory ${idx + 1}`;
    const video = isVideo(p.file);
    const img = video ? makeVideoThumb(p, alt) : makeImg(p.file, alt, true);
    if (className === "marquee-item") img.loading = "eager";
    fig.appendChild(img);
    if (video) {
      fig.classList.add("is-video");
      const badge = document.createElement("span");
      badge.className = "play-badge";
      badge.textContent = "▶";
      fig.appendChild(badge);
    }
    if (p.caption) {
      const cap = document.createElement("figcaption");
      cap.textContent = p.caption;
      fig.appendChild(cap);
    }
    fig.addEventListener("click", () => openLightbox(PHOTO_DIR + p.file, alt, p.caption));
    return fig;
  }

  const stripPhotos = galleryPhotos.filter((p) => !isVideo(p.file));
  if (stripPhotos.length) {
    $("marquee-title").textContent = gallery.marqueeTitle || "";
    const track = $("marquee-track");
    // Two copies so the loop is seamless when the track shifts by -50%
    for (let copy = 0; copy < 2; copy++) {
      stripPhotos.forEach((p, i) => {
        const fig = polaroid(p, i, "marquee-item");
        if (copy) fig.setAttribute("aria-hidden", "true");
        track.appendChild(fig);
      });
    }
    track.style.animationDuration = stripPhotos.length * 4 + "s";
    $("marquee").hidden = false;
  }

  if (galleryPhotos.length) {
    $("gallery-title").textContent = gallery.title || "Memories 📸";
    $("gallery-subtitle").textContent = gallery.subtitle || "";
    galleryPhotos.forEach((p, i) => $("gallery-grid").appendChild(polaroid(p, i, "gallery-item")));
  } else {
    document.querySelector('[data-go="page-gallery"]').hidden = true;
  }

  // "Surprise me": flicks through random photos, then opens one
  const shuffleBtn = $("btn-shuffle");
  shuffleBtn.textContent = (cfg.fun && cfg.fun.shuffle) || "Surprise me 🎲";
  shuffleBtn.hidden = galleryPhotos.length < 2;
  shuffleBtn.addEventListener("click", async () => {
    const items = Array.from($("gallery-grid").children);
    shuffleBtn.disabled = true;
    let el = null;
    for (let k = 0; k < 9; k++) {
      if (el) el.classList.remove("picked");
      let next;
      do next = pick(items);
      while (next === el);
      el = next;
      el.classList.add("picked");
      await sleep(80 + k * 30);
    }
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    await sleep(500);
    el.classList.remove("picked");
    shuffleBtn.disabled = false;
    if (document.getElementById("page-gallery").classList.contains("active")) el.click();
  });

  const lightbox = $("lightbox");
  const lbImg = lightbox.querySelector("img");
  const lbVideo = lightbox.querySelector("video");
  function openLightbox(src, alt, caption) {
    const video = isVideo(src);
    lbImg.hidden = video;
    lbVideo.hidden = !video;
    if (video) {
      lbVideo.src = src;
      lbVideo.play().catch(() => {});
      duckMusic(true);
    } else {
      lbImg.src = src;
      lbImg.alt = alt;
    }
    lightbox.querySelector("figcaption").textContent = caption || "";
    lightbox.hidden = false;
  }
  function closeLightbox() {
    if (lightbox.hidden) return;
    lightbox.hidden = true;
    if (!lbVideo.hidden) {
      lbVideo.pause();
      lbVideo.removeAttribute("src");
      lbVideo.load();
      duckMusic(false);
    }
  }
  // Let people use the video controls without closing the lightbox
  lbVideo.addEventListener("click", (e) => e.stopPropagation());
  lightbox.addEventListener("click", closeLightbox);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeLightbox();
  });

  // ---------- Unwrap games: a random mini-game before each message ----------
  const surpriseCfg = cfg.surprises || {};
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // Fixed full-screen layer for effects that aren't inside a game stage
  const fx = document.createElement("div");
  fx.className = "fx-layer";
  fx.setAttribute("aria-hidden", "true");
  document.body.appendChild(fx);

  // Throws emojis outward from a point inside `stage` (stage-relative coords)
  function burst(stage, emojis, n, x, y) {
    const r = stage.getBoundingClientRect();
    x = x == null ? r.width / 2 : x;
    y = y == null ? r.height / 2 : y;
    for (let i = 0; i < n; i++) {
      const s = document.createElement("span");
      s.className = "burst-bit";
      s.textContent = emojis[i % emojis.length];
      s.style.left = x + "px";
      s.style.top = y + "px";
      stage.appendChild(s);
      const a = Math.random() * Math.PI * 2;
      const d = 60 + Math.random() * 90;
      s.animate(
        [
          { transform: "translate(-50%,-50%) scale(.4)", opacity: 1 },
          { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d + 40}px)) scale(1.1) rotate(${Math.random() * 120 - 60}deg)`, opacity: 0 },
        ],
        { duration: 900 + Math.random() * 400, easing: "cubic-bezier(.2,.7,.4,1)", fill: "forwards" }
      );
      setTimeout(() => s.remove(), 1400);
    }
  }

  // Pops a short word ("POW!", "💨") above a point in the stage
  function popText(stage, text, x, y) {
    const s = document.createElement("span");
    s.className = "pop-text";
    s.textContent = text;
    s.style.left = x + "px";
    s.style.top = y + "px";
    stage.appendChild(s);
    s.animate(
      [
        { transform: "translate(-50%,-50%) scale(.3)", opacity: 0 },
        { transform: "translate(-50%,-90%) scale(1.15)", opacity: 1, offset: 0.3 },
        { transform: "translate(-50%,-160%) scale(1)", opacity: 0 },
      ],
      { duration: 900, easing: "ease-out", fill: "forwards" }
    );
    setTimeout(() => s.remove(), 950);
  }

  const centerIn = (stage, el) => {
    const s = stage.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return [r.left - s.left + r.width / 2, r.top - s.top + r.height / 2];
  };

  // Every game gets ctx = { taps, conf, advance, finish, hint, alive }.
  // advance() counts one successful tap and returns true on the last one;
  // finish() ends the game straight away (balloons, scratch card).
  const games = {
    gift(stage, ctx) {
      const palette = [["#ffc2dc", "#b48cff"], ["#e3d2ff", "#ff7fb6"], ["#ffffff", "#ff9ccc"], ["#ffd6e7", "#9b7bff"], ["#f3e8ff", "#ff6fa8"]];
      let layer = 0;
      let busy = false;
      let cur;
      const make = () => {
        const [box, ribbon] = palette[layer % palette.length];
        const g = document.createElement("button");
        g.type = "button";
        g.className = "gift";
        g.setAttribute("aria-label", "Open the gift box");
        g.style.setProperty("--box", box);
        g.style.setProperty("--ribbon", ribbon);
        g.style.setProperty("--size", Math.max(0.55, 1 - layer * 0.12));
        g.innerHTML = '<span class="gift-lid"><span class="gift-bow"></span></span><span class="gift-body"></span>';
        g.addEventListener("click", open);
        stage.appendChild(g);
        g.animate(
          [{ transform: "translateY(60px) scale(0)" }, { transform: "translateY(-10px) scale(1.1)" }, { transform: "none" }],
          { duration: 500, easing: "ease-out" }
        );
        return g;
      };
      async function open() {
        if (busy) return;
        busy = true;
        cur.classList.add("shaking");
        await sleep(450);
        cur.classList.remove("shaking");
        cur.classList.add("opened");
        layer++;
        const finished = ctx.advance();
        const [x, y] = centerIn(stage, cur);
        burst(stage, finished ? ["💖", "✨", "🎀", "💌", "🌸"] : ["✨", "🎀"], finished ? 18 : 6, x, y - 30);
        await sleep(400);
        const old = cur;
        old.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(30px) scale(.8)" }], { duration: 280, fill: "forwards" });
        await sleep(280);
        old.remove();
        if (!finished && ctx.alive()) {
          cur = make();
          busy = false;
        }
      }
      cur = make();
    },

    // Only one balloon (picked at random) has the message; a wrong pop means a short time-out
    balloons(stage, ctx) {
      const conf = ctx.conf;
      const colors = ["#ff9ccc", "#c9a7ff", "#ffd1e6", "#a98bff", "#ffb3d1", "#e6d6ff"];
      const count = 5;
      const winner = Math.floor(Math.random() * count);
      const wrongLines = conf.wrong || ["Empty! 🙈"];
      const penalty = Math.max(1, conf.penaltySeconds || 3);
      let wrongs = 0;
      let locked = false;
      ctx.hint(conf.intro || "Only one balloon has your message 👀");
      for (let i = 0; i < count; i++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "balloon";
        b.setAttribute("aria-label", "Pop balloon " + (i + 1));
        b.style.setProperty("--c", colors[i % colors.length]);
        b.style.animationDelay = -Math.random() * 2 + "s";
        b.style.animationDuration = 2.2 + Math.random() * 1.2 + "s";
        b.addEventListener("click", async () => {
          if (locked || b.classList.contains("popped")) return;
          const [x, y] = centerIn(stage, b);
          b.classList.add("popped");
          b.disabled = true;
          if (i === winner) {
            locked = true;
            popText(stage, "💌 FOUND IT!", x, y);
            burst(stage, ["💌", "💖", "✨", "🎀"], 18, x, y);
            ctx.finish();
            return;
          }
          popText(stage, "POP! 💨", x, y);
          burst(stage, ["🫧", "💨"], 5, x, y);
          locked = true;
          stage.classList.add("penalty");
          const wrongLine = wrongLines[wrongs++ % wrongLines.length];
          for (let s = penalty; s > 0; s--) {
            if (!ctx.alive()) return;
            ctx.hint(`${wrongLine} ${(conf.wait || "Wait {s}s ⏳").replace("{s}", s)}`);
            await sleep(1000);
          }
          if (!ctx.alive()) return;
          stage.classList.remove("penalty");
          locked = false;
          ctx.hint(conf.retry || "Try again 🤞");
        });
        stage.appendChild(b);
      }
    },

    candles(stage, ctx) {
      const cake = document.createElement("div");
      cake.className = "cake";
      const row = document.createElement("div");
      row.className = "candle-row";
      const candles = [];
      const blowOut = (c) => {
        if (c.classList.contains("out") || !ctx.alive()) return;
        c.classList.add("out");
        c.disabled = true;
        const [x, y] = centerIn(stage, c);
        popText(stage, "💨", x, y - 30);
        if (ctx.advance()) {
          burst(stage, ["🌠", "✨", "💖", "🎀"], 16);
          stopMic();
        }
      };
      for (let i = 0; i < ctx.taps; i++) {
        const c = document.createElement("button");
        c.type = "button";
        c.className = "candle";
        c.setAttribute("aria-label", "Blow out the candle");
        c.innerHTML = '<span class="flame"></span><span class="stick"></span>';
        c.querySelector(".flame").style.animationDelay = -Math.random() + "s";
        c.addEventListener("click", () => blowOut(c));
        candles.push(c);
        row.appendChild(c);
      }
      cake.innerHTML = '<div class="cake-top"></div><div class="cake-body"></div><div class="cake-plate"></div>';
      cake.prepend(row);
      stage.appendChild(cake);

      // Optional: blow into the microphone to put the candles out for real
      let stream, audioCtx, raf;
      function stopMic() {
        cancelAnimationFrame(raf);
        if (stream) stream.getTracks().forEach((t) => t.stop());
        if (audioCtx) audioCtx.close().catch(() => {});
        stream = audioCtx = null;
        row.style.removeProperty("--wind");
      }
      const micHint = document.createElement("p");
      micHint.className = "mic-hint";
      micHint.setAttribute("aria-live", "polite");
      micHint.textContent = pick(ctx.conf.hints || ["Enable the mic and choose Allow, then blow! Or just tap the candles."]);
      stage.appendChild(micHint);
      if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) {
        micHint.textContent = "Mic needs HTTPS or localhost. You can still tap the candles! 🕯️";
        return;
      }
      const mic = document.createElement("button");
      mic.type = "button";
      mic.className = "mic-btn";
      mic.textContent = ctx.conf.mic || "🎤 Blow for real";
      stage.appendChild(mic);
      mic.addEventListener("click", async () => {
        mic.disabled = true;
        micHint.textContent = ctx.conf.permission || "Choose Allow in your browser's microphone prompt, then blow! 🌬️";
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
        } catch (err) {
          console.warn("Microphone permission or access failed:", err);
          mic.textContent = "No mic? Just tap them 🕯️";
          micHint.textContent = ctx.conf.denied || "Mic unavailable. Tap the candles instead, your wish still counts! 🕯️";
          return;
        }
        if (!ctx.alive()) return stopMic();
        mic.textContent = "Listening… blow! 🌬️";
        micHint.textContent = ctx.conf.listening || "Blow towards your mic. Birthday wishes need wind, not words! 😮‍💨";
        mic.classList.add("listening");
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        audioCtx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.fftSize);
        let loudSince = 0;
        let cooldownUntil = 0;
        const tick = (now) => {
          if (!ctx.alive() || !stream) return stopMic();
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / data.length);
          row.style.setProperty("--wind", Math.min(1, rms * 4).toFixed(2));
          // A blow is a sustained loud whoosh, not a short click or word
          if (rms > 0.12) {
            loudSince = loudSince || now;
            if (now - loudSince > 180 && now > cooldownUntil) {
              const lit = candles.find((c) => !c.classList.contains("out"));
              if (lit) blowOut(lit);
              cooldownUntil = now + 450;
              loudSince = 0;
            }
          } else {
            loudSince = 0;
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      });
    },

    pinata(stage, ctx) {
      const words = ["POW!", "BAM!", "WHACK!", "BONK!", "SMASH!"];
      let hits = 0;
      let busy = false;
      const wrap = document.createElement("div");
      wrap.className = "pinata-wrap";
      const p = document.createElement("button");
      p.type = "button";
      p.className = "pinata";
      p.setAttribute("aria-label", "Hit the piñata");
      p.textContent = "🪅";
      wrap.appendChild(p);
      stage.appendChild(wrap);
      p.addEventListener("click", async () => {
        if (busy) return;
        busy = true;
        const [x, y] = centerIn(stage, p);
        popText(stage, words[hits % words.length], x + (hits % 2 ? 50 : -50), y - 20);
        hits++;
        const finished = ctx.advance();
        if (finished) {
          p.animate([{ transform: "scale(1)", opacity: 1 }, { transform: "scale(1.6) rotate(20deg)", opacity: 0 }], { duration: 350, fill: "forwards" });
          burst(stage, ["🍬", "🍭", "🍫", "💖", "✨", "🧁"], 22, x, y);
          return;
        }
        p.animate(
          [{ transform: "rotate(0)" }, { transform: "rotate(-25deg) scale(.92)" }, { transform: "rotate(18deg)" }, { transform: "rotate(0)" }],
          { duration: 420, easing: "ease-out" }
        );
        burst(stage, ["🍬", "🍭"], 3, x, y + 20);
        p.style.setProperty("--crack", hits / ctx.taps);
        await sleep(420);
        busy = false;
      });
    },

    // Whack-a-mole: bonk the hamster while he's up; he speeds up after every hit
    mole(stage, ctx) {
      const misses = ctx.conf.miss || ["Missed! 😜"];
      const grid = document.createElement("div");
      grid.className = "mole-grid";
      const holes = [];
      let up = -1;
      let hit = false;
      let hits = 0;
      let missIdx = 0;
      let finished = false;
      for (let i = 0; i < 6; i++) {
        const h = document.createElement("button");
        h.type = "button";
        h.className = "hole";
        h.setAttribute("aria-label", "Hole " + (i + 1));
        h.innerHTML = '<span class="critter">🐹</span>';
        // pointerdown reacts faster than click, which matters for a timing game
        h.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          if (finished) return;
          const [x, y] = centerIn(stage, h);
          if (i === up && !hit) {
            hit = true;
            hits++;
            h.classList.add("bonked");
            h.querySelector(".critter").textContent = "😵";
            popText(stage, "BONK! 🔨", x, y - 30);
            finished = ctx.advance();
            burst(stage, finished ? ["💌", "💖", "✨", "⭐"] : ["⭐", "✨"], finished ? 16 : 5, x, y);
          } else {
            popText(stage, misses[missIdx++ % misses.length], x, y - 20);
          }
        });
        holes.push(h);
        grid.appendChild(h);
      }
      stage.appendChild(grid);

      (async () => {
        await sleep(600);
        let last = -1;
        while (ctx.alive() && !finished) {
          let i;
          do i = Math.floor(Math.random() * holes.length);
          while (i === last);
          last = i;
          const h = holes[i];
          h.querySelector(".critter").textContent = "🐹";
          h.classList.remove("bonked");
          h.classList.add("up");
          up = i;
          hit = false;
          await sleep(Math.max(650, 1150 - hits * 150));
          up = -1;
          await sleep(hit ? 350 : 0);
          h.classList.remove("up", "bonked");
          await sleep(300 + Math.random() * 500);
        }
      })();
    },

    // Scratch-off card drawn on a canvas; reveals when about half is scratched
    scratch(stage, ctx) {
      const conf = ctx.conf;
      ctx.hint(conf.intro || "Scratch to reveal ✨");
      const card = document.createElement("div");
      card.className = "scratch-card";
      card.innerHTML = '<div class="scratch-prize"><span class="scratch-emoji">💌</span><span class="scratch-text"></span></div>';
      card.querySelector(".scratch-text").textContent = conf.prize || "You won a message!";
      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-label", "Scratch card");
      card.appendChild(canvas);
      stage.appendChild(card);

      const ratio = window.devicePixelRatio || 1;
      const w = card.clientWidth;
      const h = card.clientHeight;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      const g = canvas.getContext("2d");
      g.scale(ratio, ratio);
      const grad = g.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#ffb3d1");
      grad.addColorStop(0.5, "#e3d2ff");
      grad.addColorStop(1, "#c9a7ff");
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      g.font = "20px serif";
      for (let i = 0; i < 14; i++) g.fillText(pick(["✨", "💖", "🎀", "⭐"]), Math.random() * w, 20 + Math.random() * (h - 20));
      g.fillStyle = "#fff";
      g.font = "700 24px Quicksand, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(conf.cover || "Scratch me ✨", w / 2, h / 2);
      g.globalCompositeOperation = "destination-out";
      g.lineWidth = 36;
      g.lineCap = g.lineJoin = "round";

      let drawing = false;
      let lastPt = null;
      let strokes = 0;
      let done = false;
      const pos = (e) => {
        const r = canvas.getBoundingClientRect();
        return [e.clientX - r.left, e.clientY - r.top];
      };
      const scratchedRatio = () => {
        const px = g.getImageData(0, 0, canvas.width, canvas.height).data;
        let clear = 0;
        let total = 0;
        for (let i = 3; i < px.length; i += 4 * 16) {
          total++;
          if (px[i] < 40) clear++;
        }
        return clear / total;
      };
      const move = (e) => {
        if (!drawing || done) return;
        const [x, y] = pos(e);
        g.beginPath();
        g.moveTo(...(lastPt || [x - 0.1, y]));
        g.lineTo(x, y);
        g.stroke();
        lastPt = [x, y];
        if (++strokes % 6) return;
        const got = scratchedRatio();
        if (got > 0.5) {
          done = true;
          canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: "forwards" });
          burst(stage, ["💌", "💖", "✨", "🎀"], 16);
          ctx.finish();
        } else if (got > 0.15) {
          ctx.hint(conf.progress || "Keep going… 👀");
        }
      };
      canvas.addEventListener("pointerdown", (e) => {
        drawing = true;
        lastPt = null;
        canvas.setPointerCapture(e.pointerId);
        move(e);
      });
      canvas.addEventListener("pointermove", move);
      const stop = () => {
        drawing = false;
        lastPt = null;
      };
      canvas.addEventListener("pointerup", stop);
      canvas.addEventListener("pointercancel", stop);
    },
  };

  // Games that finish in one go don't show progress dots
  const NO_DOTS = new Set(["balloons", "scratch"]);
  const gamePool = (surpriseCfg.pool || Object.keys(games)).filter((t) => games[t]);

  // A random game every time, never the same one twice in a row
  function pickGame(override) {
    const forced = override && typeof override === "object" ? override.type : override;
    if (forced === "none") return null;
    if (forced && games[forced]) return forced;
    if (!gamePool.length) return null;
    let last = "";
    try { last = sessionStorage.getItem("lastGame") || ""; } catch (err) {}
    const options = gamePool.length > 1 ? gamePool.filter((t) => t !== last) : gamePool;
    const type = pick(options);
    try { sessionStorage.setItem("lastGame", type); } catch (err) {}
    return type;
  }

  function startSurprise(override, who, onDone) {
    const type = pickGame(override);
    if (!type) return onDone();
    const taps = override && override.taps ? Math.min(6, Math.max(1, override.taps)) : 3 + Math.round(Math.random());
    const conf = surpriseCfg[type] || {};
    const lines = conf.lines || [];
    const stage = $("surprise-stage");
    const hint = $("surprise-hint");
    const dots = $("surprise-dots");

    $("surprise-for").textContent = who ? `A surprise for ${who}` : "";
    $("surprise-title").textContent = conf.title || "Surprise! 🎁";
    stage.innerHTML = "";
    stage.className = "surprise-stage is-" + type;
    hint.textContent = lines[0] || "Tap tap tap! ✨";
    dots.innerHTML = NO_DOTS.has(type) ? "" : "<span></span>".repeat(taps);

    show("page-surprise");
    const token = surpriseToken;
    const alive = () => token === surpriseToken && stage.dataset.run === String(token);
    stage.dataset.run = token;
    let done = 0;
    const complete = () => {
      done = taps;
      hint.textContent = surpriseCfg.doneLine || "Yayyy! 💖";
      setTimeout(() => {
        if (token === surpriseToken) onDone();
      }, 1300);
    };
    games[type](stage, {
      taps,
      conf,
      alive,
      hint: (text) => alive() && (hint.textContent = text),
      finish: () => {
        if (alive() && done < taps) complete();
      },
      advance: () => {
        if (!alive() || done >= taps) return true;
        done++;
        if (dots.children[done - 1]) dots.children[done - 1].classList.add("on");
        if (done >= taps) {
          complete();
          return true;
        }
        const last = lines.length - 1;
        hint.textContent = (done === taps - 1 ? lines[last] : lines[Math.min(done, last - 1)]) || "";
        return false;
      },
    });
  }

  // ---------- Quiz: the "No" button escapes in different ways, then gives up ----------
  const noBtn = $("btn-no");
  const maxEscapes = cfg.quiz.noEscapes || 3;
  const teases = cfg.quiz.teases || ["Nice try 😏"];
  let escapes = 0;
  let busy = false;
  let gaveUp = false;

  function randomSpot() {
    const pad = 32;
    const r = noBtn.getBoundingClientRect();
    const maxX = Math.max(pad, window.innerWidth - r.width - pad);
    let bottom = window.innerHeight;
    if (!$("music-btn").hidden) bottom = Math.min(bottom, $("music-btn").getBoundingClientRect().top);
    if ($("music-card").classList.contains("show")) bottom = Math.min(bottom, $("music-card").getBoundingClientRect().top);
    const maxY = Math.max(pad, bottom - r.height - pad);
    let x, y, tries = 0;
    // Pick a spot far enough away so it really "runs"
    do {
      x = pad + Math.random() * (maxX - pad);
      y = pad + Math.random() * (maxY - pad);
    } while (Math.hypot(x - r.left, y - r.top) < 150 && ++tries < 30);
    return { x, y };
  }

  function place(x, y) {
    noBtn.style.left = x + "px";
    noBtn.style.top = y + "px";
  }

  const escapeStyles = [
    // 1. Spins and zooms across the screen
    async () => {
      const { x, y } = randomSpot();
      const from = noBtn.getBoundingClientRect();
      noBtn.animate(
        [
          { left: from.left + "px", top: from.top + "px", transform: "rotate(0) scale(1)" },
          { transform: "rotate(360deg) scale(1.15)", offset: 0.6 },
          { left: x + "px", top: y + "px", transform: "rotate(720deg) scale(1)" },
        ],
        { duration: 650, easing: "cubic-bezier(.5,-0.4,.4,1.4)" }
      );
      place(x, y);
      await sleep(650);
    },
    // 2. Poofs away and teleports somewhere else
    async () => {
      const { x, y } = randomSpot();
      const poof = noBtn.animate(
        [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(0) rotate(-90deg)", opacity: 0 }],
        { duration: 220, easing: "ease-in", fill: "forwards" }
      );
      await sleep(220);
      place(x, y);
      noBtn.animate(
        [
          { transform: "scale(0)", opacity: 0 },
          { transform: "scale(1.3)", opacity: 1, offset: 0.7 },
          { transform: "scale(1)", opacity: 1 },
        ],
        { duration: 380, easing: "ease-out" }
      );
      poof.cancel();
      await sleep(380);
    },
    // 3. Zig-zags around in a panic
    async () => {
      const from = noBtn.getBoundingClientRect();
      const hops = [randomSpot(), randomSpot(), randomSpot()];
      const end = hops[hops.length - 1];
      noBtn.animate(
        [{ left: from.left + "px", top: from.top + "px" }].concat(
          hops.map((p, i) => ({
            left: p.x + "px",
            top: p.y + "px",
            transform: `rotate(${i % 2 ? 12 : -12}deg) scale(0.9)`,
          }))
        ),
        { duration: 900, easing: "ease-in-out" }
      );
      place(end.x, end.y);
      await sleep(900);
    },
  ];

  async function runAway(e) {
    if (gaveUp) return;
    if (e) e.preventDefault();
    if (busy) return;

    if (escapes >= maxEscapes) {
      giveUp();
      return;
    }

    busy = true;
    if (!noBtn.classList.contains("runaway")) {
      // Move to <body> so ancestors' transforms/backdrop-filter don't trap position:fixed
      const r = noBtn.getBoundingClientRect();
      document.body.appendChild(noBtn);
      place(r.left, r.top);
      noBtn.classList.add("runaway");
    }
    $("quiz-tease").textContent = teases[escapes % teases.length];
    const style = escapeStyles[escapes % escapeStyles.length];
    escapes++;
    try {
      await style();
    } finally {
      busy = false;
    }
  }

  const noHome = noBtn.parentElement;
  function dockNoButton() {
    noBtn.getAnimations().forEach((a) => a.cancel());
    noBtn.classList.remove("runaway");
    noBtn.style.left = noBtn.style.top = "";
    if (noBtn.parentElement !== noHome) noHome.appendChild(noBtn);
  }

  function giveUp() {
    gaveUp = true;
    dockNoButton();
    noBtn.classList.remove("btn-secondary");
    noBtn.classList.add("btn-primary");
    noBtn.textContent = cfg.quiz.noGivesUp || cfg.quiz.yes;
    $("quiz-tease").textContent = cfg.quiz.gaveUpTease || "";
    if (cfg.quiz.gaveUpPhoto) setQuizPhoto(cfg.quiz.gaveUpPhoto, cfg.quiz.gaveUpCaption);
    noBtn.animate(
      [{ transform: "scale(0)" }, { transform: "scale(1.2)" }, { transform: "scale(1)" }],
      { duration: 400, easing: "ease-out" }
    );
  }

  function resetNoButton() {
    escapes = 0;
    busy = false;
    gaveUp = false;
    dockNoButton();
    noBtn.classList.remove("btn-primary");
    noBtn.classList.add("btn-secondary");
    noBtn.textContent = cfg.quiz.no;
    $("quiz-tease").textContent = "";
    if (cfg.quiz.photo && quizImg.dataset.file !== cfg.quiz.photo) setQuizPhoto(cfg.quiz.photo, cfg.quiz.photoCaption);
  }

  function hideNoButton() {
    dockNoButton();
  }
  window.addEventListener("resize", () => {
    if (noBtn.classList.contains("runaway")) {
      noBtn.getAnimations().forEach((a) => a.cancel());
      const { x, y } = randomSpot();
      place(x, y);
    }
  });

  noBtn.addEventListener("mouseenter", runAway);
  noBtn.addEventListener("touchstart", runAway, { passive: false });
  noBtn.addEventListener("click", (e) => {
    if (gaveUp) return goToCommon();
    runAway(e);
  });

  function goToCommon() {
    startSurprise(cfg.common.surprise, "everyone", () => {
      confetti();
      show("page-common");
    });
  }
  $("btn-yes").addEventListener("click", goToCommon);

  // ---------- Secret codes ----------
  const normalize = (s) => String(s).trim().toLowerCase();
  const wrongCode = [
    "Hmm, that's not it 🤔",
    "Wrong code, sneaky one 👀",
    "Nope! Try again 💕",
    "Are you sure you're on the list? 😜",
  ];
  let wrongIdx = 0;
  let currentFriend = null;
  let showWrongCodePhoto = () => {};

  $("code-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const code = normalize($("code-input").value);
    const friend = cfg.friends.find((f) => normalize(f.code) === code);
    const jokes = (cfg.fun && cfg.fun.codeJokes) || {};
    if (!code || !friend) {
      $("code-error").textContent = jokes[code] || wrongCode[wrongIdx++ % wrongCode.length];
      showWrongCodePhoto(true);
      const input = $("code-input");
      input.classList.remove("shake");
      void input.offsetWidth;
      input.classList.add("shake");
      return;
    }
    $("code-error").textContent = "";
    showWrongCodePhoto(false);
    $("friend-name").textContent = friend.name + " 💖";
    $("friend-message").textContent = friend.message;
    currentFriend = friend;
    renderPhotos($("friend-photos"), friend.photos, friend.name);
    startSurprise(friend.surprise, friend.name, () => {
      confetti();
      show("page-personal");
    });
  });

  // ---------- Cute effects ----------
  const floatyEmojis = ["💖", "🎀", "🌸", "✨", "🦋", "💜", "🎈", "🧁", "🫧"];
  const floaties = document.querySelector(".floaties");
  const count = window.innerWidth < 600 ? 12 : 22;
  for (let i = 0; i < count; i++) {
    const span = document.createElement("span");
    span.className = "floaty";
    span.textContent = floatyEmojis[i % floatyEmojis.length];
    span.style.left = Math.random() * 100 + "vw";
    span.style.fontSize = 16 + Math.random() * 22 + "px";
    span.style.animationDuration = 10 + Math.random() * 14 + "s";
    span.style.animationDelay = -Math.random() * 20 + "s";
    floaties.appendChild(span);
  }

  function confetti() {
    const bits = ["🎉", "💖", "🎀", "✨", "🌸", "💜"];
    for (let i = 0; i < 40; i++) {
      const c = document.createElement("span");
      c.className = "confetti";
      c.textContent = bits[i % bits.length];
      c.style.left = Math.random() * 100 + "vw";
      c.style.fontSize = 14 + Math.random() * 18 + "px";
      c.style.animationDuration = 2 + Math.random() * 2 + "s";
      c.style.animationDelay = Math.random() * 0.5 + "s";
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 5000);
    }
  }

  // ---------- Tap the floating emojis to pop them ----------
  let pops = 0;
  function popFloaty(hit, x, y) {
    burst(fx, [hit.textContent, "✨"], 6, x, y);
    pops++;
    popText(fx, pops % 10 === 0 ? `${pops} popped! Bubble queen 👑` : pick(["beep!", "bop!", "pop!", "boop!", "hehe"]), x, y);
    hit.style.animation = "none";
    void hit.offsetWidth;
    hit.style.animation = "";
    hit.style.left = Math.random() * 100 + "vw";
  }
  document.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button, a, input, textarea, figure, canvas, video, .card, .lightbox, .music-card, .marquee, .surprise-stage")) return;
    const slop = 16;
    const hit = Array.from(floaties.children).find((f) => {
      const r = f.getBoundingClientRect();
      return e.clientX > r.left - slop && e.clientX < r.right + slop && e.clientY > r.top - slop && e.clientY < r.bottom + slop;
    });
    if (!hit) return;
    popFloaty(hit, e.clientX, e.clientY);
  });

  // ---------- Stickers that talk when tapped ----------
  function say(el, text) {
    fx.querySelectorAll(".speech").forEach((s) => s.remove());
    const r = el.getBoundingClientRect();
    const b = document.createElement("span");
    b.className = "speech";
    b.textContent = text;
    b.style.left = Math.min(window.innerWidth - 120, Math.max(120, r.left + r.width / 2)) + "px";
    b.style.top = r.top - 6 + "px";
    fx.appendChild(b);
    setTimeout(() => b.classList.add("bye"), 2200);
    setTimeout(() => b.remove(), 2600);
  }
  function sticker(id, lines, onTap) {
    const el = $(id);
    if (!el) return;
    let i = 0;
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      el.animate(
        [{ transform: "rotate(12deg) scale(1)" }, { transform: "rotate(-20deg) scale(1.4)" }, { transform: "rotate(12deg) scale(1)" }],
        { duration: 500, easing: "ease-out" }
      );
      if (lines.length) say(el, lines[i++ % lines.length]);
      if (onTap) onTap(el);
    });
  }
  // A small tilted polaroid of Aditi reacting (pout, "uffo", happy…)
  const fun = cfg.fun || {};
  const hugCfg = fun.hug || {};
  function makeReaction() {
    const fig = document.createElement("figure");
    fig.className = "reaction-photo";
    fig.hidden = true;
    fig._set = (file, caption) => {
      if (!file) {
        fig.hidden = true;
        return;
      }
      if (fig.dataset.file !== file) {
        fig.innerHTML = "";
        fig.dataset.file = file;
        fig.appendChild(makeImg(file, caption || "Aditi", true));
        const cap = document.createElement("figcaption");
        fig.appendChild(cap);
      }
      fig.querySelector("figcaption").textContent = caption || "";
      fig.hidden = false;
      fig.animate(
        [{ transform: "rotate(-4deg) scale(0.4)", opacity: 0 }, { transform: "rotate(3deg) scale(1.08)", opacity: 1 }, { transform: "rotate(-3deg) scale(1)" }],
        { duration: 450, easing: "ease-out" }
      );
    };
    return fig;
  }
  [hugCfg.earlyPhoto, hugCfg.donePhoto, fun.wrongCodePhoto].forEach((f) => f && makeImg(f, "", true));

  const codeReact = makeReaction();
  $("code-error").after(codeReact);
  showWrongCodePhoto = (on) => codeReact._set(on && fun.wrongCodePhoto, fun.wrongCodeCaption);

  sticker("welcome-sticker", fun.welcomeSticker || [], (el) => {
    const r = el.getBoundingClientRect();
    burst(fx, ["🎉", "🎂", "✨", "🎀"], 12, r.left + r.width / 2, r.top + r.height / 2);
  });
  sticker("code-sticker", fun.codeSticker || []);

  // ---------- Press-and-hold "send a hug" ----------
  document.querySelectorAll(".hug-btn").forEach((btn) => {
    const label = btn.querySelector(".hug-label");
    const fill = btn.querySelector(".hug-fill");
    const react = makeReaction();
    btn.before(react);
    const HOLD_MS = 1500;
    let start = 0;
    let raf = 0;
    let done = false;
    let tapped = false;
    let pointerId = null;
    const setFill = (p) => (fill.style.transform = `scaleX(${p})`);
    btn._reset = () => {
      cancelAnimationFrame(raf);
      if (pointerId !== null && btn.hasPointerCapture(pointerId)) btn.releasePointerCapture(pointerId);
      pointerId = null;
      done = false;
      tapped = false;
      btn.classList.remove("done", "holding");
      setFill(0);
      react._set(null);
      label.textContent = hugCfg.label || "Tap for a hug 🫂";
    };
    btn._reset();
    const finish = () => {
      cancelAnimationFrame(raf);
      done = true;
      btn.classList.remove("holding");
      btn.classList.add("done");
      setFill(1);
      label.textContent = hugCfg.done || "Hug delivered! 💗";
      react._set(hugCfg.donePhoto, hugCfg.doneCaption);
      const r = btn.getBoundingClientRect();
      burst(fx, ["💗", "💖", "🫂", "💕", "💜"], 20, r.left + r.width / 2, r.top);
      if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
    };
    const step = (now) => {
      const p = Math.min(1, (now - start) / HOLD_MS);
      setFill(p);
      if (p >= 1) finish();
      else raf = requestAnimationFrame(step);
    };
    btn.addEventListener("pointerdown", (e) => {
      if (done || pointerId !== null || !e.isPrimary || e.button !== 0) return;
      e.preventDefault();
      btn.setPointerCapture(e.pointerId);
      pointerId = e.pointerId;
      if (!tapped) return;
      start = performance.now();
      btn.classList.add("holding");
      label.textContent = hugCfg.holding || "Hold a bit longer! 🤏";
      raf = requestAnimationFrame(step);
    });
    const tinyHug = () => {
      tapped = true;
      label.textContent = hugCfg.early || "Ittu sa hug? Hold a bit longer! 🤏";
      react._set(hugCfg.earlyPhoto, hugCfg.earlyCaption);
    };
    const release = (e) => {
      if (e.pointerId !== pointerId) return;
      pointerId = null;
      if (done) return;
      if (!tapped) {
        if (e.type === "pointerup") tinyHug();
        return;
      }
      if (!btn.classList.contains("holding")) return;
      btn.classList.remove("holding");
      cancelAnimationFrame(raf);
      if (done) return;
      setFill(0);
      tinyHug();
    };
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((ev) => btn.addEventListener(ev, release));
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
    // Keyboard users can't "hold", so Enter/Space just sends the hug
    btn.addEventListener("click", (e) => {
      if (e.detail === 0 && !done) {
        if (!tapped) tinyHug();
        else finish();
      }
    });
  });

  // ---------- Write back to Aditi (sent by web3forms.com, no mail app needed) ----------
  const replyCfg = cfg.reply || {};
  document.querySelectorAll(".reply-slot").forEach((slot) => {
    if (!replyCfg.web3formsKey) return slot.remove();
    const askName = slot.dataset.askName === "true";
    slot.className = "reply-box";
    slot.innerHTML =
      '<h3></h3><form class="reply-form"><input class="reply-name" type="text" maxlength="60" />' +
      '<textarea class="reply-text" rows="4" maxlength="3000" required></textarea>' +
      '<input class="hp" type="checkbox" name="botcheck" tabindex="-1" autocomplete="off" aria-hidden="true" />' +
      '<button class="btn btn-primary" type="submit"></button><p class="reply-status" aria-live="polite"></p></form>';
    const form = slot.querySelector("form");
    const nameIn = slot.querySelector(".reply-name");
    const text = slot.querySelector(".reply-text");
    const btn = slot.querySelector("button");
    const status = slot.querySelector(".reply-status");
    slot.querySelector("h3").textContent = replyCfg.title || "Write back 💌";
    nameIn.placeholder = replyCfg.namePlaceholder || "Your name";
    nameIn.setAttribute("aria-label", nameIn.placeholder);
    nameIn.hidden = !askName;
    text.placeholder = replyCfg.placeholder || "Type your note…";
    text.setAttribute("aria-label", text.placeholder);
    btn.textContent = replyCfg.button || "Send 💌";
    slot._reset = () => {
      form.reset();
      form.hidden = false;
      btn.disabled = false;
      status.textContent = "";
      status.classList.remove("error");
    };
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (form.botcheck.checked) return;
      const message = text.value.trim();
      if (!message) return text.focus();
      const name = (askName ? nameIn.value.trim() : currentFriend && currentFriend.name) || "A friend";
      btn.disabled = true;
      status.classList.remove("error");
      status.textContent = replyCfg.sending || "Sending…";
      try {
        const res = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            access_key: replyCfg.web3formsKey,
            subject: `💌 Birthday reply from ${name}`,
            from_name: name,
            name,
            message,
            page: askName ? "Message for everyone" : "Personal message",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) throw new Error(data.message || res.status);
        form.hidden = true;
        status.textContent = replyCfg.thanks || "Sent! 💖";
        const r = slot.getBoundingClientRect();
        burst(fx, ["💌", "🕊️", "💖", "✨"], 14, r.left + r.width / 2, r.top + 40);
      } catch (err) {
        console.error(err);
        btn.disabled = false;
        status.classList.add("error");
        status.textContent = replyCfg.error || "Couldn't send 🥺";
      }
    });
  });

  // ---------- Background music ----------
  // YouTube embed (official video, starts at `start` seconds) or a local mp3 via `file`.
  const musicCfg = cfg.music || {};
  const musicBtn = $("music-btn");
  const musicCard = $("music-card");
  const startAt = Number(musicCfg.start) || 0;
  let audio = null;
  let yt = null;
  let ytReady = false;
  let wantPlay = false;
  let pausedForVideo = false;

  function setMusicUi(on) {
    musicBtn.classList.toggle("playing", on);
    musicBtn.setAttribute("aria-pressed", String(on));
    musicBtn.setAttribute("aria-label", on ? "Pause music" : "Play music");
  }
  function showCard(on) {
    musicCard.classList.toggle("show", on);
    document.body.classList.toggle("music-open", on);
    if (on && noBtn.classList.contains("runaway")) {
      noBtn.getAnimations().forEach((a) => a.cancel());
      const { x, y } = randomSpot();
      place(x, y);
    }
  }

  if (musicCfg.file) {
    audio = new Audio(musicCfg.file);
    audio.loop = true;
    audio.preload = "auto";
    audio.addEventListener("loadedmetadata", () => {
      if (startAt < audio.duration) audio.currentTime = startAt;
    }, { once: true });
    audio.addEventListener("play", () => setMusicUi(true));
    audio.addEventListener("pause", () => setMusicUi(false));
    musicBtn.hidden = false;
  } else if (musicCfg.youtubeId) {
    musicBtn.hidden = false;
    $("music-title").textContent = musicCfg.title || "";
    $("music-caption").textContent = musicCfg.caption || "";
    window.onYouTubeIframeAPIReady = () => {
      yt = new YT.Player("yt-player", {
        width: 200,
        height: 113,
        videoId: musicCfg.youtubeId,
        playerVars: { start: startAt, playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: () => {
            ytReady = true;
            if (wantPlay) yt.playVideo();
          },
          onStateChange: (e) => {
            if (e.data === YT.PlayerState.PLAYING) {
              setMusicUi(true);
              showCard(true);
            } else if (e.data === YT.PlayerState.ENDED) {
              yt.seekTo(startAt, true);
              yt.playVideo();
            } else if (e.data === YT.PlayerState.PAUSED) {
              setMusicUi(false);
            }
          },
        },
      });
    };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(tag);
  }

  $("music-hint").hidden = musicBtn.hidden;

  const musicPlaying = () => (audio ? !audio.paused : ytReady && yt.getPlayerState() === YT.PlayerState.PLAYING);
  function playMusic() {
    wantPlay = true;
    if (audio) return audio.play().catch(() => {});
    if (!musicCfg.youtubeId) return;
    // The player stays visible while it plays; if the browser blocks autoplay,
    // the card is already open so they can just press ▶ in it.
    showCard(true);
    if (ytReady) yt.playVideo();
  }
  function pauseMusic() {
    wantPlay = false;
    if (audio) audio.pause();
    else if (ytReady) yt.pauseVideo();
  }
  // Pauses the song while a gallery video plays, then resumes it
  function duckMusic(on) {
    if (on) {
      pausedForVideo = musicPlaying();
      if (pausedForVideo) pauseMusic();
    } else if (pausedForVideo) {
      pausedForVideo = false;
      playMusic();
    }
  }
  musicBtn.addEventListener("click", () => (musicPlaying() ? pauseMusic() : playMusic()));
  $("music-close").addEventListener("click", () => {
    pauseMusic();
    setMusicUi(false);
    showCard(false);
  });

})();
