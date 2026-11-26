import { cachedJourney } from "./journey-cache.mjs";
import { localInput, departureInstant } from "../planner/service-time.mjs";
import { calculate as runPlanner, cancelCalculations } from "./client.mjs";
import { createSignal, onCleanup } from "solid-js";
import { render } from "@solidjs/web";
import { RiderMap } from "./rider-map.jsx";
import { ItineraryDrawer } from "./drawer.jsx";
import { Sample } from "./sample.jsx";
import "./style.css";

const params = new URLSearchParams(location.search);
const replay = params.has("replay");
const storageKey = "runninglate.journey.v1" + (replay ? ".replay" : "");
const clock = (t) =>
  new Date(t).toLocaleTimeString("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
  });
const recordedPlaces = [
  {
    id: "jay",
    name: "300 Jay Street, Brooklyn",
    point: [-73.987742, 40.695505],
  },
  {
    id: "east23",
    name: "202 East 23 Street, Manhattan",
    point: [-73.98296, 40.73853],
  },
];
const api = (action, body) => runPlanner(action, { ...body, replay });
function PlaceInput(props) {
  const [text, setText] = createSignal(props.value?.name ?? "");
  const [matches, setMatches] = createSignal([]),
    [message, setMessage] = createSignal("");
  let request = 0;
  onCleanup(() => {
    request++;
  });
  async function search() {
    const current = ++request,
      q = text().trim();
    if (!q) return;
    setMessage("Looking up address…");
    try {
      let rows;
      if (replay)
        rows = recordedPlaces.filter((p) =>
          p.name.toLowerCase().includes(q.toLowerCase()),
        );
      else {
        const r = await fetch(
          "/api/places?" + new URLSearchParams({ text: q }),
        );
        if (!r.ok) throw new Error("Address lookup unavailable. Try again.");
        rows = (await r.json()).places;
      }
      if (current !== request) return;
      setMatches(rows);
      setMessage(
        rows.length
          ? "Choose the matching address."
          : "No matches. Add a house number or borough.",
      );
    } catch (err) {
      if (current === request) setMessage(err.message);
    }
  }
  function confirm(p) {
    request++;
    setText(p.name);
    setMatches([]);
    setMessage("");
    props.onChange(p);
  }
  return (
    <div class="field">
      <label>
        {props.label}
        <input
          aria-label={props.label}
          value={text()}
          placeholder={props.placeholder}
          onInput={(e) => {
            request++;
            setText(e.currentTarget.value);
            setMatches([]);
            setMessage("");
            props.onChange(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              search();
            }
          }}
        />
      </label>
      <button onClick={search}>Find address</button>
      {props.value && <small>Confirmed address</small>}
      <span role="status">{message()}</span>
      {matches().map((p) => (
        <button class="match" onClick={() => confirm(p)}>
          {p.name}
        </button>
      ))}
    </div>
  );
}

