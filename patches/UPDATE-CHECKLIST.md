# ðŸ”„ 9router Update Checklist â€” Patch Collection (raffimh/9router)

> **WAJIB DIBACA setiap kali 9router menerima update** (via `npm update`, `npx 9router@latest`, atau reinstall).
>
> Update 9router **menimpa file build** (`.next-cli-build/`), sehingga semua patch **HILANG otomatis**.
> Ikuti langkah di bawah SEBELUM menggunakan 9router lagi.

---

## âš¡ Prosedur Standar Setelah Update (WAJIB â€” urut)

> Sejak v0.5.65, patch runtime build **TIDAK lagi di-apply manual satu per satu**.
> Gunakan script otomatis â€” idempotent (aman dijalankan berulang), exact-match
> atau GAGAL KERAS (tidak pernah half-patch), dan menjalankan gate verifikasi
> (`node --check` semua file yang disentuh + assert marker string).

**Sumber kebenaran script:** file `patches/apply-runtime-patches.mjs` di repo ini
(branch `patched` â€” https://github.com/raffimh/9router). JANGAN bergantung pada
salinan di folder temp â€” clone fork ke lokasi permanen sekali, lalu `git pull`
setiap kali akan memakainya:

```powershell
# 0. Siapkan fork lokal PERMANEN (sekali saja) â€” jangan di folder Temp
git clone -b patched https://github.com/raffimh/9router.git "$env:USERPROFILE\9router-fork"

# Setiap kali akan memakai script â€” sinkronkan dengan branch patched:
git -C "$env:USERPROFILE\9router-fork" pull origin patched

# 1. Setelah 9router ter-update (npm update / npx 9router@latest), jalankan:
node "$env:USERPROFILE\9router-fork\patches\apply-runtime-patches.mjs"
#    â†’ semua patch P1â€“P8 diterapkan + diverifikasi dalam satu perintah.

# 2. Jika ada [FAIL]: pola minified berubah di versi baru â†’ re-patch MANUAL
#    sesuai section checklist yang dirujuk (2g/2i/2j/dll), lalu update pola
#    `from`/`to` di script agar next update otomatis lagi.
#    Catat pelajaran baru di section Post-mortem (pola: insiden TDZ v0.5.59,
#    insiden accessor v0.5.65).

# 3. Jika RESULT: OK â†’ restart 9router + smoke test 1 request streaming,
#    lalu hard-refresh browser (Ctrl+Shift+R) jika chunk CSS/theme ter-patch.

# 4. Commit + push perubahan (script + checklist) ke branch `patched`.
```

**Ringkas:** setelah tiap update 9router, cukup `git pull` fork + jalankan script
di atas â€” selesai. Sisa langkah hanya jika muncul `[FAIL]`.

**Cakupan script saat ini (divalidasi live terhadap build v0.5.111):**
P1 reasoning-only guard + envelope unwrap (kondisi **dan** body loop â€” jangan
hanya salah satu!), P2 cancel-usage hook, P3+P4 view_image multimodal,
P6+P7 tema Dracula, P8 Qoder quota-112 (otomatis sejak v0.5.95 â€” sebelumnya
manual di section 2b).
P5 usage di `response.completed` = **retired** (diserap upstream sejak
v0.5.86, `state.responsesUsage`; script otomatis SKIP). Vision trimmer juga
sudah diserap upstream (`stripHistoryForContext` + `HEAD_KEEP`, budget-aware).
Inti P4 always-pair functionResponse juga **retired sejak v0.5.104** (upstream
queue/cursor `resp=""` #4273/#4532) â€” sisa cakupan P4 hanya injeksi inlineData.

**Di luar cakupan script (tetap manual/harness):** capabilities (section 2d)
dan patch source-level lain yang butuh build ulang dari fork.

---

## 📌 P9 dibalik: native vision + 1M context (2026-11-28)

- Baris caps `*deepseek-ai/deepseek-v4.1-flash*` (vision:false, 128k/64k)
  DIHAPUS, bukan di-flip. Model kembali memakai entri native 9Router:
  `*deepseek-v4.*` -> vision:true, reasoning:true, thinkingFormat deepseek,
  thinkingEffortSupported:true, contextWindow 1e6, maxOutput 128e3.
- Asal angka 128k/64k: P9 lama (commit 91a55bbb, 2026-10-27) menyalin limit
  milik id GA `deepseek-flash` (128k/64k). Upstream `capabilities.js` untuk
  `deepseek-v4.1-flash` menyebut 1e6/384e3, dan models.dev mencatat
  `cloudflare-ai:@cf/deepseek-ai/deepseek-v4.1-flash-1017` = 1.048.576.
  Jadi 128k memang salah salin.
- Premis "base64-as-text ~500k token/screenshot" tidak tereproduksi di
  v0.5.123: PNG 1,36 MB (1,82 M char base64) = 2.695 prompt token, 1,0 s,
  objek terbaca benar. Native vision tetap murah.
- Runner mendapat dukungan opsional `apply(chunk)` (return
  `{changed, note?, error?}`) supaya patch bisa migrasi antar bentuk:
  hapus baris lama, atau no-op kalau build sudah bersih. Patch lama yang
  memakai `patterns` tidak berubah perilakunya.
- Verifikasi: P9 APPLIED di 24/412/8402 + client 5497; gate `node --check`
  OK; `/v1/models` vision=true reasoning=true ctx=1e6 maxOut=128e3;
  request bergambar 200 dalam 2,5 s.
- Keputusan 2026-11-28: `maxOutput` sengaja dibiarkan **128k** (dari pola
  `*deepseek-v4.*`), BUKAN 384k milik entri `deepseek-v4.1-flash`. 128k
  dianggap wajar untuk model ini; jangan naikkan ke 384k tanpa alasan kuat
  dan tanpa konfirmasi limit dari River (API `/models` mereka tidak
  melaporkan limit).

## 📌 Pensiun: P8 Qoder quota-112 (2026-11-13)

- P8 DIHAPUS dari script atas permintaan user (Qoder tidak dipakai).
  Blok definisi dibuang dari apply-runtime-patches.mjs dan injection-nya
  DI-REVERT dari build (chunk 238.js kembali vanilla: to->from).
  Pemakaian selanjutnya: Qoder quota 403/code 112 berperilaku vanilla
  (cooldown tanpa disable koneksi). Kalau suatu saat Qoder dipakai lagi
  dan ingin behavior disable, blok P8 masih bisa diambil dari git history
  (commit sebelum pensiun ini).
- Regression 14/14 PASS (tanpa referensi P8), runtime GET /api/v1/models
  200 via instance diagnostik.

## 📌 P13 baru: estimasi token tidak menghitung base64 (2026-12-06)

- MASALAH: dashboard 9Router menampilkan 68K-157K token untuk request
  bergambar, sedangkan OpenCode 28K. Dua kesalahan analisis saya sebelumnya:
  (a) mengira angka dashboard itu tagihan river; (b) mengira mergeUsage
  selalu memilih nilai terbesar. Angka dashboard = ESTIMASI 9Router sendiri.
- MODEL AKUNTANSI (diverifikasi 6 Des, river + logits, streaming):
  tercatat = max( ceil(karakter body TANPA base64 / 4) + 2000 , angka provider )
  - 2000 = BUFFER_TOKENS (addBufferToUsage, usageTracking.js), sengaja
    ditambahkan upstream "to prevent context errors".
  - +12/13 token dari ~50 karakter yang ditambahkan 9Router ke body.
  - stream.js L333-343: saat chunk finish tiba tanpa usage, estimasi
    di-INJECT ke chunk yang dikirim ke client (jadi client ikut melihatnya).
  - stream.js L309 hasValuableContent(): di jalur passthrough, frame yang
    hanya berisi usage dilewati sebelum mergeUsage. Angka provider tetap
    masuk lewat frame yang membawa finish_reason.
  - mergeUsage = max per field (disengaja: Anthropic memecah usage antar
    event, message_start input vs message_delta output).
- P13: estimateInputTokens() membuang data URL base64 dari hitungan karakter.
  Estimasi jadi batas bawah; kalau provider melaporkan lebih besar, angka
  provider yang dipakai. Sengaja TIDAK memakai "tunjangan token per gambar":
  dengan max-merge, tunjangan yang kebesaran akan menimpa angka provider.
- Hasil, satu request sama (river, gambar 455 KB):
  sebelum 157.361 | sesudah 2.094 | provider 701
  request realistis (80 KB teks + gambar):
  sebelum 178.901 | sesudah 23.727 | provider 20.680 (sisa +14,7%)
- Sisa selisih TIDAK diubah: buffer 2000 memang disengaja upstream, dan
  max-merge disengaja untuk Anthropic. Kalau angka provider harus dipakai
  persis, itu patch terpisah (P14) dan harus diuji lintas provider.
- Gate: regression-check 20/20 (6 check baru P13, termasuk asersi bahwa
  regex di source == regex yang di-inject patcher). Runtime diverifikasi di
  instance 20129 yang memuat chunk 5330 hasil patch, bukan hanya node --check.
- Chunk: P13 -> server/chunks/5330.js (satu-satunya salinan estimator).
  findMarker ").length;return Math.ceil(" muncul 2x di chunk itu; apply()
  mencocokkan bentuk lengkap let X=JSON.stringify(Y).length;return Math.ceil(X/4)
  sehingga fungsi kedua ((d.match(O)||[]).length;...) tidak tersentuh
  (diverifikasi setelah apply).

## 📌 Update v0.6.3 (2026-12-19) — pindah ke Node v26, 3 pola minified berubah, 2 bug sintaks source ketahuan

- LINGKUNGAN: update npm masuk ke Node v26.15.0 (nvm4w). Salinan lama di
  nvm/v24.13.1 masih 9router 0.5.128 dan build-nya masih ter-patch dari 6 Des
  (sekarang STALE, dibiarkan). Script dulu men-hardcode BASE ke v24.13.1: setelah
  pindah node ia akan "memverifikasi" build lama dan mencetak RESULT: OK tanpa
  menyentuh build yang benar-benar dipakai. Diperbaiki: BASE = node_modules global
  milik node yang menjalankan script (path.dirname(process.execPath)), override
  NINEROUTER_BUILD, cetak path+versi, dan MENOLAK (exit 2) bila versi build !=
  versi fork (package.json) — override NINEROUTER_ALLOW_VERSION_MISMATCH=1.
  Diuji: diarahkan ke build v24 -> ditolak; path kosong -> ditolak.
- Merge upstream v0.6.3 (44e0aa4f) commit 2481bc37: 1 konflik di
  src/app/(dashboard)/dashboard/profile/page.js (tombol tema). Upstream me-restyle
  wadah (rounded-full lg-inset), fork menambah opsi "dracula". Resolusi: gabung
  keduanya (wadah upstream + opsi dracula; ikon palette sudah auto-merge).
- SUMBER RUSAK DITEMUKAN (tak terlihat karena build = npm upstream + patch runtime):
  * open-sse/utils/stream.js TIDAK BISA DI-PARSE sejak merge v0.5.95 (834acf4b,
    2 Okt 2026): finalizeUsageTracking kurang penutup `};` -> sisa modul masuk ke
    dalam fungsi. Semua commit upstream OK; tiap merge fork sejak itu FAIL parse.
  * open-sse/handlers/imageProviders/index.js: kunci objek `inferhub-image` tanpa
    kutip (SyntaxError) sejak P12a source parity.
  => Source fork di GitHub selama ini tidak bisa di-build. Keduanya diperbaiki
    (commit 7a5f59de). Gate sintaks ditambahkan ke regression-check.mjs bagian 0:
    25 file runtime yang berbeda dari upstream/master di-parse acorn + acorn-jsx
    (JSX ikut tercakup; kalau acorn tidak ada -> FAIL, bukan skip diam-diam).
    Daftar file = daftar tetap + `git diff --name-only upstream/master`.
- KONFLIK SEMANTIK v0.6.x: upstream mengganti trackPendingRequest(start/stop)
  dengan handle per-request (pending.finish) + streamController
  (handleDisconnect -> onFinish) dan MENGHAPUS import trackPendingRequest dari
  stream.js. Baris trackPendingRequest(..., false) di finalizeUsageTracking (P2)
  akan jadi ReferenceError di setiap cancel — dihapus (source). P2 tetap perlu:
  upstream tidak punya hook cancel() untuk mencatat usage. Source stream.js kini
  valid dan perilakunya diuji (regression bagian 13, port dari test vitest yang
  tak bisa jalan di repo ini).
- PENSIUN (sudah dikerjakan upstream / sudah dibalik):
  * translator/response/openai-responses.js: 6 baris `state.usage = chunk.usage`
    (P5 source parity). Upstream memakai state.responsesUsage sejak v0.5.86 dan
    mendokumentasikan state.usage milik stream layer ("overwriting ... drops
    cached/reasoning tokens"). Terbukti: event yang dipancarkan identik dengan/
    tanpa baris itu (usage di finish chunk maupun trailing), satu-satunya efek
    hanya menimpa state.usage. File kini identik dengan upstream.
  * providers/capabilities.js: baris P9 lama `*deepseek-ai/deepseek-v4.1-flash*`
    (vision:false, 128k/64k). Sudah dibalik 28 Nov (runtime P9 menghapusnya dari
    build) dan premisnya terbantah 6 Des (angka ~500k itu estimasi P13). Source
    kini sama dengan build: river = vision:true, ctx 1M, maxOutput 128k
    (diverifikasi via getCapabilitiesForModel + runtime /v1/models). Runtime P9
    tetap ada sebagai migrasi legacy (build fresh: ALREADY, no-op).
  * TIDAK dipensiun: placeholder decoy Antigravity di executors/antigravity.js —
    decoy ditambahkan SETELAH cleanJSONSchemaForAntigravity (L609-631 client tools,
    L901 decoy), jadi pembersih upstream tak menyentuhnya.
- POLA MINIFIED BERUBAH di v0.6.3 (P1, P2, P7 FAIL saat apply pertama, lalu
  dipetakan ulang; P3/P4/P12/P13 lolos):
  * P1/P2 chunk 8895.js. P1: parsed chunk q->r, intermediate z->A, sourceFormat
    r->s, state G->I, content I->K, thinking J->L, reqLogger t->u, terminalSeen
    Q->R, doneSent R->T, emitted M->O. P2: finalizeStream V->X, provider t, model x.
  * P7 chunk static/chunks/5972-774c648e49f37ad7.js: applyTheme s(e)->i(t), root
    a->e, pref i->r; toggleTheme next i->r, get a()->e(), set e->t; pembantu baru
    bernama _te.
  * P1c (injeksi panjang) diturunkan via rename AST acorn dari string lama (bukan
    diketik tangan), sisi `from` diverifikasi muncul tepat 1x di teks build.
- Chunk map v0.6.3: P1/P2 server/chunks/8895.js; P3/P4 server/chunks/9777.js;
  P7 + katalog client static/chunks/5972-774c648e49f37ad7.js dan
  7648-a6c8e8dc637500a4.js; P12b server 3445/8045/9289.js; P9 caps 24/3445/4334.js
  + client 2734-c7241450378eca98.js; P13 estimator server/chunks/5330.js; P12a
  route.js; P6 4 css (5d0aa84c*, 7a4eb207*, cd89719c*, e07f2bf4*). Hard refresh
  browser wajib.
- Verifikasi: statis ALL OK (node --check 8 js + 4 css ada, acorn parse 8895.js,
  marker P1/P2/P7/P12/P13, 0 old P9 row, 0 lubang katalog, 0 stale alias).
  Regression 33/33 (14->20->33: +gate sintaks, +12 check P1/P2) + uji negatif:
  3 kerusakan dimasukkan lagi -> ketiganya FAIL bernama, file dipulihkan identik.
  Runtime (diag 20129 via junction node aktif, dimatikan lagi): /api/v1/models 200;
  chat inferhub/cb/deepseek-v4.1-flash 200 + baris usage; image
  inferhub-image/alitp/qwen-image-3.0-pro 200 (506 KB); P13: PNG noise 317 KB ->
  provider in=247, tercatat in=2097 (estimasi lama ~108.219), model membaca gambar
  ("random noise"); P2: abort klien di tengah stream -> baris usage tetap
  tercatat (in=2072 out=48); 0 ReferenceError/TypeError di log. DB v0.6.3
  menambah beberapa kolom (apiKeys.note/limit*/expiresAt) saat pertama dibuka.
  Tema: token baru --color-accent = var(--color-brand-500) -> ikut dracula.

## 📌 Update v0.5.128 (2026-12-06)

- Satu seksi changelog baru sejak v0.5.123 (v0.5.128, 2026-12-05). Merge
  commit b07add6c dengan 1 KONFLIK; regression 14/14 PASS.
- KONFLIK di open-sse/translator/formats/gemini.js
  (cleanJSONSchemaForAntigravity) - resolved AMBIL UPSTREAM.
  Upstream menulis ulang fungsinya jadi satu pass rekursif
  finalizeGeminiSchema() dan MENGHAPUS helper lama (convertConstToEnum,
  convertEnumValuesToStrings, ensureObjectType, ensureArrayItems,
  removeUnsupportedKeywords, enforceTypeConstraints).
  Perubahan source-level fork di fungsi itu (sanitizeSchemaNodes: rekursi
  ke items array, lowercase type, infer object/array/string saat type
  hilang, default items {type:"string"}) SUDAH PENSIUN / SUPERSEDED: semua
  perilakunya tercakup di finalizeGeminiSchema (baris 325-327, 306/308,
  308-312, 326). Alasan upstream: parameter bernama required/items/properties
  dulu tercecer oleh walk rekursif lama - versi fork masih punya bug itu.
  JANGAN pulihkan blok lama dari git history: ia memanggil helper yang sudah
  tidak ada -> ReferenceError saat tool call Gemini (node --check lolos!).
  Bukti aman: 6 hunk fork vs base semuanya di baris base 487-524, di dalam
  fungsi (base 439-536); file hasil resolusi identik byte dgn upstream.
- Patch runtime: semua APPLIED. P3/P4 tetap 9777.js; P1/P2 8895; P7 + katalog
  client 1321-059341a0*; P12b 168/2598/6257; caps client 5497-5916748c*.
- P9 pada build fresh = ALREADY x4, artinya TIDAK ADA yang dihapus. Label itu
  sendiri bukan bukti caps efektif, jadi diperiksa langsung: baris
  *deepseek-v4.* identik di 24/412/8402 + client
  (vision:!0, contextWindow:1e6, maxOutput:128e3); upstream tidak mengubah
  baris deepseek di capabilities.js pada rentang ini; runtime
  /v1/models river/deepseek-ai/DeepSeek-V4.1-Flash-1017 -> vision true,
  context 1.000.000, maxOutput 128.000. Sesuai keputusan 28 Nov.
- Verifikasi runtime (instance 20129): /api/v1/models 200;
  chat inferhub/cb/deepseek-v4.1-flash -> openai-compatible-chat-2d8b000a
  ACC:main -> 200; image gen inferhub-image/alitp/qwen-image-3.0-pro -> 200;
  0 ReferenceError/TypeError di log. Statis: 11 file OK, 0 lubang, 0 stale
  alias, entry inferhub-image lengkap (id+alias+hunyuan+qwen 4x), 0 sisa P8.
- Catatan: /v1/models TIDAK menerbitkan model provider image
  (inferhub-image, recraft, runwayml semuanya 0) - perilaku umum, bukan
  regresi. Panggil image model dengan id eksplisit.
- Terkait area patch di changelog v0.5.128: Gemini schema refactor (lihat
  konflik); Stream "non-SSE guard" utk Ollama NDJSON (area P1/P2 - anchor
  patch masih cocok); Kiro "resolve provider aliases in the capacity adapter"
  (capacityAdapter.js auto-merge bersih); Models "publish context and output
  limits for custom catalog gateways" (sebelah P9, rows utuh).

## 📌 Update v0.5.123 (2026-11-24)

- Merge bersih TANPA konflik (commit 8e56c411); regression 14/14 PASS.
- Semua patch APPLIED sekali jalan. BUKTI find() berbasis konten: P3/P4
  otomatis menemukan translator yang pindah chunk lagi (1297 -> 9777)
  TANPA intervensi manual. P12b menemukan katalog di chunk baru
  (168/2598/7843 + client 1321-2e99*). P8 benar tidak diterapkan
  (0 remnan di build - pensiun 13 Nov efektif).
- Verifikasi: statis 11 file OK, 0 lubang, 0 stale alias, entry
  inferhub-image lengkap (id+alias+hunyuan+qwen, masing-masing 4x),
  1 ADAPTERS. Runtime: GET /api/v1/models 200; chat inferhub/cb/deepseek
  resolve ke koneksi custom -> 200; image gen qwen-image-3.0-pro 200
  (503 'unable to verify api key' sesaat = cooldown inferhub, bukan patch).
- Chunk map v0.5.123: P1/P2 8895, P3/P4 9777 (rename lagi - find() content
  beres), P12b 168/2598/7843 + client 1321-2e99*, P9 24/412/8402 + client
  5497-6cbb*. Hard refresh browser wajib.
- Relevansi upstream dgn patch: capabilities.js berubah (auto-merge
  bersih, P9 tetap match); executors/antigravity.js di-rework besar oleh
  upstream (fake-429, identity 2.33.0, Hydrogen) - P1 unwrap antigravity
  tetap match pattern-nya; user tidak terdampak (akun AG disuspend).
  Sisanya (Kiro identity, ElevenLabs, Cloudflare AI catalog refresh dgn
  deepseek-v4.1-flash/glm-5.3 replacements, combo thinking-override strip,
  prompt-cache Claude fix) tidak menyentuh area patch.

## 📌 Update v0.5.119 (2026-11-13)

- Merge dengan 1 konflik: imageProviders/index.js ADAPTERS map (upstream
  menambah sensenova-intl setelah sensenova) - resolved keep-both.
  Commit merge 2668c740, regression 14/14 PASS.
- P3/P4 FAIL saat pertama: chunk translator 2380.js di-rename upstream
  jadi 1297.js (v0.5.119). FIX permanen: loadName hardcoded diganti
  find: () => readChunk(CHUNKS, marker) berbasis konten - P3 marker
  'tool_call_id:a.call_id...', P4 marker 'a.push({functionResponse:{id:'.
  Dari sekarang rename chunk tidak akan mematikan patch lagi (fail loud
  tetap terjadi kalau kode anchor-nya berubah - itu memang mau direview).
- Verifikasi: statis 12 file OK, 0 lubang, 0 stale alias (pelajaran 9 Nov
  dicek eksplisit: 4 entry inferhub-image dengan id+alias benar, 1 ADAPTERS),
  P3/P4 marker hadir. Runtime: instance 20129 - GET /api/v1/models 200 +
  tes end-to-end POST inferhub/cb/deepseek-v4.1-flash resolve ke koneksi
  custom (openai-compatible-chat-2d8b000a) -> 200 jawaban deepseek asli.
- Chunk map v0.5.119: P1/P2 8895, P3/P4 1297 (baru), P8 238, P9 caps
  24/412/8402 + client 5497-2d39*, P12b katalog 2598/6576/866 + client
  1321-2fde*. Nama client chunk berubah semua - hard refresh browser wajib.

## 📌 Update v0.5.116 (2026-11-08)

- Merge bersih (tanpa konflik) dari upstream 1339107e; commit merge 6c904de8.
- Semua runtime patch P1–P4, P6–P9, P12a/P12b APPLIED tanpa perubahan script -
  semua marker masih cocok di build baru. Nama chunk berubah (8895 utk P1/P2,
  238 utk P8, hash 1321-93eb*/5497-8707* utk client) tapi runner marker-based
  jadi tidak terpengaruh.
- Regression 14/14 PASS. Verifikasi runtime: instance diagnostik ter-detach
  port 20129 - startup bersih, GET /api/v1/models 200, GET / 307 (normal),
  diag dimatikan. Scan build-wide: 0 lubang sparse array, 0 entry bare
  'inferhub' (collision-safe), 4 entry inferhub-image (3 chunk server +
  client 1321), 1 registrasi ADAPTERS di route.js.
- Perubahan upstream relevan: Gemini kirim MIME konkret utk gambar remote
  (bukan image/*); Translator simpan SEMUA Gemini tool results (#2393);
  thinking config dipertahankan di OpenAI tool-result turns; Codex Image
  drop reasoning.effort + GPT Image 2.6 models; claude transport tahan
  jaringan DPI-shaped (undici 8/happy-eyeballs); deepseek-pow-hash.js
  di-ship di samping PoW worker.
- INSIDEN 9 Nov (combo inferhub/* jatuh ke provider image, 401 ke
  api.openai.com): to-string P12b ternyata masih memuat
  `alias:"inferhub"` (rename kemarin hanya mengubah `id` di to-string;
  field alias terlewat). Build fresh v0.5.116 memasukkan entry dengan
  alias lama itu -> ALIAS_TO_PROVIDER_ID['inferhub']='inferhub-image'
  -> prefix koneksi custom ('inferhub' di providerNodes.prefix) dianggap
  RESERVED_PROVIDER_PREFIXES -> lookup node DILEWATI -> semua model
  inferhub/* di-route ke provider image (transport null -> fallback
  api.openai.com) -> 401 sk-airo key. FIX: alias:"inferhub-image" di
  4 file build + to-string script; isApplied kini mengecek id DAN alias.
  PELAJARAN: rename id/alias harus mengubah SEMUA kemunculan di to-string
  (bukan hanya fragment {id:), dan isApplied harus memverifikasi field
  kunci lengkap (id+alias), bukan prefix saja. Verifikasi runtime
  wajib mengetes jalur end-to-end (POST dengan model prefix user),
  bukan hanya GET /api/v1/models.

## 📌 Update v0.5.112

- Merge upstream 0.5.112 → `patched`: bersih tanpa konflik, tanpa hybrid.
  Upstream hanya menyentuh sanitasi schema Gemini (`flattenTypeArrays`
  multi-type, `ensureArrayItems`, `enforceTypeConstraints` baru), entri
  capabilities Claude 5.5 dotted / gpt-6.1-terra / PROVIDER github —
  **tidak ada yang menyentuh pola deepseek (P9 aman) maupun area P1-P8**.
- Var map minified 8895.js IDENTIK dengan v0.5.111 (finalize=V, provider=s,
  model=w, logger=(0,m.s), parsed=q, content=I, thinking=J, doneSent=R) —
  seluruh pola P1/P2 cocok tanpa re-map.
- Chunk translator tetap 2380.js; chunk auth tetap 238.js.
- Satu perbaikan kecil di script: marker verifikasi P2 tertinggal di huruf
  logger lama (`(0,j.s)`) padahal to-string sudah `(0,m.s)` → marker
  diperbarui; patch-nya sendiri benar sejak awal (hanya verifikasi yang
  gagal, bukan apply).
- Verifikasi pasca-merge: node --check 6 file kunci OK, marker fix fork utuh, regression 14/14 PASS, P9 entry hadir di 3 chunk caps.
- Pendalaman live (setelah restart): kartu Inferhub TIDAK muncul di dashboard
  karena halaman Text-to-Image adalah CLIENT component - katalog provider
  terduplikasi ke bundle client (`static/chunks/1321-*.js`) dan tabel caps
  client (`static/chunks/5497-*.js`). Runner allChunks kini memindai
  CHUNKS + ST_CHUNKS berdua; P12b + P9 ter-apply ke salinan client.
- PELAJARAN KRITIS (naming collision): id registry `inferhub` TABRAKAN dengan
  nama koneksi custom user yang juga bernama `inferhub` -> resolusi alias
  combo `inferhub/cb/...` berpindah ke provider image (tanpa chat transport)
  -> [AUTH] No credentials -> 404 -> fallback ke river. Provider image
  di-rename `inferhub-image`. ATURAN: id provider media JANGAN pakai nama
  yang mungkin sama dengan nama koneksi custom user (selalu tambahkan
  suffix -image/-media).
- PELAJARAN PALING KRITIS (Internal Server Error setelah update): menghapus
  entry registry yang ter-insert TANPA menyertakan KOMA TRAILINGNYA
  meninggalkan lubang sparse array (`}},,{...}` -> dua koma berurutan).
  `for (const entry of REGISTRY)` mengiterasi lubang sebagai undefined ->
  `entry.transport` meledak saat loading instrumentation hook ->
  Internal Server Error di SEMUA request. node --check TETAP LOLOS
  (elisi array adalah sintaks valid!). FIX: `}},{,{id:` -> `}},{id:`.
  ATURAN: menghapus entry yang di-insert harus menyertakan koma trailing
  (hitung `,` di antara entry), dan VERIFIKASI RUNTIME via instance
  ter-detach + GET / dan /api/v1/models, bukan hanya node --check.
  WAJIB hard-refresh browser (Ctrl+Shift+R) - nama file chunk tidak berubah
  padahal isi berubah, browser cache menyajikan versi lama., marker fix fork
  utuh, regression 14/14 PASS, P9 entry hadir di 3 chunk caps.

---
## ðŸ“Œ Update v0.5.111

- Merge upstream 0.5.111 â†’ `patched` (2 konflik, keduanya diambil versi upstream
  karena upstream kini mengimplementasikan fitur yang sama):
  1. `openai-to-claude.js`: fork f8a45dcc (multimodal tool results) digantikan
     upstream helper `convertToolResultContent()` (95009651) â€” cakupan setara
     (text/image_url data:/http(s)/passthrough Claude parts + fallback
     return-original bila tak ada yang convertible).
  2. `testUtils.js`: UA probe Cloud Code kini via
     `ANTIGRAVITY_CONFIG.loadCodeAssistUserAgent` (= `ANTIGRAVITY_IDE_USER_AGENT`
     dari registry) â€” nilai identik dengan konstanta fork.
- `stream.js` auto-merge LOLOS â€” diverifikasi TANPA hybrid: fitur baru upstream
  (seenToolCallIds, liftAliases, restoreToolNames, toolNameMap param) hadir
  bersama fix fork (finalizeUsageTracking + cancel hook + reasoning-only guard
  + envelope unwrap) di file yang sama; regression-check 14/14 PASS.
- **P1 re-map var map v0.5.111** (chunk 8895.js, module 71857): parsed=`q`,
  content=`I`, thinking=`J`, state=`G`, terminalSeen=`Q`, doneSent=`R`,
  emitted=`M`, items=`z`, sourceFormat=`r`, logger=`(0,m.s)`,
  responses-fail=`(0,l.u9)` (module 30320 â†’ letter l, bukan i!).
  âš ï¸ loop body men-shadow `b` dan `c` (`let c=(0,j.v8)(a,r)`) â€” guard memakai
  `r`/`_gf` saja.
- **P2: pelajaran BARU â€” ekstra `}` di tail to-string.** Pristine tail
  `V()}}})}` = [catch}][flush}][obj}][)][fnq}]. Setelah insert `,cancel(a){...}`
  tail yang benar adalah `}})` â€” to-string lama menyalin utuh `}}})}` sehingga
  ada satu `}` ekstra â†’ `SyntaxError: missing ) after argument list`. Ditemukan
  via bisect per-varian (minimal cancel pun broken â†’ insertion point salah,
  bukan isi body). Varian dengan tail `}})` = SYNTAX OK.
- **P3+P4: chunk translator pindah 8499.js â†’ 2380.js** (nama chunk berubah di
  build 0.5.111; pola from/to P3+P4 TETAP cocok tanpa perubahan â€” hanya
  loadName). P4's v0.5.104 pattern (sanitize `n(h)`) masih match.
- P6/P7/P8: pola stabil, langsung ALREADY/APPLIED tanpa penyesuaian.
- Chunk auth tetap 238.js (find berbasis marker konten).

---

## ðŸ“Œ Update v0.5.104

- Merge upstream 0.5.104 â†’ `patched`: git auto-merge LOLOS tanpa konflik, tetapi
  menghasilkan **2 hybrid rusak** di `open-sse/translator/request/openai-to-gemini.js`
  (diperbaiki di commit "fix(translator): resolve v0.5.104 merge hybrids"):
  1. **`normalizeGeminiContents` deklarasi ganda** â€” versi lokal lama fork (tanpa
     terminal-turn guard & param `model`) lolos merge berdampingan dengan import
     upstream dari `formats/gemini.js` â†’ SyntaxError ESM + regresi diam-diam
     (lokal shadowing import, guard terminal & gemini-4 tidak pernah jalan).
  2. **Blok always-pair lama (P4 inti) tertinggal** â€” `Object.hasOwn(toolResponses, fid)`
     + `let resp` deklarasi kedua memakai `fid` yang sudah tidak ada (upstream
     me-refactor ke `{origId,emitId}` + queue/cursor dengan fallback `resp=""`
     #4273/#4532) â†’ SyntaxError (`let` ganda) + `fid is not defined`.
  **Pelajaran BARU: auto-merge tanpa konflik â‰  aman.** Kedua sisi bisa ter-interleave
  diam-diam. Setelah merge, WAJIB jalankan `node patches/regression-check.mjs`
  (import ESM nyata â€” menangkap deklarasi ganda/nested export yang **lolos dari
  `node --check`**, terbukti live di update ini).
- Pola P4 re-map v0.5.99 â†’ v0.5.104: hanya sanitize `m(h)` â†’ `n(h)` (from & to).
- `hasSubstantiveParts` (thinking-only drop) masih fork-only â€” upstream belum
  menyerap; diverifikasi ulang pasca-merge (def + 2 pemakaian utuh).
- Tool regresi baru: `patches/regression-check.mjs` (14 check, tanpa vitest;
  otomatis buat junction `node_modules/@` â†’ `src` untuk resolve alias `@/`).

---

## ðŸ“Œ Update v0.5.99

- Merge upstream 0.5.99 â†’ `patched` (1 konflik di
  `open-sse/translator/request/openai-to-gemini.js`: upstream menulis ulang
  pairing functionCall/functionResponse untuk #4273/#4532 (uniquifier id +
  queue per origId) â€” loop lama patch dinonaktifkan mengikuti upstream;
  fix thinking-only (`normalizeGeminiContents` + `hasSubstantiveParts`)
  dipertahankan dan masih terpakai).
- Pola P4 re-map untuk var map 0.5.99 (chunk 8499.js): content `e`, id `c`,
  name `h`, result `j`, contents `j` (sebelumnya `c`/`b`/`d`/`e`/`g`).
- P8 (Qoder) anchor tetap cocok; chunk auth pindah 4572.js â†’ 238.js di build
  0.5.99 (find berbasis marker konten, jadi otomatis mengikuti).

---

## ðŸ“Œ Update v0.5.95

- Merge upstream 0.5.95 â†’ `patched` (1 konflik di `open-sse/utils/stream.js`:
  fungsi `finalizeUsageTracking` [P2] vs `flushPendingCompletion` [upstream
  watchdog] â€” keduanya dipertahankan, saling independen).
- Pola P2 re-map untuk var map 0.5.95: finalizeStream `P` â†’ `Q`
  (provider/model/logger tetap `p`/`t`/`(0,j.s)`).
- P8 (Qoder quota-112) pindah ke script: anchor unik
  `!l)return{shouldFallback:!1,cooldownMs:0};` di chunk auth (4572.js pada
  build 0.5.95), sisipan setelah early-return classifier â€” 403 selalu
  shouldFallback:true dari classifier, jadi override di titik itu identik
  dengan pengecekan pra-klasifikasi di source.

---


## ðŸ©¹ Patch yang dikelola di sini

| # | Patch | Masalah | Status upstream (v0.5.55) |
|---|---|---|---|
| 1 | **Vision trimmer** (`capacityAdapter.js`) | History dipangkas `slice(0,6)` tanpa cek budget â†’ model vision derail, menjawab topik lama | âŒ Masih bug |
| 2 | **Qoder quota-112 disable** (`src/sse/services/auth.js`) | Qoder 403/code 112 (quota habis) hanya kena cooldown 2 menit â†’ akun mati dipilih terus | âŒ Masih bug |
| 3 | **Antigravity 403 fingerprint/host** (`open-sse/providers/shared.js`, MITM) | Host daily lama dan User-Agent `darwin/arm64` dapat ditolak Google, terutama di Windows | âŒ Masih bug |
| 4 | **Antigravity dangling functionCall + thinking-only content** (`translator/request/openai-to-gemini.js`) | (a) Tool result kosong (`content:""`/`null`) atau tool call tanpa hasil â†’ `functionCall` tanpa pasangan `functionResponse`; (b) Turn thinking yang terpotong (dikirim client sebagai `{content:"", reasoning_content}`) â†’ content MODEL berisi hanya thought-part. Keduanya â†’ Gemini **400 INVALID_ARGUMENT** permanen untuk session itu sampai `/compact` | âŒ Masih bug |
| 5 | **Capabilities: deepseek-vision + Xiaomi MiMo** (`providers/capabilities.js`) | `deepseek-v4-flash-vision-exp` tidak kena vision (ditelan pattern `*deepseek-v4*` text-only). MiMo: semua varian LLM punya reasoning tapi tidak diset; `mimo-v2.5-pro` keliru dikasih vision (aslinya **text-only** â€” yang multimodal adalah `mimo-v2.5` base); varian TTS tanya tools/audio-out | âŒ Masih bug |
| 6 | **Usage hilang saat client abort** (`open-sse/utils/stream.js`) | `onStreamComplete`/`saveUsageStats` hanya dipanggil di `flush()` transform stream. Codex menutup koneksi SSE begitu menerima `response.completed` (`DISCONNECT: ResponseAborted`) â†’ `reader.cancel()`+`writer.abort()` melewati `flush()` â†’ usage Antigravity/Gemini **tidak pernah tersimpan ke DB**, sementara provider cepat (glm) selesai normal lewat `flush()` dan tercatat | âŒ Masih bug |
| 7 | **Turn reasoning-only menghentikan task diam-diam** (`open-sse/utils/stream.js`) | Gemini flash kadang stream thought parts lalu finish (STOP, **bukan** MAX_TOKENS) tanpa text/tool call. `response.completed` dengan output kosong â†’ Codex menganggap turn sukses â†’ `task_complete` + `last_agent_message: null` â†’ task berhenti diam-diam di tengah pekerjaan. Terverifikasi live (session Codex 22:55, 178k ctx, 3288 token murni thinking). **Effort level tidak mempengaruhi** â€” quirk stokastik model, medium tetap bisa kena | âŒ Masih bug |
| 8 | **Hang stream antigravity tidak retryable + deteksi lambat** (`streamHandler.js` + `streamingHandler.js` + `registry/antigravity.js`) | (a) `response.failed` sintetis (onAbortTerminal) hanya dipasang untuk Responses **passthrough** â€” jalur translate (codexâ†’antigravity) saat stall/abort ditutup polos tanpa terminal event â†’ Codex tidak retry; (b) watchdog stall tunggal 6 menit tidak membedakan koneksi hang (0 byte; TTFT sehat antigravity ~4 detik) vs silence thinking sah di tengah stream. Terverifikasi live: 0 byte selama 6 menit (IN 276k) â†’ task mati | âŒ Masih bug |
| 9 | **`response.completed` tanpa usage â†’ Codex tidak pernah auto-compact** (`translator/response/openai-responses.js`) | Konverter openaiâ†’responses tidak menyertakan `response.usage` di `response.completed`. Codex membaca field ini untuk `token_count` (di session live semua `info:null`) dan pemicu auto-compaction. Tanpa itu context terus membengkak melewati window katalog (live: 297k dari 280k!), yang juga menaikkan probabilitas quirk reasoning-only gemini | âŒ Masih bug |
| 11 | **River DeepSeek vision:false (P9)** | `deepseek-ai/DeepSeek-V4.1-Flash-1017` (riverai) meloloskan base64 gambar mentah — riverai menagihnya sebagai token TEKS (~500k/screenshot → 1-1,9 jt token/request). Id-nya lolos dari entri vision eksplisit (prefix+suffix drift) dan tertangkap wildcard `*deepseek-v4.*` (vision:true). P9 = pattern `*deepseek-ai/deepseek-v4.1-flash*` vision:false → stripUnsupportedModalities + placeholder aktif; Vision Adapter combo kini juga bisa terpicu | ❌ Masih bug (di-patch) |
| 10 | **Variasi Tema Dracula Dark Mode** (`globals.css` + `themeStore.js`) | Menambahkan palet warna resmi Dracula (Background `#282a36`, Current Line `#44475a`, Purple `#bd93f9`, Pink `#ff79c6`, Green `#50fa7b`, Yellow `#f1fa8c`, Cyan `#8be9fd`, Red `#ff5555`, Foreground `#f8f8f2`). Terintegrasi ke tombol theme toggle dan profile settings | ðŸš€ Fitur Baru |

Semua fix hidup di **satu branch integrasi: `patched`** di fork [`raffimh/9router`](https://github.com/raffimh/9router).

```
master (= upstream v0.5.55, sync otomatis)
â””â”€â”€ patched  â† SATU branch untuk semua fix
      â”œâ”€â”€ fix(capacityAdapter): keep full history (vision trimmer)
      â”œâ”€â”€ docs(patches): file patch + checklist ini
      â”œâ”€â”€ fix(auth): disable Qoder connection on quota exhaustion
      â”œâ”€â”€ fix(antigravity): use sandbox host + platform-matched IDE fingerprint
      â”œâ”€â”€ fix(antigravity): always pair functionCall with functionResponse
      â”œâ”€â”€ fix(stream): finalize usage accounting in cancel() when client aborts SSE stream
      â””â”€â”€ fix(stream): replace terminal event on gemini-family reasoning-only turns
```

> Catatan: ada juga commit "fix(stream): retryable stall failure + first-byte watchdog"
> (patch #8) di branch yang sama.

> ðŸ“Œ Fix lama tidak akan hilang: semuanya commit permanen di `patched`.
> Fix baru di masa depan = tambah commit baru di branch yang sama.

---

## ðŸ“‹ Ringkasan cepat tiap update

| Langkah | Aksi | Waktu |
|---|---|---|
| 1 | Cek apakah upstream sudah menyerap tiap fix | 1 menit |
| 2 | Re-apply patch yang masih diperlukan ke instalasi npm | 30 detik |
| 3 | Restart 9router | 10 detik |
| 4 | Verifikasi | 1 menit |
| 5 | (Opsional) Sync fork + rebase branch `patched` | 1 menit |

---

## Langkah 1 â€” Cek: fix mana yang masih dibutuhkan?

### 1a. Vision trimmer

```powershell
$content = (Invoke-WebRequest "https://raw.githubusercontent.com/decolua/9router/main/open-sse/services/capacityAdapter.js" -UseBasicParsing).Content
if ($content -match 'HEAD_KEEP') {
    Write-Output "âš ï¸  Vision trimmer: BUG MASIH ADA â†’ patch dibutuhkan"
} else {
    Write-Output "âœ… Vision trimmer: upstream sudah fix â†’ skip patch-nya"
}
```

Atau manual: buka `https://github.com/decolua/9router/blob/main/open-sse/services/capacityAdapter.js`, cari kata `HEAD_KEEP`.

### 1b. Qoder quota-112 disable

```powershell
$content = (Invoke-WebRequest "https://raw.githubusercontent.com/decolua/9router/main/src/sse/services/auth.js" -UseBasicParsing).Content
if ($content -match 'isQoderQuotaExhausted|Qoder quota exhausted') {
    Write-Output "âœ… Qoder 112: upstream sudah fix â†’ skip patch-nya"
} else {
    Write-Output "âš ï¸  Qoder 112: BUG MASIH ADA â†’ patch dibutuhkan"
}
```

### 1c. Antigravity dangling functionCall

```powershell
$content = (Invoke-WebRequest "https://raw.githubusercontent.com/decolua/9router/main/open-sse/translator/request/openai-to-gemini.js" -UseBasicParsing).Content
if ($content -match 'hasActualResponses') {
    Write-Output "âš ï¸  Antigravity pairing: BUG MASIH ADA â†’ patch dibutuhkan"
} else {
    Write-Output "âœ… Antigravity pairing: upstream sudah fix â†’ skip patch-nya"
}
```

### 1d. Capabilities deepseek-vision / MiMo

```powershell
$content = (Invoke-WebRequest "https://raw.githubusercontent.com/decolua/9router/main/open-sse/providers/capabilities.js" -UseBasicParsing).Content
if ($content -match '\*deepseek\*vision\*' -and $content -match '\*mimo\*v2\.5\*pro\*') {
    Write-Output "âœ… Capabilities vision/MiMo: upstream sudah fix â†’ skip patch-nya"
} else {
    Write-Output "âš ï¸  Capabilities vision/MiMo: BUG MASIH ADA â†’ patch dibutuhkan"
}
```

### 1e. Usage saat client abort

```powershell
$content = (Invoke-WebRequest "https://raw.githubusercontent.com/decolua/9router/main/open-sse/utils/stream.js" -UseBasicParsing).Content
if ($content -match 'finalizeUsageTracking') {
    Write-Output "âœ… Cancel-usage: upstream sudah fix â†’ skip patch-nya"
} else {
    Write-Output "âš ï¸  Cancel-usage: BUG MASIH ADA â†’ patch dibutuhkan"
}
```

### 1f. Turn reasoning-only

```powershell
$content = (Invoke-WebRequest "https://raw.githubusercontent.com/decolua/9router/main/open-sse/utils/stream.js" -UseBasicParsing).Content
if ($content -match 'reasoning-only turn') {
    Write-Output "âœ… Reasoning-only: upstream sudah fix â†’ skip patch-nya"
} else {
    Write-Output "âš ï¸  Reasoning-only: BUG MASIH ADA â†’ patch dibutuhkan"
}
```

---

## Langkah 2 â€” Re-apply patch ke instalasi npm

> âš ï¸ Path `v24.13.1` di bawah sesuai versi Node saat ini. Kalau ganti versi Node,
> cari path aktif dengan:
> ```powershell
> (Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match '9router' } | Select-Object -First 1).CommandLine
> ```

### 2a. Vision trimmer â†’ patch file build minified

**Opsi A: Prompt ke agent harness** (paling gampang)

Copy-paste ke opencode / Cline / harness lain:

> Re-apply patch fix vision-trimmer 9router:
> 1. Buka file `%LOCALAPPDATA%\nvm\v24.13.1\node_modules\9router\app\.next-cli-build\server\chunks\112.js` (nama chunk bisa berbeda tiap versi â€” cari file yang mengandung `l.slice(0,6)`).
> 2. Ganti `l.slice(0,6)` â†’ `l.slice()`. Kalau sudah `l.slice()` â†’ berhenti (sudah aktif).
> 3. Backup dulu file asli dengan suffix `.bak-<tanggal>` sebelum edit.
> 4. Verifikasi: `l.slice(0,6)` harus 0 kemunculan di seluruh folder chunks, `l.slice()` tepat 1.
> 5. Ingatkan saya restart 9router.

**Opsi B: Manual (PowerShell)**

```powershell
$dir = "$env:LOCALAPPDATA\nvm\v24.13.1\node_modules\9router\app\.next-cli-build\server\chunks"
$f = Get-ChildItem "$dir\*.js" -File | ForEach-Object {
    if ((Get-Content $_.FullName -Raw) -match 'l\.slice\(0,6\)') { $_.FullName }
}
if (-not $f) { Write-Output "âœ… Vision patch sudah aktif (atau struktur berubah)"; return }
Copy-Item $f "$f.bak-$(Get-Date -Format yyyyMMdd-HHmmss)"
$c = Get-Content $f -Raw -Encoding UTF8
Set-Content $f ($c -replace 'l\.slice\(0,6\)', 'l.slice()') -Encoding UTF8 -NoNewline
Write-Output "âœ… Patched: $f"
```

File patch git-format juga tersedia: [`fix-vision-trimmer.patch`](./fix-vision-trimmer.patch)

### 2b. Qoder quota-112 â†’ patch file build minified

Patch ini mengubah `src/sse/services/auth.js` (source). Di instalasi npm, kodenya
ter-bundle di salah satu chunk. Cara re-apply paling aman: **prompt agent harness**,
karena nama chunk dan bentuk minified bisa berubah tiap versi:

> Re-apply patch Qoder quota-112 disable ke build 9router:
> 1. Di folder `%LOCALAPPDATA%\nvm\v24.13.1\node_modules\9router\app\.next-cli-build\server\chunks`, cari chunk yang mengandung fungsi `markAccountUnavailable` (atau penanganan error 403 provider). Backup file itu dulu.
> 2. Tambahkan logika: jika provider = qoder DAN status = 403 DAN errorText mengandung `"code":"112"` â†’ set koneksi `isActive:false`, `testStatus:"unavailable"`, dan return `shouldFallback:true, cooldownMs:0` (tanpa timed lock).
> 3. Referensi implementasi source-level: https://github.com/raffimh/9router branch `patched`, commit "fix(auth): disable Qoder connection on quota exhaustion" â€” fungsi `isQoderQuotaExhausted` di `src/sse/services/auth.js`.
> 4. Verifikasi: string `Qoder quota exhausted` muncul di chunk tersebut.

> ðŸ’¡ Alternatif lebih bersih: build 9router dari fork branch `patched`
> (`npm install && npm run build`), sehingga semua fix langsung termasuk.
> Lebih lama, tapi tidak perlu patch manual sama sekali.

### 2c. Antigravity 403 â†’ rebuild source dengan patch branch

Patch ini mengubah source-level routing Antigravity:

- memakai `daily-cloudcode-pa.sandbox.googleapis.com` sebagai host chat utama;
- menambahkan host sandbox ke MITM/DNS routing;
- memakai User-Agent `antigravity/ide/2.1.1 windows/amd64` pada Windows (atau pasangan OS/arsitektur host);
- memperbarui probe koneksi agar tidak kembali ke fingerprint lama.

Build ulang dari branch `patched` agar perubahan masuk ke bundle. Jangan hanya mengganti
file OAuth onboarding; jalur chat dan MITM juga harus ikut ter-build.

### 2d. Antigravity dangling functionCall â†’ patch build atau rebuild

Fix ini mengubah logika konverter (bukan one-liner), jadi untuk instalasi npm
gunakan **prompt agent harness** atau **build dari fork**:

> Re-apply patch fix antigravity dangling-functionCall ke build 9router:
> 1. Di folder `%LOCALAPPDATA%\nvm\v24.13.1\node_modules\9router\app\.next-cli-build\server\chunks`, cari chunk yang mengandung `hasActualResponses`. Backup file itu dulu.
> 2. Referensi implementasi source-level: https://github.com/raffimh/9router branch `patched`, commit "fix(antigravity): always pair functionCall with functionResponse" â€” `open-sse/translator/request/openai-to-gemini.js`.
> 3. Perubahan inti: (a) keberadaan response dicek `fid in toolResponses` (bukan truthiness), (b) tool result `""`/`null` tetap menghasilkan `functionResponse` `{result:""}`, (c) tool call tanpa pesan hasil sama sekali mendapat `functionResponse` sintetis `"(no tool result returned)"`, (d) `args` JSON tak valid fallback `{}`.
> 4. Verifikasi: string `no tool result returned` muncul di chunk tersebut.

### 2e. Capabilities deepseek-vision / MiMo â†’ patch file build minified

Tabel pattern ada di **chunk `412.js` dan `6306.js`** (nama bisa berbeda â€” cari chunk
yang mengandung `*mimo*v2.5*`). Backup dulu, lalu dua penggantian:

> Re-apply patch capabilities deepseek-vision + MiMo ke build 9router:
> 1. Cari chunk yang mengandung `*mimo*v2.5*` (ada 2 file). Backup keduanya.
> 2. Sebelum `{pattern:"*deepseek-v4*",caps:{reasoning:!0,thinkingFormat:"deepseek",contextWindow:1e6,maxOutput:384e3}}` sisipkan `{pattern:"*deepseek*vision*",caps:{vision:!0,reasoning:!0,thinkingFormat:"deepseek",contextWindow:1e6,maxOutput:384e3}},`
> 3. Ganti tiga entri mimo (`*mimo*v2.5*`, `*mimo*omni*`, `*mimo*`) dengan tujuh entri: `*mimo*tts*` (tools:!1,audioOutput:!0,8192), `*mimo*v2.5*pro*` & `*mimo*v2-pro*` (reasoning:!0,1048576), `*mimo*v2-flash*` (reasoning:!0,262144), `*mimo*v2.5*` (vision+audio+video+reasoning,1048576), `*mimo*omni*` (vision+audio+reasoning,262144), `*mimo*` (vision+reasoning,262144). Urutan penting: pro/tts sebelum v2.5.
> 4. `node --check` kedua file; verifikasi `*deepseek*vision*` dan `*mimo*v2.5*pro*` muncul.
> 5. Referensi source: commit "fix(capabilities): correct deepseek-vision and Xiaomi MiMo patterns".

### 2f. Usage saat client abort â†’ patch build minified

Fix mengubah `open-sse/utils/stream.js`: logika finalisasi usage dipindah ke helper
`finalizeUsageTracking()` (guard sekali-jalan) yang dipanggil dari `flush()` DAN
hook `cancel()` baru pada TransformStream. Di build npm, kodenya ada di **chunk
`8895.js`** (nama bisa berbeda â€” cari chunk yang mengandung `Error in flush`).

> Re-apply patch fix cancel-usage ke build 9router:
> 1. Cari chunk yang mengandung `Error in flush` di `.next-cli-build\server\chunks`. Backup (sudah ada `.bak-cancel-usage` untuk 8895.js v0.5.55).
> 2. Referensi source: https://github.com/raffimh/9router branch `patched`, commit "fix(stream): finalize usage accounting in cancel() when client aborts SSE stream" â€” `open-sse/utils/stream.js` (helper `finalizeUsageTracking` + hook `cancel`).
> 3. Perubahan inti minified (nama variabel bisa beda per versi): (a) deklarasikan `_sf=!1` + arrow `_fin` setelah deklarasi `streamDoneSent` â€” isi: `trackPendingRequest(...,!1)`, estimasi usage bila belum ada, `logUsage`/`appendRequestLog`, panggil `onStreamComplete(content/thinking, usage, ttft)`; (b) hapus pemanggilan `trackPendingRequest` dan blok log/onStreamComplete duplikat di kedua cabang `flush`; (c) tambahkan method `cancel(a){dbg(...),_fin()}` pada object literal TransformStream.
> 4. Verifikasi: `node --check <chunk>` lulus; string `Error in finalizeUsageTracking` dan `cancel | provider=` muncul di chunk.
> 5. Regression test: `tests/unit/stream-cancel-usage.test.js` (4 test) di repo tests.

### 2g. Turn reasoning-only â†’ patch build minified

Fix mengubah `open-sse/utils/stream.js`: saat item terminal hendak
di-emit pada stream gemini-family dan turn terbukti reasoning-only
(accumulatedContent kosong, tidak ada tool call, thinking non-kosong):
- Pada **Codex** (`sourceFormat === OPENAI_RESPONSES`): ganti `response.completed` dengan `response.failed` retryable (`formatIncompleteOpenAIResponsesStreamFailure`) + `[DONE]`.
- Pada **OpenCode / SDK standar** (`sourceFormat === OPENAI`): ganti chunk `finish_reason: "stop"` kosong dengan error chunk SSE (`{"error":{"message":"...","type":"stream_disconnected"}}`) + `[DONE]`, sehingga library client (Vercel AI SDK) memicu retry otomatis dan tidak menghentikan turn diam-diam.

Di build npm: chunk yang sama dengan patch #6 (**`8895.js`**, cari `Error in flush`).

**PENTING (Antigravity Envelope):** Antigravity membungkus setiap chunk dalam
`{ response: { candidates: [...] } }`. Di jalur akumulasi thinking/content stream.js,
wajib unwrap `(p.response?.candidates || p.candidates)` agar `accumulatedThinking`
benar-benar bertambah pada stream Antigravity. Tanpa unwrap ini, thinking terbaca 0
dan guard reasoning-only tidak akan pernah terpicu!

> Re-apply patch reasoning-only-turn ke build 9router:
> 1. Cari chunk yang mengandung `Error in flush` (sama dengan patch #6). Backup (`.bak-ronly` sudah ada untuk 8895.js v0.5.55).
> 2. Referensi source: https://github.com/raffimh/9router branch `patched`, commit "fix(stream): extend reasoning-only turn protection to OpenAI-format clients (OpenCode)".
> 3. Inti:
>    (a) Di jalur akumulasi `p.candidates?.[0]?.content?.parts`, ubah menjadi `(p.response?.candidates||p.candidates)?.[0]?.content?.parts`.
>    (b) **hoist** ke scope fungsi (sebelum `return new TransformStream`): `const _gf = targetFormatâˆˆ{GEMINI,GEMINI_CLI,VERTEX,ANTIGRAVITY}`, `const _pv = provider`;
>    (c) di loop items translate-mode (setelah filter `hasValuableContent`, sebelum injeksi usage), guard: `(sourceFormat===OPENAI_RESPONSES || sourceFormat===OPENAI) && _gf && !streamDoneSent && (sourceFormat===OPENAI_RESPONSES ? item?.event==="response.completed" : !!item?.choices?.[0]?.finish_reason) && accumulatedContent.length===0 && !(state?.geminiToolCallCount>0) && accumulatedThinking.length>0` â†’ enqueue synthetic failure (Responses) atau error chunk (OpenAI) + `data: [DONE]\n\n`, set `openAIResponsesTerminalSeen=streamDoneSent=true`, `continue`.
>    âš ï¸ **PENTING (pelajaran v1 â†’ ReferenceError TDZ live):** di dalam loop items minified, nama scope-luar TER-SHADOW oleh deklarasi lokal di akhir body (`let c=formatSSE(...)`, `let p=parsedLine`, dst). JANGAN mereferensikan `c`/`p` mentah di dalam loop â€” selalu hoist ke const baru di scope fungsi dulu. String `reasoning-only turn` harus direferensikan via nama hoisted.
>    âš ï¸ **PENTING (pelajaran v0.5.65 â†’ TypeError live):** saat mengubah accessor berkondisi (mis. `p.candidates?.[0]` â†’ `(p.response?.candidates||p.candidates)?.[0]`), CEK BODY loop yang memakai accessor yang sama â€” di v0.5.65 kondisi `if` ter-unwrap tapi body loop masih `for(let a of p.candidates[0].content.parts)` â†’ `Cannot read properties of undefined (reading '0')` di setiap request ber-envelope Antigravity â†’ `failed to pipe response`. Ganti SEMUA kemunculan accessor tersebut di blok yang sama (kondisi + body), bukan hanya yang pertama ketemu.
> 4. Verifikasi: `node --check` lulus; string `reasoning-only turn` muncul di chunk; **dan** pastikan tidak ada referensi `c`/`p` telanjang di dalam blok guard. âš ï¸ **`node --check` TIDAK menangkap TDZ** (itu error runtime, bukan sintaks â€” terbukti live di v0.5.59: check lulus tapi `Cannot access 'c' before initialization` menghancurkan semua request streaming). Setelah patch chunk server, **WAJIB** restart 9router + 1 request streaming sebagai smoke test sebelum dipakai. Lihat post-mortem di bawah.
> 5. Regression test: `tests/unit/reasoning-only-turn.test.js` (7 test termasuk OpenAI format & Antigravity envelope).


### 2h. Stall retryable + first-byte watchdog â†’ patch build minified

Fix mengubah 3 file: `open-sse/utils/streamHandler.js` (param `firstByteTimeoutMs`
di `pipeWithDisconnect`; armStall memakai timeout pendek selama `chunkCount===0`),
`open-sse/handlers/chatCore/streamingHandler.js` (`onAbortTerminal` untuk SEMUA
klien Responses, bukan hanya passthrough; pass `PROVIDERS[provider]?.stallFirstByteMs`),
`open-sse/providers/registry/antigravity.js` (transport `stallFirstByteMs: 120000`).

Di build npm:
- **8895.js L4** (streamingHandler): kondisi `M=p===OPENAI_RESPONSES&&q===OPENAI_RESPONSES?j.Hr:null` â†’ `M=p===OPENAI_RESPONSES?j.Hr:null`; tambah `_fb=PROVIDERS[b]?.stallFirstByteMs||null` dan pass sebagai arg ke-6 pipeWithDisconnect.
- **8895.js L13** (pipeWithDisconnect): signature + `let _t=h`, armStall pakai `0===j&&_fb?_fb:h`.
- **1901.js / 4953.js / 5285.js** (registry antigravity): sisip `stallFirstByteMs:12e4,` setelah `format:"antigravity",` (muncul di 3 chunk â€” patch semuanya).

> âš ï¸ TDZ/shadowing: pakai nama fresh (`_fb`,`_t`) â€” jangan referensikan `c`/`p` mentah di dalam fungsi minified.
> Verifikasi: `node --check` semua chunk; string `stallFirstByteMs` muncul di 8895 + 3 chunk registry.
> Regression test: `tests/unit/stall-first-byte.test.js` (2 test).

### 2i. Usage di response.completed â†’ patch build minified

Fix mengubah `open-sse/translator/response/openai-responses.js`: helper `toResponsesUsage`
(konversi prompt_tokens/cached/reasoning â†’ bentuk Responses) + `sendCompleted`
menyertakan `usage` di `response.completed`; capture `chunk.usage` intermediate
di entry streaming. Di build npm: **chunk `8499.js`** (cari fungsi yang meng-emit
`response.completed` dengan `status:"completed",background:!1,error:null` â€”
sendCompleted minified).

> Re-apply patch usage-in-completed ke build 9router:
> 1. Cari chunk yang mengandung `completedSent` (8499.js v0.5.55). Backup (`.bak-usage`).
> 2. Referensi source: fork commit "fix(responses): embed usage in response.completed so clients track context".
> 3. Inti: di sendCompleted, sebelum emit, baca `state.usage`; bila ada, konversi ke `{input_tokens, input_tokens_details:{cached_tokens}, output_tokens, output_tokens_details:{reasoning_tokens}, total_tokens}` dan spread ke object `response` (`..._ru?{usage:_ru}:{}`).
> 4. Verifikasi: `node --check`; test end-to-end â€” event `token_count` Codex kini berisi info (bukan null), dan di context besar Codex otomatis memicu "compacting".
> 5. Regression test: `tests/unit/reasoning-only-turn.test.js` (test "embeds token usage").

### 2j. Tema Dracula â†’ patch CSS bundles + chunk client (build npm)

Dua target di `.next-cli-build`:

**(1) CSS** â€” `app/.next-cli-build/static/css/*.css` (v0.5.59: 3 file; variabel tema
asli hidup di file yang mengandung `.dark{` â€” di v0.5.59: `c74d311ac45a6a53.css`;
file lain hanya berisi font). Append blok Dracula ke SEMUA file css.

> âš ï¸ **WAJIB pakai nama variabel asli app** â€” skema Tailwind v4 `--color-*`
> (`--color-bg`, `--color-surface-2`, `--color-text-main`, ...), BUKAN nama generik
> (`--background`, `--surface`, ...). Blok dengan nama salah tidak error dan tidak
> berpengaruh apa pun (terbukti live v0.5.59). Selalu turunkan nama dari blok
> `.dark{}`/`:root{}` di CSS build, lalu verifikasi cakupan: semua var `:root`
> (kecuali `--font-*`/`--radius*`) harus ada di blok Dracula.

Blok yang benar (selector `.dark.dracula` = specificity 0,2,0 > `.dark` 0,1,0):

```css
.dark.dracula,[data-theme="dracula"]{--color-brand-50:#f7f3fe;--color-brand-100:#eee5fd;--color-brand-200:#d3bff6;--color-brand-300:#c8a8fa;--color-brand-400:#bd93f9;--color-brand-500:#bd93f9;--color-brand-600:#9b6fe8;--color-brand-700:#7b4fd6;--color-brand-800:#5c39ab;--color-brand-900:#3d2672;--color-primary:#bd93f9;--color-primary-hover:#a678ec;--color-bg:#1e1f29;--color-bg-alt:#22232f;--color-surface:#282a36;--color-surface-2:#343746;--color-surface-3:#44475a;--color-sidebar:#242634d9;--color-border:#44475a;--color-border-subtle:#3b3e4e;--color-text:#f8f8f2;--color-text-main:#f8f8f2;--color-text-muted:#b8bfe5;--color-text-subtle:#8b93b8;--color-danger:#ff5555;--color-success:#50fa7b;--color-warning:#f1fa8c;--color-info:#8be9fd;--shadow-soft:0 1px 2px 0 #0000004d;--shadow-warm:0 2px 12px -2px #bd93f940;--shadow-elevated:0 12px 28px -4px #00000073;--shadow-elev:inset 0 1px 0 0 #ffffff0f,0 1px 2px #0006,0 16px 48px -8px #0000008c;--shadow-focus:0 0 0 3px #bd93f92e;color-scheme:dark}
.dark.dracula .bg-white\/5,.dark.dracula [class*="bg-white/5"],[data-theme="dracula"] .bg-white\/5,[data-theme="dracula"] [class*="bg-white/5"]{background-color:#282a36!important}
.dark.dracula .border-white\/10,.dark.dracula [class*="border-white/10"],[data-theme="dracula"] .border-white\/10,[data-theme="dracula"] [class*="border-white/10"]{border-color:#44475a!important}
.dark.dracula .bg-white\/10,.dark.dracula [class*="bg-white/10"],[data-theme="dracula"] .bg-white\/10,[data-theme="dracula"] [class*="bg-white/10"]{background-color:#343746!important}
```

**(2) Chunk client theme store** â€” `app/.next-cli-build/static/chunks/` (cari chunk
yang mengandung `toggleTheme`; v0.5.59: `1321-2a57edbbd554a357.js` = store [1
kemunculan], `5497-*.js` = hook/konsumen [4 kemunculan] â€” yang di-patch CUKUP store).
Dua penggantian:

- Fungsi `s(e)` (apply theme): tambahkan cabang dracula â€” `classList.add("dark","dracula")` + `setAttribute("data-theme","dracula")`; cabang dark/light membersihkan keduanya.
- `toggleTheme` store: rotasi 3-state `light â†’ dark â†’ dracula â†’ light` (bukan 2-state).

Verifikasi: string `--color-bg:#1e1f29` dan `data-theme` ada; **hard refresh browser
(Ctrl+Shift+R)** â€” nama file chunk/css TIDAK berubah padahal isinya berubah, jadi
browser bisa menyajikan cache lama tanpa hard refresh.

---

## Langkah 3 â€” Restart 9router

```powershell
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match '9router' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
# lalu start ulang seperti biasa, misal:
npx 9router start
```

---

## Langkah 4 â€” Verifikasi

| Fix | Cara cek | Hasil yang diharapkan |
|---|---|---|
| Vision trimmer | Request bergambar dengan konteks >6 pesan via `auto-9router`, lihat requestDetails di dashboard | Pesan ke model vision **UTUH** (17/25/36 pesan), bukan 8-10 |
| Qoder 112 | Cek chunk build mengandung string `Qoder quota exhausted` | String ditemukan |
| Antigravity 403 | Cek log request dan host MITM setelah restart | Chat diarahkan ke host sandbox, tanpa `CONSUMER_INVALID` |
| Antigravity pairing | Session panjang dengan banyak tool call (termasuk tool ber-output kosong) via `antigravity/gemini-*` | Tidak ada 400 INVALID_ARGUMENT permanen; `/compact` tidak lagi dibutuhkan |
| Regression gate (source fork) | `node patches/regression-check.mjs` â€” WAJIB setelah merge upstream | `RESULT: ALL PASS â€” 14 passed, 0 failed` |
| Capabilities vision/MiMo | `curl $NINEROUTER_URL/v1/models` â†’ cek caps `sumopod/mimo-v2.5-pro` dan model `*deepseek*vision*` | mimo-v2.5-pro: `reasoning:true, vision:false`; deepseek-vision: `vision:true, reasoning:true` |
| Cancel-usage | Jalankan sesi Codex via `antigravity/*` (pastikan log `DISCONNECT: ResponseAborted` muncul), lalu cek Usage/History di dashboard | Baris usage model antigravity **muncul** dengan token IN/OUT meski stream di-abort client |
| Reasoning-only turn | Sesi Codex panjang via `antigravity/gemini-*`; kalau model kena quirk reasoning-only, log 9router menampilkan `reasoning-only turn ... replacing response.completed with response.failed` | Codex me-retry otomatis ("stream error; retrying") dan task **berlanjut**, tidak berhenti diam-diam |
| Stall retryable + first-byte | Stream antigravity hang (0 byte) â†’ log `STALL TIMEOUT 120000ms | chunks=0`; stream stall di tengah tetap 360000ms | Hang terdeteksi 2 menit (bukan 6) dan Codex menerima `response.failed` â†’ auto-retry |
| Usage di response.completed | Session Codex via 9router: event `token_count` di rollout kini berisi info; pada context mendekati window, Codex otomatis memicu compaction ("compactingâ€¦") | `token_count.info` tidak lagi null; prompt token berhenti tumbuh tak terbatas |

```powershell
# Cek cepat di build
Get-ChildItem "$env:LOCALAPPDATA\nvm\v24.13.1\node_modules\9router\app\.next-cli-build\server\chunks\*.js" -File | ForEach-Object {
    $c = Get-Content $_.FullName -Raw -Encoding UTF8
    if ($c -match 'Qoder quota exhausted') { "âœ… qoder-112 aktif di $($_.Name)" }
}
$sisa = Get-ChildItem "$env:LOCALAPPDATA\nvm\v24.13.1\node_modules\9router\app\.next-cli-build\server\chunks\*.js" -File | Where-Object { (Get-Content $_.FullName -Raw) -match 'l\.slice\(0,6\)' }
if (-not $sisa) { Write-Output "âœ… vision-trimmer aktif" } else { Write-Output "âŒ vision BELUM di-patch" }
```

---

## Langkah 5 â€” (Opsional) Sync fork + rebase branch `patched`

Supaya fork tetap rapi dan `patched` selalu di atas master terbaru:

```powershell
cd <lokasi-clone-fork>
git fetch origin                    # fork Anda sudah auto-sync dari upstream
git checkout patched
git rebase origin/master
git push --force-with-lease origin patched
```

Kalau ada **konflik rebase** â†’ artinya upstream mengubah kode di sekitar patch.
Itu biasanya pertanda upstream sudah menangani bug-nya dengan cara lain;
periksa dulu sebelum melanjutkan.

**Menambah fix baru di masa depan:**

```powershell
git checkout patched
# ... edit source + tes ...
git commit -m "fix(...): penjelasan"
git push origin patched
```

---

## ðŸ§  Penjelasan singkat tiap bug

### Vision trimmer
`capacityAdapter.vision` memangkas history dengan `slice(0, 6)` **tanpa mengecek
budget token dulu**. Ketika ada >6 pesan sebelum giliran terakhir, semua pesan tengah
(termasuk tugas aktif) dibuang â€” model vision hanya melihat 6 pesan awal + ekor,
sehingga menjawab topik lama alih-alih tugas gambar.
Fix: `slice(0,6)` â†’ `slice()`; loop budget yang ada tetap memangkas hanya saat
history melebihi 80% context window model vision.

### Qoder quota-112
Qoder melaporkan quota habis sebagai payload SSE ber-HTTP-200 dengan envelope
pertama `statusCodeValue: 403` + body `"code":"112"`. Tanpa fix, auth service hanya
memberi cooldown 2 menit, sehingga pool memilih akun mati itu terus-menerus.
Fix: perlakukan 403+code-112 sebagai sinyal account-wide â€” nonaktifkan koneksi
(`isActive=false`, `testStatus=unavailable`) dan fallback ke akun/model berikutnya.
Hanya code 112 yang trigger; code 10605 (queue throttle) dan pricingUrl tetap
transient di jalur cooldown biasa.

### Antigravity dangling functionCall + thinking-only content
Dua bug konverter `openaiâ†’antigravity` yang sama-sama menghasilkan
**400 INVALID_ARGUMENT deterministik** (payload-based â†’ semua akun gagal,
glm fallback tidak terkena, `/compact` memulihkan karena menulis ulang history):

**(a) Dangling functionCall** â€” keberadaan tool result dicek dengan
**truthiness**; tool result `content:""`/`null` (bash tanpa stdout, tool batal)
dianggap "tidak ada response" â†’ `functionCall` terkirim tanpa `functionResponse`.
Fix: selalu emit `functionResponse` per call (`Object.hasOwn` untuk cek
keberadaan; placeholder `"(no tool result returned)"` bila hasil tak pernah
dikirim; `args ?? {}` untuk argumen JSON invalid).

**(b) Thinking-only content** â€” turn Gemini THINK:high yang terpotong
(maxOutputTokens habis saat thinking, tanpa text/tool) dikirim ulang client
sebagai `{content:"", reasoning_content}` â†’ konverter membuat content MODEL
yang HANYA berisi thought-part + signature-part kosong â†’ ditolak Google.
Terverifikasi live: reasoning-only â†’ 400; reasoning+text â†’ 200;
reasoning+tool_calls â†’ 200. Ini penyebab utama pola "session panjang â†’
400 permanen": makin panjang session + THINK:high, makin besar peluang
ada turn thinking-only di history.
Fix: content assistant hanya dikirim bila punya minimal satu part
non-thought (text/functionCall).

Regresi dijaga oleh `tests/translator/openai-to-antigravity-pairing.test.js` (8 test).

### Usage hilang saat client abort
Semua pencatatan usage streaming (`saveUsageStats` via `onStreamComplete`,
`trackPendingRequest`, `appendRequestLog`) hanya dipicu dari `flush()` pada
TransformStream di `open-sse/utils/stream.js`. Per spec Streams, `flush()` hanya
jalan kalau upstream berakhir normal; ketika client membatalkan stream
(`reader.cancel()` + `writer.abort()` di `createDisconnectAwareStream`),
`flush()` DILEWATI. Codex menutup SSE begitu kebutuhannya terpenuhi
(`DISCONNECT: ResponseAborted`), dan provider lambat-nya-selesai (Antigravity
Gemini) paling sering kena: usage-nya tidak pernah masuk DB, sedangkan provider
cepat (glm) sempat menyelesaikan `flush()` sebelum abort sehingga tercatat.
Fix: helper `finalizeUsageTracking()` (guard sekali-jalan) dipanggil dari
`flush()` dan dari hook `cancel()` baru; estimasi token tetap jalan bila
provider belum mengirim usage.

Regresi dijaga oleh `tests/unit/stream-cancel-usage.test.js` (4 test).

### Turn reasoning-only menghentikan task diam-diam
Gemini flash (terverifikasi pada `gemini-3.7-flash-high`, context 178k) kadang
stream thought parts lalu berhenti dengan `finishReason: STOP` â€” **bukan**
MAX_TOKENS (jatah 64k baru terpakai 3288) â€” tanpa menghasilkan text atau tool
call. `response.completed` dengan output kosong diperlakukan Codex sebagai
turn sukses: `task_complete` + `last_agent_message: null` â†’ task berhenti
di tengah pekerjaan tanpa error. Effort/thinking level tidak menghilangkan
quirk ini (hanya mengubah probabilitas).
Fix: di stream gemini-family â†’ openai-responses, bila terminal event hendak
terkirim dan turn terbukti reasoning-only, ganti dengan `response.failed`
retryable (helper `formatIncompleteOpenAIResponsesStreamFailure`, kode
`stream_disconnected`) + `[DONE]` â†’ Codex me-retry request otomatis dan
task berlanjut.

Regresi dijaga oleh `tests/unit/reasoning-only-turn.test.js` (4 test).

---

## ðŸ—‚ï¸ Struktur branch fork

| Branch | Isi | Status |
|---|---|---|
| `patched` | **Semua fix** (vision + qoder + antigravity 403 + antigravity pairing + capabilities + cancel-usage + reasoning-only + docs ini) | âœ… Branch kerja utama |
| `patch/fix-vision-trimmer` | Fix vision saja (calon PR ke upstream) | Referensi |
| `fix-qoder-112-disable-account` | Fix qoder saja (calon PR ke upstream) | Referensi |
| ~~`qoder-403-112-fallback`~~ | Dihapus â€” bagian SSE probe-nya sudah diserap upstream v0.5.55 | ðŸ—‘ï¸ (arsip lokal: tag `archive/qoder-403-112-fallback`) |

---

## ðŸ“ File di folder ini

| File | Fungsi |
|---|---|
| `fix-vision-trimmer.patch` | Patch git-format untuk build minified (vision trimmer) |
| `UPDATE-CHECKLIST.md` | File ini â€” panduan wajib tiap update |

---

## ðŸ”” Pengingat otomatis (opsional)

1. **Bookmark file ini** di browser / editor.
2. **Set reminder** tiap kali Anda update 9router.
3. **Tambahkan ke instruksi agent harness** Anda, misal di opencode:
   "Setiap update 9router, jalankan checklist di `9router/patches/UPDATE-CHECKLIST.md`".

---

## âš ï¸ Post-mortem patch v0.5.59 (2026-08-30) â€” pelajaran WAJIB

Dua bug live saat re-apply patch ke build v0.5.59. Jangan diulang.

### P1 â€” TDZ ReferenceError: `node --check` LULUS â‰  aman runtime

Guard reasoning-only di 8895.js memasang referensi `c` (targetFormat) DI DALAM
`for(let a of w){...}` â€” padahal di blok yang sama ada `let c=(0,h.v8)(a,o)` di
bawahnya. Hoisting `let` membuat `c` ber-TDZ â†’ `Cannot access 'c' before
initialization` di request streaming PERTAMA (semua request antigravity gagal,
`failed to pipe response`). `node --check` tidak menangkap ini karena TDZ adalah
error **runtime**, bukan sintaks.

**Aturan:** setelah mem-patch chunk server, verifikasi berlapis:
1. `node --check <chunk>` (sintaks),
2. simulasi logika standalone (node -e) untuk kondisi guard,
3. **restart 9router + 1 request streaming end-to-end** â€” baru dipakai.

**Pola fix yang benar (v0.5.59):** pre-compute SEBELUM loop, di scope luar:
```js
let w=(0,d.Y8)(c,o,p,B),_gf=c===e.h.GEMINI||c===e.h.GEMINI_CLI||c===e.h.VERTEX||c===e.h.ANTIGRAVITY;
if(w?.length>0)for(let a of w){ ... _gf ... }   // JANGAN c===e.h.GEMINI di sini
```
Log di dalam guard juga tidak boleh pakai `${p}`/`${t}` (sudah ter-shadow jadi
parsed-chunk/event-name) â€” pakai nilai yang aman (`${o}`, `${E.length}`).

### P2 â€” Ekspresi koma minified: `let A=...,B=...` adalah SATU statement

- `let L=(function(){...})(),M=...,N=...` â€” menyisipkan `let _fb=...;` di tengah
  rantai koma memutus sintaks. Perluas pakai koma: `...,_fb=h.xq[b]?.stallFirstByteMs||null,M=...`.
- Rantai arrow `p=()=>{...},q={...}` dalam satu `let`: body arrow yang ditulis
  ulang harus diakhiri TEPAT SATU `}` sebelum `,q=` â€” kelebihan `}` memindahkan
  penutupan deklarasi dan memecah semua yang lain.
- Rantai `if(A&&(...),B&&(...),C)for(...)` (urutan koma dalam satu if): mengganti
  koma dengan `;` di tengah meninggalkan `if(` menggantung â†’ tulis ulang seluruh
  rantai sebagai statement `;` terpisah dan buang `if(`-nya.

### P3 â€” Nama variabel CSS: ikut skema build, bukan skema sumber

Tema Dracula v1 memakai nama generik (`--background`, `--surface`) padahal app
build pakai skema Tailwind v4 `--color-*` (`--color-bg`, `--color-surface-2`,
`--color-text-main`). Tidak ada error, tidak ada efek â€” bug diam. Selalu:

1. Ekstrak blok `:root{}` dan `.dark{}` dari CSS build target.
2. Petakan 1:1 ke palet baru dengan NAMA YANG SAMA.
3. Verifikasi cakupan otomatis: enumerasi var `:root`, pastikan semua (kecuali
   `--font-*`/`--radius*`) ada di blok baru.

### P4 â€” Peta chunk v0.5.59 (referensi cepat update berikutnya)

| Target patch | Chunk v0.5.59 | Anchor pencarian |
|---|---|---|
| Vision trimmer | `server/chunks/7807.js` | `l.slice(0,6)` â†’ `o=l.slice(0,6)` minified |
| Tool pairing (openaiâ†’antigravity) | `server/chunks/8499.js` | `functionResponse` + `.RV.MODEL` |
| Usage di response.completed | `server/chunks/8499.js` | `completedSent` |
| stream.js (translate/guard/candidates) | `server/chunks/8895.js` modul `71857` | `candidates`, `Error in flush` |
| streamingHandler | `8895.js` L4 | `j.Hr:null,N=` |
| pipeWithDisconnect | `8895.js` modul `59657` | `function g(a,b,c,f=null,h=d.xM)` |
| Helper response.failed sintetis | `8895.js` modul `30320` | `u9` (string) / `Hr` (bytes) |
| Registry antigravity stallFirstByteMs | `3753.js`, `7011.js`, `8236.js` | `format:"antigravity"` (var UA beda: `g` vs `d.Of`) |
| CSS tema | `static/css/*.css` (3 file) | file yang mengandung `.dark{` |
| Theme store | `static/chunks/1321-*.js` | `toggleTheme` (store=1, hook=4) |

Nama chunk BERUBA tiap versi â€” selalu cari ulang via anchor, jangan hardcode.

## âš ï¸ Post-mortem patch v0.5.69 (2026-09-06) â€” pelajaran WAJIB

Tiga kejadian saat re-apply patch ke build v0.5.69 (EBUSY + geser nama variabel
minified + insiden koma setelah catch). Jangan diulang.

### E1 â€” `npm error EBUSY` saat update: 9router masih berjalan

`npm update -g 9router` gagal rename `node_modules\9router\app` (EBUSY) karena
proses 9router masih hidup â€” termasuk proses yatim yang terminalnya sudah
ditutup (`Get-CimInstance` menemukan PID yang parent-nya sudah mati). Windows
mengunci file yang dimuat proses, npm tidak bisa me-rename foldernya.

**Aturan:** SEBELUM update, selalu:
```powershell
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -match '9router' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
```
Jangan andalkan "sudah Ctrl+C di terminal" â€” cek proses yatim via CommandLine.

### E2 â€” Peta variabel minified BERGESER (8895.js & 8499.js)

Minifier menambah variabel closure baru di v0.5.69 sehingga SEMUA huruf setelah
titik sisip bergeser satu huruf. Pemetaan v0.5.65 â†’ v0.5.69 (8895.js):

| Makna | v0.5.65 | v0.5.69 |
|---|---|---|
| state | `B` | `C` |
| accumulatedContent | `D` (string) | `E` (string; `D` kini counter angka) |
| accumulatedThinking | `E` | `F` |
| openAIResponsesTerminalSeen | `K` | `L` |
| streamDoneSent | `M` | `N` |
| sseEmittedCount | `H` | `I` |
| finalizeStream | `O()` | `P()` |

8499.js (tool result): `i[c]`â†’`l[c]`, `(0,h.pT)`â†’`(0,i.pT)`, `l(b)`â†’`m(b)`,
`e.contents`â†’`g.contents`, `j.RV`â†’`k.RV`.

**Aturan:** JANGAN pernah asumsikan huruf variabel bertahan antar versi. Selalu
grep anchor (`Error in flush`, `candidates`, `functionResponse`), baca konteks
Â±300 char, petakan ulang variabelnya, baru tulis pola `from`/`to`.

### E3 â€” `try/catch` adalah STATEMENT: koma setelah `}`-nya = SyntaxError

P2 cancel disisipkan sebagai `}catch(a){...P()},cancel(a){...}` â†’
`Unexpected token ','`. Koma setelah blok catch tidak valid karena try/catch
bukan expression â€” `}` pertama setelah body catch menutup CATCH, bukan flush.
Struktur v0.5.69: `...P()}catch(a){...P()}}}` = [catch][flush][object].

**Pola fix yang benar:** sisipkan `cancel` setelah brace penutup FLUSH:
```js
from: '...P()}}}'                                    // [catch][flush][object]
to:   '...P()}},cancel(a){...P()}}'                   // [catch][flush][cancel][object]
```
`node --check` menangkap ini (sintaks), jadi gate verifikasi bekerja â€” build
tidak sempat dipakai rusak. Kombinasikan dengan bisect: reverse patch satu per
satu untuk mengisolasi patch yang merusak.

---

## ðŸ“Œ Post-mortem v0.5.75 (P4 upstream structure shift & P7 var swap)

### E4 â€” P4: Upstream menambahkan guard `n.some` dan merestruktur loop toolResponse
Di v0.5.75, upstream menambahkan `if(n.some(a=>void 0!==l[a])||p){let a=[];for(let b of n){...}}`.
Loop fid tidak lagi menggunakan iterator `c`, melainkan `b of n`, dan response adalah `c = l[b]`.
Pola `from` P4 disederhanakan ke titik penargetan:
```js
from: 'let e=(0,i.pT)(c);null===e?e={result:c}:"object"!=typeof e&&(e={result:e}),a.push({functionResponse:{id:b,name:m(d),response:{result:e}}})}a.length>0&&g.contents.push({role:k.RV.USER,parts:a})'
```
sehingga tetap kompatibel dan menginjeksi inlineData gambar `_imgs` ke array `a`.

### E5 â€” P7: Swap variabel minified `a` dan `i` pada theme store
Di v0.5.75 (chunk `1321-b7836dc184959aa5.js`), variabel `document.documentElement` dan `matchMedia` bertukar:
`a=document.documentElement,i=window.matchMedia(...)` (sebelumnya `i=documentElement,a=matchMedia`).
Begitu juga pada `toggleTheme`: `let i="dark"===a().theme?...` (sebelumnya `let a="dark"===i().theme?...`).
Pola `from`/`to` dan `isApplied` diupdate untuk merefleksikan penamaan baru.

---

## ðŸ“Œ Update v0.5.81 (Semua pola P1â€“P7 100% cocok)
Di v0.5.81, seluruh pola minified P1â€“P7 stabil dan identik dengan perbaikan v0.5.75.
Chunk theme store berpindah nama ke `1321-f85d28e9e6721ee8.js` dan terdeteksi dinamis secara otomatis oleh script `readChunk(ST_CHUNKS, "toggleTheme")`.
Verifikasi `RESULT: OK` lolos tanpa penyesuaian pola tambahan.

---

## ðŸ“Œ Update v0.5.86 (P5 di-retire â€” diimplementasikan native oleh upstream)

### E6 â€” P5 resmi tidak dibutuhkan lagi
Upstream v0.5.86 (commit `da004655` â€” "fix(responses): report usage on response.completed
so clients can auto-compact") mengimplementasikan fix yang identik dengan P5 secara native:
konverter `openaiToOpenAIResponsesResponse` kini menyimpan `state.responsesUsage`
(via `toResponsesUsage()`) dan `sendCompleted()` meng-embed `usage` ke payload
`response.completed`. Pola pristine P5 sudah tidak ada di build â†’ patch P5 di-retire
dari script dengan flag `skip: true` (status SKIP di output, bukan FAIL).

### Konflik merge v0.5.86 yang diselesaikan
1. `capabilities.js` (blok MiMo): upstream merevisi semantik MiMo â€” SEMUA varian
   v2.5/v2.6 kini vision-capable (`<think>`-tag reasoning, always-on, thinkingFormat
   `deepseek`). Blok lama warisan patch "MiMo split" (v2.5-pro/v2-pro/v2-flash
   text-only + TTS 8k) dihapus mengikuti upstream; test lama ("MiMo v2.5 Pro as
   text-only", "MiMo v2 pro/flash", "MiMo TTS audio-out") dihapus dari
   `capabilities.test.js` karena digantikan describe block baru upstream.
2. `openai-responses.js` (`sendCompleted`): HEAD memakai `...(usage ? { usage } : {})`
   (bentuk P5 kita), master memakai `...(state.responsesUsage ? ...)` â€” diambil
   versi master (native, lebih lengkap dengan detail cached/reasoning tokens).
3. Pola P1, P2, P3, P4, P7 100% cocok tanpa perubahan; chunk theme store kini
   `1321-6ced1223fc1b20f6.js` (terdeteksi dinamis).

---

## ðŸ“Œ Update v0.5.91 (Pola stabil â€” tanpa penyesuaian pola)

### Konflik merge v0.5.91 yang diselesaikan
1. `openai-responses.js`: upstream menambahkan `recordCompletedOutputItem()` /
   `collectCompletedOutputItems()` (#4307 â€” response.completed kini membawa kembali
   `output[]` items agar Copilot CLI & OpenAI SDK tidak menganggap turn kosong).
   Definisi `toResponsesUsage` duplikat warisan HEAD dihapus (kini cukup satu di
   atas file, dipakai via `state.responsesUsage`); pemanggilan lama
   `const usage = toResponsesUsage(state.usage)` di `sendCompleted` dihapus
   mengikuti master.
2. Pola P1, P2, P3, P4, P6, P7 100% cocok tanpa perubahan; chunk theme store
   berpindah ke `1321-a87b4fa8cd302a0f.js` (terdeteksi dinamis).
   P5 tetap SKIP (native upstream).




