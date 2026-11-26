import { createSignal } from "solid-js";
import { mapPolicy } from "./map-policy.mjs";
import { summarize } from "../planner/itinerary-summary.mjs";

export function ItineraryDrawer(props) {
  const [expanded, setExpanded] = createSignal(false);
  let startY,
    dragged = false;
  const reference = () =>
    props.plan.itineraries.find(
      (i) => i.id === props.plan.referenceItineraryId,
    );
  const active = () =>
    props.plan.itineraries.find((i) => i.id === props.active);
  const stats = () => summarize(active(), reference());
  function start(event) {
    startY = event.clientY;
    dragged = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function finish(event) {
    if (startY === undefined) return;
    const offset = event.clientY - startY;
    startY = undefined;
    dragged = Math.abs(offset) > 16;
    if (dragged) setExpanded(offset < 0);
  }
  return (
    <section class="drawer" aria-label="Itinerary options">
      <button
        class="drawer-toggle"
        aria-expanded={String(expanded())}
        aria-controls="options"
        onPointerDown={start}
        onPointerUp={finish}
        onPointerCancel={() => {
          startY = undefined;
          dragged = false;
        }}
        onClick={(e) => {
          if (!dragged || e.detail === 0) setExpanded(!expanded());
          dragged = false;
        }}
      >
        <span class="grip"></span>
        <span>{expanded() ? "Hide options" : "Browse options"}</span>
        <span class="count">{props.plan.itineraries.length}</span>
      </button>
      <div class="selection" aria-live="polite">
        <div>
          <span class="eyebrow">Selected itinerary</span>
          <h2>
            <i
              class="swatch"
              style={{ background: mapPolicy.selectedStroke }}
            />
            {active().name}
          </h2>
          <div class="modes">
            {active().legs.map((leg, index) => (
              <span>
                {index > 0 && (
                  <span aria-hidden="true" class="arrow">
                    →
                  </span>
                )}
                {leg.label}
              </span>
            ))}
          </div>
        </div>
        {typeof props.plan.decisionAt === "number" && (
          <details class="legs">
            <summary>Leg times</summary>
            {active().legs.map((leg) => (
              <p>
                <b>{leg.label}</b> {leg.from} to {leg.to}.{" "}
                {new Date(leg.start).toLocaleTimeString("en-US", {
                  timeZone: "America/New_York",
                  hour: "numeric",
                  minute: "2-digit",
                })}{" "}
                to{" "}
                {new Date(leg.latestEnd ?? leg.end).toLocaleTimeString(
                  "en-US",
                  {
                    timeZone: "America/New_York",
                    hour: "numeric",
                    minute: "2-digit",
                  },
                )}
                . {leg.basis}
                {leg.observedAt
                  ? " as of " +
                    new Date(leg.observedAt).toLocaleTimeString("en-US", {
                      timeZone: "America/New_York",
                    })
                  : ""}
              </p>
            ))}
          </details>
        )}
        <div class="timing">
          <strong>
            {stats().minutes} <small>min</small>
          </strong>
          <div>Arrive {stats().arrival}</div>
          <span>{stats().comparison}</span>
        </div>
      </div>
      <div id="options" hidden={!expanded()}>
        {props.plan.unavailable?.length > 0 && (
          <details>
            <summary>
              Unavailable finishes ({props.plan.unavailable.length})
            </summary>
            {props.plan.unavailable.map((row) => (
              <p>
                {row.stop}: {row.mode}. {row.reason}
              </p>
            ))}
          </details>
        )}
        {props.plan.itineraries.map((option) => {
          const summary = summarize(option, reference());
          return (
            <button
              class="option"
              aria-pressed={String(props.active === option.id)}
              onClick={() => props.onSelect(option.id)}
            >
              <i
                class="swatch"
                style={{
                  background:
                    props.active === option.id
                      ? mapPolicy.selectedStroke
                      : mapPolicy.inactiveStroke,
                }}
              />
              <span>
                {option.name}
                <small>
                  Arrive {summary.arrival}
                  {option.id === props.plan.referenceItineraryId
                    ? " (reference)"
                    : ""}
                </small>
              </span>
              <b>{summary.minutes} min</b>
            </button>
          );
        })}
      </div>
    </section>
  );
}