function Rider() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch {}
  const initial = saved?.plan?.itineraries?.length ? saved : null;
  const [plan, setPlan] = createSignal(initial?.plan),
    [active, setActive] = createSignal(initial?.active);
  const [screen, setScreen] = createSignal(initial ? "results" : "blank"),
    [draft, setDraft] = createSignal(null);
  const [frame, setFrame] = createSignal(null),
    [options, setOptions] = createSignal([]),
    [busy, setBusy] = createSignal("");
  const [wallClock, setWallClock] = createSignal(Date.now());
  const [timeText, setTimeText] = createSignal("");
  const [feedback, setFeedback] = createSignal(
    initial
      ? navigator.onLine
        ? "Last saved journey."
        : "Offline. Last saved journey."
      : "",
  );
  let rememberedDestination = null;
  let generation = 0,
    refreshing = false,
    disposed = false;
  if (!initial)
    cachedJourney(storageKey, "get")
      .then((saved) => {
        if (
          !saved?.plan?.itineraries?.length ||
          disposed ||
          generation !== 0 ||
          screen() !== "blank"
        )
          return;
        setPlan(saved.plan);
        setActive(saved.active);
        setScreen("results");
        setFeedback("Last saved journey.");
      })
      .catch(() => {});
  const store = (result, id) => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ plan: result, active: id }),
      );
    } catch {
      try {
        localStorage.removeItem(storageKey);
      } catch {}
      cachedJourney(storageKey, "put", { plan: result, active: id }).catch(
        () => {
          if (plan() === result)
            setFeedback(
              "Your browser could not save this comparison for offline use.",
            );
        },
      );
      return;
    }
    cachedJourney(storageKey, "delete").catch(() => {});
  };
  function choose(id) {
    setActive(id);
    store(plan(), id);
  }
  async function loadFrame() {
    try {
      const data = await api("frame", {});
      if (!disposed) setFrame(data);
    } catch {
      if (!disposed) setFrame((f) => ({ ...f, live: false, trains: [] }));
    }
  }
  function setup(train = null, edit = false) {
    generation++;
    setOptions([]);
    setFeedback("");
    setBusy("");
    const prior = edit ? plan()?.selection : null;
    setTimeText(prior?.departAt ? localInput(prior.departAt) : "");
    setDraft({
      origin: prior?.origin ?? null,
      destination: prior?.destination ?? rememberedDestination,
      train:
        train ??
        (prior && !prior.origin
          ? {
              id: prior.id,
              route: plan().trainLine.label,
              headsign: plan().trainLine.headsign,
            }
          : null),
      departAt: prior?.departAt ?? null,
    });
    setScreen("setup");
    if (train?.unresolved)
      setFeedback(
        "This observed train has no unique dated schedule match. Select another train or plan from an address.",
      );
  }
  function change(key, value) {
    generation++;
    setOptions([]);
    setBusy("");
    setFeedback("");
    setDraft((d) => ({ ...d, [key]: value }));
  }
  function cancel() {
    generation++;
    if (busy()) cancelCalculations();
    setBusy("");
    setScreen(plan() ? "results" : "blank");
    setFeedback("");
    setDraft(null);
  }
  function clear() {
    generation++;
    if (busy()) cancelCalculations();
    rememberedDestination = null;
    setScreen("blank");
    setActive(null);
    setPlan(null);
    setDraft(null);
    setFeedback("");
    setBusy("");
    try {
      localStorage.removeItem(storageKey);
    } catch {}
    cachedJourney(storageKey, "delete").catch(() => {});
  }
  async function calculate(action, input, background = false) {
    const current = ++generation;
    if (background && !navigator.onLine) return;
    setBusy(
      action === "candidates"
        ? "Finding reachable trains…"
        : "Comparing routes to the door…",
    );
    if (!background) setFeedback("");
    try {
      const data = await api(action, input);
      if (current !== generation) return;
      if (action === "candidates") {
        setOptions(data.options);
        if (!data.options.length)
          setFeedback("No reachable boarding. Change the origin or departure.");
        return;
      }
      if (
        background &&
        data.itineraries.some((i) => i.id === plan()?.referenceItineraryId)
      )
        data.referenceItineraryId = plan().referenceItineraryId;
      const id = data.itineraries.some((i) => i.id === active())
        ? active()
        : (data.referenceItineraryId ?? data.itineraries[0].id);
      if (background && id !== active())
        setFeedback(
          "Your previous option is unavailable. Showing another itinerary.",
        );
      else setFeedback("");
      setPlan(data);
      setActive(id);
      setScreen("results");
      store(data, id);
    } catch (err) {
      if (current === generation)
        setFeedback(
          navigator.onLine
            ? err.message
            : "Offline. Your last complete journey is available with its calculation time.",
        );
    } finally {
      if (current === generation) setBusy("");
    }
  }
  function refresh() {
    if (!navigator.onLine || refreshing || busy() || screen() === "setup")
      return;
    refreshing = true;
    Promise.all([
      loadFrame(),
      screen() === "results" && !replay
        ? calculate("journey", plan().selection, true)
        : null,
    ]).finally(() => {
      refreshing = false;
    });
  }
  loadFrame();
  const interval = setInterval(() => {
    setWallClock(Date.now());
    refresh();
  }, 45000);
  const estimatedAt = () => plan()?.calculatedAt ?? plan()?.now;
  function estimateAge() {
    const minutes = Math.max(
      0,
      Math.floor((wallClock() - estimatedAt()) / 60000),
    );
    if (minutes === 0) return "Updated just now.";
    if (minutes < 60) return "Updated " + minutes + " min ago.";
    return (
      "Updated " +
      new Date(estimatedAt()).toLocaleDateString("en-US", {
        timeZone: "America/New_York",
        month: "short",
        day: "numeric",
      }) +
      " at " +
      clock(estimatedAt()) +
      "."
    );
  }
  const online = () => refresh(),
    offline = () =>
      setFeedback("Offline. Showing the last complete journey when available.");
  window.addEventListener("online", online);
  window.addEventListener("offline", offline);
  onCleanup(() => {
    generation++;
    disposed = true;
    clearInterval(interval);
    window.removeEventListener("online", online);
    window.removeEventListener("offline", offline);
  });
  return (
    <main>
      <header>
        <div class="brand">
          <span class="logo" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          Running Late <span>NYC</span>
        </div>
        <span class="sample">
          {replay
            ? "Recorded Nov 26 at 1:26 PM"
            : frame()?.live
              ? "Live subway"
              : "Scheduled service"}
        </span>
      </header>
      {screen() === "blank" && (
        <section class="trip">
          <div>
            <span class="eyebrow">New York City</span>
            <h1>Where are you headed?</h1>
            <p>
              {frame() && !frame().live
                ? "Live train positions are unavailable. Start with an address."
                : "Tap your train or start with an address."}
            </p>
          </div>
          <button class="action" onClick={() => setup()}>
            Plan a journey
          </button>
        </section>
      )}
      {screen() === "results" && plan() && (
        <section class="trip">
          <div>
            <span class="eyebrow">Destination</span>
            <h1>{plan().destination.name}</h1>
            <p>
              {plan().trainLine.label} toward {plan().trainLine.headsign}.{" "}
              {replay
                ? "Recorded at " + clock(plan().decisionAt) + "."
                : estimateAge()}
              {plan().selection?.departAt
                ? " Depart at " + clock(plan().decisionAt) + "."
                : ""}
            </p>
          </div>
          <div class="actions">
            <button onClick={() => setup(null, true)}>Edit journey</button>
            {feedback().includes("Select another train") && (
              <button
                onClick={() => {
                  const destination = plan().destination;
                  clear();
                  rememberedDestination = destination;
                  loadFrame();
                }}
              >
                Choose another train
              </button>
            )}
            <button onClick={clear}>Clear</button>
          </div>
        </section>
      )}
      {screen() === "setup" && draft() && (
        <section class="setup">
          <div class="setup-title">
            <h1>Set up your journey</h1>
            <button onClick={cancel}>Cancel</button>
          </div>
          {draft().train ? (
            <p class="chosen-train">
              On the {draft().train.route} toward {draft().train.headsign}
            </p>
          ) : (
            <PlaceInput
              label="Starting address"
              placeholder="House number and street"
              value={draft().origin}
              onChange={(p) => change("origin", p)}
            />
          )}
          <PlaceInput
            label="Destination address"
            placeholder="House number and street"
            value={draft().destination}
            onChange={(p) => change("destination", p)}
          />
          {!draft().train && !replay && (
            <label class="departure">
              Departure in New York
              <input
                aria-label="Departure in New York"
                type="datetime-local"
                value={timeText()}
                min={localInput(Date.now())}
                max={localInput(Date.now() + 86400000)}
                onInput={(e) => {
                  const value = e.currentTarget.value;
                  setTimeText(value);
                  change(
                    "departAt",
                    value ? departureInstant(value, Date.now()) : null,
                  );
                }}
              />
              <small>
                {timeText()
                  ? draft().departAt
                    ? "Local subway time"
                    : "Choose a valid time in the next 24 hours."
                  : "Leave now"}
              </small>
            </label>
          )}
          <button
            class="action"
            disabled={
              !!draft().train?.unresolved ||
              !!busy() ||
              (!!timeText() && !draft().departAt) ||
              !draft().destination ||
              !(draft().origin || draft().train)
            }
            onClick={() =>
              calculate(draft().train ? "journey" : "candidates", {
                ...draft(),
                id: draft().train?.id,
              })
            }
          >
            {draft().train ? "Compare itineraries" : "Find trains"}
          </button>
          {options().length > 0 && (
            <div class="boardings">
              <h2>Reachable trains</h2>
              {options().map((o) => (
                <button
                  disabled={!!busy()}
                  onClick={() => calculate("journey", { ...draft(), id: o.id })}
                >
                  <b>
                    {o.routeId} to {o.headsign}
                  </b>
                  <span>
                    {o.station} at {clock(o.departure)}
                  </span>
                  <small>
                    Arrive {clock(o.arrival)}.{" "}
                    {o.rides.length > 1
                      ? o.rides
                          .slice(1)
                          .map(
                            (r) =>
                              (r.stayAboard
                                ? "Stay aboard for "
                                : "Transfer to ") + r.route,
                          )
                          .join(" then ")
                      : "Stay aboard"}
                    . {o.basis}
                  </small>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      {(busy() || feedback()) && (
        <div class="notice" role="status">
          {busy() || feedback()}
        </div>
      )}
      <RiderMap
        trains={screen() === "blank" ? (frame()?.trains ?? []) : []}
        plan={screen() === "results" ? plan() : null}
        active={active()}
        onTrain={setup}
        onSelect={choose}
        replay={replay}
      />
      {screen() === "results" && plan() && (
        <ItineraryDrawer plan={plan()} active={active()} onSelect={choose} />
      )}
    </main>
  );
}
render(
  () => (params.has("sample") ? <Sample /> : <Rider />),
  document.getElementById("app"),
);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
