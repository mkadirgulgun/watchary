const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  ts = require("typescript");
function load(file, mocks = {}) {
  const js = ts.transpileModule(fs.readFileSync("src/lib/" + file + ".ts", "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText;
  const out = {};
  new Function("exports", "require", js)(out, (k) => (k in mocks ? mocks[k] : require(k)));
  return out;
}
const { useStore: s } = load("store", {
  "./types": load("types"),
  "./storage-delta": load("storage-delta"),
  "./tracking": load("tracking"),
  "./format": load("format"),
  "@react-native-async-storage/async-storage": { getItem: () => null, setItem: () => {} },
});
const { computeStats } = load("stats", { "./tmdb": { GENRES: {} } });
const { matchRows, rowsFromFiles } = load("import", {
  "expo-document-picker": {},
  "./tmdb": {
    searchMovieByTitle: async (title) => ({
      title,
      key: "movie:" + title,
      id: Number(title),
      type: "movie",
      genreIds: [],
    }),
  },
});
const show = { key: "tv:1", type: "tv", id: 1, title: "A", genreIds: [] };

const tracking = load("tracking");
const { normalize, snapshot, reconcile, changes } = load("merge", {
  "./store": { initialState: JSON.parse(JSON.stringify(s.getState())) },
});
const movie = { key: "movie:8", id: 8, title: "B", genreIds: [35], type: "movie" };
test.beforeEach(() => {
  s.getState().resetAll();
  s.setState({ ownerId: null, baseline: null });
});

test("Bölüm süreleri, duraklatma ve tekrar izleme", () => {
  const a = s.getState();
  a.toggleEpisode(show, 1, 1, 30);
  a.toggleEpisode(show, 1, 2, 60);
  a.toggleWatchlist(show);
  const data = s.getState();
  assert.equal(tracking.isTracked(data.entries[show.key], data.episodes[show.key]), false);
  a.setStatus(show, "rewatch");
  a.setEpisodes(show, [{ season: 1, episode: 1, runtime: 30 }], true);
  const { entries, episodes, durations } = s.getState();
  assert.equal(computeStats(entries, episodes, 0, durations).showMinutes, 120);
  assert.equal(Object.keys(episodes[show.key]).length, 1);
});
test("Bölüm incelemesi genel puanı değiştirmez", () => {
  const a = s.getState();
  a.setRating(show, 4.5);
  a.addReview({ ref: show, rating: 2, season: 1, episode: 2, text: "Örnek" });
  assert.equal(s.getState().entries[show.key].rating, 4.5);
  assert.equal(s.getState().episodeNotes[show.key]["1x2"].rating, 2);
});
test("601 film, tekrar aktarım ve CSV içinde virgül", async () => {
  const items = rowsFromFiles([{ text: 'Name,Year\n"A,B",2000' }]);
  assert.equal(items[0].name, "A,B");
  const rows = Array.from({ length: 601 }, (_, i) => ({
    name: String(i),
    year: "2000",
    watchedAt: i,
    rating: null,
  }));
  const { matched } = await matchRows(rows, () => {});
  assert.equal(s.getState().importMovies(matched), 601);
  assert.equal(s.getState().importMovies(matched), 0);
});
test("Misafir birleştirmesi ve cihazlar arasında ayrı alan değişiklikleri", () => {
  const a = s.getState();
  a.toggleWatchlist(movie);
  const local = snapshot(s.getState());
  a.resetAll();
  a.toggleEpisode(show, 1, 1, 23);
  const remote = snapshot(s.getState());
  const both = reconcile(null, local, remote);
  assert.deepEqual(Object.keys(both.entries).sort(), ["movie:8", "tv:1"]);
  const edited = structuredClone(both);
  edited.entries[movie.key].favorite = true;
  const phone = structuredClone(both);
  phone.entries[movie.key].rating = 4;
  const result = reconcile(both, phone, edited);
  assert.equal(result.entries[movie.key].rating, 4);
  assert.equal(result.entries[movie.key].favorite, true);
  assert.equal(changes(both, result).length, 1);
  assert.deepEqual(reconcile(both, normalize({}), both).entries, {});
});
test("Ağ kesilmesi ve başarısız çıkış yerel kaydı korur", async () => {
  const { create } = require("zustand");
  const auth = create(() => ({ session: { user: { id: "test" } }, synced: false }));
  const useAuth = Object.assign((fn) => fn(auth.getState()), auth);
  let cleanup,
    offline = true,
    failWrite = false,
    cloud = normalize({}),
    logout = 0;
  const supabase = {
    auth: {
      signOut: async () => {
        logout++;
        return {};
      },
    },
    rpc: async () => ({ error: { code: "PGRST202" } }),
    from: () => ({
      select() {
        return this;
      },
      eq() {
        return this;
      },
      abortSignal() {
        return this;
      },
      maybeSingle() {
        return this;
      },
      single() {
        return this;
      },
      update(row) {
        this.row = row;
        return this;
      },
      async throwOnError() {
        if (offline || (this.row && failWrite)) throw new Error("offline");
        if (this.row) cloud = this.row.data;
        return { data: { data: cloud, updated_at: "stamp" } };
      },
    }),
  };
  const deps = {
    "./auth-store": { useAuth },
    "./store": {
      useStore: s,
      useHydrated: () => true,
      initialState: JSON.parse(JSON.stringify(s.getState())),
    },
    "./merge": { snapshot, normalize, reconcile, changes, hasGuestData: () => false },
    "./supabase": { supabase },
    "./community": { ensureProfile: async () => {} },
    "./social": { loadFollowing: async () => {}, clearSocial: () => {} },
    "./notifications": { clearNotifications: () => {} },
    react: {
      useEffect: (fn) => {
        cleanup = fn();
      },
    },
    "react-native": { AppState: { addEventListener: () => ({ remove() {} }) } },
  };
  const sync = load("sync", deps);
  const { signOut } = load("auth", { ...deps, "./sync": sync });
  sync.useCloudSync();
  try {
    await new Promise((r) => setImmediate(r));
    assert.equal(auth.getState().connection, "offline");
    s.getState().toggleWatchlist(movie);
    offline = false;
    failWrite = true;
    assert.ok(await signOut());
    assert.equal(logout, 0);
    assert.ok(s.getState().entries[movie.key]);
    failWrite = false;
    assert.equal(await signOut(), null);
    assert.ok(cloud.entries[movie.key].watchlist);
    assert.equal(logout, 1);
  } finally {
    cleanup();
  }
});

test("Yıllık ve aylık kartlar tekrar izlemeleri içerir", () => {
  const { wrap } = load("wrapped", {
    "./format": load("format"),
    "./tmdb": { GENRES: { 35: "Komedi" } },
  });
  const [row] = rowsFromFiles([
    { text: "Name,Year,Watched Date\nB,2000,2025-11-10\nB,2000,2025-12-01" },
  ]);
  s.getState().importMovies([{ ref: movie, ...row }]);
  assert.equal(wrap(s.getState(), 2025).movies, 2);
  assert.equal(wrap(s.getState(), 2025, 10).movies, 1);
  assert.equal(wrap(s.getState(), 2024).movies, 0);
});
test("Uyum bölüm puanlarını ve yinelenen yapımları atlar", () => {
  const { compatibility } = load("compatibility");
  s.getState().setRating(movie, 4);
  const r = { season: null, rating: 4, ref: movie };
  const stats = compatibility(s.getState().entries, [{ ...r, season: 2, rating: 1 }, r, r]);
  assert.equal(stats.score, 100);
  assert.equal(stats.ratings, 1);
});
test("Yalnızca izlenmemiş yapımlar önerilir", () => {
  const { suggest } = load("picks");
  s.getState().toggleEpisode(show, 1, 1, 55);
  const { entries, episodes } = s.getState();
  assert.deepEqual(suggest([show, movie, movie], entries, episodes), [movie]);
});
test("Sıradaki tamamlanmış sezonu indirmez", async () => {
  const calls = [];
  const { computeUpNext } = load("up-next", {
    "./format": load("format"),
    "./types": load("types"),
    "./tmdb": {
      getDetails: async () => ({
        ...show,
        seasons: [
          { number: 1, episodeCount: 1 },
          { number: 2, episodeCount: 1 },
        ],
      }),
      getSeason: async (id, season) => {
        calls.push(season);
        return [{ season, number: 1, runtime: 52, airDate: "2020-04-01" }];
      },
    },
  });
  const next = await computeUpNext(show, { "1x1": 1 });
  assert.deepEqual(calls, [2]);
  assert.equal(next.remainingMinutes, 52);
});

test("Sıkıştırılan çevrimdışı kayıt silmeleri ve eski değerleri korur", () => {
  const { compact, restore } = load("storage-delta");
  s.getState().toggleEpisode(show, 1, 1, 54);
  s.getState().toggleWatchlist(movie);
  const baseline = JSON.stringify(snapshot(s.getState()));
  s.setState({ baseline, ownerId: "id" });
  assert.equal(compact(s.getState()).baseline, "[]");
  s.getState().toggleEpisode(show, 1, 1, 54);
  s.getState().toggleFavorite(movie);
  const persisted = JSON.parse(JSON.stringify(compact(s.getState())));
  const reopened = restore(persisted);
  assert.deepEqual(JSON.parse(reopened.baseline), JSON.parse(baseline));
  assert.equal(reopened.entries[movie.key].favorite, true);
});
test("Hatırlatma seçimi yayın tarihini tutar ve kaldırınca temizler", () => {
  const a = s.getState();
  a.toggleReminder("movie:8", { kind: "movie", title: "A", date: "2027-01-01" });
  assert.equal(s.getState().alertDates["movie:8"].date, "2027-01-01");
  a.toggleReminder("movie:8");
  assert.deepEqual(s.getState().alertDates, {});
});

test("Bildirim saati, mükerrer planlama ve iptal", async () => {
  let scheduled = [];
  const notifications = {
    setNotificationHandler() {},
    SchedulableTriggerInputTypes: { DATE: "date" },
    getPermissionsAsync: async () => ({ granted: true }),
    getAllScheduledNotificationsAsync: async () => [...scheduled],
    cancelScheduledNotificationAsync: async (id) => {
      scheduled = scheduled.filter((n) => n.identifier !== id);
    },
    scheduleNotificationAsync: async (data) => scheduled.push(data),
  };
  const { syncAlerts } = load("alerts", {
    "./format": load("format"),
    "react-native": { Platform: { OS: "ios" } },
    "expo-notifications": notifications,
  });
  const dates = {
    "tv:7:2x1": { title: "A", date: "2099-04-01", kind: "episode" },
    "movie:1": { title: "B", date: "2020-01-01", kind: "movie" },
  };
  const prefs = { hour: 19, episodes: true, movies: true };
  await syncAlerts(dates, prefs);
  await syncAlerts(dates, prefs);
  assert.equal(scheduled.length, 1);
  assert.equal(scheduled[0].trigger.date.getHours(), 19);
  assert.match(scheduled[0].content.body, /sezon/);
  await syncAlerts(dates, { ...prefs, episodes: false });
  assert.equal(scheduled.length, 0);
});
test("Aynı TMDB isteği paylaşılır ve aynı anda en fazla altı istek gider", async () => {
  const before = global.fetch;
  let active = 0,
    peak = 0,
    count = 0;
  global.fetch = async () => {
    count++;
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setImmediate(r));
    active--;
    return { ok: true, json: async () => ({ episodes: [] }) };
  };
  try {
    const { getSeason } = load("tmdb", {
      "./types": load("types"),
      "@react-native-async-storage/async-storage": {
        getItem: async () => null,
        setItem: async () => {},
      },
    });
    await Promise.all(Array.from({ length: 20 }, (_, i) => getSeason(1, (i % 10) + 1)));
    assert.equal(count, 10);
    assert.equal(peak, 6);
  } finally {
    global.fetch = before;
  }
});
const origin = "https://example.supabase.co";
const link =
  origin +
  "/auth/v1/verify?type=recovery&token=abcdef1234567890&redirect_to=https%3A%2F%2Fexample.org";
const { recoveryParams } = load("recovery");
test("Kurtarma yalnızca doğru proje bağlantısını ve sayısal kodu kabul eder", () => {
  const email = "test@example.org";
  assert.deepEqual(recoveryParams(email, link, origin), {
    type: "recovery",
    token_hash: "abcdef1234567890",
  });
  assert.deepEqual(recoveryParams(email, " 12345678 ", origin), {
    type: "recovery",
    token: "12345678",
    email,
  });
  for (const bad of [
    link.replace("example.", "other."),
    link.replace("recovery", "signup"),
    link.replace("https:", "http:"),
    link + "&token=duplicate",
    link + "&type=signup",
    link + "#fragment",
    link.replace("verify", "callback"),
    "invalid",
    "123",
  ]) {
    assert.equal(recoveryParams(email, bad, origin), null);
  }
});

test("Kurtarma geçici oturum açar ve yalnızca eşleşen e-posta için şifreyi değiştirir", async (t) => {
  const old = process.env.EXPO_PUBLIC_SUPABASE_URL;
  process.env.EXPO_PUBLIC_SUPABASE_URL = origin;
  t.after(() => {
    if (old === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    else process.env.EXPO_PUBLIC_SUPABASE_URL = old;
  });
  let writes = 0,
    closed = 0;
  const { resetWithEmail } = load("recovery", {
    "@supabase/supabase-js": {
      createClient: (url, key, opts) => {
        assert.equal(url, origin);
        assert.equal(opts.auth.persistSession, false);
        return {
          auth: {
            verifyOtp: async () => ({ data: { session: {}, user: { email: "a@example.org" } } }),
            updateUser: async () => {
              writes++;
              return { error: null };
            },
            signOut: async ({ scope }) => {
              assert.equal(scope, "local");
            },
            dispose: async () => {
              closed++;
            },
          },
        };
      },
    },
  });
  assert.ok(await resetWithEmail("b@example.org", link, "sample"));
  assert.equal(writes, 0);
  assert.equal(await resetWithEmail("a@example.org", link, "sample"), null);
  assert.equal(writes, 1);
  assert.equal(closed, 2);
});
